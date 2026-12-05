// 部品をつなぐ所。進行（flow）と交換の手順（swapjob）の結果を、画面の動きに直す。

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { createFlow, UNSAFE, UNSAFE_LIMIT } from './flow.js';
import { HOE, BLOCKS, inSwing, nearest } from './world.js';
import { createWalker } from './walk.js';
import { TOOLS, GEAR, GEAR_FEET, GEAR_HANDS, PAIL, createInventory, judge, judgeGear, toolName } from './tools.js';
import { score, formatTime, MISTAKE_SECONDS, EXTRA_SECONDS } from './score.js';
import { createScene, webglAvailable } from './scene.js';
import { buildSite } from './site.js';
import { makePerson } from './actors.js';
import { loadModels, personFromModel, toolIcons } from './assets.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { createSound } from './sound.js';
import { createSwapJob, fallbackHoe } from './swapjob.js';
import { debugAllowed } from './debugflag.js';

const canvas = document.getElementById('stage');
const uiRoot = document.getElementById('ui');

// 朝の円陣（ツールボックスミーティング）の立ち位置。自分は南側で、職長と向かい合う
const START = { x: -10.5, z: -4.7, yaw: 0 };
const CIRCLE = {
  foreman: { x: -10.5, z: -7.7, facing: Math.PI },
  partner: { x: -9.0, z: -5.6, facing: -Math.PI / 2 },
  ope: { x: -12.0, z: -6.2, facing: Math.PI / 2 },
};
// 円陣のあと：相番者は作業半径の外で待つ。オペは重機の運転席へ
const PARTNER_PATH = [{ x: -7.5, z: -3.6 }, { x: 4.0, z: 8.2 }, { x: 13.6, z: 5.0 }];
const OPE_PATH = [{ x: -8.0, z: -4.6 }, { x: 3.2, z: -3.2 }, { x: HOE.x - 0.2, z: HOE.z - 1.75 }];
const VAN_LENGTH = 4.7;                          // バンの全長（m）
const VAN_DOOR_OPEN = -1.5;                      // バックドアを上へ開ききったときの rotation.x
const BOSS_RUN = 7;                              // 元請けが走ってくる距離（m）

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lambert = (color) => new THREE.MeshLambertMaterial({ color });

