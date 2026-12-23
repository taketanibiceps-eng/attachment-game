// アタッチメント交換 VR版（前半）。コントローラーを使わず、ゴーグルが読み取った素手で、
// 掃除 → ロックボルト2か所 → ピンを叩く → 抜き取って置く、までを行う。
// 判断は js/hand/（手の決まり）と remove.js（外す作業の状態）、ここは画面とつなぐだけ。

import * as THREE from '../../vendor/three.module.min.js';
import { JOINTS, curlOf, pinchGap, pinchPoint, aimPoint, gripFrame } from '../hand/handpose.js';
import { createGrab } from '../hand/grab.js';
import { createPinchHold } from '../hand/hold.js';
import { createNut, SPANNER } from '../hand/wrench.js';
import { createStrike } from '../hand/strike.js';
import { createRub } from '../hand/rub.js';
import { createSeat } from '../hand/seat.js';
import { shoulderOf, pickByRay, createPinch, createJump } from '../hand/move.js';
import { add, sub, scale, dot, dist, norm } from '../hand/vec.js';
import { buildErrorSign } from '../hand/handscene.js';
import * as L from './layout.js';
import { createRemove } from './remove.js';
import { createGlove } from './glove.js';
import { buildMaterials, buildBucketArea, buildHoeBody, buildGround, buildPin, buildCollar, buildBolt, buildNut, buildMud, buildGrime } from './pinmodel.js';
import { buildToolMaterials, buildTool, buildPail, buildTray, buildSheet } from './toolmodel.js';
import { buildBoard, buildMarker, buildRing, buildNotePlate, buildAimLine } from './signs.js';
import { createVrSound } from './vrsound.js';
import { createFpsMeter } from './fps.js';
import { ENTRY, NOTE, MISTAKE_TITLE, mistakeText, boardText } from './vrtext.js';

const SIDES = ['left', 'right'];
const PINS = L.PINS;
const NEAR = 0.09;           // てのひらが柄からこの中にあれば、つかめる（m）
const PICK = 0.06;           // つまむ所が部品からこの中にあれば、つまめる
const HOME_SEC = 0.35;       // 放した道具が、バケツへ戻る時間
const FALL_SEC = 0.25;       // 放した部品が、落ちる時間
const WIPE_NEAR = 0.09; const WIPE_LEN = 0.5;       // ウエス：泥からこの中でこすった長さが、これだけで1か所
const BRUSH_NEAR = 0.07; const BRUSH_STROKES = 8;   // ブラシ：ねじからこの中で、折り返しがこれだけで1か所（4往復）
const LOOK_NEAR = 0.4; const LOOK_COS = Math.cos(25 * Math.PI / 180); const LOOK_SEC = 1;
const NUT_REACH = 0.07;      // あいているスパナの口が、ナットからこの中にあれば、掛けに行く
const LOOSE_GRACE = 1.5;      // 抜けかけた1発のあと、この間（秒）の続けての1発は数えない（叩くリズムのまま、叩き落とさないように）
const ROD_GRIP_END = 0.18;    // 突き棒は、どちらの端からも、これより端を握れない（握った所が、柄の上をずれる。叩く所のすぐ横に手が来ないように）
const ROD_NEAR = 0.05; const ROD_COS = Math.cos(25 * Math.PI / 180);   // 突き棒：先がピンの端からこの中・軸からこの角度の中で「当てている」
const NO_HANDS_SEC = 6;      // VRに入ってから、これだけ手が1度も映らなければ「使えません」と出す
const SLOW_FPS = 50;         // これを2回続けて割ったら、影を消す

const canvas = document.getElementById('stage');
const startBox = document.getElementById('start'); const startMsg = document.getElementById('startMsg'); const enterVr = document.getElementById('enterVr');

// ---- 場面 ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbcd3e8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7d68, 0.75));
{
  // 金物に映り込む、空と地面（これが無いと、鉄が真っ黒に見える）
  const env = new THREE.Scene(); const geo = new THREE.SphereGeometry(10, 24, 16); const col = [];
  const top = new THREE.Color(0x9fc4e8); const mid = new THREE.Color(0xe6e9e6); const low = new THREE.Color(0x6e5f4c); const c = new THREE.Color();
  for (let i = 0; i < geo.attributes.position.count; i++) { const y = geo.attributes.position.getY(i) / 10; c.copy(mid).lerp(y > 0 ? top : low, Math.min(1, Math.abs(y) * (y > 0 ? 1.6 : 4))); col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.04).texture; scene.environmentIntensity = 0.75; pmrem.dispose();
}
const sun = new THREE.DirectionalLight(0xfff4e0, 2.0);
sun.position.set(L.ORIGIN[0] + 2.5, 6, L.ORIGIN[2] + 3.5); sun.target.position.set(L.ORIGIN[0] - 0.5, 0.4, L.ORIGIN[2]);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
scene.add(sun, sun.target);

const camera = new THREE.PerspectiveCamera(60, 1, 0.03, 80);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const NEAR_MARK = L.MARKERS.find((m) => m.id === 'near');
function overview() { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); camera.position.set(NEAR_MARK.x + 0.55, 1.45, NEAR_MARK.z + 0.75); camera.lookAt(L.HOLE.link[0], 0.62, L.ORIGIN[2]); }
overview();
const errorSign = buildErrorSign(); camera.add(errorSign);
const notePlate = buildNotePlate(); camera.add(notePlate);

function showError(e) {
  const text = String((e && (e.message || e.reason?.message || e.reason)) || e);
  if (renderer.xr.isPresenting) errorSign.userData.show(text); else { startBox.hidden = false; startMsg.textContent = 'エラー：' + text; }
}
window.addEventListener('error', showError);
window.addEventListener('unhandledrejection', showError);

