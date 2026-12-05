// アタッチメント交換を、画面の動きにつなぐ所。手順の決まりは swap.js が持つ。
// env：main.js から渡す道具（場面・画面・音・歩き・持ち物など）
// ピンの作業は、場内から離した所に組んだ「手元の画面」で見せる（穴・ピン・抜け止めが大きく見えるように）。

import * as THREE from '../vendor/three.module.min.js';
import * as T from './text.js';
import { HOE, HOE_DIM, SWING_B, SPOT_B, STAND, SAFE_SPOT, ik, setLying } from './world.js';
import { createSwap, USES } from './swap.js';
import { concreteTexture } from './textures.js';
import { LINK, linkPin, linkJoint, armTail, boomEnd, dropParts } from './hoelink.js';
import { GEO, H, layoutOf, isLying, REST_TILT, PIN_H, WORLD_SCALE, STRIKE_TILT, standUp, nipplesOf, BOSS, UNIT, HAND, PIN, EAR, BUSH, SHIM, SEAT, COLLAR, KNOCK, BUCKET } from './attgeo.js';
import { buildFork, buildBreaker, attMaterials, pinSeatParts } from './attmodels.js';
import { focusOf, frameCam, actionOf, asksOperator, greaseViews } from './workview.js';

export const VIEW_AT = { x: 120, z: 0 };     // 手元の画面の置き場所
const SIGNAL_RANGE = 16;                     // 合図が届く距離
const STAND_REACH = 1.8;                     // 作業する所に届く距離
// 手元の画面：穴・リンク・アームの位置は、置き方ごとに attgeo.js が決める（H＝アーム側のピンの高さ）
const SIT = GEO.sit;                         // 底を地面に置く物（バケット）の位置
const A = SIT.A;                             // アーム側の穴（どちらの置き方でも同じ所）
const DROP = BUCKET.drop;                    // バケットを置くときは、地面をこれだけ下げて見せる（バケットの深さの分）
const HEAD_Z = EAR.in + EAR.t + SEAT.t + PIN.head.t;      // 入り切ったピンの、頭の外の面（向こう側。z は −HEAD_Z）
const ROD_LEN = 1.0;                         // 突き棒の長さ（実物で約0.6m）
const OFF_VIS = 0.002;                       // ずれ1mmを、画面では2mmに見せる（のぞき込んだとき、奥の穴が見える範囲に収める）
const REST = HOE_DIM.restAngle;              // 地面に置いたときの、アタッチメントの角度
const KEEP = { link: { x: 1.2, z: 0.62 }, arm: { x: 1.45, z: 0.86 } };
const HAND_ORDER = ['waste', 'brush', 'driver', 'shino', 'sethammer', 'hammer', 'grease', 'cleaner', 'spanner', 'monkey'];
// 全体を見る視点（オペと話すだけの段）。物を押す段・確かめる段は、その物の目の前へ寄る（workview.js）
const CAMS = {
  main: { pos: [1.0, 1.1, 2.1], look: [0.22, 0.7, 0] },
  deep: { pos: [1.45, 1.15, 3.3], look: [0.15, 0.28, 0.1] },      // バケットを置いているとき（下まで入るよう、少し引く）
  lie: { pos: [0.85, 1.2, 2.6], look: [-0.12, 0.62, 0] },
  back: { pos: [1.15, 1.55, 3.3], look: [-0.2, 0.95, 0] },      // 背を下にして寝かせたブレーカー（高く上がった取付板の先と、上から下りて来るアーム）
  stand: { pos: [-2.0, 1.7, 3.9], look: [0.4, 1.3, 0] },      // 立てたブレーカー（重機の側の手前から、全体）
};
const UP = new THREE.Vector3(0, 1, 0);
const NIP_TIP = 0.016;                       // グリスの口の先の玉（ボスの面からの高さ）
// 重機の形（u・v：ブームの根元から見たアームの先、tilt：アタッチメントの角度、swing：旋回）
const POSE = {
  idle: { swing: 0, u: 2.2, v: 0.2, tilt: -2.3 },
  restA: { swing: 0, u: HOE_DIM.restU, v: HOE_DIM.pinH - HOE_DIM.pivotY, tilt: REST },
  liftA: { swing: 0, u: 2.3, v: 0.6 },
  liftB: { swing: SWING_B, u: 2.3, v: 0.6 },
  holdB: { swing: SWING_B, u: 1.85, v: 0.3 },     // 次のアタッチメントの手前で止めて待つ（耳の間には、まだ入れない。その間に、ゴムパッキンなどの準備をする）
  restB: { swing: SWING_B, u: HOE_DIM.restU, v: HOE_DIM.pinH - HOE_DIM.pivotY },
};
const WORK = [
  { swing: -0.5, u: 2.9, v: -0.25, tilt: -1.7 }, { swing: -0.5, u: 2.0, v: -0.3, tilt: -2.7 },
  { swing: 0.4, u: 2.3, v: 0.6, tilt: -2.7 }, { swing: 0.4, u: 2.7, v: 0.4, tilt: -1.2 },
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lambert = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
// 2点を結ぶ丸棒（r：p0 の側の太さ、r1：p1 の側の太さ）
function stick(parent, p0, p1, r, mat, r1 = r) {
  const a = new THREE.Vector3(...p0); const b = new THREE.Vector3(...p1);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r, a.distanceTo(b), 10), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); m.castShadow = true; parent.add(m);
  return m;
}
function block(parent, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }

// 重機の模型が読めなかったときの、仮の形（模型と同じ名前・同じ継ぎ目）
export function fallbackHoe() {
  const root = new THREE.Group();
  const yellow = lambert(0xe8b10c); const dark = lambert(0x2a2c30); const steel = lambert(0x55595f);
  const part = (parent, w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  for (const z of [-0.62, 0.62]) part(root, 2.1, 0.46, 0.3, dark, 0, 0.23, z);
  const upper = new THREE.Group(); upper.name = 'Hoe_Upper'; upper.position.y = 0.62; root.add(upper);
  part(upper, 1.7, 0.5, 1.3, yellow, -0.2, 0.3, 0); part(upper, 0.8, 0.9, 0.7, yellow, 0.0, 1.0, -0.3);
  const boom = new THREE.Group(); boom.name = 'Hoe_Boom'; boom.position.set(HOE_DIM.pivotX, HOE_DIM.pivotY - 0.62, HOE_DIM.pivotZ); upper.add(boom);
  part(boom, HOE_DIM.boom, 0.22, 0.2, yellow, HOE_DIM.boom / 2, 0, 0);
  const arm = new THREE.Group(); arm.name = 'Hoe_Arm'; arm.position.set(HOE_DIM.boom, 0, 0); boom.add(arm);
  part(arm, HOE_DIM.arm, 0.18, 0.16, yellow, HOE_DIM.arm / 2, 0, 0);
  const bucket = new THREE.Group(); bucket.name = 'Hoe_Bucket'; bucket.position.set(HOE_DIM.arm, 0, 0); arm.add(bucket);
  part(bucket, 0.6, 0.3, 0.5, steel, 0.4, 0.15, 0);
  return root;
}

// 筒（穴あき）。軸は z、中心が原点
function tube(r0, r1, len, mat) {
  const pts = [[r0, -len / 2], [r1, -len / 2], [r1, len / 2], [r0, len / 2], [r0, -len / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 22); geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  return m;
}
// 2点を結ぶ板（x-y の面の中）
function bar(p0, p1, w, d, mat, z = 0) {
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, w, d), mat);
  m.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, z); m.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x); m.castShadow = true;
  return m;
}
const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

// 場内に置く、寝かせた物（Zフォーク・油圧ブレーカー）。手元の画面と同じ模型を、重機の模型の大きさに縮めて使う。
// 原点はアーム側のピン。置いたとき（傾き REST_TILT[置き方]）に、模型がそのまま寝た姿になる
function worldAtt(model, layout) {
  const node = new THREE.Group(); const inner = new THREE.Group();
  inner.rotation.z = -REST_TILT[layout]; inner.scale.setScalar(WORLD_SCALE);
  model.position.y = -GEO[layout].A.y; inner.add(model); node.add(inner);
  node.userData.model = model;
  return node;
}
// 重機のリンクと油圧シリンダーを、動きに合わせて引き直す仕組み。
// 模型（hoe.glb）に焼き付けてあるリンク・シリンダーを外し、同じ色で作り直して、角度が変わるたびに置き直す。
// 模型が仮の形（読み込めなかったとき）なら、何もしない（null）
function makeHoeLinks(upper, boom, arm) {
  const mats = {};
  const strip = (node, drop) => {
    for (const m of node.children) {
      if (!m.isMesh || !m.geometry.index || Array.isArray(m.material)) continue;
      const name = m.material.name; mats[name] = m.material;
      const at = m.geometry.attributes.position; const pos = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) { pos[i * 3] = at.getX(i); pos[i * 3 + 1] = at.getY(i); pos[i * 3 + 2] = at.getZ(i); }
      const old = m.geometry.index.array;
      const kept = dropParts(pos, old, (box) => drop(name, (box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2));
      if (kept.length !== old.length) { m.geometry = m.geometry.clone(); m.geometry.setIndex(new THREE.BufferAttribute(kept, 1)); }
    }
  };
  const near = (x, y, px, py) => Math.hypot(x - px, y - py) < 0.06;
  // アーム：バケットシリンダー（筒・棒・先のピン）と、リンク3枚を外す。シリンダーの根元のピンと、リンクの付け根のピンは残す
  strip(arm, (name, x, y) => name === 'HoeChrome' || name === 'HoeSteel' || (name === 'HoeDark' && x > 0.3 && x < 1.06 && y > 0.1));
  if (!mats.HoeChrome) return null;
  // ブーム：ブームシリンダーとアームシリンダー（筒・棒・動く側のピン）を外す。ブームに付いているピン2本は残す
  strip(boom, (name, x, y) => name === 'HoeChrome' || (name === 'HoeDark' && !near(x, y, LINK.boomCyl.end.x, LINK.boomCyl.end.y) && !near(x, y, LINK.armCyl.base.x, LINK.armCyl.base.y)));
  const dark = mats.HoeDark; const chrome = mats.HoeChrome; const steel = mats.HoeSteel || dark;
  const make = (parent, geo, mat, z = 0) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.userData.z = z; parent.add(m); return m; };
  const tube = (parent, r, mat, z = 0) => make(parent, new THREE.CylinderGeometry(r, r, 1, 12), mat, z);            // 長さ1の丸棒（y が長さ）
  const flat = (parent, w, t, mat, z = 0) => make(parent, new THREE.BoxGeometry(w, 1, t), mat, z);                  // 長さ1の板
  const pin = (parent, r, len, mat, z = 0) => { const m = make(parent, new THREE.CylinderGeometry(r, r, len, 12), mat, z); m.rotation.x = Math.PI / 2; return m; };
  // p0 → p1 に渡す
  const span = (m, p0, p1) => { const dx = p1.x - p0.x; const dy = p1.y - p0.y; m.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, m.userData.z); m.scale.y = Math.max(0.001, Math.hypot(dx, dy)); m.rotation.z = Math.atan2(dy, dx) - Math.PI / 2; };
  // シリンダー1本：筒（根元から決まった長さ）・筒の口・棒（筒の中から先まで）
  const cylinder = (parent, rBarrel, rRod, barrel, z = 0) => {
    const parts = { barrel: tube(parent, rBarrel, dark, z), gland: tube(parent, rBarrel * 0.82, dark, z), rod: tube(parent, rRod, chrome, z) };
    return (base, end) => {
      const d = Math.hypot(end.x - base.x, end.y - base.y) || 1e-6; const ux = (end.x - base.x) / d; const uy = (end.y - base.y) / d;
      const at = (k) => ({ x: base.x + ux * k, y: base.y + uy * k });
      span(parts.barrel, base, at(barrel)); span(parts.gland, at(barrel), at(barrel + 0.04)); span(parts.rod, at(barrel * 0.5), end);
    };
  };
  // アームの上：リンク（アーム側2枚・バケット側1本）、継ぎ目のピン、バケットシリンダー
  const idlers = [0.07, -0.07].map((z) => flat(arm, 0.045, 0.02, steel, z));
  const link = flat(arm, 0.05, 0.06, steel);
  const jointPin = pin(arm, 0.03, 0.17, dark);
  const bucketCyl = cylinder(arm, 0.045, 0.022, LINK.bucketCyl.barrel);
  // ブームの上：アームシリンダーと、アームの尻のピン
  const armCyl = cylinder(boom, 0.045, 0.022, LINK.armCyl.barrel);
  const tailPin = pin(boom, 0.03, 0.12, dark);
  // 上部旋回体：ブームシリンダーと、根元のピン（ブームと同じ z）
  const bz = boom.position.z;
  const boomCyl = cylinder(upper, 0.05, 0.024, LINK.boomCyl.barrel, bz);
  pin(upper, 0.035, 0.12, dark, bz).position.set(LINK.boomCyl.base.x, LINK.boomCyl.base.y, bz);
  return {
    // b：ブームの角度、a：アームの角度、theta：バケット（アタッチメント）の角度
    update(b, a, theta) {
      const j = linkJoint(theta);
      for (const m of idlers) span(m, LINK.q, j);
      span(link, j, linkPin(theta));
      jointPin.position.set(j.x, j.y, 0);
      bucketCyl(LINK.bucketCyl.base, j);
      const t = armTail(a);
      armCyl(LINK.armCyl.base, t); tailPin.position.set(t.x, t.y, 0);
      boomCyl(LINK.boomCyl.base, boomEnd(b));
    },
  };
}