// 模型が無い道具は、その場で作る（道具置き場と、選ぶ画面の絵に使う）
function extraTools() {
  const out = new Map();
  const steel = lambert(0xb9bec3); const dark = lambert(0x2f3236); const wood = lambert(0xc9a46a); const red = lambert(0xc23a2a);
  const add = (g, geo, mat, x, y, z, rz = 0, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; };
  { // 石頭ハンマー
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.016, 0.018, 0.3, 8), wood, 0, 0.15, 0);
    add(g, new THREE.BoxGeometry(0.11, 0.05, 0.05), dark, 0, 0.3, 0);
    out.set('sethammer', g);
  }
  { // グリスガン
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.028, 0.028, 0.26, 12), lambert(0x4d6fae), 0, 0.13, 0);
    add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6), steel, 0.05, 0.3, 0, -0.5);
    add(g, new THREE.BoxGeometry(0.02, 0.2, 0.02), dark, -0.05, 0.2, 0, 0.25);
    out.set('grease', g);
  }
  { // ブレーキクリーナー
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.033, 0.033, 0.2, 14), red, 0, 0.1, 0);
    add(g, new THREE.CylinderGeometry(0.014, 0.03, 0.025, 10), steel, 0, 0.212, 0);
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.025, 8), lambert(0xf2f2ee), 0, 0.236, 0);
    out.set('cleaner', g);
  }
  const wrench = (len, jaw, mat) => {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(0.03, len, 0.01), mat, 0, len / 2 + 0.03, 0);
    for (const y of [0.03, len + 0.03]) { add(g, new THREE.BoxGeometry(jaw, 0.016, 0.012), mat, 0, y + (y < 0.1 ? -0.02 : 0.02), 0); for (const x of [-1, 1]) add(g, new THREE.BoxGeometry(0.014, 0.05, 0.012), mat, x * (jaw / 2 - 0.007), y + (y < 0.1 ? -0.04 : 0.04), 0); }
    return g;
  };
  { // スパナ（36・41）：2丁
    const g = new THREE.Group();
    const a = wrench(0.34, 0.075, steel); const b = wrench(0.38, 0.085, steel); b.position.x = 0.09; b.rotation.z = -0.12;
    g.add(a, b);
    out.set('spanner', g);
  }
  { // モンキーレンチ
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(0.028, 0.2, 0.012), dark, 0, 0.1, 0);
    add(g, new THREE.BoxGeometry(0.05, 0.05, 0.014), steel, 0.004, 0.22, 0);
    add(g, new THREE.BoxGeometry(0.016, 0.045, 0.014), steel, -0.022, 0.262, 0); add(g, new THREE.BoxGeometry(0.016, 0.035, 0.014), steel, 0.022, 0.255, 0);
    out.set('monkey', g);
  }
  { // ワイヤブラシ（木の柄に、鋼の毛）
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(0.03, 0.26, 0.016), wood, 0, 0.13, 0);
    add(g, new THREE.BoxGeometry(0.016, 0.1, 0.018), steel, 0.022, 0.2, 0);
    for (const y of [0.16, 0.185, 0.21, 0.235]) add(g, new THREE.BoxGeometry(0.02, 0.012, 0.02), dark, 0.036, y, 0);
    out.set('brush', g);
  }
  { // シノ
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.009, 0.003, 0.2, 8), steel, 0, 0.1, 0);
    add(g, new THREE.CylinderGeometry(0.011, 0.009, 0.1, 8), steel, 0, 0.25, 0);
    add(g, new THREE.BoxGeometry(0.03, 0.024, 0.018), steel, 0, 0.31, 0);
    out.set('shino', g);
  }
  { // ウエス
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(0.2, 0.02, 0.15), lambert(0xb6602c), 0, 0.01, 0);
    add(g, new THREE.BoxGeometry(0.16, 0.02, 0.12), lambert(0xc57a44), 0.02, 0.03, 0.01, 0, 0.1);
    out.set('waste', g);
  }
  { // バケツ（道具を入れて運ぶ）。PailFill：中に入れた道具の柄（道具を入れている間だけ見せる）
    const g = new THREE.Group();
    const tin = new THREE.MeshLambertMaterial({ color: 0x7f97ad, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.27, 20, 1, true), tin); wall.position.y = 0.135; wall.castShadow = true; g.add(wall);
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.115, 20), tin); base.rotation.x = -Math.PI / 2; base.position.y = 0.006; g.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 24), steel); rim.rotation.x = Math.PI / 2; rim.position.y = 0.27; g.add(rim);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.005, 6, 20, Math.PI), dark); bail.position.y = 0.27; g.add(bail);
    add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.07, 8), wood, 0, 0.42, 0, Math.PI / 2);
    const fill = new THREE.Group(); fill.name = 'PailFill'; fill.visible = false;
    add(fill, new THREE.CylinderGeometry(0.014, 0.016, 0.3, 8), wood, 0.05, 0.22, 0.03, -0.3);
    add(fill, new THREE.BoxGeometry(0.03, 0.3, 0.01), steel, -0.06, 0.2, -0.02, 0.35);
    add(fill, new THREE.CylinderGeometry(0.026, 0.026, 0.24, 10), lambert(0x4d6fae), -0.02, 0.2, 0.06, 0.12);
    add(fill, new THREE.BoxGeometry(0.16, 0.03, 0.12), lambert(0xb6602c), 0.02, 0.26, -0.05, 0.2);
    g.add(fill);
    out.set('pail', g);
  }
  return out;
}

// 道具置き場に、道具を並べて見せる
function stockStore(toolMap, s) {
  const g = new THREE.Group();
  const put = (id, x, y, z, rx = 0, ry = 0) => { const m = toolMap.get(id); if (!m) return; const o = m.clone(true); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); g.add(o); };
  ['hammer', 'kakeya', 'bar', 'kensaki', 'tsukibo'].forEach((id, i) => put(id, s.x0 + 0.4 + i * 0.4, id === 'kakeya' ? 0.09 : 0.03, s.z1 - 1.15, 0.16, Math.PI));
  const sx = s.x0 + 3.0; const sz = s.z1 - 0.5;
  put('sethammer', sx + 0.2, 0.58, sz); put('grease', sx + 0.8, 0.58, sz); put('cleaner', sx + 1.4, 0.58, sz);
  put('spanner', sx + 0.3, 1.13, sz); put('monkey', sx + 1.0, 1.13, sz); put('brush', sx + 1.5, 1.13, sz);
  put('waste', sx + 0.8, 1.13, sz - 0.02);
  // バケツ（選んだ道具を入れて運ぶ）。棚の手前の床に置いてある
  const pail = toolMap.get('pail');
  if (pail) { const o = pail.clone(true); o.position.set(sx - 0.45, 0, sz - 0.25); g.add(o); g.userData.pail = o; }
  return g;
}