const M = buildMaterials(); const TM = buildToolMaterials();
scene.add(buildGround(), buildBucketArea(M), buildHoeBody(M));
const pail = buildPail(TM); pail.position.set(L.PAIL.at[0], 0, L.PAIL.at[2]); scene.add(pail);
const tray = buildTray(TM); tray.position.set(L.TRAY.at[0], 0, L.TRAY.at[2]); scene.add(tray);
const sheet = buildSheet(TM); sheet.position.set(L.SHEET.at[0], 0, L.SHEET.at[2]); scene.add(sheet);
const markers = new Map();
for (const m of L.MARKERS) { const g = buildMarker(m); scene.add(g); markers.set(m.id, g); }
const board = buildBoard();
// 立て札：手前から見る札（バケットの向こう）と、向こう側から見る札（バケットの手前。立つ所の右）
scene.add(board.make(L.HOLE.link[0] + 0.75, 1.42, L.ORIGIN[2] - 1.75, -0.3), board.make(L.HOLE.link[0] - 1.35, 1.42, L.ORIGIN[2] + 1.75, Math.PI - 0.5));
const rings = [buildRing(), buildRing()]; scene.add(...rings);
const aimLine = buildAimLine(); scene.add(aimLine);
const sound = createVrSound();
const remove = createRemove();
const fps = createFpsMeter(); let slowRuns = 0; let shadowsOff = false;

// ---- 置き方の道具 ----
const m4 = new THREE.Matrix4(); const m4b = new THREE.Matrix4(); const X = new THREE.Vector3(); const Y = new THREE.Vector3(); const Z = new THREE.Vector3(); const P = new THREE.Vector3(); const v = new THREE.Vector3();
const qa = new THREE.Quaternion(); const qb = new THREE.Quaternion(); const pa = new THREE.Vector3(); const pb = new THREE.Vector3(); const sc = new THREE.Vector3();
const UNIT_SCALE = new THREE.Vector3(L.U, L.U, L.U);
// 物を、決めた置き方（回転と位置だけの行列）に置く。「手元の画面の長さ」で作った物（s＝U）は、ここで U 倍する
function own(obj, s = 1) { obj.matrixAutoUpdate = false; obj.userData.pose = new THREE.Matrix4(); obj.userData.s = s; obj.scale.setScalar(1); scene.add(obj); return obj; }
function place(obj, pose) {
  if (pose !== obj.userData.pose) obj.userData.pose.copy(pose);
  obj.matrix.copy(obj.userData.pose); if (obj.userData.s !== 1) obj.matrix.scale(UNIT_SCALE);
  obj.matrixWorldNeedsUpdate = true;
}
const at = (p, out = new THREE.Matrix4()) => out.identity().setPosition(p[0], p[1], p[2]);
const basisAt = (x, y, z, p, out = new THREE.Matrix4()) => out.makeBasis(X.set(...x), Y.set(...y), Z.set(...z)).setPosition(p[0], p[1], p[2]);
const pointOf = (obj, local) => { P.set(local[0], local[1], local[2]).applyMatrix4(obj.userData.pose); return [P.x, P.y, P.z]; };
// from から to へ、少しずつ動かす（落ちる・戻る）
function glide(obj, to, sec, then) { obj.userData.anim = { from: obj.userData.pose.clone(), to: to.clone(), sec, t: 0, then }; }
function runAnim(obj, dt) {
  const a = obj.userData.anim; if (!a) return;
  a.t = Math.min(1, a.t + dt / a.sec);
  a.from.decompose(pa, qa, sc); a.to.decompose(pb, qb, sc);
  place(obj, m4.compose(pa.lerp(pb, a.t), qa.slerp(qb, a.t), sc.set(1, 1, 1)));
  if (a.t >= 1) { obj.userData.anim = null; if (a.then) a.then(); }
}
// 握っている手に合わせた置き方。frame：gripFrame の戻り。道具の +X＝握った棒の向き、+Y＝てのひらの向き
function heldPose(frame, out) {
  X.set(...frame.axis); Y.set(...frame.palm); Z.crossVectors(X, Y);
  return out.makeBasis(X, Y, Z).setPosition(frame.pos[0], frame.pos[1], frame.pos[2]);
}

// ---- 手 ----
const hands = [0, 1].map((i) => {
  const h = { obj: renderer.xr.getHand(i), side: null };
  rig.add(h.obj);
  h.obj.addEventListener('connected', (ev) => { h.side = ev.data.hand ? ev.data.handedness : null; });
  h.obj.addEventListener('disconnected', () => { h.side = null; });
  return h;
});
const fake = { left: undefined, right: undefined };      // 確認用：骨組みを外から入れる（undefined＝入れない）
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
const state = {};
for (const side of SIDES) {
  state[side] = { side, glove: createGlove(), grab: createGrab(), hold: createPinchHold(), pinch: createPinch(), jump: createJump(), joints: null, frame: null, tool: null, pin: null, part: null };
  scene.add(state[side].glove.group);
}
const lost = { left: 0, right: 0 };

// ---- 道具 ----
const restPose = {};
for (const id of L.TOOL_IDS) {
  const s = L.PAIL_SLOT[id]; const r = [Math.cos(s.angle), 0, Math.sin(s.angle)];
  if (L.TOOL[id].kind === 'rag') {                          // ウエスは、バケツの縁に掛けてある
    restPose[id] = basisAt([-r[2], 0, r[0]], [0, 1, 0], [-r[0], 0, -r[2]], [L.PAIL.at[0] + r[0] * (L.PAIL.r - 0.01), L.PAIL.h + 0.004, L.PAIL.at[2] + r[2] * (L.PAIL.r - 0.01)]);
    continue;
  }
  const x = norm([-r[0] * 0.2, -1, -r[2] * 0.2]);            // 使う側を下にして、柄を外へ少し傾けて立てる
  const y = norm(sub(r, scale(x, dot(r, x)))); const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  restPose[id] = basisAt(x, y, z, [L.PAIL.at[0] + r[0] * 0.07, s.y, L.PAIL.at[2] + r[2] * 0.07]);
}
const tools = {};
for (const id of L.TOOL_IDS) {
  const t = { id, spec: L.TOOL[id], obj: own(buildTool(TM, id)), holder: null, gripT: 0, lostRel: null };
  place(t.obj, restPose[id]); tools[id] = t;
}
// てのひらから、道具の柄（線）までの遠さと、その所（柄に沿った位置）
function handleNear(tool, p) {
  const a = pointOf(tool.obj, [tool.spec.handle[0], 0, 0]); const b = pointOf(tool.obj, [tool.spec.handle[1], 0, 0]);
  const ab = sub(b, a); const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab)));
  return { d: dist(p, add(a, scale(ab, k))), t: tool.spec.handle[0] + (tool.spec.handle[1] - tool.spec.handle[0]) * k };
}
const usable = (tool) => !!tool.holder && !!state[tool.holder].frame && !state[tool.holder].grab.lost;