// 重機を動かす台
function makeRig(hoeRoot, fast) {
  const get = (n) => hoeRoot.getObjectByName(n);
  const upper = get('Hoe_Upper'); const boom = get('Hoe_Boom'); const arm = get('Hoe_Arm');
  const RATE = { swing: 0.55, u: 0.9, v: 0.9, tilt: 1.4 };
  const rig = { pose: { ...POSE.idle }, goal: { ...POSE.idle }, node: get('Hoe_Bucket'), arm, moving: false };
  const links = makeHoeLinks(upper, boom, arm);
  rig.linked = !!links;
  rig.apply = () => {
    const [b, a] = ik(rig.pose.u, rig.pose.v);
    upper.rotation.y = rig.pose.swing; boom.rotation.z = b; arm.rotation.z = a;
    // リンクとシリンダーは、アタッチメントを外している間も、同じ角度のまま付いて動く
    const theta = rig.pose.tilt - b - a;
    if (rig.node) rig.node.rotation.z = theta;
    if (links) links.update(b, a, theta);
  };
  rig.to = (g) => { Object.assign(rig.goal, g); };
  rig.update = (dt) => {
    let moved = false;
    for (const k of Object.keys(RATE)) {
      const d = rig.goal[k] - rig.pose[k];
      if (Math.abs(d) < 1e-4) continue;
      const step = RATE[k] * dt * (fast ? 12 : 1);
      rig.pose[k] += Math.abs(d) <= step ? d : Math.sign(d) * step;
      moved = true;
    }
    rig.apply();
    rig.moving = moved;
    return !moved;
  };
  rig.apply();
  return rig;
}

