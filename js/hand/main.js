// 手で道具を持つ確認ページ。コントローラーを使わず、ゴーグルが読み取った素手で、
// スパナをつかむ・放す・ナットを回す・移動する（歩く／指してつまむ／自動）を試す。
// 判断は handpose / grab / wrench / move / check、ここは画面とつなぐだけ。

import * as THREE from '../../vendor/three.module.min.js';
import { JOINTS, curlOf, pinchGap, aimPoint, gripFrame } from './handpose.js';
import { createGrab } from './grab.js';
import { createNut, SPANNER } from './wrench.js';
import { shoulderOf, pointAt, pickMarker, createPinch, createJump } from './move.js';
import { createCheck } from './check.js';
import { boardText, ENTRY } from './handtext.js';
import { createHandMesh } from './handmesh.js';
import { buildScene, buildErrorSign, MARKERS, NUT, RESTS, AT_RADIUS } from './handscene.js';
import { add, scale, sub, dot, dist } from './vec.js';

const SIDES = ['left', 'right'];
const NEAR = 0.09;           // てのひらが柄からこの中にあれば、つかめる（m）
const HOME_SEC = 0.35;       // 放したスパナが、置き場所へ戻る時間
const NO_HANDS_SEC = 6;      // VRに入ってから、これだけ手が1度も映らなければ「使えません」と出す

const canvas = document.getElementById('stage');
const startBox = document.getElementById('start'); const startMsg = document.getElementById('startMsg'); const enterVr = document.getElementById('enterVr');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.xr.enabled = true;
const view = buildScene();
const { scene } = view;
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
camera.position.set(0.9, 1.6, 1.9); camera.lookAt(0.9, 1.2, -1);   // VRに入る前の、ながめる位置
const errorSign = buildErrorSign(); camera.add(errorSign);

function showError(e) {
  const text = String((e && (e.message || e.reason?.message || e.reason)) || e);
  if (renderer.xr.isPresenting) errorSign.userData.show(text); else { startBox.hidden = false; startMsg.textContent = 'エラー：' + text; }
}
window.addEventListener('error', showError);
window.addEventListener('unhandledrejection', showError);

// ---- 音（その場で作る） ----
let audio = null;
function beep(freq, sec, type = 'square', gain = 0.06) {
  if (!audio) return;
  const o = audio.createOscillator(); const g = audio.createGain();
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(gain, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + sec);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + sec);
}
const SOUND = { grab: () => beep(520, 0.07), release: () => beep(300, 0.09), tick: () => beep(1500, 0.03, 'square', 0.04), on: () => beep(820, 0.05), done: () => { beep(660, 0.15, 'sine', 0.1); setTimeout(() => beep(990, 0.3, 'sine', 0.1), 150); }, jump: () => beep(420, 0.12, 'sine', 0.08) };

// ---- 手 ----
// ゴーグルの手（three が骨組みを毎コマ入れる）。左右は、つながったときに分かる
const hands = [0, 1].map((i) => {
  const h = { obj: renderer.xr.getHand(i), side: null };
  rig.add(h.obj);
  h.obj.addEventListener('connected', (ev) => { h.side = ev.data.hand ? ev.data.handedness : null; });
  h.obj.addEventListener('disconnected', () => { h.side = null; });
  return h;
});
const fake = { left: undefined, right: undefined };      // 確認用：骨組みを外から入れる（undefined＝入れない）
const v = new THREE.Vector3();

// 手の骨組み（まわりの座標）。読めていなければ null
function readHand(side) {
  if (fake[side] !== undefined) return fake[side];
  const h = hands.find((x) => x.side === side);
  if (!h || !h.obj.visible) return null;
  const out = {};
  for (const name of JOINTS) {
    const j = h.obj.joints[name];
    if (!j || !j.visible) return null;
    v.copy(j.position).applyMatrix4(rig.matrixWorld);
    out[name] = [v.x, v.y, v.z];
  }
  return out;
}

const state = {
  left: { mesh: createHandMesh(), grab: createGrab(), pinch: createPinch(), jump: createJump(), joints: null, frame: null },
  right: { mesh: createHandMesh(), grab: createGrab(), pinch: createPinch(), jump: createJump(), joints: null, frame: null },
};
for (const side of SIDES) scene.add(state[side].mesh.group);

// ---- スパナ ----
const nut = createNut(NUT);
const check = createCheck();
const tool = { holder: null, rest: 'table', homing: 0, from: new THREE.Matrix4(), lostRel: null };
const m4 = new THREE.Matrix4(); const X = new THREE.Vector3(); const Y = new THREE.Vector3(); const Z = new THREE.Vector3(); const P = new THREE.Vector3();
const qa = new THREE.Quaternion(); const qb = new THREE.Quaternion(); const pa = new THREE.Vector3(); const pb = new THREE.Vector3(); const sc = new THREE.Vector3();