// ---- ピン ----
// travel：穴から向こうへ出た長さ（m）
const pins = {};
for (const p of PINS) { pins[p] = { p, obj: own(buildPin(M), L.U), travel: 0, shown: 0, holder: null, base: 0, rel: new THREE.Matrix4(), lostRel: null }; place(pins[p].obj, at(L.HOLE[p])); }
const tipOf = (p) => [L.PIN_TIP[p][0], L.PIN_TIP[p][1], L.PIN_TIP[p][2] - pins[p].shown];
const headOf = (p) => [L.PIN_HEAD[p][0], L.PIN_HEAD[p][1], L.PIN_HEAD[p][2] - pins[p].shown];
const pinCentre = (p) => pointOf(pins[p].obj, [0, 0, 0]);
const lying = (x, z, y, out) => basisAt([0, 0, 1], [0, 1, 0], [-1, 0, 0], [x, y, z], out);       // ピンを、地面に寝かせた置き方（軸は x）
const standing = (p, out) => basisAt([1, 0, 0], [0, 0, -1], [0, 1, 0], [L.SHEET.at[0] + (p === 'link' ? -0.09 : 0.09), 0.012 + (L.PIN_LEN - (L.PIN_TIP[p][2] - L.HOLE[p][2])), L.SHEET.at[2] - 0.04], out);   // ウエスの上に、頭を下にして立てる

// ---- 部品（ナット・ボルト・カラー）と泥 ----
const parts = {}; const nuts = {};
const homeOf = {};
for (const p of PINS) {
  const k = L.LOCK[p]; const hole = [L.HOLE[p][0], L.HOLE[p][1], k.inner[2]];
  const defs = [['outer', buildNut(M), k.outer, k.outer], ['inner', buildNut(M), k.inner, k.inner], ['bolt', buildBolt(M), hole, k.boltHead], ['collar', buildCollar(M), L.COLLAR[p], L.COLLAR[p]]];
  for (const [kind, mesh, home, grip] of defs) {
    const id = `${kind}:${p}`;
    // grip：つまむ所（置き方の原点から）
    parts[id] = { id, kind, p, obj: own(mesh, L.U), grip: sub(grip, home), holder: null, off: [0, 0, 0] };
    homeOf[id] = at(home); place(parts[id].obj, homeOf[id]);
  }
  for (const which of ['outer', 'inner']) nuts[`${which}:${p}`] = { id: `${which}:${p}`, p, which, pos: k[which], nut: createNut({ pos: k[which], axis: k.axis, need: 1e9, loosen: true }), by: null, notch: 0, zero: 0 };
}
const mud = {}; const grime = {}; const rubs = { wipe: {}, brush: {} };
for (const p of PINS) {
  mud[p] = own(buildMud(M), L.U); place(mud[p], at(L.MUD[p]));
  grime[p] = own(buildGrime(M), L.U); place(grime[p], at(L.LOCK[p].thread));
  rubs.wipe[p] = { rub: createRub(), last: 0 }; rubs.brush[p] = { rub: createRub(), last: 0 };
}
let trayCount = 0; let groundCount = 0;
// 部品の、つまむ所（付いている間・持っている間は、決めた所。置いてある間は、物の中心）
const partPos = (id) => add(pointOf(parts[id].obj, [0, 0, 0]), ['on', 'loose', 'hand'].includes(remove.part(id)) ? parts[id].grip : [0, 0, 0]);
// 部品を置く所：容器の中・ウエスの上・地面
function restOf(part, where, from) {
  const B = L.BOLT; const flat = part.kind === 'bolt' || part.kind === 'collar';
  if (where === 'tray') {
    const i = trayCount++; const a = i * 1.9; const r = part.kind === 'bolt' ? 0.02 : 0.055;
    const p = [L.TRAY.at[0] + Math.cos(a) * r, L.TRAY.at[1] - L.TRAY.depth + (flat ? 0.012 : B.nutT * L.U / 2 + 0.002), L.TRAY.at[2] + Math.sin(a) * r];
    return flat ? basisAt([0, 1, 0], [Math.cos(a), 0, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)], p) : at(p);       // ボルトは寝かせる
  }
  if (where === 'sheet') return basisAt([1, 0, 0], [0, 0, -1], [0, 1, 0], [L.SHEET.at[0] + (part.p === 'link' ? -0.09 : 0.09), 0.012 + L.U * 0.025, L.SHEET.at[2] + 0.1]);
  const y = L.restY(from[0], from[2]) + (part.kind === 'collar' ? L.U * 0.027 : part.kind === 'bolt' ? 0.012 : 0.01); groundCount += 1;
  return part.kind === 'outer' || part.kind === 'inner' ? at([from[0], y, from[2]]) : basisAt(part.kind === 'bolt' ? [0, 1, 0] : [1, 0, 0], part.kind === 'bolt' ? [1, 0, 0] : [0, 0, -1], part.kind === 'bolt' ? [0, 0, -1] : [0, 1, 0], [from[0], y, from[2]]);
}