export function createSwapJob(env) {
  const { scene, ui, sound, walker, flow, fast } = env;
  const version = flow.job;
  const hosed = version !== 'bucket';           // 油圧ホースと、ボルト・ナットの抜け止めがある版（Zフォーク・ブレーカー）
  // 次のアタッチメントの置き方：バケットは底を置く。Zフォーク・ブレーカーは寝かせて置く（穴の並びと、アームの来る向きが変わる）
  const layout = layoutOf(version); const lying = isLying(layout);
  const geoOld = SIT; const geoNew = GEO[layout];
  const restTilt = REST_TILT[layout];
  const P = lying ? { ...POSE, holdB: { ...POSE.holdB, tilt: restTilt }, restB: { ...POSE.restB, v: PIN_H[layout] - HOE_DIM.pivotY, tilt: restTilt } } : POSE;
  setLying(lying);
  const attMats = lying ? attMaterials(version) : null;
  const S = createSwap(env.seed, version);
  const root = new THREE.Group();
  const three = scene.three.scene;
  const rig = makeRig(env.hoe, fast);
  const beat = (ms) => wait(fast ? 30 : ms);

  // ---- 場内：次のアタッチメント（B に置いてある）----
  const holderB = new THREE.Group();
  holderB.position.set(SPOT_B.x, PIN_H[layout] * HOE.scale, SPOT_B.z); holderB.rotation.y = SWING_B; holderB.scale.setScalar(HOE.scale);
  root.add(holderB);
  let newNode;
  if (lying) {
    newNode = worldAtt(version === 'fork' ? buildFork(attMats) : buildBreaker(attMats), layout);
    // りん木は、地面に置いたまま（吊っても付いて来ない）
    const rest = newNode.userData.model.userData.rest;
    if (rest) { const base = new THREE.Group(); base.scale.setScalar(WORLD_SCALE); base.position.y = -PIN_H[layout]; base.add(rest); holderB.add(base); }
  } else {
    // 付け替えるバケット（色を変えて、別の物と分かるようにする）
    newNode = rig.node.clone(true);
    const made = new Map();
    newNode.traverse((o) => {
      if (!o.isMesh) return;
      const swap = (m) => { if (!made.has(m)) { const c = m.clone(); c.color = m.color.clone().multiply(new THREE.Color(0.62, 0.74, 0.95)); made.set(m, c); } return made.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  newNode.position.set(0, 0, 0); newNode.rotation.set(0, 0, restTilt);
  holderB.add(newNode);

  // ---- 手元の画面 ----
  const dio = new THREE.Group(); dio.position.set(VIEW_AT.x, 0, VIEW_AT.z); root.add(dio);
  const M = {
    yellow: lambert(0xe8a40c), rust: lambert(0x8a6248), blue: lambert(0x6f86a6), red: lambert(0xa8421f), dark: lambert(0x2f3236), steel: lambert(0x9da3a8),
    pin: lambert(0xb9bec3), hole: new THREE.MeshBasicMaterial({ color: 0x0c0d0e }), rubber: lambert(0x18191b), brass: lambert(0xd9b13a), grease: lambert(0x5b5a3c),
    hose: lambert(0x1c1d20), dirty: lambert(0x6b5138), oil: lambert(0x4a3418), rag: lambert(0xb6602c), ringSide: lambert(0xe8a40c, { side: THREE.DoubleSide }),
    earOld: lambert(0x6f5140, { side: THREE.DoubleSide }), earNew: lambert({ fork: 0x8e3a1c, breaker: 0x4a5560, bucket: 0x5d7391 }[version], { side: THREE.DoubleSide }), darkSide: lambert(0x2f3236, { side: THREE.DoubleSide }),
  };
  M.steelSide = lambert(0xaab0b5, { side: THREE.DoubleSide });
  M.bush = lambert(0x3d4146, { side: THREE.DoubleSide }); M.shim = lambert(0xcfd4d8, { side: THREE.DoubleSide }); M.collar = lambert(0x8f969c, { side: THREE.DoubleSide });
  // 自分の手（手袋）と腕（そで）の色は、歩いているときの自分に合わせる
  M.glove = lambert(0xf0efe8); M.sleeve = lambert(0x3d4a5c); M.wood = lambert(0xc9a46a); M.mud = lambert(0x5d452b);
  env.player.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) { if (m.name === 'Wear') M.sleeve = lambert(m.color.getHex()); if (m.name === 'Glove') M.glove = lambert(m.color.getHex()); } });
  // 地面と、地面に載っている物（バケットを置いているときは、DROP だけ下げる）
  const floor = new THREE.Group(); dio.add(floor);
  let drop = 0;
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshLambertMaterial({ map: concreteTexture(24, 24) }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; floor.add(ground);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 2.0, 0.06), lambert(0xf1f1ec)); wall.position.set(0, 1.0, -9); floor.add(wall);
    // 奥に見える重機の車体
    // 奥の車体は、中型の重機の大きさ（実物の m を、HAND 倍して置く）：クローラ 3.1×0.6×2.36m、車体 2.6×1.0×2.2m
    const mk = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w * HAND, h * HAND, d * HAND), mat); m.position.set(-7.7 + x * HAND, y * HAND, -0.4 + z * HAND); floor.add(m); return m; };
    mk(2.6, 1.0, 2.2, M.yellow, 0, 1.15, 0).castShadow = true; mk(1.0, 1.2, 0.9, lambert(0x9fc0d6), 0.5, 2.1, 0.55); mk(3.1, 0.6, 2.36, M.dark, 0, 0.3, 0);
    const rag = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.012, 0.6), M.rag); rag.position.set(1.34, 0.006, 0.76); rag.receiveShadow = true; floor.add(rag);
    // 道具を入れてきたバケツ（道具を持っている間だけ見せる）
    const p = env.pailOf && env.pailOf(); if (p) { p.position.set(2.15, 0, 0.3); p.scale.setScalar(HAND); floor.add(p); floor.userData.pail = p; }
  }
  const earGeo = (() => {
    const s = shapeOf([[-0.17, H - 0.2], [0.62, H - 0.2], [0.64, H + 0.1], [0.54, H + 0.21], [0.34, H + 0.2], [0.14, H + 0.15], [-0.04, H + 0.14], [-0.16, H + 0.06]]);
    for (const c of [A, SIT.L]) { const hole = new THREE.Path(); hole.absarc(c.x, c.y, EAR.hole, 0, Math.PI * 2, true); s.holes.push(hole); }      // ブッシュ差込口（ピンより大きい）
    return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false });
  })();
  // ピン穴のまわり：つば付きのブッシュ（耳の穴に入る。つばは内側）・シム・向こうの耳の外の座（ピンの頭が当たる）
  const pinSeat = (g, c, earMat) => g.add(...pinSeatParts(c, { bush: M.bush, shim: M.shim, seat: earMat }));
  // 置いてあるアタッチメント（耳＋本体）
  function attachment(kind, earMat, bodyMat) {
    // 寝かせて置く物（Zフォーク・ブレーカー）は、耳の板ごと、実物の形の模型で作る（attmodels.js）
    if (kind !== 'bucket') {
      const m = kind === 'fork' ? buildFork(attMats) : buildBreaker(attMats);
      if (m.userData.rest) m.add(m.userData.rest);      // りん木
      dio.add(m);
      return m;
    }
    const g = new THREE.Group();
    for (const z of [0.165, -0.2]) { const ear = new THREE.Mesh(earGeo, earMat); ear.position.z = z; ear.castShadow = true; g.add(ear); }
    for (const c of [A, SIT.L]) pinSeat(g, c, earMat);
    {
      // バケット。底を地面に置いてある。口と爪は重機の側（-x）、背は大きく丸く、上に耳（ブラケット）。
      // 部品：曲げ板（上 → 背 → 底）・左右の横板・口の上の補強パイプ・刃先（カッティングエッジ）・爪5本・サイドカッター・耳の足・背の当て板
      // 大きさは attgeo.js の BUCKET（0.25〜0.28m3：幅 約0.65m、サイドカッター込み 約0.72m、深さ 約0.6m）
      const W = BUCKET.W; const TH = 0.026; const TOP = BUCKET.top; const BOT = -DROP; const R = (TOP - BOT) / 2; const CX = BUCKET.back - R; const CY = TOP - R; const LIP = BUCKET.lip; const EDGE = BUCKET.edge;
      const put = (geo, mat, x = 0, y = 0, z = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
      const plate = new THREE.Shape();
      plate.moveTo(LIP, TOP); plate.lineTo(CX, TOP); plate.absarc(CX, CY, R, Math.PI / 2, -Math.PI / 2, true); plate.lineTo(EDGE, BOT);
      plate.lineTo(EDGE, BOT + TH); plate.lineTo(CX, BOT + TH); plate.absarc(CX, CY, R - TH, -Math.PI / 2, Math.PI / 2, false); plate.lineTo(LIP, TOP - TH); plate.closePath();
      const shellGeo = new THREE.ExtrudeGeometry(plate, { depth: W, bevelEnabled: false, curveSegments: 24 }); shellGeo.translate(0, 0, -W / 2);
      put(shellGeo, bodyMat);
      // 横板。口の線は、上の縁から刃先へ、少しえぐれて下りる
      const side = new THREE.Shape();
      side.moveTo(LIP, TOP); side.lineTo(CX, TOP); side.absarc(CX, CY, R, Math.PI / 2, -Math.PI / 2, true); side.lineTo(EDGE, BOT);
      side.quadraticCurveTo(LIP + 0.06, CY - 0.05, LIP, TOP);
      const sideGeo = new THREE.ExtrudeGeometry(side, { depth: 0.024, bevelEnabled: false, curveSegments: 24 });
      put(sideGeo, bodyMat, 0, 0, W / 2 - 0.024); put(sideGeo, bodyMat, 0, 0, -W / 2);
      put(new THREE.CylinderGeometry(0.032, 0.032, W, 12), bodyMat, LIP + 0.005, TOP - 0.016, 0).rotation.x = Math.PI / 2;      // 口の上の補強パイプ
      put(new THREE.BoxGeometry(0.2, 0.036, W + 0.02), M.dark, EDGE - 0.04, BOT + 0.018, 0);                                      // 刃先
      const toothGeo = new THREE.ExtrudeGeometry(shapeOf([[0.06, 0], [0.06, 0.06], [-0.06, 0.056], [-0.22, 0.014], [-0.22, 0]]), { depth: 0.075, bevelEnabled: false });
      toothGeo.translate(0, 0, -0.0375);
      for (const i of [-2, -1, 0, 1, 2]) put(toothGeo, M.steel, EDGE - 0.1, BOT + 0.004, i * (W / 2 - 0.06) / 2);                      // 爪
      // サイドカッター（横板の口の下のほうに付く）
      const cutGeo = new THREE.ExtrudeGeometry(shapeOf([[EDGE - 0.02, BOT + 0.04], [EDGE + 0.1, BOT + 0.04], [LIP + 0.03, CY - 0.02], [LIP - 0.05, CY - 0.02]]), { depth: BUCKET.cutter, bevelEnabled: false });
      put(cutGeo, M.dark, 0, 0, W / 2); put(cutGeo, M.dark, 0, 0, -W / 2 - BUCKET.cutter);
      // 耳の足：耳の板を、丸い背まで下ろしてつなぐ
      const a0 = Math.acos((0.64 - CX) / R);
      const foot = new THREE.Shape();
      foot.moveTo(CX, TOP + 0.002); foot.lineTo(0.64, TOP + 0.002); foot.lineTo(0.64, CY + R * Math.sin(a0)); foot.absarc(CX, CY, R, a0, Math.PI / 2, false); foot.closePath();
      const footGeo = new THREE.ExtrudeGeometry(foot, { depth: 0.035, bevelEnabled: false, curveSegments: 10 });
      for (const z of [0.165, -0.2]) put(footGeo, earMat, 0, 0, z);
      // 背の当て板（すり減り止めの帯）3本
      for (const t of [-0.25, -0.75, -1.25]) put(new THREE.BoxGeometry(0.02, 0.07, W + 0.004), M.dark, CX + (R + 0.006) * Math.cos(t), CY + (R + 0.006) * Math.sin(t), 0, t);
    }
    dio.add(g);
    return g;
  }
  const oldAtt = attachment('bucket', M.earOld, M.rust);
  const newAtt = attachment(version, M.earNew, version === 'breaker' ? lambert(0x4a5560) : M.blue);

  // アーム（先のボス・リンク・シリンダー・グリスニップル）。置き方ごとに1組作り、今の置き方の組だけを見せる
  function buildArm(g) {
    const { A, L, J, Q, DIR, along } = g;
    const armGroup = new THREE.Group(); armGroup.visible = false; dio.add(armGroup);
    const linkGroup = new THREE.Group(); armGroup.add(linkGroup);
    // アームの先は、ボスより細い（ボスの両端が、アームの両側へ出る。そこにグリスの口が付く）
    armGroup.add(bar(along(0.07), along(0.42), 0.24, BOSS.stubHalf * 2, M.yellow), bar(along(0.42), along(2.5), 0.24, 0.26, M.yellow));
    const liner = (len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, len, 22, 1, true), new THREE.MeshBasicMaterial({ color: 0x17181a, side: THREE.DoubleSide })); m.rotation.x = Math.PI / 2; return m; };
    const boss = tube(0.048, BOSS.arm.r, BOSS.arm.half * 2, M.ringSide); boss.position.set(A.x, A.y, 0); armGroup.add(boss);
    const bl = liner(BOSS.arm.half * 2); bl.position.set(A.x, A.y, 0); armGroup.add(bl);
    armGroup.add(bar(J, Q, 0.06, 0.05, M.dark, 0.15), bar(J, Q, 0.06, 0.05, M.dark, -0.15));
    const jp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), M.pin); jp.rotation.x = Math.PI / 2; jp.position.set(J.x, J.y, 0); armGroup.add(jp);
    const qp = jp.clone(); qp.position.set(Q.x, Q.y, 0); armGroup.add(qp);
    // バケットシリンダー：継ぎ目から、アームの上の面（外側）に沿って、根元へ
    const out = { x: DIR.y, y: -DIR.x };
    const tj = (J.x - A.x) * DIR.x + (J.y - A.y) * DIR.y;
    const r0 = { x: J.x, y: J.y }; const base = along(tj + 1.9); const r1 = { x: base.x + out.x * 0.14, y: base.y + out.y * 0.14 };
    armGroup.add(bar(r0, r1, 0.06, 0.06, M.pin), bar({ x: r0.x + (r1.x - r0.x) * 0.42, y: r0.y + (r1.y - r0.y) * 0.42 }, r1, 0.12, 0.12, M.yellow));
    const lj = Math.hypot(J.x - L.x, J.y - L.y); const L2 = { x: L.x + (J.x - L.x) / lj * 0.065, y: L.y + (J.y - L.y) / lj * 0.065 };
    linkGroup.add(bar(L2, J, 0.07, 0.03, M.dark, 0.125), bar(L2, J, 0.07, 0.03, M.dark, -0.125));
    const lb = tube(0.048, BOSS.link.r, BOSS.link.half * 2, M.steelSide); lb.position.set(L.x, L.y, 0); linkGroup.add(lb);
    const ll = liner(BOSS.link.half * 2); ll.position.set(L.x, L.y, 0); linkGroup.add(ll);
    // グリスの口（4か所）：アームの先のボスの両端と、リンクのボスの両端（attgeo.js の nipplesOf）。六角の台と、先の玉
    // グリスを入れたあとは、ボスの端（ピンとの合わせ目）から、グリスがはみ出して見える
    const NIP = {}; const nips = {};
    for (const [id, p] of Object.entries(nipplesOf(g))) {
      const grp = p.on === 'arm' ? armGroup : linkGroup;
      NIP[id] = { ...p, g: grp };
      const seat = stick(grp, [p.x - p.n.x * 0.006, p.y - p.n.y * 0.006, p.z], [p.x + p.n.x * 0.01, p.y + p.n.y * 0.01, p.z], 0.012, M.steel);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), M.brass); dot.position.set(p.x + p.n.x * NIP_TIP, p.y + p.n.y * NIP_TIP, p.z); grp.add(dot);
      seat.userData.nip = id; dot.userData.nip = id;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M.grease); blob.scale.z = 0.5;
      blob.position.set(p.x + p.n.x * 0.012, p.y + p.n.y * 0.012, Math.sign(p.z) * (BOSS[p.on].half + 0.004)); blob.visible = false; grp.add(blob);
      nips[id] = blob;
    }
    return { g, group: armGroup, link: linkGroup, NIP, nips };
  }
  const armOld = buildArm(geoOld);
  const armNew = lying ? buildArm(geoNew) : armOld;
  // ピン（アーム側・リンク側）
  const pins = {};
  for (const p of ['arm', 'link']) {
    const g = new THREE.Group();
    // 頭つきのピン。頭は向こう（−z）の端、先は手前（+z）。先に、ノックボルトの通る横穴
    const z0 = -(HEAD_Z - PIN.head.t); const len = PIN.front - z0;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(PIN.r, PIN.r, len, 18), M.pin); shaft.rotation.x = Math.PI / 2; shaft.position.z = (PIN.front + z0) / 2; shaft.castShadow = true; g.add(shaft);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(PIN.head.r, PIN.head.r, PIN.head.t, 20), M.pin); head.rotation.x = Math.PI / 2; head.position.z = -(HEAD_Z - PIN.head.t / 2); head.castShadow = true; head.name = 'pinHead'; g.add(head);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(KNOCK.r + 0.003, KNOCK.r + 0.003, PIN.r * 2 + 0.003, 10), M.hole); bore.position.z = KNOCK.z; g.add(bore);
    // グリスを塗ったあとの色（入れる前のピン）
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(PIN.r + 0.0015, PIN.r + 0.0015, 0.36, 18), M.grease); coat.rotation.x = Math.PI / 2; coat.position.z = -0.01; coat.visible = false; g.add(coat);
    g.userData.coat = coat;
    dio.add(g);
    pins[p] = g;
  }
  // カラー（ピンの先にはめる輪。ノックボルトが、カラーとピンを貫く）。はまっていないときは、ウエスの上に置いてある
  const collars = {};
  for (const p of ['arm', 'link']) {
    const c = tube(COLLAR.r0, COLLAR.r1, COLLAR.len, M.collar); c.name = 'collar';
    for (const s of [1, -1]) { const hole = new THREE.Mesh(new THREE.CylinderGeometry(KNOCK.r + 0.003, KNOCK.r + 0.003, 0.004, 10), M.hole); hole.position.set(0, s * COLLAR.r1, KNOCK.z - (EAR.in + EAR.t + COLLAR.len / 2)); c.add(hole); }
    dio.add(c); collars[p] = c;
  }
  // 外す前の汚れ：ピンまわりの泥（ウエスで拭く）と、ロックボルトのねじの泥・さび（ワイヤブラシで磨く）
  const mud = {}; const grime = {};
  for (const p of ['arm', 'link']) {
    const c = geoOld.HOLE[p];
    const m = new THREE.Group(); m.position.set(c.x, c.y, 0.252);
    for (const [x, y, r] of [[0.015, 0.01, 0.034], [-0.05, -0.03, 0.028], [0.05, -0.045, 0.024], [-0.02, 0.06, 0.022], [0.07, 0.03, 0.018]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M.mud); b.position.set(x, y, 0); b.scale.z = 0.3; m.add(b); }
    dio.add(m); mud[p] = m;
    const t = new THREE.Group(); t.position.set(c.x, c.y, 0.235);
    stick(t, [0, -0.15, 0], [0, -0.176, 0], 0.021, M.mud);
    for (const [x, y, z] of [[0.022, -0.1, 0.022], [-0.02, -0.13, 0.026], [0.012, -0.145, 0.024]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), M.mud); b.position.set(x, y, z); b.scale.set(1, 1.3, 0.5); t.add(b); }
    dio.add(t); grime[p] = t;
  }
  // Zフォークのブッシュ（穴の両側に押し込む。押し込んだあとだけ見せる）
  const bushes = [geoNew.A, geoNew.L].map((c) => { const b = tube(BUSH.r0, BUSH.r1, 0.006, lambert(0xd9b13a, { side: THREE.DoubleSide })); b.position.set(c.x, c.y, EAR.in + EAR.t + 0.003); b.visible = false; dio.add(b); return b; });
  // 突き棒（ピンを叩いて抜く間、ピンの手前の端に当てる）
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, ROD_LEN, 10), M.steel); rod.rotation.x = Math.PI / 2; rod.castShadow = true; rod.visible = false; dio.add(rod);
  // ---- 手と道具（押したときの動作を見せる）----
  // 手（手袋）と腕（そで）。at：手の中心、from：手から見た、ひじの側
  const armAt = (parent, at, from, len = 0.55) => {
    const d = new THREE.Vector3(...from).normalize(); const h = new THREE.Vector3(...at);
    const p = (k) => h.clone().addScaledVector(d, k).toArray();
    stick(parent, p(-0.045), p(0.06), 0.043, M.glove, 0.046);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 9), M.glove); fist.position.set(...p(-0.045)); fist.castShadow = true; parent.add(fist);
    stick(parent, p(0.06), p(0.085), 0.049, M.glove);
    stick(parent, p(0.085), p(len), 0.041, M.sleeve, 0.052);
  };
  const handRig = new THREE.Group(); handRig.visible = false; dio.add(handRig);
  const kit = {};
  const kitOf = (name) => { const g = new THREE.Group(); g.visible = false; handRig.add(g); kit[name] = g; return g; };
  { // ウエス：原点＝拭く面
    const g = kitOf('rag');
    block(g, 0.16, 0.12, 0.022, M.rag, 0, 0, 0.012); block(g, 0.1, 0.085, 0.02, lambert(0xc57a44), 0.02, -0.015, 0.03);
    armAt(g, [0.01, 0, 0.075], [0.35, -0.5, 0.8]);
  }
  { // ワイヤブラシ：原点＝毛の当たる所。柄は右へ
    const g = kitOf('brush');
    block(g, 0.1, 0.034, 0.02, M.dark, 0, 0, 0.012); block(g, 0.3, 0.03, 0.016, M.wood, 0.1, 0, 0.03);
    armAt(g, [0.2, 0, 0.05], [0.45, -0.45, 0.75]);
  }
  // スパナ：原点＝口。柄は +x、回す軸は y
  // 口は、ナットに合う大きさ（道具は HAND 倍で見せるので、口だけ、そのぶん小さく作ってある）
  const wrenchMesh = (g, len) => { block(g, len, 0.012, 0.03, M.pin, len / 2 + 0.03, 0, 0); block(g, 0.03, 0.014, 0.061, M.pin, 0.04, 0, 0); for (const z of [-0.0234, 0.0234]) block(g, 0.055, 0.014, 0.014, M.pin, 0.002, 0, z); };
  { const g = kitOf('wrench'); wrenchMesh(g, 0.3); armAt(g, [0.28, 0, 0], [0.3, -0.55, 0.5]); }
  { const g = kitOf('wrench2'); wrenchMesh(g, 0.3); armAt(g, [0.28, 0, 0], [0.3, -0.55, 0.3]); }       // 内側のナットを押さえる、もう1丁（左手）
  { // 石頭ハンマー：原点＝握る所。頭は −x の先、叩く面は −z
    const g = kitOf('hammer');
    stick(g, [0.06, 0, 0], [-0.27, 0, 0], 0.014, M.wood, 0.016); block(g, 0.058, 0.058, 0.12, M.dark, -0.28, 0, 0);
    armAt(g, [0.02, 0, 0], [0.75, -0.5, 0.2]);
  }
  { // 手のひらで押す：原点＝押す面
    const g = kitOf('palm');
    block(g, 0.1, 0.11, 0.032, M.glove, 0, 0, 0.018);
    armAt(g, [0.01, -0.01, 0.09], [0.5, -0.4, 0.55]);
  }
  { // 指でつまむ・回す：原点＝つまむ所。ボルトを持っているときは、下にボルトを見せる
    const g = kitOf('grip');
    armAt(g, [0.02, -0.005, 0.05], [0.8, -0.35, 0.45]);      // 腕は右から（つまむ所の手前を、ふさがない）
    const held = new THREE.Group(); stick(held, [0, 0.005, 0], [0, -0.265, 0], 0.014, M.pin); stick(held, [0, 0.005, 0], [0, 0.027, 0], 0.028, M.steel); g.add(held);
    held.scale.setScalar(UNIT);                              // ボルトは、重機の物の大きさ（手は HAND 倍）
    g.userData.held = held;
  }
  { // ドライバー：原点＝先。まっすぐ上から差す
    const g = kitOf('driver');
    stick(g, [0, 0, 0], [0, 0.13, 0], 0.006, M.pin); stick(g, [0, 0.13, 0], [0, 0.24, 0], 0.018, lambert(0xd8281e));
    armAt(g, [0.01, 0.185, 0.02], [0.85, -0.3, 0.4]);
  }
  // シノ：原点＝先。手前の右下から、穴へ差す（のぞき込んでいる目の前なので、手は見せない）
  stick(kitOf('shino'), [0, 0, 0], [0.07, -0.055, 0.24], 0.004, M.pin, 0.011);
  { // ブレーキクリーナー：原点＝吹き出し口。霧は、口から押した所へ
    const g = kitOf('can');
    stick(g, [0, -0.03, 0], [0, -0.23, 0], 0.033, lambert(0xc23a2a)); stick(g, [0, 0, 0], [0, -0.03, 0], 0.014, M.steel);
    const geo = new THREE.ConeGeometry(0.05, 0.17, 12, 1, true); geo.translate(0, -0.085, 0);
    const mist = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    mist.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-0.1, -0.04, -0.13).normalize()); g.add(mist);
    g.userData.mist = mist;
    armAt(g, [0, -0.13, 0.04], [0.4, -0.5, 0.7]);
  }
  // グリスガン（レバーで押す型。先は、やわらかいホースと口金）。口金は、口の向きにまっすぐかぶせる。
  // 胴は、口から離して両手で持つ（片手で胴、片手でレバー）。口ごとに、口金・ホースを作り直す（aimGun）
  const gun = new THREE.Group(); gun.visible = false; dio.add(gun);
  const gunBody = new THREE.Group(); gunBody.scale.setScalar(HAND); gun.add(gunBody);      // 胴と手は、実物の大きさ。口金とホースは、口に合わせた太さ
  const gunLever = new THREE.Group(); gunLever.position.set(0, 0.036, 0); gunBody.add(gunLever);
  const GUN_B = new THREE.Vector3(0.9, 0.3, 0.25).normalize();      // 胴の向き（画面の右・上・手前で）
  const GUN_L = new THREE.Vector3(0, -1, 0).addScaledVector(GUN_B, GUN_B.y).normalize();      // レバーの側（筒の下。ネットの動画の持ち方）
  const GUN_K = new THREE.Vector3().crossVectors(GUN_B, GUN_L);
  {
    // 胴の中の向き：x＝胴の先から後ろへ、y＝レバーの側
    const local = (v) => { const w = new THREE.Vector3(...v); return [w.dot(GUN_B), w.dot(GUN_L), w.dot(GUN_K)]; };      // 画面の向き（右・上・手前）→ 胴の中の向き
    stick(gunBody, [-0.035, 0, 0], [0.03, 0, 0], 0.035, M.dark);                         // 頭
    stick(gunBody, [0.03, 0, 0], [0.3, 0, 0], 0.03, lambert(0x4d6fae));                  // 筒
    stick(gunBody, [0.3, 0, 0], [0.312, 0, 0], 0.032, M.dark);                           // 筒の尻
    stick(gunBody, [0.312, 0, 0], [0.37, 0, 0], 0.005, M.steel); stick(gunBody, [0.37, -0.02, 0], [0.37, 0.02, 0], 0.007, M.steel);      // 押し棒
    stick(gunLever, [0, 0, 0], [0.19, 0.07, 0], 0.008, M.dark); stick(gunLever, [0.19, 0.07, 0], [0.29, 0.107, 0], 0.013, M.dark);         // レバー
    armAt(gunBody, [0.09, -0.012, 0], local([-0.25, -0.5, 0.8]));                        // 筒の頭のすぐ後ろを持つ手
    armAt(gunLever, [0.245, 0.092, 0], local([0.45, -0.55, 0.6]));                       // レバーを握る手
  }
  let gunParts = [];
  // 口の先 tip へ、向き n でかぶせ、見ている向き c に合わせて胴を置く。戻り：視点に入れる点と、離れる向き
  function gunPose(tip, n, c) {
    const right = new THREE.Vector3().crossVectors(UP, c).normalize(); const up = new THREE.Vector3().crossVectors(c, right);
    const basis = new THREE.Matrix4().makeBasis(right, up, c);
    const b = GUN_B.clone().applyMatrix4(basis);
    const head = tip.clone().addScaledVector(n, 0.13 * HAND).addScaledVector(right, 0.2 * HAND).addScaledVector(up, 0.03 * HAND).addScaledVector(c, 0.1 * HAND);
    head.y = Math.max(head.y, 0.2 * HAND - drop);                                      // 下を向いた口でも、胴は地面より上で持つ
    return { tip, n, basis, b, head, frame: [tip.toArray(), head.clone().addScaledVector(b, 0.1 * HAND).toArray()], back: n.clone().multiplyScalar(0.12 * HAND).addScaledVector(c, 0.04 * HAND) };
  }
  function aimGun(pose) {
    for (const m of gunParts) { gun.remove(m); m.geometry.dispose(); }
    const { tip, n, b, head } = pose; const at = (k) => tip.clone().addScaledVector(n, k);
    const end = at(0.075); const mouth = head.clone().addScaledVector(b, -0.035 * HAND);
    const bend = at(0.19 * HAND); bend.y = Math.max(bend.y, 0.03 - drop);             // ホースは、地面にもぐらない
    const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CubicBezierCurve3(end, bend, mouth.clone().addScaledVector(b, -0.12 * HAND), mouth), 24, 0.007, 8), M.hose); hose.castShadow = true; gun.add(hose);
    gunParts = [stick(gun, at(-0.012).toArray(), at(0.045).toArray(), 0.013, M.steel), stick(gun, at(0.045).toArray(), end.toArray(), 0.007, M.steel), hose];      // 口金・口金の首・ホース
    gunBody.position.copy(head);
    gunBody.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(GUN_B, GUN_L, GUN_K).premultiply(pose.basis));
  }
  // 見通し：from から to まで、物にさえぎられないか（グリスガン・手・その口そのものは、数えない）。さえぎる物があれば、それを返す
  const sightRay = new THREE.Raycaster();
  function blocker(from, to, own) {
    dio.updateMatrixWorld(true);
    const a = dio.localToWorld(new THREE.Vector3(...from)); const d = dio.localToWorld(new THREE.Vector3(...to)).sub(a); const len = d.length();
    sightRay.set(a, d.normalize()); sightRay.near = 0.02; sightRay.far = len - 0.03;
    const list = [];
    const walk = (o) => {
      if (!o.visible || o === gun || o === handRig) return;
      if (o.isMesh && !(own && (o.userData.nip === own || (own === 'chisel' && o.name.startsWith('nipple'))))) list.push(o);
      for (const ch of o.children) walk(ch);
    };
    walk(dio);
    const hit = sightRay.intersectObjects(list, false)[0];
    return hit ? hit.object : null;
  }
  // ホースの口を回すスパナの向き：回す軸＝アームの向き、柄は手前の右へ
  const JOINT_Q = (() => {
    const D = geoNew.DIR; const y = new THREE.Vector3(D.x, D.y, 0); const x = new THREE.Vector3(D.y * 0.6, -D.x * 0.6, 0.8).normalize(); const z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  })();
  const turnY = new THREE.Quaternion();

  let shot = null;             // 動作を見せている間 { kind, id, at:[x,y,z], t0, dur, hit, view, struck }
  const acts = [];             // 見せた動作の名前（確認用）
  // 動作をする所（道具の当たる所）。押す前の状態で決める
  function workAt(kind, target, st) {
    const key = target.split(':')[1]; const h = geoNow().HOLE[key];
    if (kind === 'wipe') return [h.x, h.y, 0.272];
    if (kind === 'brush') return [h.x, h.y - 0.115, 0.252];
    if (kind === 'nut' || kind === 'nut2') {
      // 外すとき：外側 → 内側。付けるとき：内側 → 外側（外側が下）
      const outer = kindOf(st) === 'unlock' ? st.progress === 0 : st.progress === 2;
      return [h.x, h.y + (outer ? -0.134 : -0.106), 0.235];
    }
    if (kind === 'boltOut' || kind === 'boltIn') return [h.x, h.y + 0.096, 0.235];
    if (kind === 'driver') return [h.x, h.y + 0.085, 0.235];
    if (kind === 'poke') return [h.x, h.y, farStep(st) ? -0.3 : 0.3];
    if (kind === 'hammer' || kind === 'hammerRod') return [h.x, h.y, PIN.front + (kind === 'hammerRod' ? ROD_LEN : 0) - (1 - S.pinPos[key]) * 0.6];
    // ピンは、頭のある側（向こう）から入れる。押す所は、頭
    if (kind === 'push') return target === 'bush' ? [A.x, A.y, 0.285] : [h.x, h.y, -((1 - S.pinPos[key]) * 0.6 + HEAD_Z)];
    if (kind === 'gun' && st.id === 'coat') return [KEEP[key].x, HEAD_Z + PIN.front + 0.01 - drop, KEEP[key].z];
    const a = spotAt(target);
    if (kind === 'spray' || kind === 'twist' || kind === 'wrench') return [a[0], a[1], a[2] + 0.025];
    return a;
  }
  // 動作を見せる。視点を寄せ、手と道具を動かし、「効く時」に apply() を呼ぶ（そこで、拭けた・回った・抜けた、になる）
  // グリスガンの当て方。口の向き（n）：ボスの口は、それぞれの向き。立ててあるピン・寝かせたチゼルは上、立てたチゼルは重機の側。
  // 視点は、口が物に隠れずに見える向きを選ぶ（候補は workview.js の greaseViews。地面より下・物の陰は飛ばす）
  function gunShot(target, st, at, view) {
    const p = target.startsWith('nip:') ? armNow().NIP[target] : null;
    const n = p ? new THREE.Vector3(p.n.x, p.n.y, 0) : target === 'chisel' && stoodUp ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tip = new THREE.Vector3(...at).addScaledVector(n, st.id === 'coat' ? 0 : 0.012);
    const first = frameCam([[0, 0, 0]], { view }).pos; const len = Math.hypot(...first);
    const usual = first.map((v) => v / len);                                             // その段の、いつもの向き
    const tries = p ? greaseViews(p.n, Math.sign(p.z)) : [usual, ...(target === 'chisel' ? greaseViews({ x: n.x, y: n.y }, Math.sign(at[2]) || 1) : [])];
    for (const dir of tries) {
      const pose = gunPose(tip, n, new THREE.Vector3(...dir));
      const cam = frameCam(pose.frame, { dir, close: true });
      if (cam.pos[1] < 0.15 - drop) continue;                                            // 地面にもぐる
      if (blocker(cam.pos, tip.toArray(), target)) continue;                             // 物の陰になる
      return { pose, dir };
    }
    return { pose: gunPose(tip, n, new THREE.Vector3(...usual)), dir: null };
  }
  // 動作1回ぶんの入れ物。frame：視点に入れる点（グリスガンは、握っている手も入れる）。dir：視点の向きを、じかに決めたとき
  function newShot(a, target, st, dur, extra) {
    const at = workAt(a.kind, target, st); const f = focusOf(st);
    const view = stoodUp ? 'machine' : target === 'bush' ? 'front' : f && !(a.kind === 'gun' && f.view === 'rear') ? f.view : 'front';
    const g = a.kind === 'gun' ? gunShot(target, st, at, view) : null;
    if (g) aimGun(g.pose);
    return { kind: a.kind, id: target, at, frame: g ? g.pose.frame : [at], dir: g ? g.dir : null, back: g ? g.pose.back : null, t0: performance.now(), dur, hit: a.hit, view, struck: false,
      travel: target === 'bush' ? 0.03 : 0.6 / (st.count || 3), ...extra };
  }
  async function playAct(a, target, st, apply, extra = {}) {
    if (!a) return apply();
    const dur = fast ? 150 : a.ms;
    shot = newShot(a, target, st, dur, extra);
    acts.push(a.kind);
    lock = true; env.refresh();
    if (a.kind === 'wipe') sound.play('scrub', 'rag');
    else if (a.kind === 'brush') sound.play('scrub', 'wire');
    else if (['nut', 'nut2', 'wrench'].includes(a.kind)) sound.play('ratchet');
    else if (a.kind === 'spray') setTimeout(() => sound.play('hiss'), dur * 0.3);
    else if (a.kind === 'gun') setTimeout(() => sound.play('click'), dur * 0.35);
    await wait(dur * a.hit);
    const r = apply();
    shot.struck = true;
    if (!extra.quiet) sound.play(['hammer', 'hammerRod', 'push'].includes(a.kind) ? 'thud' : 'click');
    await wait(dur * (1 - a.hit));
    shot = null; lock = false;
    return r;
  }
  // 手と道具を、今の進みに合わせて置く（毎コマ）
  function poseAct() {
    for (const g of Object.values(kit)) g.visible = false;
    gun.visible = false; handRig.visible = !!shot;
    if (!shot) return;
    const u = shot.freeze !== undefined ? shot.freeze : Math.min(1, (performance.now() - shot.t0) / shot.dur);
    const hit = shot.hit; const [x, y, z] = shot.at;
    const away = Math.max(1 - ease(u / 0.22), ease((u - 0.86) / 0.14));      // 近づく → はたらく → 離れる
    const w = Math.max(0, Math.min(1, (u - 0.22) / 0.64));                    // はたらいている間の進み（0〜1）
    const on = 1 - away;
    // 手と道具は、実物の大きさ（HAND 倍）。向こう側から見ているときは、向こうから手を出す（zs＝−1。形も、手前・向こうを入れ替える）
    const zs = shot.view === 'far' ? -1 : 1; const K = HAND;
    const show = (name, px, py, pz) => { const g = kit[name]; g.visible = true; g.position.set(px, py, pz); g.rotation.set(0, 0, 0); g.scale.set(K, K, K * zs); return g; };
    const near = (name) => show(name, x + 0.1 * K * away, y - 0.06 * K * away, z + 0.25 * K * away * zs);
    const k = shot.kind;
    if (k === 'wipe') { const g = near('rag'); g.position.x += 0.045 * Math.cos(w * Math.PI * 6) * on; g.position.y += 0.035 * Math.sin(w * Math.PI * 6) * on; }
    else if (k === 'brush') { const g = near('brush'); g.position.y += 0.035 * Math.sin(w * Math.PI * 8) * on; }
    else if (k === 'nut' || k === 'nut2') {
      near('wrench').rotation.y = -0.6 + 0.4 * Math.sin(w * Math.PI * 6) * on;
      if (k === 'nut2') show('wrench2', x - 0.1 * K * away, y + 0.028 - 0.06 * K * away, z + 0.25 * K * away).rotation.y = Math.PI + 0.6;
    } else if (k === 'wrench') near('wrench').quaternion.copy(JOINT_Q).multiply(turnY.setFromAxisAngle(UP, 0.35 * Math.sin(w * Math.PI * 6) * on));
    else if (k === 'boltOut') {
      // ボルトの頭をつまみ、上へ抜く
      const a = 1 - ease(u / 0.3); const up = shot.struck ? ease((u - hit) / (1 - hit)) : 0;
      show('grip', x + 0.1 * K * a + 0.06 * up, y + 0.27 * up, z + 0.25 * K * a + 0.1 * up).userData.held.visible = shot.struck;
    } else if (k === 'boltIn') {
      // ボルトを持って来て、上から通す
      const a = shot.struck ? 0 : 1 - ease(u / hit); const back = shot.struck ? away : 0;
      show('grip', x + 0.08 * a + 0.1 * K * back, y + 0.3 * a, z + 0.12 * a + 0.25 * K * back).userData.held.visible = !shot.struck;
    } else if (k === 'hammer' || k === 'hammerRod') {
      // 振りかぶって、叩く。叩いたあとは、少しはね返る
      const top = shot.light ? 0.4 : 0.95; const t1 = hit * 0.62;
      const swing = u < t1 ? ease(u / t1) : u < hit ? 1 - ((u - t1) / (hit - t1)) ** 2 : 0.22 * ease((u - hit) / 0.2);
      show('hammer', x + 0.28 * K, y, z + 0.06 * K).rotation.y = top * swing;
    } else if (k === 'push') {
      // 手のひらを当てて、押し込む
      const a = shot.struck ? 0 : 1 - ease(u / hit);
      const go = shot.struck ? ease((u - hit) / 0.22) : 0; const back = ease((u - 0.86) / 0.14);
      show('palm', x + 0.04 * K * a, y, z + zs * (0.14 * K * a - shot.travel * go + 0.2 * K * back));
    } else if (k === 'driver') { const g = show('driver', x, y + 0.14 * K * away, z); g.rotation.z = 0.16 * Math.sin(w * Math.PI * 6) * on; }
    else if (k === 'poke') { const a = shot.struck ? 1 - ease((u - hit) / (1 - hit)) : ease(u / hit); show('shino', x, y, z + zs * (0.1 - 0.3 * a) * K); }
    else if (k === 'spray') { const g = show('can', x + (0.1 + 0.08 * away) * K, y + 0.04 * K, z + (0.13 + 0.2 * away) * K); g.userData.mist.visible = u > 0.3 && u < 0.78; g.userData.mist.scale.setScalar(0.9 + 0.15 * Math.sin(u * 70)); }
    else if (k === 'twist') { const g = near('grip'); g.userData.held.visible = false; g.rotation.z = 0.5 * Math.sin(w * Math.PI * 4) * on; }
    else if (k === 'lever') { const g = near('grip'); g.userData.held.visible = false; g.rotation.z = -0.5 * ease((u - 0.3) / 0.4) * on; }
    else if (k === 'ring') {
      // ゴムをつまんで、動かす（行き先は、ゴムの今の行き先）
      const goal = shot.struck ? ringShown().userData.goal : null; const m = goal ? ease((u - hit) / 0.3) : 0;
      const to = goal ? [goal.x, goal.y, goal.z] : shot.at;
      const g = show('grip', x + (to[0] - x) * m + 0.1 * K * away, y + (to[1] - y) * m - 0.06 * K * away, z + (to[2] - z) * m + 0.25 * K * away); g.userData.held.visible = false;
    } else if (k === 'gun') {
      // グリスガンを口へ寄せて、レバーを握る。グリスは、握ったあとに出る
      const off = Math.max(1 - u / 0.25, u > 0.85 ? (u - 0.85) / 0.15 : 0, 0);
      // 口の向きに沿って寄せ、まっすぐかぶせる（口金・ホース・胴の置き方は、aimGun で決めてある）
      gun.position.copy(shot.back).multiplyScalar(off);
      gun.visible = true;
      gunLever.rotation.z = u > 0.3 && u < 0.85 ? -0.26 * Math.abs(Math.sin((u - 0.3) / 0.55 * Math.PI * 2)) : 0;
    }
  }
  // 抜け止めは、ノックボルト式：ボルトを、カラーとピンに通して、ナット2個（ダブルナット）で止める
  const locks = {}; const nuts = {};
  for (const p of ['arm', 'link']) {
    const c = geoOld.HOLE[p];      // 置く所は、毎コマ、今の置き方の穴に合わせる（sync）
    const lk = new THREE.Group(); lk.position.set(c.x, c.y, KNOCK.z);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8), M.brass); pin.rotation.z = 0.7; lk.add(pin);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), M.brass); loop.position.set(-0.085, 0.1, 0.012); lk.add(loop);
    lk.userData.loop = loop;
    dio.add(lk); locks[p] = lk;
    const nt = new THREE.Group(); nt.position.set(c.x, c.y, KNOCK.z);
    // ロックボルトは上から通す。頭が上、ナット2個は下（ナットがゆるんで落ちても、ボルトは残る）
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(KNOCK.r, KNOCK.r, 0.27, 8), M.pin); bolt.position.y = -0.035; nt.add(bolt);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 6), M.steel); head.position.y = 0.096; nt.add(head);
    const list = [-0.106, -0.134].map((y) => { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 6), M.steel); n.position.y = y; nt.add(n); return n; });
    dio.add(nt); nuts[p] = { group: nt, list };
  }
  // ゴム（Oリング）。アーム側のボスの両わき
  const rings = [0.16, -0.16].map((z) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.013, 8, 22), M.rubber); dio.add(r); r.userData.z = z; return r; });
  // 油圧ホース（Zフォーク・ブレーカー）：アームの口・バルブと、アタッチメントの口から来るホース
  const hoses = {};
  if (hosed) {
    const g = geoNew; const armGroup = armNew.group;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const i of [1, 2]) {
      const jp = g.JOINT[i]; const vp = g.VALVE[i];
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 6), M.dirty); joint.rotation.z = g.angle - Math.PI / 2; joint.position.set(jp.x, jp.y, 0.165); armGroup.add(joint);
      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), M.steel); valve.position.set(vp.x, vp.y, 0.16); valve.rotation.z = g.angle; armGroup.add(valve);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.028, 0.02), lambert(0xd8281e)); lever.position.set(vp.x, vp.y, 0.2); armGroup.add(lever);
      armGroup.add(bar(jp, vp, 0.03, 0.03, M.steel, 0.16));
      // ホース：アタッチメントの口から出る。つなぐ前は地面に垂らしてあり、つなぐと、アームの重機の側を上がって、アームの口へ行く
      const q = newAtt.userData.ports[i]; const b = V(q.x, q.y, q.z);
      const end = V(jp.x - g.DIR.x * 0.07, jp.y - g.DIR.y * 0.07, 0.19);
      const curve = (pts) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.022, 8), M.hose);
      const k = i - 1;
      const loose = curve(version === 'fork'
        ? [b, V(b.x - 0.02, b.y + 0.03, 0.5), V(b.x - 0.12 + 0.1 * k, 0.15, 0.72), V(b.x - 0.25 + 0.2 * k, 0.03, 0.95 + 0.06 * k)]
        // ブレーカー：口は、取付板の間の胴の上。板の間を上がり、斜めの縁を越えて、手前へ垂らしてある
        : [b, V(b.x - 0.05, b.y + 0.25, 0.06), V(-0.45, 1.02, 0.12), V(-0.62, 0.8, 0.3), V(-0.7 - 0.05 * k, 0.3, 0.42), V(-0.74 + 0.12 * k, 0.03, 0.6 + 0.07 * k)]);
      const on = curve(version === 'fork'
        ? [b, V(b.x - 0.04, b.y + 0.06, 0.52), V(-0.5 + 0.06 * k, 0.62, 0.5), V(-0.44 + 0.04 * k, 1.05, 0.36), V(end.x - 0.07, end.y - 0.22, 0.27), end]
        : [b, V(b.x - 0.03, b.y + 0.22, 0.06), V(-0.42 - 0.05 * k, 1.12, 0.1), V(end.x - 0.16, end.y - 0.32, 0.22), end]);
      on.castShadow = true; loose.castShadow = true;
      dio.add(loose, on);
      const drip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), M.oil); drip.position.set(jp.x - g.DIR.x * 0.03, jp.y - 0.07, 0.19); drip.scale.y = 1.5; armGroup.add(drip);
      hoses[i] = { joint, lever, loose, on, drip };
    }
  }
  // 相番者（ピンを見る役。向こう側に立つ）
  const mate = env.makePerson();
  // 人は、実物の大きさ（HAND 倍）。自分が向こう側へ回っている間（ピンを入れる・穴を合わせる）は、相番者が手前に来る
  let mateFar = true;
  const placeMate = (far) => { mateFar = far; mate.place(VIEW_AT.x + 0.35, 0, VIEW_AT.z + (far ? -1.25 : 1.25) * HAND, far ? Math.PI : 0); };
  placeMate(true); mate.root.scale.setScalar(HAND);
  mate.setPose('work');
  root.add(mate.root);

  // ---- 状態 ----
  let phase = 'idle';          // 'idle'（オペが乗る前）｜'working'｜'stopping'｜'readyA'｜'moving'｜'readyB'｜'readyLeak'｜'done'
  let size = 'big';            // 合図の大きさ
  let lock = false;            // 動きの途中（操作を受けない）
  let workT = 0; let workI = 0;
  let leakSeen = false;
  let stoodUp = false;         // ブレーカーを立てて、チゼルを押し付けてあるか（チゼルにグリスを入れる段から、試し打ちまで）
  let standSet = null;         // そのときに見せる、立てた姿（付け終えた姿の写し）
  let peer = false;            // 穴をのぞき込んでいるか（穴を合わせる段。合図は、のぞき込んでいる間だけ出す）
  let jawGoal = 0; let jawNow = 0;
  const queue = [];            // 重機の動きの並び：{ to, then }
  const idxOf = (id) => S.steps.findIndex((s) => s.id === id);
  const armIdx = idxOf('align:arm');
  const bringIdx = idxOf('bring');
  // ゴムパッキンを外す段：アームは上がって次のアタッチメントへ行ったあと。外したバケットの所へ戻って外す
  const ringTime = () => !!S.step && S.step.id === 'ringOff';
  // 押す所にするゴムパッキン：外す段では、手前から見える向こう側の耳の物（手前の耳の物は、板の裏に隠れる）
  const ringShown = () => rings[ringTime() || (!!S.step && S.step.id === 'ringOn') ? 1 : 0];
  // 今、次のアタッチメントを付けている所か（そのときは、次のアタッチメントの置き方の穴・アームになる）
  const isInstall = () => S.attached !== 'old' && !ringTime();
  const armNow = () => (isInstall() ? armNew : armOld);
  const geoNow = () => armNow().g;
  const group = () => (S.attached === 'old' || ringTime() ? 'remove' : S.step && ['recheck', 'leak'].includes(S.step.id) ? 'after' : 'install');
  const stand = () => (phase === 'readyA' || (phase === 'readyB' && ringTime()) ? STAND.a : phase === 'readyB' || phase === 'readyLeak' ? STAND.b : null);
  const nearStand = () => { const s = stand(); return !!s && Math.hypot(walker.pos.x - s.x, walker.pos.z - s.z) < STAND_REACH; };
  const hoeDist = () => Math.hypot(walker.pos.x - HOE.x, walker.pos.z - HOE.z);
  const inView = () => env.mode() === 'jobview';
  const kindOf = (st) => st.id.split(':')[0];
  const hasAny = (ids) => ids.some((id) => env.hasTool(id));

  function run(steps, then) { for (const to of steps) queue.push({ to }); queue[queue.length - 1].then = then; }

  // ブレーカーを立てた姿：付け終えた今の姿（本体・アーム・ピン・ロックボルト・ナット・ホース）を写して、アームごと90度起こす。りん木は地面に残る
  const STOOD = version === 'breaker' ? standUp(newAtt.userData.tip) : null;
  const standParts = () => [armNew.group, ...Object.values(pins), ...Object.values(locks), ...Object.values(nuts).map((n) => n.group), ...bushes, ...rings, ...Object.values(hoses).flatMap((h) => [h.on, h.loose])];
  function makeStandSet() {
    const set = new THREE.Group();
    const body = newAtt.clone(true);
    for (const c of [...body.children]) if (c.name === 'rest') body.remove(c);
    set.add(body);
    for (const o of standParts()) if (o.visible) set.add(o.clone(true));
    set.rotation.z = STOOD.turn; set.position.set(STOOD.offset.x, STOOD.offset.y, 0);
    return set;
  }
  // 場内でも、立てて押し付けた姿にする（オペが立ててくれた）
  const tipDown = () => (A.x - newAtt.userData.tip.x) * WORLD_SCALE;      // チゼルの先が地面に着く、ピンの高さ
  const PRESSED = () => ({ u: 2.2, v: tipDown() - HOE_DIM.pivotY, tilt: STRIKE_TILT });
  function hangNew() { rig.arm.add(newNode); newNode.position.set(HOE_DIM.arm, 0, 0); newNode.rotation.set(0, 0, 0); newNode.scale.setScalar(1); rig.node = newNode; }
  function standNow() {
    stoodUp = true;
    hangNew(); Object.assign(rig.pose, PRESSED()); Object.assign(rig.goal, PRESSED()); rig.apply();
    scene.cut(); env.refresh();
  }

  // 手元の画面を、今の状態に合わせる
  function sync(dt) {
    const st = S.step; const id = st ? st.id : '';
    const install = isInstall();
    if (!st || st.kind !== 'align') peer = false;
    oldAtt.visible = !install; newAtt.visible = install;
    const arm = install ? armNew : armOld; const geo = arm.g; const armGroup = arm.group; const linkGroup = arm.link;
    if (armOld !== armNew) (install ? armOld : armNew).group.visible = false;
    // ゴムパッキンを外すときは、アームはもう上がって、ここには無い。付けるときも、アームを下ろしてもらうまでは、ここには無い
    armGroup.visible = !ringTime() && !(install && S.index <= bringIdx);
    // バケットを置いているときは、地面を下げる（バケットの深さの分）
    drop = !install || version === 'bucket' ? DROP : 0;
    if (mateFar === farNow()) placeMate(!mateFar);
    floor.position.y = -drop; mate.root.position.y = -drop;
    if (floor.userData.pail) floor.userData.pail.visible = env.carrying();
    // アームとリンクのずれ
    let ax = 0; let ay = 0; let lx = 0;
    if (install) {
      if (st && st.kind === 'align' && st.pin === 'arm') { ax = S.off.x; ay = S.off.y; } else if (S.index < armIdx) { ax = S.plan.off.arm.x; ay = S.plan.off.arm.y; }
      if (id === 'align:link') lx = S.off.x; else if (S.pins.link !== 'in' && id !== 'insert:link') lx = S.plan.off.link.x;
    }
    const k = Math.min(1, dt * 7);
    armGroup.position.x += (ax * OFF_VIS - armGroup.position.x) * k; armGroup.position.y += (ay * OFF_VIS - armGroup.position.y) * k;
    // リンク：付けるときは穴のずれ。外すときは、リンク側を抜いたあとで縮めて逃がす
    const away = !install && S.relieved;
    linkGroup.position.x += ((away ? -0.1 : lx * OFF_VIS) - linkGroup.position.x) * k; linkGroup.position.y += ((away ? 0.13 : 0) - linkGroup.position.y) * k;
    for (const p of ['arm', 'link']) {
      const g = pins[p]; const c = geo.HOLE[p];
      locks[p].position.set(c.x, c.y, KNOCK.z); nuts[p].group.position.set(c.x, c.y, KNOCK.z);
      // 抜くときは、手前（カラーの側）から叩いて、向こう（頭の側）へ抜く。入れるときは、向こう（頭の側）から入れる
      let where = 'lie';
      if (S.pins[p] === 'in' || id === 'insert:' + p) {
        // 叩かれた・押されたときは、なめらかに動く
        const out = (1 - S.pinPos[p]) * 0.6; const pz = -out; where = install ? 'holeNew' : 'holeOld';
        g.rotation.set(0, 0, 0); g.position.set(c.x, c.y, g.userData.where === where && dt < 1 ? g.position.z + (pz - g.position.z) * Math.min(1, dt * 14) : pz);
      } else if (S.kept[p] === 'stand') { where = 'stand'; g.rotation.set(-Math.PI / 2, 0, 0); g.position.set(KEEP[p].x, HEAD_Z - drop, KEEP[p].z); }      // 頭を下にして立てる
      else { g.rotation.set(0, Math.PI / 2, 0); g.position.set(0.85, PIN.head.r - drop, 1.15); }
      // カラー：ピンが入り切っている間は、ピンの先にはまっている。それ以外は、ウエスの上
      const cl = collars[p]; const fit = S.pins[p] === 'in' && S.pinPos[p] > 0.9;
      if (fit) { cl.rotation.set(0, 0, 0); cl.position.set(c.x, c.y, EAR.in + EAR.t + COLLAR.len / 2); }
      else { cl.rotation.set(Math.PI / 2, 0, 0); cl.position.set(KEEP[p].x - 0.22, COLLAR.len / 2 - drop, KEEP[p].z + 0.16); }
      g.userData.where = where;
      g.userData.coat.visible = install && S.coated[p];
      // 汚れ：外す前のバケットだけ。拭いたら・磨いたら、無くなる
      mud[p].visible = !install && !S.wiped[p] && S.pins[p] === 'in';
      grime[p].visible = !install && !S.brushed[p] && S.locks[p];
      // 抜け止めは、ロックボルトとナット。ボルトが通っていれば見せ、ナットは掛かっている数だけ（内側 → 外側）
      locks[p].visible = false;
      nuts[p].group.visible = S.locks[p];
      nuts[p].list.forEach((n, i) => { n.visible = i < S.nuts[p]; });
    }
    for (const b of bushes) b.visible = install && version === 'fork' && S.bushed;
    // 突き棒：抜くときは、1発目を直接叩いたあとで当てる
    rod.visible = id.startsWith('drive:') && st.progress >= 1;
    if (rod.visible) { const p = id.slice(6); rod.position.set(geo.HOLE[p].x, geo.HOLE[p].y, PIN.front - (1 - S.pinPos[p]) * 0.6 + ROD_LEN / 2); }
    // ゴム（Oリング）：外すバケットは、アームとバケットの間にある → アームが上がると、耳の板の内側に残る → つまんで外す。
    // 付けるバケットは、置いてある → アームが来る前に、耳の板の内側（ピン穴の口）へ付ける。アームが下りると、アームとバケットの間に入る
    const ringState = (install ? 'n:' : 'o:') + (install ? S.rings : S.oldRing !== 'seated' ? 'taken' : ringTime() ? 'left' : 'seated');
    for (const r of rings) {
      r.visible = !install || version === 'bucket';
      const goal = r.userData.goal || (r.userData.goal = new THREE.Vector3());
      if (ringState.endsWith('seated')) { r.rotation.set(0, 0, 0); goal.set(A.x + armGroup.position.x, A.y + armGroup.position.y, r.userData.z); }
      else if (ringState === 'o:left') { r.rotation.set(0, 0, 0); goal.set(A.x, A.y, r.userData.z > 0 ? 0.15 : -0.15); }
      else if (ringState === 'o:taken') { r.rotation.set(Math.PI / 2, 0, 0); goal.set(A.x + 0.02, A.y + 0.34, r.userData.z > 0 ? 0.02 : -0.01); }
      else if (ringState === 'n:set') { r.rotation.set(0, 0, 0); goal.set(A.x, A.y, r.userData.z > 0 ? 0.15 : -0.15); }
      else { r.rotation.set(Math.PI / 2, 0, 0); goal.set(0.06 + (r.userData.z > 0 ? 0.12 : -0.1), H - 0.2 + 0.016, 0.31); }
      // 手で動かしたときは、なめらかに動く。バケットが替わったときは、すぐ置き直す
      if (r.userData.state && r.userData.state[0] === ringState[0] && dt < 1) r.position.lerp(goal, Math.min(1, dt * 9)); else r.position.copy(goal);
      r.userData.state = ringState;
    }
    poseAct();
    for (const [nid, blob] of Object.entries(arm.nips)) blob.visible = install && S.greased.has(nid);
    for (const i of [1, 2]) {
      const h = hoses[i]; if (!h) continue;
      const show = install;
      h.joint.visible = show; h.lever.visible = show;
      h.joint.material = S.hoses[i].clean ? M.steel : M.dirty;
      h.on.visible = show && S.hoses[i].thread; h.loose.visible = show && !S.hoses[i].thread && !peer;      // のぞき込む間は、手前に垂れたホースをよける
      const lz = geoNew.angle + (S.valves[i] ? 0 : Math.PI / 2);
      h.lever.rotation.z = dt < 1 ? h.lever.rotation.z + (lz - h.lever.rotation.z) * Math.min(1, dt * 9) : lz;
      h.drip.visible = leakSeen && S.leaking === i;
    }
    // Zフォーク：爪の開きと、裏返し（手元の画面と、場内の両方）
    for (const m of [newAtt, newNode.userData.model]) {
      if (!m) continue;
      if (m.userData.setJaw) m.userData.setJaw(jawNow);
      if (m.userData.setFlip) m.userData.setFlip(S.flipped);
    }
    // ブレーカーを立てている間：寝かせた姿は隠して、立てた姿を見せる（りん木は、そのまま地面に見せる）
    const up = stoodUp && install;
    if (up && !standSet) { standSet = makeStandSet(); dio.add(standSet); }
    if (standSet) standSet.visible = up;
    if (up) for (const o of standParts()) o.visible = false;
    if (STOOD) for (const c of newAtt.children) c.visible = c.name === 'rest' || !up;
  }

  // 押す所の印を置く所（手元の画面の中の、物そのものの位置）
  // ピンを入れる段・穴を合わせる段は、向こう側（ピンの頭の側。重機の左）から見る
  function farStep(st) { return !!st && !stoodUp && (focusOf(st) || {}).view === 'far'; }
  function farNow() { return shot ? shot.view === 'far' : farStep(S.step); }
  function spotAt(target) {
    // ピンにグリスを塗る段：印は、立ててあるピンの所に出す
    if (S.step && S.step.id === 'coat') { const k = KEEP[target.slice(4)]; return [k.x, 0.43 - drop, k.z]; }
    if (target.startsWith('pin:')) { const h = geoNow().HOLE[target.slice(4)]; return [h.x, h.y, farStep(S.step) ? -HEAD_Z - 0.01 : 0.27]; }
    if (target.startsWith('lock:')) { const h = geoNow().HOLE[target.slice(5)]; return [h.x, h.y - 0.12, 0.25]; }
    if (target === 'ring') { const p = ringShown().position; return [p.x, p.y, p.z]; }
    if (target === 'chisel') { const n = newAtt.userData.nipple; const at = [n.x, n.y, n.z]; return stoodUp ? STOOD.point(at) : at; }
    if (target === 'bush') return [A.x, A.y, 0.28];
    if (target.startsWith('nip:')) { const n = armNow().NIP[target]; return [n.x + n.n.x * NIP_TIP + n.g.position.x, n.y + n.n.y * NIP_TIP + n.g.position.y, n.z]; }
    const i = Number(target.slice(-1));
    if (target.startsWith('joint:')) return [geoNew.JOINT[i].x, geoNew.JOINT[i].y, 0.18];
    return [geoNew.VALVE[i].x, geoNew.VALVE[i].y, 0.2];
  }
  const labelOf = (target) => {
    if (target.startsWith('lock:')) {
      const p = target.slice(5);
      if (S.step && kindOf(S.step) === 'hole') return T.TARGET['hole:' + p];
      if (S.step && S.step.id === 'brush') return T.TARGET['thread:' + p];
      // ロックボルト：外すときは「外側のナット → 内側のナット → ボルト」、付けるときは「ボルト → 内側のナット → 外側のナット」
      if (S.attached === 'old') { if (S.nuts[p] === 2) return T.TARGET['nutOut:' + p]; if (S.nuts[p] === 1) return T.TARGET['nutIn:' + p]; }
      else if (S.locks[p]) return T.TARGET[(S.nuts[p] === 0 ? 'nutIn:' : 'nutOut:') + p];
    }
    return T.TARGET[target] || T.TARGET[target.split(':')[0]];
  };
  async function reply(who, text, ms = 500) { lock = true; await beat(ms); ui.bubble(who, text); lock = false; env.refresh(); }

  // 物の札を押した
  async function tap(target) {
    const st = S.step;
    if (!st) return;
    const hand = env.hand();
    if (kindOf(st) === 'drive' && target === st.target && env.lack('rod')) return;
    // ダブルナットは、スパナ2丁で回す（内側を押さえて、外側を回す）。モンキーを手に持っていても、押さえるスパナが要る
    if (st.tool === 'nut' && target === st.target && env.lack('wrench2')) return;
    const r = S.tap(target, hand, true);       // 下見：できるかどうかだけ
    if (r.mistake) { await env.wrong(S.tap(target, hand).mistake); return; }
    if (r.need) {
      const action = { hammer: 'drive', driver: 'unlock', grease: 'grease', cleaner: 'clean', spanner: 'hose', nut: 'nut', brush: 'brush', waste: 'wipe' }[r.need];
      if (!hasAny(USES[r.need])) { env.lack(action); return; }
      const want = USES[r.need].find((id) => env.hasTool(id));
      ui.toast(T.needHand(T.HAND_LABEL[want]));
      ui.hintHand(want);      // 絵の並びのどれかを、光らせて教える
      return;
    }
    if (r.note) { env.note(r.note); return; }
    if (!r.ok) return;
    // 動作を見せて、「効く時」に本番（拭けた・回った・抜けた）
    const done = await playAct(actionOf(st, target), target, st, () => S.tap(target, hand));
    if (done.fixed) env.note('leakFixed');
    // ゴムパッキンを外したら、外したバケットの所は終わり。次のアタッチメントの所へ歩く
    if (st.id === 'ringOff' && done.ok) { await beat(500); env.exitView(); }
    env.refresh();
  }
  // オペへの指示：必ず手を挙げる（手元の画面では、自分の右手が画面に上がる。歩いているときは、自分の人形が手を挙げる）
  const raises = [];           // 手を挙げた訳（確認用）
  let raiseUntil = 0; let raiseNow = 0;
  function raise(why, ms = 1300) { raises.push(why); raiseUntil = performance.now() + (fast ? 250 : ms); }
  const eye = scene.three.camera;
  if (!eye.parent) three.add(eye);
  const raiseArm = new THREE.Group(); raiseArm.visible = false; eye.add(raiseArm);
  {
    stick(raiseArm, [0.07, -0.55, 0.08], [0, -0.07, 0], 0.05, M.sleeve, 0.04);
    stick(raiseArm, [0, -0.075, 0], [0, -0.02, 0], 0.044, M.glove);
    block(raiseArm, 0.09, 0.1, 0.03, M.glove, 0, 0.03, 0);
    for (const [fx, fh] of [[-0.034, 0.07], [-0.011, 0.085], [0.012, 0.08], [0.034, 0.065]]) block(raiseArm, 0.019, fh, 0.024, M.glove, fx, 0.08 + fh / 2, 0);
    block(raiseArm, 0.022, 0.06, 0.024, M.glove, -0.06, 0.03, 0).rotation.z = 0.6;
  }

  const job = {
    root, S, rig, acts, raises,
    // 確認用：動作の途中（at：0〜1）の姿を、しばらく止めて見せる
    peek(target, at = 0.5, ms = 4000) {
      const st = S.step; const a = actionOf(st, target); if (!a) return false;
      shot = newShot(a, target, st, ms, { struck: at >= a.hit, freeze: at });
      const mine = shot; setTimeout(() => { if (shot === mine) shot = null; }, ms);
      return a.kind;
    },
    peekRaise(ms = 4000) { raiseUntil = performance.now() + ms; },
    // 確認用：押す所の、場面の座標
    get armShown() { return armNow().group.visible; },
    // 確認用：ブレーカーを立てて見せているか。立てた姿の大きさ（手元の画面）
    get stood() { return stoodUp; },
    get standBox() { if (!standSet || !standSet.visible) return null; standSet.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(standSet.children[0]); return { minY: b.min.y, maxY: b.max.y, wide: b.max.x - b.min.x }; },
    layout,
    // 確認用：場内に置いてある次のアタッチメントの大きさ（m）
    get newBox() { newNode.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(newNode); return { minY: b.min.y, maxY: b.max.y, lenX: b.max.x - b.min.x, lenZ: b.max.z - b.min.z }; },
    get flipShown() { const m = newAtt.userData; return m.setFlip ? newAtt.children[0].children[0].rotation.x !== 0 : null; },
    spotWorld(target) { const a = spotAt(target); return [VIEW_AT.x + a[0], a[1], VIEW_AT.z + a[2]]; },
    get raised() { return raiseNow; },
    get acting() { return shot ? shot.kind : null; },
    // 確認用：今の視点から、押す所（グリスの口）が、物に隠れずに見えているか。隠れていれば、隠している物の名前
    sightOf(target) { eye.updateMatrixWorld(); const e = dio.worldToLocal(eye.getWorldPosition(new THREE.Vector3())); const o = blocker(e.toArray(), spotAt(target), target); return { seen: !o, by: o ? o.name || o.parent.name || o.geometry.type : '', eye: e.toArray(), picked: !!(shot && shot.dir) }; },
    // オペが運転席に着いた：重機が動き始める
    setBoarded() { if (phase === 'idle') { phase = 'working'; env.refresh(); } },
    boarded: () => phase !== 'idle',
    hoeMoving: () => phase === 'working' || queue.length > 0,
    engineOn: () => phase !== 'idle',
    busy: () => lock || queue.length > 0,
    done: () => S.done,
    get phase() { return phase; },
    get size() { return size; },
    get peer() { return peer; },

    // 歩いているときの帯
    walkKey() {
      if (S.done) return 'report';
      if (phase === 'idle') return 'board';
      if (phase === 'working') return null;
      if (phase === 'readyA') return 'goA';
      if (phase === 'readyB' && ringTime()) return 'goRing';
      if (phase === 'readyB' || phase === 'readyLeak') return 'goB';
      return 'moving';
    },
    label() {
      if (inView() && S.step) return T.STEP[S.step.id];
      const w = job.walkKey();
      return w ? T.WALK_STEP[w] : T.STEP.stop;
    },
    chip: () => (phase === 'idle' || S.done ? '' : T.CHIP[group()]),
    helpCtx() {
      if (inView() && S.step) return { step: S.step.id, ring: !!S.step.needRing };
      const w = job.walkKey();
      return w ? { walk: w } : { step: 'stop' };
    },
    key: () => phase + '|' + S.index + '|' + nearStand() + '|' + (phase === 'working' && hoeDist() < SIGNAL_RANGE) + '|' + size + '|' + lock + '|' + leakSeen + '|' + S.rings + '|' + S.leaking + '|' + peer + '|' + S.clips.link + S.clips.arm + S.locks.link + S.locks.arm + S.oldRing + S.nuts.link + S.nuts.arm + S.holes.link + S.holes.arm + S.bushed + S.coated.link + S.coated.arm,

    walkButtons() {
      if (lock) return [];
      if (phase === 'working' && hoeDist() < SIGNAL_RANGE) return [{ event: 'j:stop', label: T.BUTTON.sigStop, kind: 'signal' }];
      if (nearStand()) return [{ event: 'j:enter', label: T.BUTTON.enter, kind: 'signal' }];
      return [];
    },
    viewButtons() {
      const st = S.step;
      if (!st || lock) return [];
      if (st.kind === 'choice') return st.options.map((o) => ({ event: 'j:choose:' + o.id, label: T.CHOICE[st.id][o.id] }));
      if (st.kind === 'free') return [{ event: 'j:feel', label: T.BUTTON.feel }, { event: 'j:proceed', label: T.BUTTON.pullOut, kind: 'signal' }];
      // 穴を合わせる：のぞき込んでいる間は、確かめる（指・シノ）。顔を上げてから、ピンを入れる
      if (st.kind === 'align') return peer ? [{ event: 'j:probe:finger', label: T.BUTTON.probeFinger }, { event: 'j:probe:shino', label: T.BUTTON.probeShino }, { event: 'j:peer', label: T.BUTTON.peerOff }] : [{ event: 'j:peer', label: T.BUTTON.peer, kind: 'signal' }, { event: 'j:proceed', label: T.BUTTON.insertPin }];
      if (st.id === 'lift') return [{ event: 'j:lift', label: T.BUTTON.liftSig, kind: 'signal' }];
      if (st.id === 'bring') return [{ event: 'j:bring', label: T.BUTTON.bringSig, kind: 'signal' }];
      if (st.id === 'test') return [{ event: 'j:test', label: T.BUTTON.testSig, kind: 'signal' }];
      if (st.kind === 'leak') return [{ event: 'j:check', label: T.BUTTON.leakCheck }, { event: 'j:touch', label: T.BUTTON.leakTouch }, { event: 'j:finish', label: T.BUTTON.leakDone, kind: 'signal' }];
      return [];
    },
    // 左に並べる、合図のボタン
    viewPanel() {
      const st = S.step;
      if (!st || lock) return null;
      const sig = (dir) => ({ event: 'j:sig:' + dir, label: T.SIGNAL[dir], on: false });
      if (st.kind === 'free') return [sig('up'), sig('down')];
      if (st.kind !== 'align' || !peer) return null;       // 合図は、穴をのぞき込んでいる間だけ
      const items = [{ event: 'j:size', label: T.SIGNAL.size[size], on: size === 'big' }];
      if (st.axes.includes('y')) items.push(sig('up'), sig('down'));
      if (st.axes.includes('x')) items.push(sig('fwd'), sig('back'));
      return items;
    },
    handItems: () => HAND_ORDER.filter((id) => env.hasTool(id)).map((id) => ({ id, label: T.HAND_LABEL[id] })),
    viewMarks() {
      if (lock || shot || !S.step) return [];
      // 文字の札は出さない。押す所そのものに、光る丸を出す（名前は、読み上げと長押しのために持たせるだけ）
      return S.spots().map(({ target, done, left, tag }) => {
        const a = spotAt(target);
        const p = scene.screenOf(VIEW_AT.x + a[0], a[1], VIEW_AT.z + a[2]);
        if (done) return { id: 'd:' + target, x: p.x, y: p.y, text: T.MARK.done, kind: 'spot-done' };
        return { id: 'm:' + target, x: p.x, y: p.y, text: left ? String(left) : '', kind: 'spot', event: 'j:tap:' + target, name: labelOf(target), tag: tag ? T.SIDE[target.split(':')[1]] : '' };
      });
    },
    marks: () => [],
    camera() {
      // 穴をのぞき込む：ピンを入れる側から、穴の正面に顔を寄せる
      if (peer && S.step && S.step.kind === 'align') { const h = geoNow().HOLE[S.step.pin]; return { pos: [VIEW_AT.x + h.x, h.y + 0.012, VIEW_AT.z - 0.6], look: [VIEW_AT.x + h.x, h.y, VIEW_AT.z] }; }
      // どの作業も、目の前に視点が来る：動作の間はその所へ寄り、ふだんは、その段で押す所・確かめる所を正面に入れる
      const f = shot ? null : focusOf(S.step);
      const up = stoodUp && isInstall();
      const c = shot ? frameCam(shot.frame, { view: shot.view, dir: shot.dir, close: true }) : up ? CAMS.stand : f ? frameCam(f.targets.map(spotAt), { view: f.view }) : drop ? CAMS.deep : lying && isInstall() ? CAMS[layout] : CAMS.main;
      return { pos: [VIEW_AT.x + c.pos[0], c.pos[1], VIEW_AT.z + c.pos[2]], look: [VIEW_AT.x + c.look[0], c.look[1], VIEW_AT.z + c.look[2]] };
    },
    // 吹き出しを出す所（手元の画面）
    screenOf(who, rect) {
      // 押す所（ピンのまわり）にかぶらない所へ出す：相番者＝右上、オペ＝左（重機の側）、自分＝左下
      if (who === 'partner') return { x: rect.right - 108, y: rect.top + 84, align: 'right' };
      if (who === 'hoe') return { x: rect.left + 12, y: rect.top + 122, align: 'left' };
      return { x: rect.left + 12, y: rect.bottom - 10, align: 'left', stack: -1 };
    },

    async act(event) {
      if (lock) return;
      const st = S.step;
      if (event === 'j:stop') {
        if (phase !== 'working') return;
        if (hoeDist() < HOE.radius) { env.note('insideRadius'); return; }
        if (hoeDist() > SIGNAL_RANGE) { env.note('tooFar'); return; }
        if (!S.do('stop').ok) return;
        phase = 'stopping';
        ui.bubble('player', T.SPEECH.stop); sound.play('whistle'); env.player.setPose('raise'); raises.push('stop');
        run([POSE.restA], () => { phase = 'readyA'; env.player.setPose(null); ui.bubble('hoe', T.SPEECH.stopOk); sound.play('ack'); env.refresh(); });
        env.refresh();
        return;
      }
      if (event === 'j:enter') { if (nearStand() && env.gearReady()) env.enterView(); return; }
      if (!inView() || !st) return;
      if (event.startsWith('j:choose:')) {
        const id = event.slice(9); const wasFlipped = S.flipped;
        const r = S.choose(id);
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (!r.ok) return;
        sound.play('click');
        if (asksOperator(st.id, id)) raise(st.id);
        env.refresh();
        if (st.id === 'role') await reply('partner', T.SPEECH.roleOk, 300);
        if (st.id === 'setDown') await reply('hoe', T.SPEECH.setDownOk, 400);
        if (st.id === 'lever' || st.id === 'lockAgain') await reply('hoe', T.SPEECH.leverOk, 400);
        if (st.id === 'tell') { ui.bubble('player', T.SPEECH.tellAsk); await reply('hoe', T.SPEECH.tellOk, 900); }
        if (st.id === 'where') await reply('partner', T.SPEECH.whereOk, 300);
        // 動かしてもらったあとの確かめ：バケット版は、これで終わり
        if (S.done) { phase = 'done'; sound.play('ack'); env.exitView(); }
        if (st.id === 'relief') { ui.bubble('player', T.SPEECH.reliefAsk); sound.play('whistle'); await reply('hoe', T.SPEECH.reliefOk, 900); }
        if (st.id === 'face' && id === 'ask') {
          ui.bubble('player', T.SPEECH.askFace);
          await reply('hoe', wasFlipped ? T.SPEECH.faceFlip : T.SPEECH.faceOk, 900);
        }
        if (st.id === 'nutCount' && id === 'tell') { ui.bubble('player', T.SPEECH.tellNut); await reply('hoe', T.SPEECH.tellNutOk, 900); }
        if (st.id === 'mode' && id === 'ask') { ui.bubble('player', T.SPEECH.askMode); await reply('hoe', T.SPEECH.modeOk, 900); }
        if (st.id === 'chisel' && id === 'press') { ui.bubble('player', T.SPEECH.askPress); await reply('hoe', T.SPEECH.pressOk, 900); standNow(); }
        return;
      }
      if (event === 'j:peer') { if (st.kind !== 'align') return; peer = !peer; sound.play('click'); scene.cut(); env.refresh(); return; }
      if (event === 'j:size') { size = size === 'big' ? 'small' : 'big'; sound.play('click'); env.refresh(); return; }
      if (event.startsWith('j:sig:')) {
        const dir = event.slice(6); const sz = st.kind === 'align' ? size : 'small';
        if (st.kind === 'align' && !peer) { env.note('peerFirst'); return; }
        if (!S.signal(dir, sz).ok) return;
        ui.bubble('player', T.signalSpeech(dir, sz), 900); sound.play('click'); raise('sig:' + dir, 900);
        lock = true; env.refresh(); await beat(380); lock = false; env.refresh();
        return;
      }
      if (event === 'j:feel') {
        if (env.lack('drive')) return;
        const r = S.feel();
        if (!r.ok) return;
        // ハンマーで、軽く叩いてみる
        await playAct({ kind: 'hammer', ms: 750, hit: 0.6 }, 'pin:' + st.pin, st, () => r, { light: true, quiet: true });
        sound.play(r.free ? 'hollow' : 'thud'); env.note(r.state); env.refresh();
        return;
      }
      if (event === 'j:proceed') {
        const r = S.proceed();
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (r.ok) { sound.play('click'); if (st.kind === 'free') raise('free'); env.refresh(); }
        // 力を抜いてもらったあと：オペは、もう一度エンジンを止めてロックをかける
        if (r.ok && st.kind === 'free') await reply('hoe', T.SPEECH.freeOk, 300);
        return;
      }
      if (event === 'j:probe:finger') { if (S.probe('finger').bad) env.badEnd('finger'); return; }
      if (event === 'j:probe:shino') {
        if (env.lack('probe')) return;
        // シノを、穴へ差して確かめる
        const r = await playAct({ kind: 'poke', ms: 800, hit: 0.55 }, 'pin:' + st.pin, st, () => S.probe('shino'), { quiet: true });
        env.refresh();
        if (!r.ok) return;
        sound.play(r.aligned ? 'ack' : 'click');
        if (r.aligned) env.note('aligned'); else ui.toast(T.probeHint(r.hint));
        return;
      }
      if (event.startsWith('j:tap:')) { await tap(event.slice(6)); return; }
      if (event === 'j:lift') {
        if (!S.do('lift').ok) return;
        env.exitView(); env.teleport(SAFE_SPOT);
        phase = 'moving';
        ui.bubble('player', T.SPEECH.lift); sound.play('whistle'); env.player.setPose('raise'); raises.push('lift');
        three.attach(rig.node); rig.node = null;                 // はじめのバケットは、A に置いたまま
        setTimeout(() => ui.bubble('hoe', T.SPEECH.liftOk), fast ? 0 : 700);
        run([P.liftA, P.liftB, P.holdB], () => { phase = 'readyB'; env.player.setPose(null); ui.bubble('hoe', T.SPEECH.liftDone); sound.play('ack'); env.refresh(); });
        env.refresh();
        return;
      }
      if (event === 'j:bring') {
        // 付ける物の準備が済んだ：離れて合図し、アームを耳の間へ下ろしてもらう
        if (!S.do('bring').ok) return;
        env.exitView(); env.teleport(SAFE_SPOT);
        phase = 'moving';
        ui.bubble('player', T.SPEECH.bring); sound.play('whistle'); env.player.setPose('raise'); raises.push('bring');
        setTimeout(() => ui.bubble('hoe', T.SPEECH.bringOk), fast ? 0 : 700);
        run([P.restB], () => { phase = 'readyB'; env.player.setPose(null); ui.bubble('hoe', T.SPEECH.bringDone); sound.play('ack'); env.refresh(); });
        env.refresh();
        return;
      }
      if (event === 'j:test') {
        if (!S.do('test').ok) return;
        env.exitView(); env.teleport(SAFE_SPOT);
        phase = 'moving';
        ui.bubble('player', T.SPEECH.test); sound.play('whistle'); env.player.setPose('raise'); raises.push('test');
        // 次のアタッチメントは、ここからアームに付いて動く
        hangNew();
        if (!stoodUp) { rig.pose.tilt = restTilt; rig.goal.tilt = restTilt; }
        rig.apply();
        setTimeout(() => ui.bubble('hoe', T.SPEECH.testOk), fast ? 0 : 700);
        if (version === 'breaker') {
          // 立てて、チゼルを地面に押し付けてから打つ（空打ちしない）
          // チゼルにグリスを入れたときに、もう立てて押し付けてある。そのまま打つ
          if (!stoodUp) queue.push({ to: { u: 2.2, v: 0.95 } }, { to: { tilt: STRIKE_TILT } });
          queue.push({ to: PRESSED(), strike: 1.6 }, { to: { u: 2.2, v: 0.95 } }, { to: { tilt: restTilt } }, { to: { u: P.restB.u, v: P.restB.v } });
        } else if (lying) queue.push({ to: { u: 2.4, v: 0.5, tilt: restTilt + 0.9 } }, { to: { tilt: restTilt + 1.2 }, jaw: 1 }, { to: { tilt: restTilt + 0.7 }, jaw: 0 }, { to: { u: P.restB.u, v: P.restB.v, tilt: restTilt } });
        else queue.push({ to: { u: 2.4, v: 0.5, tilt: -2.0 } }, { to: { tilt: -2.9 }, jaw: 1 }, { to: { tilt: -1.5 }, jaw: 0 }, { to: { u: P.restB.u, v: P.restB.v, tilt: REST } });
        queue[queue.length - 1].then = () => { stoodUp = false; phase = S.done ? 'done' : 'readyLeak'; env.player.setPose(null); ui.bubble('hoe', T.SPEECH.testDone); sound.play('ack'); env.refresh(); };
        env.refresh();
        return;
      }
      if (event === 'j:touch') {
        const r = S.check('hand');
        if (r.mistake) await env.wrong(r.mistake);
        return;
      }
      if (event === 'j:check') {
        const r = S.check('eye');
        if (!r.ok) return;
        leakSeen = true; sound.play('click');
        if (r.leak) ui.toast(T.leakFound(r.leak)); else env.note('leakNone');
        env.refresh();
        return;
      }
      if (event === 'j:finish') {
        const r = S.finish();
        if (r.mistake) { await env.wrong(r.mistake); return; }
        if (r.note) { env.note(r.note); return; }
        if (r.ok) { phase = 'done'; sound.play('ack'); env.exitView(); }
      }
    },
    onLeave() {},

    // 毎コマ
    frame(dt) {
      if (queue.length) {
        const q = queue[0];
        if (!q.started) { q.started = true; rig.to(q.to); if (q.jaw !== undefined) jawGoal = q.jaw; }
        if (rig.update(dt)) {
          // 打撃：着いてから、しばらく打つ
          if (q.strike > 0) {
            q.strike -= dt * (fast ? 8 : 1); q.beat = (q.beat || 0) - dt;
            if (q.beat <= 0) { q.beat = 0.13; sound.play('thud'); }
            if (rig.node) rig.node.position.y = Math.sin(performance.now() / 18) * 0.006;
          } else { if (rig.node) rig.node.position.y = 0; queue.shift(); if (q.then) q.then(); }
        }
      } else if (phase === 'working') {
        workT -= dt;
        if (workT <= 0 || !rig.moving) { if (workT <= 0) { workI = (workI + 1) % WORK.length; rig.to(WORK[workI]); workT = 3.2; } }
        rig.update(dt);
      } else rig.update(dt);
      // 手を挙げる：右手が、画面の右から上がる
      raiseNow += ((inView() && performance.now() < raiseUntil ? 1 : 0) - raiseNow) * Math.min(1, dt * 9);
      raiseArm.visible = inView() && raiseNow > 0.02;
      if (raiseArm.visible) {
        const half = Math.tan(eye.fov * Math.PI / 360) * 0.62 * eye.aspect;      // 画面の半分の幅（手の距離で）
        raiseArm.position.set(Math.min(0.3, half * 0.45), -0.03 - 0.42 * (1 - raiseNow), -0.62); raiseArm.rotation.z = 0.3 * (1 - raiseNow);
      }
      jawNow += (jawGoal - jawNow) * Math.min(1, dt * 4);
      sync(dt);
    },
    viewFrame() {},

    finish() {
      const r = S.result();
      return { leftover: r.leftover, lines: [T.RESULT.signals(r.signals, r.minSignals), T.RESULT.attached[version]] };
    },
    reportSpeech: () => [T.SPEECH.report, T.SPEECH.reportOk],
  };
  sync(1);
  return job;
}