function restMatrix(id, out) {
  const p = RESTS[id];
  return out.makeBasis(X.set(1, 0, 0), Y.set(0, 0, -1), Z.set(0, 1, 0)).setPosition(p[0], p[1], p[2]);   // 平らに寝かせる。口は右
}
function setTool(matrix) { view.spanner.matrix.copy(matrix); view.spanner.matrix.decompose(view.spanner.position, view.spanner.quaternion, view.spanner.scale); }
// 握っている手に合わせた、スパナの置き方。frame：gripFrame の戻り
function heldMatrix(frame, out) {
  X.set(...frame.axis); Y.set(...frame.palm); Z.crossVectors(X, Y);
  return out.makeBasis(X, Y, Z).setPosition(frame.pos[0], frame.pos[1], frame.pos[2]);
}
// てのひらから、スパナの柄（線）までの遠さ
function handleDistance(p) {
  view.spanner.updateMatrixWorld(true);
  const a = P.set(-SPANNER.tail, 0, 0).applyMatrix4(view.spanner.matrixWorld).toArray();
  const b = P.set(SPANNER.reach - 0.05, 0, 0).applyMatrix4(view.spanner.matrixWorld).toArray();
  const ab = sub(b, a); const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab)));
  return dist(p, add(a, scale(ab, t)));
}
setTool(restMatrix('table', m4));

// ---- 自分の位置 ----
function headPos() { camera.getWorldPosition(v); return [v.x, v.y, v.z]; }
function headYaw() { camera.getWorldDirection(v); return Math.atan2(-v.x, -v.z); }
// 頭が (x, z) に来るように、体ごと動かす（向きは変えない）
function putHead(x, z) {
  rig.updateMatrixWorld(true);
  const h = headPos();
  rig.position.x += x - h[0]; rig.position.z += z - h[2];
  rig.updateMatrixWorld(true);
}
function whereAmI() {
  const h = headPos();
  for (const m of MARKERS) if (Math.hypot(h[0] - m.x, h[2] - m.z) <= AT_RADIUS) return m.id;
  return null;
}

// ---- 1コマ ----
let fps = 0; let frames = 0; let fpsSec = 0; let xrSec = 0; let everHands = false; let turnedShown = -1; let wasDone = false; let last = performance.now();