// ---- 一言・間違い ----
let noteKey = ''; let noteSec = 0;
function say(key, kind = 'note') {
  const text = NOTE[key]; if (!text) return;
  if (key === noteKey && noteSec < 2.5) return;             // 同じ一言を、続けて出さない
  if (kind === 'note' && notePlate.visible && notePlate.userData.kind === 'mistake' && noteSec < 5) return;   // 間違いの文を、読み終わる前に消さない
  noteKey = key; noteSec = 0; notePlate.userData.show(text, kind);
}
function showMistake(name) { noteKey = name; noteSec = 0; notePlate.userData.show(mistakeText(name), 'mistake', MISTAKE_TITLE); sound.wrong(); }
// 外す作業の戻りを、画面に出す
function report(res) {
  if (!res) return res;
  if (res.mistake) showMistake(res.mistake);
  else if (res.again) say(res.again);
  else if (res.note) say(res.note);
  return res;
}

// ---- 自分の位置 ----
function headPos() { camera.getWorldPosition(v); return [v.x, v.y, v.z]; }
function headDir() { camera.getWorldDirection(v); return [v.x, v.y, v.z]; }
function headYaw() { camera.getWorldDirection(v); return Math.atan2(-v.x, -v.z); }
// 頭が (x, z) に来て、体が yaw を向くように、体ごと動かす
function putHead(x, z, yaw) {
  rig.updateMatrixWorld(true);
  if (yaw !== undefined) { rig.rotation.y += yaw - headYaw(); rig.updateMatrixWorld(true); }
  const h = headPos();
  rig.position.x += x - h[0]; rig.position.z += z - h[2];
  rig.updateMatrixWorld(true);
}
let hereId = null;
function whereAmI() { const h = headPos(); hereId = L.spot(h[0], h[2], hereId); return hereId; }

// ---- 1コマ ----
let xrSec = 0; let everHands = false; let needPlace = false; let last = performance.now(); let seconds = 0; let lookSec = 0; let wasDone = false; let clock = 0;
const strikes = { link: createStrike(), arm: createStrike(), rod: createStrike() };
let rodOn = null;            // 突き棒を当てているピン：{ p, butt, dir, grip, on（'core' 芯 / 'edge' ふち）, off（見えている先の、芯からのずれ m）}
const seat = createSeat(); let seatP = null; let rodLast = null;
const looseAt = { link: -100, arm: -100 }; let rawDt = 0;

function grabTargets(s) {
  const p = s.frame.pos; let best = null;
  const offer = (d, what) => { if (d <= NEAR && (!best || d < best.d)) best = { d, ...what }; };
  for (const t of Object.values(tools)) if (!t.holder && !t.obj.userData.anim) { const n = handleNear(t, p); offer(n.d, { tool: t, t: n.t }); }
  for (const q of PINS) {
    const st = remove.part(`pin:${q}`); const pin = pins[q];
    if (pin.holder) continue;
    if (st === 'on' && remove.pin[q].hits >= L.DRIVE_HITS) { const h = headOf(q); offer(Math.max(0, dist(p, [h[0], h[1], h[2] + 0.04]) - 0.03), { pin: q }); }
    else if (st === 'ground' && !pin.obj.userData.anim) offer(Math.max(0, dist(p, pinCentre(q)) - 0.1), { pin: q });
  }
  return best;
}
function dropTool(t) { t.holder = null; t.lostRel = null; glide(t.obj, restPose[t.id], HOME_SEC); }
function releasePin(s) {
  const pin = pins[s.pin]; const q = s.pin; s.pin = null; pin.holder = null; pin.lostRel = null;
  if (remove.part(`pin:${q}`) !== 'hand') return;             // 抜き切る前に放した：そこで止まる
  const c = pinCentre(q); const w = L.where(c);
  report(remove.put(`pin:${q}`, w));
  if (remove.part(`pin:${q}`) === 'sheet') glide(pin.obj, standing(q, m4b), FALL_SEC, sound.thud);
  else glide(pin.obj, lying(c[0], c[2], L.restY(c[0], c[2]) + L.PIN_HEAD_R, m4b), FALL_SEC, sound.thud);
}

function stepHands(dt) {
  for (const side of SIDES) {
    const s = state[side];
    s.joints = readHand(side);
    s.frame = gripFrame(s.joints, side);
    s.glove.update(s.joints);
    if (s.joints) everHands = true;
  }
  // 握って持つ：道具と、ピン
  for (const t of Object.values(tools)) t.obj.userData.glow(false);
  for (const side of SIDES) {
    const s = state[side];
    const mine = s.tool || s.pin;
    let target = null; let d = 1;
    if (mine) d = 0;
    else if (s.frame && !s.part) { target = grabTargets(s); if (target) { d = 0; if (target.tool) target.tool.obj.userData.glow(true); } }
    const r = s.grab.step({ tracked: !!s.joints, curl: curlOf(s.joints), dist: d, sticky: !!s.pin && remove.part(`pin:${s.pin}`) === 'hand' }, dt);
    if (r.event === 'grab' && target) {
      sound.grab();
      if (target.tool) { const t = target.tool; t.holder = side; t.lostRel = null; t.gripT = t.spec.kind === 'rod' ? Math.max(-(t.spec.len / 2 - ROD_GRIP_END), Math.min(t.spec.len / 2 - ROD_GRIP_END, target.t)) : 0; s.tool = t.id; }
      else {
        const pin = pins[target.pin]; pin.holder = side; s.pin = target.pin; pin.lostRel = null;
        if (remove.part(`pin:${target.pin}`) === 'ground') { remove.take(`pin:${target.pin}`); pin.rel.makeRotationY(Math.PI / 2); }      // 拾う：握った棒の向きに、ピンの軸を合わせる
        else pin.base = pin.travel + s.frame.pos[2];          // 抜き取る：ここから、手前（−z）へ引いた分だけ出る
      }
    } else if (r.event === 'grab') s.grab.drop();
    else if (r.event === 'release') {
      sound.release();
      if (s.tool) { dropTool(tools[s.tool]); s.tool = null; } else if (s.pin) releasePin(s);
    } else if (r.event === 'lost') {
      lost[side] += 1; camera.updateMatrixWorld(true);
      const obj = s.tool ? tools[s.tool] : s.pin ? pins[s.pin] : null;
      if (obj) obj.lostRel = new THREE.Matrix4().copy(camera.matrixWorld).invert().multiply(obj.obj.userData.pose);   // 頭から見た位置のまま、持ち続ける
    } else if (r.event === 'found') {
      const obj = s.tool ? tools[s.tool] : s.pin ? pins[s.pin] : null; if (obj) obj.lostRel = null;
      if (s.pin && s.frame && remove.part(`pin:${s.pin}`) === 'on') pins[s.pin].base = pins[s.pin].travel + s.frame.pos[2];      // 抜き取りの途中：戻った所から、引き直す
      if (s.grab.stuck) say('stuck');
    }
  }
}