async function boot() {
  if (!webglAvailable()) {
    canvas.remove();
    const msg = document.createElement('div');
    msg.className = 'fatal'; msg.textContent = T.NO_WEBGL;
    uiRoot.append(msg);
    return;
  }
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed')) || (1 + Math.floor(Math.random() * 9));
  const debug = debugAllowed(location.search, location.hostname);   // 確認用の入口は、手元のパソコンで開いたときだけ
  const unsafeLimit = debug && params.has('nolimit') ? Infinity : UNSAFE_LIMIT;   // 確認用：退場にしない
  const fast = debug && params.has('fast');                // 確認用：話と重機の動きを速く進める
  const inventory = createInventory();          // 持って歩いている道具（道具置き場の物）
  const worn = [];                              // 身に着けている装備と腰道具（車の物）
  let mode = 'walk';               // 'tbm'（朝の円陣）｜'walk'｜'jobview'（手元の画面）
  let job = 'bucket';              // 選んだ版
  let J = null;                    // 交換の手順のつなぎ役（swapjob.js）
  const walker = createWalker(START);
  const hasTool = (id) => worn.includes(id) || inventory.has(id);

  const flow = createFlow({ has: hasTool, jobDone: () => !!J && J.done() });
  const scene = createScene(canvas);
  const loading = document.createElement('div');
  loading.className = 'fatal'; loading.textContent = T.LOADING;
  uiRoot.append(loading);
  const models = await loadModels();
  loading.remove();
  for (const [id, m] of extraTools()) if (!models.tools.has(id)) { models.tools.set(id, m); models.iconTools.set(id, m); }
  scene.add(buildSite(models.props));
  const person = (model = {}, box = {}) => (models.worker ? personFromModel(models.worker, model) : makePerson(box));
  const player = person({}, { vest: 0xf2c21a });
  const foreman = person({ vest: 0x2fa35c, helmet: 0xf4f4f0, wear: 0x2f3a4a }, { vest: 0x1e8e4e, wear: 0x2f3a4a, armband: 0xc0392b });
  const partner = person({ vest: 0xf28c28 }, { vest: 0xf28c28 });
  const opeMan = person({ vest: 0x3d6fb6, wear: 0x4a4f3c }, { vest: 0x3d6fb6 });
  foreman.place(CIRCLE.foreman.x, 0, CIRCLE.foreman.z, CIRCLE.foreman.facing);
  // 元請け（不安全行動が3回になると、赤い顔で走ってくる）
  const boss = person({ vest: 0x2456a6, wear: 0x2456a6, helmet: 0xffffff, skin: 0xd02a1e }, { vest: 0x2456a6, wear: 0x2456a6, helmet: 0xffffff });
  boss.root.visible = false; boss.root.scale.setScalar(1.06);
  // バックホウ（模型は3トン級の形。中型の大きさにして置く）
  const hoeRoot = models.hoe || fallbackHoe();
  hoeRoot.position.set(HOE.x, 0, HOE.z); hoeRoot.scale.setScalar(HOE.scale);
  scene.add(player.root, foreman.root, partner.root, opeMan.root, hoeRoot, boss.root);
  // バン（装備と腰道具を積んである）。バックドアは、装備を出すときに上へ開ける
  const vanBox = BLOCKS.find((b) => b.id === 'car');
  const van = models.props.has('Van') ? models.props.get('Van').clone(true) : null;
  const vanDoor = van ? van.getObjectByName('Van_BackDoor') : null;
  const vanState = { open: 0, target: 0 };
  if (van) {
    van.position.set((vanBox.x0 + vanBox.x1) / 2, 0, vanBox.z1 - VAN_LENGTH / 2);
    van.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(van);
  } else {
    const m = new THREE.Mesh(new THREE.BoxGeometry(vanBox.x1 - vanBox.x0, 1.9, vanBox.z1 - vanBox.z0), lambert(0xf2f2ee));
    m.position.set((vanBox.x0 + vanBox.x1) / 2, 0.95, (vanBox.z0 + vanBox.z1) / 2); m.castShadow = true; scene.add(m);
  }
  const storeGroup = stockStore(models.tools, BLOCKS.find((b) => b.id === 'store'));
  scene.add(storeGroup);
  const storePail = storeGroup.userData.pail || null;
  // 自分が提げて歩くバケツ（道具を入れている間だけ見せる）
  const pailOf = () => { const m = models.tools.get(PAIL.id); if (!m) return null; const o = m.clone(true); const f = o.getObjectByName('PailFill'); if (f) f.visible = true; return o; };
  const handPail = pailOf();
  if (handPail) { handPail.visible = false; player.root.add(handPail); }
  const PAIL_GRIP = 0.42;                       // バケツの底から、取っ手の握る所までの高さ
  const handAt = new THREE.Vector3();
  // バケツを、左手の握っている所から下げる（腕の動きに付いて行く）
  const hangPail = () => {
    if (!handPail || !handPail.visible) return;
    player.root.worldToLocal(player.handPoint('left', handAt));
    handPail.position.set(handAt.x, handAt.y - PAIL_GRIP, handAt.z);
  };
  const icons = toolIcons(models.iconTools);

  const input = createInput(canvas);
  const sound = createSound(window.AudioContext || window.webkitAudioContext || null);
  const ui = createUI(uiRoot, (event) => act(event), { screenPos });

  let hand = null;                 // 手元の画面で、手に持っている道具
  let elapsed = 0;                 // かかった時間（秒）。指示を受けてから報告まで
  let timing = false;
  let busy = false;                // 文を出して止めている・切り替えの途中
  let gearWarned = false;          // 装備が足りないまま作業を始めようとして、止められたか
  let lastSafe = { ...walker.pos };     // 作業半径の外にいた、最後の場所
  let lastResult = null;
  let bossAt = null;               // 元請けが走ってくる途中の位置
  let stepCount = 0;
  // 相番者とオペ。path：歩いて行く先の並び
  const mate = { person: partner, x: CIRCLE.partner.x, z: CIRCLE.partner.z, facing: CIRCLE.partner.facing, walked: 0, path: [], end: -Math.PI / 2 - 0.5 };
  const ope = { person: opeMan, x: CIRCLE.ope.x, z: CIRCLE.ope.z, facing: CIRCLE.ope.facing, walked: 0, path: [], end: 0, aboard: false };

  function screenPos(who) {
    const rect = canvas.getBoundingClientRect();
    if (mode === 'jobview' && J && ['player', 'partner', 'hoe', 'ope'].includes(who)) return J.screenOf(who === 'ope' ? 'hoe' : who, rect);
    if (who === 'player') return scene.screenOf(walker.pos.x, 2.05, walker.pos.z);
    if (who === 'foreman') return scene.screenOf(foreman.root.position.x, 2.05, foreman.root.position.z);
    if (who === 'boss') return scene.screenOf(boss.root.position.x, 2.2, boss.root.position.z);
    if (who === 'hoe' || (who === 'ope' && ope.aboard)) return scene.screenOf(HOE.x, 4.1, HOE.z);
    const n = who === 'ope' ? ope : mate;
    const p = scene.screenOf(n.x, 2.05, n.z);
    if (p.behind || p.x < rect.left || p.x > rect.right) return { x: rect.right - 120, y: rect.top + rect.height * 0.5 };
    return p;
  }

  async function mistake(name) {
    const unsafe = UNSAFE.includes(name);
    if (unsafe && flow.unsafe >= unsafeLimit) return eject();
    busy = true;
    input.reset();
    sound.play('mistake');
    await ui.stop(T.MISTAKE[name], T.penaltyLine(MISTAKE_SECONDS) + (unsafe ? '　' + T.unsafeLine(flow.unsafe, UNSAFE_LIMIT) : ''));
    busy = false;
    refresh();
  }
  // 手順の間違い：数えて、止めて理由を見せる
  const wrong = (name) => { flow.send('mistake:' + name); return mistake(name); };
  const note = (key) => ui.toast(T.NOTE[key]);
  // 不安全行動が3回：元請けが鬼の形相で飛んできて、退場を言い渡す
  async function eject() {
    if (bossAt) return;
    busy = true;
    input.reset();
    if (mode !== 'walk') exitWork();
    const px = walker.pos.x; const pz = walker.pos.z;
    // yaw の向きを見たときの、元請けの出る所（斜め前の遠く）と止まる所（斜め前の近く）
    const route = (yaw) => {
      const fx = Math.sin(yaw); const fz = -Math.cos(yaw);
      return { sx: px + fx * BOSS_RUN - fz * 2.6, sz: pz + fz * BOSS_RUN + fx * 2.6, tx: px + fx * 1.7 - fz * 0.9, tz: pz + fz * 1.7 + fx * 0.9 };
    };
    const clear = (yaw) => {
      const r = route(yaw);
      for (let i = 0; i <= 10; i++) {
        const x = r.sx + (r.tx - r.sx) * i / 10; const z = r.sz + (r.tz - r.sz) * i / 10;
        if (BLOCKS.some((b) => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3)) return false;
      }
      return true;
    };
    const yaw = [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75].map((t) => walker.yaw + t).find(clear);
    if (yaw !== undefined) { walker.set(px, pz, yaw); scene.cut(); }
    const r = route(walker.yaw);
    bossAt = { x: r.sx, z: r.sz, tx: r.tx, tz: r.tz, walked: 0, facing: 0, done: null };
    boss.root.visible = true; boss.setPose('raise');
    sound.play('mistake'); sound.play('whistle');
    await new Promise((res) => { bossAt.done = res; setTimeout(() => ui.bubble('boss', T.SPEECH.boss, fast ? 400 : 1600), fast ? 0 : 250); });
    await wait(fast ? 60 : 700);
    busy = false;
    badEnd('ejected');
  }
  // 悪い結末（労災事故・退場）：そこで終わり
  async function badEnd(kind) {
    if (flow.state === 'result') return;
    if (kind === 'finger') {             // 指をはさまれた瞬間を見せてから、終わりの画面へ
      busy = true; input.reset();
      sound.play('mistake'); sound.play('thud'); ui.flash();
      await wait(fast ? 120 : 1000);
      busy = false;
    }
    if (!flow.send('bad:' + kind).ok) return;
    input.reset();
    lastResult = { bad: kind, rank: null, mistakes: flow.mistakes };
    sound.play('mistake'); sound.play('result', 'E');
    refresh();
    ui.showBad(T.BAD[kind]);
  }

  // ---- 朝の円陣（ツールボックスミーティング）：話を聞いて、作業指示を受ける ----
  const beat = (ms) => wait(fast ? 40 : ms);
  const say = async (who, text, ms) => { ui.bubble(who, text, fast ? 200 : ms); await beat(ms + 300); };
  async function tbm() {
    busy = true;
    await beat(500);
    for (const [who, text] of T.TBM_TALK[job]) {
      const p = who === 'partner' ? partner : who === 'ope' ? opeMan : null;
      if (p) p.setPose('raise');
      await say(who, text, 1400 + text.length * 60);
      if (p) p.setPose(null);
    }
    // 作業指示を受けて、歩き始める。円陣は解散して、それぞれの持ち場へ行く
    flow.send('brief'); timing = true; sound.play('ack');
    await ui.showOrder(T.ORDERS[job]);
    busy = false; mode = 'walk'; input.setMode('walk');
    mate.path = PARTNER_PATH.map((p) => ({ ...p }));
    ope.path = OPE_PATH.map((p) => ({ ...p }));
    refresh();
  }

  // 安全長靴と手袋を着けていないと、作業を始められない（1回は間違いとして止める）
  function gearReady() {
    if (worn.includes(GEAR_FEET) && GEAR_HANDS.some((id) => worn.includes(id))) return true;
    if (gearWarned) return true;
    gearWarned = true;
    wrong('noGear');
    return false;
  }
  function enterView() {
    mode = 'jobview'; hand = hand && hasTool(hand) ? hand : null;
    input.setMode('work'); scene.cut();
    player.root.visible = false;
    refresh();
  }
  function exitWork() {
    if (mode === 'jobview' && J && J.onLeave) J.onLeave();
    mode = 'walk'; input.setMode('walk'); scene.cut();
    player.root.visible = true;
    refresh();
  }
  function teleport({ x, z, yaw = walker.yaw }) { walker.set(x, z, yaw); lastSafe = { x, z }; scene.cut(); }

  function finish() {
    const f = J.finish();
    const j = judge(job, inventory.list());
    const g = judgeGear(worn);
    const s = score({ leftover: f.leftover, seconds: elapsed, mistakes: flow.mistakes, extraTools: j.extra.length + g.wrong.length, job });
    const lines = [T.RESULT.time(formatTime(elapsed))];
    lines.push(flow.mistakes || j.extra.length ? T.RESULT.penalty(flow.mistakes, j.extra.length, flow.mistakes * MISTAKE_SECONDS + j.extra.length * EXTRA_SECONDS) : T.RESULT.noPenalty);
    if (j.extra.length) lines.push(T.RESULT.extra(j.extra.map(toolName)));
    if (g.wrong.length) lines.push(T.RESULT.gear(g.wrong.map(toolName), g.penaltySeconds));
    lines.push(...f.lines);
    lastResult = { ...s, lines, extra: j.extra, wrongGear: g.wrong };
    sound.play('result', s.rank);
    ui.showResult({ rank: s.rank, lines });
  }

  // 道具が無いときの知らせ（続けて出さない）。足りなければ true
  let lackAt = -Infinity;
  function lack(action) {
    const need = flow.lacks(action);
    if (!need) return false;
    if (performance.now() - lackAt > 1500) { lackAt = performance.now(); ui.toast(T.needTool(toolName(need))); }
    return true;
  }

  // 円陣のあと、持ち場へ歩いて行く人
  function stepNpc(n, dt) {
    if (n.path.length) {
      const to = n.path[0]; const dx = to.x - n.x; const dz = to.z - n.z; const d = Math.hypot(dx, dz);
      const st = Math.min(d, (fast ? 12 : 2.3) * dt);
      if (d > 0.03) { n.x += dx / d * st; n.z += dz / d * st; n.walked += st; n.facing = Math.atan2(dx, -dz); }
      if (d <= 0.05) {
        n.path.shift();
        if (!n.path.length) {
          n.facing = n.end;
          if (n === ope) { ope.aboard = true; opeMan.root.visible = false; sound.play('thud'); if (J) J.setBoarded(); }   // 運転席に着いた
        }
      }
    }
    n.person.place(n.x, 0, n.z, n.facing);
    n.person.walk(n.walked * 4.2, n.path.length ? 1 : 0);
  }

  // 交換の手順のつなぎ役に渡す道具
  const env = {
    scene, ui, sound, walker, flow, models, seed, fast, player, hoe: hoeRoot,
    makePerson: () => person({ vest: 0xf28c28 }, { vest: 0xf28c28 }),
    hasTool, lack: (action) => lack(action), wrong: (name) => wrong(name), note: (key) => note(key), refresh: () => refresh(),
    badEnd: (kind) => badEnd(kind), gearReady: () => gearReady(), enterView: () => enterView(), exitView: () => exitWork(),
    teleport: (spot) => teleport(spot), mode: () => mode, hand: () => hand, pailOf, carrying: () => inventory.list().length > 0,
  };

  async function act(event) {
    if (event.startsWith('start:')) {
      sound.unlock(); flow.send(event); job = flow.job;
      J = createSwapJob(env);
      scene.add(J.root);
      mode = 'tbm'; input.setMode('off');
      refresh();
      tbm();
      return;
    }
    if (event === 'retry') { location.reload(); return; }
    sound.unlock();
    if (busy) return;
    if (event === 'help') { ui.showHelp(T.helpFor(flow.state, J ? J.helpCtx() : {})); return; }
    if (event === 'sound') { sound.setMuted(!sound.muted); ui.setSound(!sound.muted); return; }
    if (event === 'order') { ui.showOrder(T.ORDERS[job]); return; }
    if (event === 'bag') { ui.showBag([...worn, ...inventory.list()].map((id) => ({ id, name: toolName(id) })), icons); return; }
    if (event.startsWith('hand:')) { const id = event.slice(5); hand = id; sound.play('click'); refresh(); return; }
    if (event.startsWith('store:toggle:')) {
      inventory.toggle(event.slice(13)); sound.play('click');
      if (hand && !hasTool(hand)) hand = null;
      ui.updateStore(inventory.list(), TOOLS);
      return;
    }
    if (event === 'store:done' || event === 'gear:done') {
      if (event === 'gear:done') { vanState.target = 0; sound.play('thud'); }       // バックドアを閉める
      refresh();
      return;
    }
    // 車：装備と腰道具を身に着ける
    if (event === 'near:car') {
      if (vanDoor && vanState.target === 0) { vanState.target = 1; sound.play('click'); busy = true; await wait(fast ? 80 : 750); busy = false; }
      ui.showStore(GEAR, worn, icons, { prefix: 'gear', title: T.GEARS.title, hint: T.GEARS.hint, done: T.GEARS.done, held: T.GEARS.worn });
      return;
    }
    if (event.startsWith('gear:toggle:')) {
      const id = event.slice(12);
      if (worn.includes(id)) worn.splice(worn.indexOf(id), 1); else worn.push(id);
      sound.play('click');
      if (hand && !hasTool(hand)) hand = null;
      ui.updateStore(worn, GEAR);
      return;
    }
    if (event === 'near:office') {
      const r = flow.send('report');
      if (r.note) { note(r.note); return; }
      const [mine, reply] = J.reportSpeech();
      ui.bubble('player', mine);
      busy = true; await wait(fast ? 100 : 900); ui.bubble('foreman', reply); await wait(fast ? 100 : 1100); busy = false;
      refresh(); finish();
      return;
    }
    if (event === 'near:store') {
      const r = flow.send('store');
      if (!r.ok) { note(r.note); return; }
      ui.showStore(TOOLS, inventory.list(), icons, { pail: icons.get(PAIL.id) });
      return;
    }
    if (event.startsWith('j:')) { if (J) await J.act(event); return; }
    if (event === 'leave') { exitWork(); return; }
  }

  // 右上のボタンと、帯・持ち物・道具の並びを、今の場面に合わせる
  function refresh() {
    const s = flow.state;
    const live = s !== 'intro' && s !== 'result';
    ui.setStep(J && s === 'j_work' ? J.label() : T.STEP_LABEL[s]);
    ui.setTools(live, live && s !== 's1_brief');
    ui.setChip(J && s === 'j_work' ? J.chip() : '');
    const buttons = [];
    if (live && mode === 'walk' && J) {
      const near = nearest(walker.pos);
      buttons.push(...J.walkButtons());
      if (near && near.id === 'office') buttons.push({ event: 'near:office', label: T.BUTTON.report });
      else if (near && near.id === 'car') buttons.push({ event: 'near:car', label: T.BUTTON.car });
      else if (near && near.id === 'store') buttons.push({ event: 'near:store', label: T.BUTTON.store });
    } else if (live && mode === 'jobview') {
      buttons.push(...J.viewButtons(), { event: 'leave', label: T.BUTTON.leave });
    }
    ui.setButtons(buttons);
    ui.setPanel(live && mode === 'jobview' ? J.viewPanel() : null);
    ui.setInventory(live && mode === 'walk' ? inventory.list().map(toolName) : null);
    // バケツ：道具を入れたら、倉庫のバケツは無くなり、自分が提げて歩く
    const carrying = inventory.list().length > 0;
    if (storePail) storePail.visible = !carrying;
    if (handPail) handPail.visible = carrying && mode === 'walk';
    if (player.holding !== (carrying && mode === 'walk')) player.setHolding(carrying && mode === 'walk');
    const items = live && mode === 'jobview' ? J.handItems() : [];
    if (hand && !items.some((it) => it.id === hand)) hand = mode === 'jobview' ? null : hand;
    ui.setHand({ visible: live && mode === 'jobview', items, current: hand, icons });
  }

  function resize() { scene.resize(canvas.clientWidth, canvas.clientHeight); }
  window.addEventListener('resize', () => { resize(); refresh(); });
  resize();

  // 遊んでいる間ずっとコマ数を見張り、足りない携帯では影をやめて軽くする
  const probe = { frames: 0, sec: 0, slow: 0, fps: 0, done: false };
  function measure(rawDt) {
    if (probe.done || flow.state === 'intro') return;
    probe.frames += 1; probe.sec += rawDt;
    if (probe.sec < 2) return;
    probe.fps = probe.frames / probe.sec;
    probe.slow = probe.fps < 24 ? probe.slow + 1 : 0;
    probe.frames = 0; probe.sec = 0;
    if (probe.slow >= 2) { probe.done = true; scene.setQuality('low'); }
  }

  if (debug) {
    window.__game = {
      flow, walker, inventory, worn, ui, scene, input, sound, act, seed, probe, mate, ope, player, vanState, hoeRoot,
      models: { worker: !!models.worker, hoe: !!models.hoe, tools: models.tools.size },
      get mode() { return mode; }, get hand() { return hand; }, get elapsed() { return elapsed; }, get job() { return job; }, get J() { return J; },
      get busy() { return busy || ui.paused || (!!J && J.busy()); }, get result() { return lastResult; }, get draws() { return scene.drawCalls(); },
      get boss() { return bossAt ? { x: bossAt.x, z: bossAt.z, visible: boss.root.visible } : null; },
      teleport(x, z, yaw = walker.yaw) { teleport({ x, z, yaw }); },
      // 確認用：提げているバケツの取っ手と、左手の位置（場面の座標）
      pail() {
        if (!handPail) return null;
        player.root.updateMatrixWorld(true);
        const grip = handPail.localToWorld(new THREE.Vector3(0, PAIL_GRIP, 0)); const hand = player.handPoint('left');
        const base = handPail.getWorldPosition(new THREE.Vector3());
        return { visible: handPail.visible && player.root.visible, gap: grip.distanceTo(hand), side: Math.hypot(base.x - player.root.position.x, base.z - player.root.position.z), bottom: base.y, holding: player.holding };
      },
    };
  }

  ui.showIntro(navigator.maxTouchPoints > 0, Object.entries(T.JOB_NAME));
  refresh();

  let last = performance.now();
  let lastKey = '';
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(rawDt, 0.1);
    last = now;
    const stopped = document.hidden || ui.portrait() || ui.paused;
    const s = flow.state;
    const live = s !== 'intro' && s !== 'result';
    if (!stopped) {
      measure(rawDt);
      if (timing && s !== 'result') elapsed += dt;
      ui.setTimer(timing ? formatTime(elapsed) : null);
      if (J && live) J.frame(dt);
      stepNpc(mate, dt); stepNpc(ope, dt);

      if (mode === 'walk' && !ui.panel && !busy && live) {
        walker.step(input.readWalk(dt), dt, {});
        // 動いている重機の作業半径
        const moving = !!J && J.hoeMoving();
        if (inSwing(walker.pos, { x: HOE.x, z: HOE.z, radius: HOE.radius, working: moving })) {
          if (flow.send('swing').mistake) { walker.set(lastSafe.x, lastSafe.z); scene.cut(); ui.bubble('hoe', T.SPEECH.swing); mistake('swing'); }
        } else if (Math.hypot(walker.pos.x - HOE.x, walker.pos.z - HOE.z) > HOE.radius + 0.5) lastSafe = { ...walker.pos };
      }
      const near = nearest(walker.pos);
      const key = mode + '|' + (near ? near.id : '') + '|' + s + '|' + inventory.list().length + '|' + (J ? J.key() : '');
      if (key !== lastKey) { lastKey = key; refresh(); }

      // 自分
      player.place(walker.pos.x, 0, walker.pos.z, walker.facing);
      player.walk(walker.walked * 4.2, walker.moving && mode === 'walk' ? 1 : 0);
      hangPail();
      if (Math.floor(walker.walked / 0.75) !== stepCount) { stepCount = Math.floor(walker.walked / 0.75); if (mode === 'walk') sound.play('step'); }
      if (bossAt) {
        // 元請け：まっすぐ走ってくる
        const bx = bossAt.tx - bossAt.x; const bz = bossAt.tz - bossAt.z; const bd = Math.hypot(bx, bz);
        const st = Math.min(bd, (fast ? 40 : 7.5) * dt);
        if (bd > 0.03) { bossAt.x += bx / bd * st; bossAt.z += bz / bd * st; bossAt.walked += st; bossAt.facing = Math.atan2(bx, -bz); }
        else if (bossAt.done) { const res = bossAt.done; bossAt.done = null; boss.setPose(null); res(); }
        boss.place(bossAt.x, 0, bossAt.z, bossAt.facing);
        boss.walk(bossAt.walked * 3.2, bd > 0.03 ? 1 : 0);
      }
      if (vanDoor) { vanState.open += (vanState.target - vanState.open) * Math.min(1, dt * 5); vanDoor.rotation.x = VAN_DOOR_OPEN * vanState.open; }
      if (mode === 'jobview') { const c = J.camera(); scene.lookFrom(c.pos, c.look, dt); }
      else scene.follow({ x: walker.pos.x, y: 0, z: walker.pos.z }, walker.yaw, dt);
      const hear = mode === 'jobview' || Math.hypot(walker.pos.x - HOE.x, walker.pos.z - HOE.z) < 16;
      sound.engine(J && J.hoeMoving() ? 1.6 : 0.7, live && !!J && J.engineOn() && hear);
    }
    ui.setPads(mode === 'walk' && live && !stopped && !ui.panel, input.stick, input.looking());
    ui.setMarks(ui.paused || !J || !live ? [] : mode === 'jobview' ? J.viewMarks() : J.marks());
    ui.update();
    scene.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