function tick() {
  const now = performance.now(); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  frames += 1; fpsSec += dt; if (fpsSec >= 1) { fps = frames / fpsSec; frames = 0; fpsSec = 0; }
  const inXr = renderer.xr.isPresenting;
  rig.updateMatrixWorld(true);

  // 手を読む
  let nearAny = false;
  for (const side of SIDES) {
    const s = state[side];
    s.joints = readHand(side);
    s.frame = gripFrame(s.joints, side);
    s.mesh.update(s.joints);
    if (s.joints) everHands = true;
  }
  if (inXr) xrSec += dt;

  // つかむ・放す
  for (const side of SIDES) {
    const s = state[side];
    const mine = tool.holder === side;
    let d = 1;
    if (mine) d = 0;
    else if (tool.holder === null && s.frame) { const near = handleDistance(s.frame.pos) <= NEAR; d = near ? 0 : 1; if (near && tool.homing <= 0) nearAny = true; }
    const r = s.grab.step({ tracked: !!s.joints, curl: curlOf(s.joints), dist: d }, dt);
    if (r.event === 'grab') { tool.holder = side; tool.homing = 0; tool.lostRel = null; check.note('grab'); SOUND.grab(); }
    else if (r.event === 'release') {
      tool.holder = null; tool.lostRel = null; check.note('release'); SOUND.release();
      tool.rest = whereAmI() || tool.rest; tool.from.copy(view.spanner.matrix); tool.homing = HOME_SEC;   // 今いる場所の置き場所へ戻る
    } else if (r.event === 'lost') {
      check.note('lost', side);
      camera.updateMatrixWorld(true);
      tool.lostRel = new THREE.Matrix4().copy(camera.matrixWorld).invert().multiply(view.spanner.matrix);   // 頭から見た位置のまま、持ち続ける
    } else if (r.event === 'found') tool.lostRel = null;
  }
  view.setNear(nearAny);

  // スパナの位置と、ナット
  const holder = tool.holder ? state[tool.holder] : null;
  let nutState;
  if (holder && holder.frame && !holder.grab.lost) {
    const f = holder.frame;
    nutState = nut.step({ holding: true, head: add(f.pos, scale(f.axis, SPANNER.reach)), bar: f.axis, grip: f.pos });
    if (nutState.engaged) {
      // ナットを中心に、手のあるほうへ柄を向ける
      const dir = nutState.dir; const a = NUT.axis;
      X.set(-dir[0], -dir[1], -dir[2]); Z.set(a[0], a[1], a[2]); Y.crossVectors(Z, X);
      const g = add(NUT.pos, scale(dir, SPANNER.reach));
      setTool(m4.makeBasis(X, Y, Z).setPosition(g[0], g[1], g[2]));
    } else setTool(heldMatrix(f, m4));
  } else {
    nutState = nut.step({ holding: false });
    if (holder && tool.lostRel) { camera.updateMatrixWorld(true); setTool(m4.copy(camera.matrixWorld).multiply(tool.lostRel)); }
    else if (!holder) {
      if (tool.homing > 0) {
        tool.homing = Math.max(0, tool.homing - dt);
        const k = 1 - tool.homing / HOME_SEC;
        tool.from.decompose(pa, qa, sc); restMatrix(tool.rest, m4).decompose(pb, qb, sc);
        setTool(m4.compose(pa.lerp(pb, k), qa.slerp(qb, k), sc.set(1, 1, 1)));
      } else setTool(restMatrix(tool.rest, m4));
    }
  }
  if (nutState.engaged && !tick.engaged) SOUND.on();
  tick.engaged = nutState.engaged;
  if (nutState.tick) SOUND.tick();
  if (nut.done && !wasDone) SOUND.done();
  wasDone = nut.done;
  if (Math.round(nut.turned) !== turnedShown) {
    turnedShown = Math.round(nut.turned);
    view.nut.rotation.z = -nut.turned * Math.PI / 180;       // 時計回り（作業する人から見て）
    view.setGauge(nut.turned / nut.need);
  }

  // 指して、つまんで移動（道具を持っていない手で）
  const head = headPos(); const yaw = headYaw();
  let aimFrom = null; let aimTo = null; let aimId = null;
  for (const side of SIDES) {
    const s = state[side];
    const free = tool.holder !== side && s.joints;
    const from = free ? aimPoint(s.joints) : null;
    const hit = from ? pointAt({ shoulder: shoulderOf(head, yaw, side), hand: from }) : null;
    const here = whereAmI();
    const mark = pickMarker(hit, MARKERS.filter((m) => m.id !== here));
    const down = s.pinch.step(free ? pinchGap(s.joints) : null).down;
    const go = s.jump.step({ picked: mark ? mark.id : null, pinchDown: down }, dt);
    if (mark && !aimFrom) { aimFrom = from; aimTo = [mark.x, 0.01, mark.z]; aimId = mark.id; }
    if (go) { const m = MARKERS.find((k) => k.id === go); putHead(m.x, m.z); check.note('pinch'); SOUND.jump(); }
  }
  view.setAim(aimFrom, aimTo, aimId);

  // 進み方
  const c = check.step({ left: !!state.left.joints, right: !!state.right.joints, holding: tool.holder !== null, at: whereAmI(), nutDone: nut.done }, dt);
  if (c.auto) { const m = MARKERS[0]; putHead(m.x, m.z); check.note('auto'); SOUND.jump(); }
  // 終わったあと、はじめの場所へ戻ってスパナを置いたら、ナットをゆるめ直す（もう一度試せるように）
  if (c.state === 'done' && nut.done && tool.holder === null && whereAmI() === 'table') nut.reset();

  view.board.set(boardText({
    state: c.state, left: !!state.left.joints, right: !!state.right.joints, count: check.count, turned: nut.turned, need: nut.need, fps, countdown: c.countdown,
    handsOk: !(inXr && !everHands && xrSec > NO_HANDS_SEC),
  }));
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(tick);

function resize() {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ---- 入口 ----
async function enter() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    camera.position.set(0, 1.6, 0); camera.rotation.set(0, 0, 0); rig.position.set(0, 0, 0);
    xrSec = 0; everHands = false;
    session.addEventListener('end', () => { startBox.hidden = false; camera.position.set(0.9, 1.6, 1.9); camera.lookAt(0.9, 1.2, -1); rig.position.set(0, 0, 0); resize(); });
    await renderer.xr.setSession(session);
    startBox.hidden = true;
  } catch (e) { startMsg.textContent = ENTRY.failed + (e && e.message ? e.message : e); }
}
enterVr.addEventListener('click', enter);
(async () => {
  const ok = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  startMsg.textContent = ok ? ENTRY.ready : ENTRY.noXr;
  enterVr.hidden = !ok;
})();

// 確認用（?debug=1 のときだけ）
if (new URLSearchParams(location.search).has('debug')) {
  window.__hand = {
    check, nut, tool, state, fake, rig, camera, renderer, view, headPos, whereAmI,
    info: () => ({ step: check.state, holder: tool.holder, engaged: nut.engaged, turned: nut.turned, at: whereAmI(), count: JSON.parse(JSON.stringify(check.count)), left: !!state.left.joints, right: !!state.right.joints,
      curl: { left: curlOf(state.left.joints), right: curlOf(state.right.joints) }, gap: { left: pinchGap(state.left.joints), right: pinchGap(state.right.joints) },
      grip: { left: state.left.frame, right: state.right.frame }, aimAt: { left: aimPoint(state.left.joints), right: aimPoint(state.right.joints) },
      near: view.spanner.userData.steel.emissive.getHex() !== 0, aim: view.aim.visible, toolPos: view.spanner.position.toArray(), fps }),
  };
}