function stepTools(dt) {
  camera.updateMatrixWorld(true);
  for (const t of Object.values(tools)) {
    if (!t.holder) { runAnim(t.obj, dt); continue; }
    const s = state[t.holder];
    if (t.lostRel || !s.frame) { if (t.lostRel) place(t.obj, m4.copy(camera.matrixWorld).multiply(t.lostRel)); continue; }
    heldPose(s.frame, m4); if (t.gripT) m4.multiply(m4b.makeTranslation(-t.gripT, 0, 0));
    place(t.obj, m4);
  }
}

// 掛かっているナットの光り方：'hold'＝押さえ（外側が付いている間の、内側）、'turn'＝回すほう、false＝掛かっていない
const glowOf = (n) => (!n.by ? false : n.which === 'inner' && remove.part(`outer:${n.p}`) === 'on' ? 'hold' : 'turn');
// スパナとナット
function stepNuts() {
  const spanners = [tools.spannerA, tools.spannerB].filter(usable);
  const input = (t) => { const f = state[t.holder].frame; return { holding: true, head: add(f.pos, scale(f.axis, SPANNER.reach)), bar: f.axis, grip: f.pos }; };
  const stepped = new Set(); const live = [];
  for (const n of Object.values(nuts)) {
    if (!n.by) continue;
    const t = tools[n.by];
    if (usable(t) && remove.part(n.id) === 'on') { const r = n.nut.step(input(t)); stepped.add(n); if (r.engaged) live.push([n, r, t]); else n.by = null; } else n.by = null;
  }
  for (const t of spanners) {
    if (Object.values(nuts).some((n) => n.by === t.id)) continue;
    const i = input(t); let best = null; let bd = NUT_REACH;
    for (const n of Object.values(nuts)) { if (n.by || stepped.has(n) || remove.part(n.id) !== 'on') continue; const d = dist(i.head, n.pos); if (d < bd) { best = n; bd = d; } }
    if (!best) continue;
    const r = best.nut.step(i); stepped.add(best);
    if (r.engaged) { best.by = t.id; best.notch = 0; best.zero = 0; live.push([best, r, t]); sound.on(); }
  }
  for (const n of Object.values(nuts)) if (!stepped.has(n)) n.nut.step({ holding: false });
  for (const [n, r, t] of live) {
    // 掛かっている間、スパナはナットを中心に、手のあるほうへ向く
    const g = add(n.pos, scale(r.dir, SPANNER.reach));
    place(t.obj, basisAt(scale(r.dir, -1), [r.dir[2], 0, -r.dir[0]], [0, -1, 0], g, m4));
    const held = n.which === 'outer' && !!nuts[`inner:${n.p}`].by;
    const outerBusy = n.which === 'inner' && !!nuts[`outer:${n.p}`].by;
    const res = report(remove.turn(n.p, n.which, { delta: r.delta, swing: r.swing - n.zero, held, outerBusy }));
    if (res.hold) n.zero = r.swing;                           // 押さえている間にずれたぶんは、あとで（外側のスパナが外れたとき）「回した」に数えない
    if (res.ok) {
      const notch = Math.floor(res.turned / 30);
      if (notch > n.notch) { n.notch = notch; sound.tick(); }
      if (res.done) { sound.loose(); n.by = null; n.nut.step({ holding: false }); }
    }
  }
  // ナットの見た目：回した分だけ回り、ゆるむと少し下がる
  for (const n of Object.values(nuts)) {
    parts[n.id].obj.userData.glow(glowOf(n));
    const st = remove.part(n.id); if (st !== 'on' && st !== 'loose') continue;
    const deg = remove.turned(n.id);
    place(parts[n.id].obj, m4.makeRotationY(-deg * Math.PI / 180).setPosition(n.pos[0], n.pos[1] - deg / 360 * 0.006, n.pos[2]));
  }
}

// つまんで持つ：ナット・ボルト・カラー
function stepParts(dt) {
  for (const side of SIDES) {
    const s = state[side]; const pp = pinchPoint(s.joints);
    let near = [];
    if (pp && !s.tool && !s.pin && !s.part) {
      for (const part of Object.values(parts)) {
        const st = remove.part(part.id);
        if (part.holder || part.obj.userData.anim || st === 'tray' || (st === 'sheet' && part.kind !== 'collar')) continue;
        const c = partPos(part.id);
        const d = part.kind === 'collar' && (st === 'on') ? Math.max(0, dist(pp, c) - L.COLLAR_R) : dist(pp, c);
        if (d <= PICK) near.push([d, part]);
      }
      near.sort((a, b) => a[0] - b[0]);
    }
    s.nearPart = near.length > 0;
    const r = s.hold.step({ tracked: !!s.joints, gap: pinchGap(s.joints), dist: s.part || near.length ? 0 : 1 }, dt);
    if (r.event === 'pick') {
      let got = null; let first = null;
      for (const [, part] of near) { const res = remove.take(part.id); first = first || res; if (res.ok) { got = part; break; } }
      if (got) { got.holder = side; s.part = got.id; got.off = sub(pointOf(got.obj, [0, 0, 0]), pp); sound.pick(); } else { s.hold.drop(); report(first); }
    } else if (r.event === 'drop' && s.part) {
      const part = parts[s.part]; const from = pointOf(part.obj, [0, 0, 0]); const w = L.where(from);
      s.part = null; part.holder = null;
      report(remove.put(part.id, w));
      const now = remove.part(part.id);
      glide(part.obj, restOf(part, now, from), FALL_SEC, now === 'tray' ? sound.clink : sound.thud);
    } else if (r.event === 'lost') lost[side] += s.grab.lost ? 0 : 1;
    else if (r.event === 'found' && s.hold.stuck) say('stuck');
    if (s.part && pp && !s.hold.lost) {
      const part = parts[s.part];                             // つまんだ所に付いて来る（向きは、そのまま）
      place(part.obj, m4.copy(part.obj.userData.pose).setPosition(pp[0] + part.off[0], pp[1] + part.off[1], pp[2] + part.off[2]));
    }
  }
  for (const part of Object.values(parts)) if (!part.holder) runAnim(part.obj, dt);
}

// ピン：叩く・抜き取る・持つ
function stepPins(dt) {
  camera.updateMatrixWorld(true);
  // 突き棒を、どのピンに当てているか。先がピンの端の近くにあり、軸にほぼそろっていれば「当てている」。
  // 芯かふちかは、ずれをならして決める（seat）。芯なら、先を芯に吸い付けて見せる（スパナがナットに掛かるのと同じ）
  const rod = tools.tsukibo; let found = null;
  if (usable(rod)) {
    const ends = [pointOf(rod.obj, [rod.spec.len / 2, 0, 0]), pointOf(rod.obj, [-rod.spec.len / 2, 0, 0])];
    const hand = pointOf(rod.obj, [rod.gripT, 0, 0]);
    for (const p of PINS) {
      if (remove.part(`pin:${p}`) !== 'on') continue;
      const tip = tipOf(p);
      for (const [e, o] of [[ends[0], ends[1]], [ends[1], ends[0]]]) {
        const dir = norm(sub(e, o));
        if (dist(e, tip) <= ROD_NEAR && -dir[2] >= ROD_COS) found = { p, end: e, butt: o, dir, off: Math.hypot(e[0] - tip[0], e[1] - tip[1]), grip: dist(e, hand) };      // grip：先（ピンに当てた端）から、握っている所まで
      }
    }
  }
  if (found && found.p !== seatP) { seat.reset(); seatP = found.p; }
  const on = seat.step({ aim: found ? found.off / L.PIN_R : null }, dt).on;
  if (found) {
    if (on === 'core') {                                      // 芯：先を、ピンの端の真ん中へ寄せて見せる
      const tip = tipOf(found.p); const shift = [tip[0] - found.end[0], tip[1] - found.end[1], 0];
      const m = m4.copy(rod.obj.userData.pose); m.elements[12] += shift[0]; m.elements[13] += shift[1]; place(rod.obj, m);
      found.butt = add(found.butt, shift); found.off = 0;
    }
    rodLast = found;
  }
  if (!on || !rodLast || remove.part(`pin:${rodLast.p}`) !== 'on') { rodLast = null; rodOn = null; if (!on) seatP = null; }
  else rodOn = { ...rodLast, on };                            // 当てている手を一瞬見失っても、少しの間は、当てたまま
  const hammer = tools.sethammer;
  const head = usable(hammer) ? pointOf(hammer.obj, hammer.spec.work) : null;
  const onHit = (p, how) => {
    if (clock - looseAt[p] < LOOSE_GRACE) { sound.clang('dull'); say('loose', 'ok'); return; }      // 抜けかけた直後の、続けての1発
    const res = report(remove.hit(p, how));
    if (res.ok) {
      pins[p].travel += L.HIT_STEP; sound.clang(how.via); sound.slide(); if (res.loose) looseAt[p] = clock;
      if (res.collarFell) { const c = parts[`collar:${p}`]; const from = pointOf(c.obj, [0, 0, 0]); glide(c.obj, restOf(c, 'ground', [from[0], 0, from[2] + 0.06]), FALL_SEC, sound.thud); say('collarFell'); }
      if (res.loose) say('loose', 'ok');
    } else if (res.dropped) {
      sound.clang(how.via); const pin = pins[p]; const h = headOf(p);
      pin.travel = 0; pin.shown = 0; glide(pin.obj, lying(h[0], h[2] - 0.28, L.restY(h[0], h[2] - 0.28) + L.PIN_HEAD_R, m4b), 0.4, sound.thud);
    } else sound.clang(res.mistake || res.again ? how.via : 'dull');
  };
  if (!hammer.holder) { strikes.link.clear(); strikes.arm.clear(); strikes.rod.clear(); }
  else {
    for (const p of PINS) {
      if (remove.part(`pin:${p}`) !== 'on' || (rodOn && rodOn.p === p)) { strikes[p].reset(); continue; }
      if (strikes[p].step({ head, target: tipOf(p), dir: [0, 0, -1] }, rawDt).hit) onHit(p, { via: 'direct' });
    }
    if (rodOn) { if (strikes.rod.step({ head, target: rodOn.butt, dir: rodOn.dir }, rawDt).hit) onHit(rodOn.p, { via: 'rod', grip: rodOn.grip, aim: rodOn.on === 'core' ? 0 : 1 }); }
    else strikes.rod.reset();
  }
  for (const p of PINS) {
    const pin = pins[p]; const st = remove.part(`pin:${p}`);
    if (st === 'on') {
      if (pin.holder) {                                       // 抜き取っている：手を手前（−z）へ引いた分だけ出る
        const f = state[pin.holder].frame;
        if (f && !state[pin.holder].grab.lost) pin.travel = Math.max(pin.travel, Math.min(L.PULL_OUT, pin.base - f.pos[2]));
        if (pin.travel >= L.PULL_OUT - 1e-6 && f) {
          remove.pull(p); pin.shown = pin.travel; place(pin.obj, at(sub(L.HOLE[p], [0, 0, pin.travel]), m4));
          pin.rel.copy(heldPose(f, m4b)).invert().multiply(pin.obj.userData.pose);
          P.set(0, 0, L.PIN_HEAD[p][2] - L.HOLE[p][2]).applyMatrix4(pin.rel);      // 手から見た、頭の位置。これを0にして、頭を握った手の中へ寄せる（斜めに引いたぶん、離れたままにしない）
          pin.rel.elements[12] -= P.x; pin.rel.elements[13] -= P.y; pin.rel.elements[14] -= P.z;
          sound.slide(); continue;
        }
      }
      pin.shown += (pin.travel - pin.shown) * Math.min(1, dt * 18);
      if (!pin.obj.userData.anim) place(pin.obj, at(sub(L.HOLE[p], [0, 0, pin.shown]), m4));
    } else if (st === 'hand' && pin.holder) {
      const s = state[pin.holder];
      if (pin.lostRel) place(pin.obj, m4.copy(camera.matrixWorld).multiply(pin.lostRel));
      else if (s.frame) place(pin.obj, heldPose(s.frame, m4).multiply(pin.rel));
    }
    if (!pin.holder) runAnim(pin.obj, dt);
  }
}

// こする：ウエスと、ワイヤブラシ
function stepRub() {
  const jobs = [[tools.waste, 'wipe', L.MUD, WIPE_NEAR, mud, remove.mud, sound.rub], [tools.brush, 'brush', Object.fromEntries(PINS.map((p) => [p, L.LOCK[p].thread])), BRUSH_NEAR, grime, remove.grime, sound.scrape]];
  for (const [tool, kind, targets, range, meshes, left, noise] of jobs) {
    const point = usable(tool) ? pointOf(tool.obj, tool.spec.work) : null;
    for (const p of PINS) {
      const r = rubs[kind][p]; const on = !!point && left[p] > 0 && dist(point, targets[p]) <= range;
      const out = r.rub.step({ point, on });
      const now = kind === 'wipe' ? out.dist / WIPE_LEN : out.strokes / BRUSH_STROKES;
      if (now > r.last) {
        const res = report(kind === 'wipe' ? remove.wipe(p, now - r.last) : remove.brush(p, now - r.last));
        if (Math.floor(now * 8) > Math.floor(r.last * 8)) noise();
        r.last = now;
        if (res.done) sound.ok();
      }
      meshes[p].userData.set(left[p]);
    }
  }
}

// よく見る：ナットとボスのすきま。立て札が別のこと（落とした部品を拾う、など）を言っていても、
// 掃除が済んでいて、まだ見ていないロックボルトに顔を近づければ、見たことにする
let looking = false; const lookSecs = { link: 0, arm: 0 };
function stepLook(next, dt) {
  looking = false; lookSec = 0;
  const cleaning = remove.phase === 'wipe' || remove.phase === 'brush';
  const h = headPos(); const hd = headDir();
  for (const p of PINS) {
    if (cleaning || remove.looked[p] || remove.part(`outer:${p}`) !== 'on') { lookSecs[p] = 0; continue; }
    const d = sub(L.LOCK[p].inner, h); const far = Math.hypot(...d);
    const facing = dot(norm(d), hd) >= LOOK_COS; const seen = facing && far <= LOOK_NEAR;
    lookSecs[p] = seen ? lookSecs[p] + dt : 0;
    const mine = next.sub === 'look' && next.p === p;
    if (mine) { looking = seen; lookSec = lookSecs[p]; if (facing && !seen && far <= LOOK_NEAR + 0.5) say('closer'); }
    if (lookSecs[p] >= LOOK_SEC) { remove.look(p); lookSecs[p] = 0; if (mine) { looking = false; lookSec = 0; } say('looked', 'ok'); sound.ok(); }
  }
}

// 指して、つまんで移動（何も持っていない手で）
function stepMove(dt) {
  const head = headPos(); const yaw = headYaw(); const here = whereAmI();
  let aimFrom = null; let aimTo = null; let aimId = null;
  // 指す先は、立っている札だけ（目の高さ）。床の印は指す先にしない：手前からピンまわりへ手を伸ばす向きが、
  // バケットの向こうの床の印の向きと重なり、ナットをつまみそこねると移動してしまうため
  const targets = L.MARKERS.filter((m) => m.id !== here).map((m) => ({ id: m.id, at: m.sign }));
  for (const side of SIDES) {
    const s = state[side];
    const free = !!s.joints && !s.tool && !s.pin && !s.part && !s.nearPart;
    const from = free ? aimPoint(s.joints) : null;
    const id = from ? pickByRay({ shoulder: shoulderOf(head, yaw, side), hand: from }, targets) : null;
    const down = s.pinch.step(free ? pinchGap(s.joints) : null).down;
    const go = s.jump.step({ picked: id, pinchDown: down }, dt);
    if (id && !aimFrom) { aimFrom = from; aimTo = L.MARKERS.find((m) => m.id === id).sign; aimId = id; }
    if (go) { const m = L.MARKERS.find((k) => k.id === go); putHead(m.x, m.z, m.yaw); sound.jump(); }
  }
  aimLine.userData.set(aimFrom, aimTo);
  for (const [id, g] of markers) g.userData.setAimed(id === aimId);
  // 作業する所では、目の高さを下げる（中腰）
  const want = renderer.xr.isPresenting && whereAmI() ? -L.CROUCH : 0;
  rig.position.y += (want - rig.position.y) * Math.min(1, dt * 5);
}

// 輪の印：今さわる所
function targetPos(id) {
  const [kind, p] = id.split(':');
  if (kind === 'mud') return [L.MUD[p], 0.07];
  if (kind === 'grime') return [L.LOCK[p].thread, 0.035];
  if (kind === 'tip') return [tipOf(p), 0.045];
  if (kind === 'head') return [headOf(p), 0.06];
  if (kind === 'tray') return [L.TRAY.at, L.TRAY.r + 0.03];
  if (kind === 'sheet') return [[L.SHEET.at[0], 0.02, L.SHEET.at[2]], 0.2];
  if (kind === 'pin') return [pinCentre(p), 0.16];
  if (parts[id]) return [partPos(id), kind === 'collar' ? L.COLLAR_R + 0.015 : 0.03];
  return null;
}

function tick() {
  const now = performance.now(); const raw = (now - last) / 1000; const dt = Math.min(0.1, raw); last = now; clock += dt; noteSec += dt;
  rawDt = raw; if (raw > 0.5) for (const k of Object.values(strikes)) k.reset();      // 叩く速さは、切り詰める前の時間で測る。長く止まったあとの1コマは、位置の飛びを速さに数えない
  const inXr = renderer.xr.isPresenting;
  rig.updateMatrixWorld(true);
  if (inXr) {
    xrSec += dt;
    if (needPlace && xrSec > 0.25) { putHead(NEAR_MARK.x, NEAR_MARK.z, NEAR_MARK.yaw); needPlace = false; }
    const f = fps.add(raw);
    if (f !== null) { slowRuns = f < SLOW_FPS ? slowRuns + 1 : 0; if (slowRuns >= 2 && !shadowsOff) { shadowsOff = true; renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); } }
    if (!remove.done) seconds += dt;
  }
  stepHands(dt); stepTools(dt); stepNuts(); stepParts(dt); stepPins(dt); stepRub();
  const next = remove.next();
  stepLook(next, dt); stepMove(dt);
  if (remove.done && !wasDone) { wasDone = true; sound.done(); }
  next.targets.slice(0, 2).forEach((id, i) => { const t = targetPos(id); if (t) { rings[i].userData.color(looking ? 0x3ddc6a : rodOn && id === `tip:${rodOn.p}` ? (rodOn.on === 'core' ? 0x3ddc6a : 0xff5a3c) : 0xffe14a); rings[i].userData.put(t[0], looking ? t[1] * (1.6 - 0.6 * lookSec / LOOK_SEC) : t[1], camera, clock + i); } });
  for (let i = next.targets.length; i < rings.length; i++) rings[i].visible = false;
  notePlate.userData.tick(dt);
  board.set(boardText({
    next, at: whereAmI() || 'near', hitsLeft: next.p ? L.DRIVE_HITS - remove.pin[next.p].hits : 0, handsOk: !(inXr && !everHands && xrSec > NO_HANDS_SEC),
    mistakes: remove.mistakes, lost, fps, shadowsOff, seconds: remove.done ? seconds : Math.floor(seconds / 10) * 10,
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
    sound.unlock();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    camera.position.set(0, 1.6, 0); camera.rotation.set(0, 0, 0); rig.position.set(NEAR_MARK.x, 0, NEAR_MARK.z); rig.rotation.set(0, 0, 0);
    xrSec = 0; everHands = false; needPlace = true;
    session.addEventListener('end', () => { startBox.hidden = false; overview(); resize(); });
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
  const posOf = (o) => pointOf(o, [0, 0, 0]);
  window.__vr = {
    remove, tools, parts, pins, nuts, state, fake, rig, camera, renderer, scene, headPos, headYaw, shoulderOf, pointOf, whereAmI, putHead, L, tipOf, headOf, partPos,
    info: () => ({
      phase: remove.phase, next: remove.next(), at: whereAmI(), head: headPos(), mistakes: [...remove.mistakes], done: remove.done,
      left: !!state.left.joints, right: !!state.right.joints, lost: { ...lost },
      holding: Object.fromEntries(SIDES.map((s) => [s, state[s].tool || (state[s].pin && `pin:${state[s].pin}`) || state[s].part || null])),
      grip: Object.fromEntries(SIDES.map((s) => [s, state[s].frame])), pinchAt: Object.fromEntries(SIDES.map((s) => [s, pinchPoint(state[s].joints)])), aimAt: Object.fromEntries(SIDES.map((s) => [s, aimPoint(state[s].joints)])),
      curl: Object.fromEntries(SIDES.map((s) => [s, curlOf(state[s].joints)])),
      tool: Object.fromEntries(Object.values(tools).map((t) => [t.id, { holder: t.holder, pos: posOf(t.obj), work: t.spec.work ? pointOf(t.obj, t.spec.work) : null }])),
      part: Object.fromEntries(Object.keys(parts).map((id) => [id, { state: remove.part(id), pos: posOf(parts[id].obj) }])),
      pin: Object.fromEntries(PINS.map((p) => [p, { state: remove.part(`pin:${p}`), hits: remove.pin[p].hits, travel: pins[p].travel, pos: posOf(pins[p].obj), head: pointOf(pins[p].obj, [0, 0, L.PIN_HEAD[p][2] - L.HOLE[p][2]]) }])),
      engaged: Object.fromEntries(Object.values(nuts).map((n) => [n.id, n.by])), turned: Object.fromEntries(Object.values(nuts).map((n) => [n.id, remove.turned(n.id)])),
      looking, glow: Object.fromEntries(Object.values(nuts).map((n) => [n.id, glowOf(n)])),
      mud: { ...remove.mud }, grime: { ...remove.grime }, looked: { ...remove.looked }, rodOn: rodOn ? { p: rodOn.p, on: rodOn.on, aim: rodOn.off / L.PIN_R, off: rodOn.off, grip: rodOn.grip } : null,
      note: notePlate.visible ? { text: notePlate.userData.text, kind: notePlate.userData.kind } : null, aim: aimLine.visible, rigY: rig.position.y, shadowsOff,
    }),
  };
}
