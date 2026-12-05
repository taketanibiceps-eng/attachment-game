// Zフォーク（つかみ機）と油圧ブレーカーの模型。寝かせて置いた姿で作る。
// 座標は、手元の画面と同じ（m）。x＝重機と反対の向き、y＝上、z＝手前。地面は y＝0。アーム側のピン穴は GEO.lie.A。
// 場内（重機の模型）では、同じ物を縮めて使う（swapjob.js）。
// Zフォークの形は、勉強会（2026-04-18）の動画に映っている実物に合わせた：
//   耳の板2枚（ピン穴2つ・四角い窓・斜めのリブ）→ 円い板 → 旋回の輪 → 本体（上下の板・横の窓・中のシリンダー）→ 付け根のピン2本 → かみ合う爪
// 油圧ブレーカーは、動画に映っていないので、一般的な形（側板で挟む型）で作った。

import * as THREE from '../vendor/three.module.min.js';
import { wornPaintTexture } from './textures.js';
import { GEO } from './attgeo.js';

const A = GEO.lie.A; const L = GEO.lie.L;
const Z_FRONT = 0.165; const Z_BACK = -0.2; const PLATE_T = 0.035;      // 耳の板（手前・向こう）の位置と厚み
const HOLE_R = 0.047;

const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const circle = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
// 角を丸めた四角の穴
const slot = (x0, y0, x1, y1, r) => {
  const p = new THREE.Path();
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false); p.lineTo(x1, y1 - r); p.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  p.lineTo(x0 + r, y1); p.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false); p.lineTo(x0, y0 + r); p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
};
const plateGeo = (shape, t) => new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 14 });
// x-z の面で描いた形を、厚み t の水平な板にする（上の面が y＝0、下の面が y＝−t）
const flatGeo = (shape, t) => { const g = plateGeo(shape, t); g.rotateX(Math.PI / 2); return g; };
// 筒（穴あき）。軸は z、中心が原点
const tubeGeo = (r0, r1, len) => {
  const pts = [[r0, -len / 2], [r1, -len / 2], [r1, len / 2], [r0, len / 2], [r0, -len / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 22); g.rotateX(Math.PI / 2);
  return g;
};
const cylX = (r, len, seg = 20) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); return g; };
const cylY = (r, len, seg = 20) => new THREE.CylinderGeometry(r, r, len, seg);
const cylZ = (r, len, seg = 20) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); return g; };

function adder(parent) {
  return (name, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m);
    return m;
  };
}
// 2点を結ぶ平らな棒（x-y の面の中。板の表に付けるリブ）
function ribGeo(p0, p1, w, t) {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const g = new THREE.BoxGeometry(len, w, t);
  g.rotateZ(Math.atan2(p1[1] - p0[1], p1[0] - p0[0])); g.translate((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0);
  return g;
}

// ---- Zフォーク ----
// mats：{ paint, paintSide, dark, steel, chrome, mark, fitting, brass }
const FORK_TILT = 4 * Math.PI / 180;          // 寝かせると、爪の先が地面に着くぶん、少し前下がりになる
const JAW_OPEN = 0.5;                         // 爪をいっぱいに開いたときの角度

export function buildFork(mats) {
  const root = new THREE.Group();
  // 自分の座標：原点＝旋回の輪の中心。−x＝爪の先、＋x＝耳の板。穴の並びは、手元の画面の穴に合わせる
  const span = Math.hypot(L.x - A.x, L.y - A.y);
  const turn = Math.atan2(L.y - A.y, L.x - A.x) - FORK_TILT;
  const mid = { x: 0.42, y: 0 };
  const a = { x: mid.x - Math.cos(turn) * span / 2, y: mid.y - Math.sin(turn) * span / 2 };
  const l = { x: mid.x + Math.cos(turn) * span / 2, y: mid.y + Math.sin(turn) * span / 2 };
  const c = Math.cos(FORK_TILT); const s = Math.sin(FORK_TILT);
  const tilt = new THREE.Group(); tilt.rotation.z = FORK_TILT; tilt.position.set(A.x - (a.x * c - a.y * s), A.y - (a.x * s + a.y * c), 0);
  const flip = new THREE.Group();
  root.add(tilt); tilt.add(flip);
  const add = adder(flip);
  const toRoot = (x, y, z) => ({ x: tilt.position.x + x * c - y * s, y: tilt.position.y + x * s + y * c, z });

  // 耳の板（2枚）：ピン穴2つのまわりは丸く張り出す。四角い窓があり、中が見える
  const ear = new THREE.Shape();
  ear.moveTo(0.08, -0.36); ear.lineTo(0.3, -0.345);
  ear.absarc(l.x, l.y, 0.135, -100 * Math.PI / 180, 10 * Math.PI / 180, false);
  ear.absarc(a.x, a.y, 0.135, -20 * Math.PI / 180, 110 * Math.PI / 180, false);
  ear.lineTo(0.3, 0.35); ear.lineTo(0.08, 0.36); ear.closePath();
  ear.holes.push(circle(a.x, a.y, HOLE_R), circle(l.x, l.y, HOLE_R), slot(0.16, 0.0, 0.31, 0.16, 0.03));
  const earGeo = plateGeo(ear, PLATE_T);
  add('earPlate', earGeo, mats.paint, 0, 0, Z_FRONT); add('earPlate', earGeo, mats.paint, 0, 0, Z_BACK);
  for (const h of [a, l]) for (const z of [Z_FRONT + PLATE_T + 0.025, Z_BACK - 0.025]) add('boss', tubeGeo(HOLE_R, 0.085, 0.05), mats.paintSide, h.x, h.y, z);
  // 斜めのリブ（板の外の面）
  const ribs = [[[0.09, 0.22], [0.37, 0.3]], [[0.09, -0.27], [0.24, -0.31]], [[0.33, 0.1], [0.42, -0.1]]];
  for (const [p0, p1] of ribs) for (const z of [Z_FRONT + PLATE_T + 0.011, Z_BACK - 0.011]) add('rib', ribGeo(p0, p1, 0.045, 0.022), mats.paint, 0, 0, z);
  // 2枚の板をつなぐ板（上と下）
  for (const y of [0.33, -0.33]) add('bridge', new THREE.BoxGeometry(0.16, 0.035, Z_FRONT - Z_BACK - PLATE_T), mats.paint, 0.17, y, (Z_FRONT + Z_BACK + PLATE_T) / 2);
  // 上下の目印（黄色い出っ張り）。上に来るのが正しい向き
  add('mark', new THREE.BoxGeometry(0.1, 0.06, 0.44), mats.mark, 0.36, 0.375, -0.0175);
  // 付け根の円い板と、旋回の輪
  add('flange', cylX(0.37, 0.06, 28), mats.paint, 0.05, 0, 0);
  add('swivel', cylX(0.35, 0.12, 28), mats.dark, -0.04, 0, 0);
  add('bodyFlange', cylX(0.33, 0.06, 28), mats.paint, -0.13, 0, 0);
  for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12 * Math.PI * 2; add('swivelBolt', cylX(0.022, 0.03, 6), mats.steel, 0.094, Math.cos(t) * 0.315, Math.sin(t) * 0.315); }
  // 油圧ホースの口（手前の板の、窓の下）：円い座に、口が2つ
  const pz = Z_FRONT + PLATE_T;
  add('portBase', cylZ(0.07, 0.05, 18), mats.dark, 0.17, -0.17, pz + 0.025);
  for (const [dx, dy] of [[-0.045, 0.045], [0.045, 0.045], [-0.045, -0.045], [0.045, -0.045]]) add('portBolt', cylZ(0.012, 0.012, 6), mats.steel, 0.17 + dx, -0.17 + dy, pz + 0.056);
  const ports = {};
  for (const i of [1, 2]) {
    const px = 0.17 + (i === 1 ? -0.028 : 0.028);
    add('port', cylZ(0.024, 0.07, 6), mats.fitting, px, -0.17, pz + 0.085);
    ports[i] = toRoot(px, -0.17, pz + 0.12);
  }

  // 本体：上下の板（爪の間は切り欠き。軽くする穴あき）
  const body = shapeOf([[-0.16, -0.3], [-0.16, 0.3], [-0.62, 0.37], [-0.95, 0.34], [-1.02, 0.22], [-0.88, 0.07], [-0.88, -0.07], [-1.02, -0.22], [-0.95, -0.34], [-0.62, -0.37]]);
  body.holes.push(slot(-0.52, 0.09, -0.26, 0.24, 0.04), slot(-0.52, -0.24, -0.26, -0.09, 0.04));
  const bodyGeo = flatGeo(body, 0.04);
  add('bodyPlate', bodyGeo, mats.paint, 0, 0.26, 0); add('bodyPlate', bodyGeo, mats.paint, 0, -0.22, 0);
  // 横の板（窓あき。中のシリンダーが見える）
  for (const side of [1, -1]) {
    const len = Math.hypot(0.46, 0.07);
    const wall = shapeOf([[0, -0.22], [len, -0.22], [len, 0.22], [0, 0.22]]);
    wall.holes.push(slot(0.1, -0.11, len - 0.1, 0.11, 0.04));
    const m = add('bodySide', plateGeo(wall, 0.03), mats.paint, -0.16, 0, side * 0.3);
    m.rotation.y = Math.PI + side * Math.atan2(0.07, 0.46);
  }
  // 上の板の盛り上がり（ピンのまわりの補強）
  for (const side of [1, -1]) { add('bodyRib', new THREE.BoxGeometry(0.3, 0.03, 0.05), mats.paint, -0.72, 0.275, side * 0.33); add('bodyRib', new THREE.BoxGeometry(0.05, 0.03, 0.24), mats.paint, -0.6, 0.275, side * 0.2); }
  // 爪を動かすシリンダー（本体の中に横向き）
  add('jawCylinder', cylZ(0.085, 0.34, 18), mats.dark, -0.42, 0, -0.08);
  add('jawRod', cylZ(0.04, 0.3, 14), mats.chrome, -0.42, 0, 0.2);
  for (const z of [-0.27, 0.33]) add('cylEye', cylY(0.06, 0.1, 14), mats.dark, -0.42, 0, z);
  // 爪の付け根のピン（縦に2本）。頭は、円い押さえとボルト
  const PIVOT = { x: -0.8, z: 0.19 };
  for (const side of [1, -1]) {
    add('jawPin', cylY(0.06, 0.6, 18), mats.steel, PIVOT.x, 0, side * PIVOT.z);
    for (const y of [0.2775, -0.2775]) add('pinCap', cylY(0.105, 0.035, 20), mats.dark, PIVOT.x, y, side * PIVOT.z);
    add('capBolt', cylY(0.02, 0.02, 6), mats.steel, PIVOT.x + 0.05, 0.305, side * PIVOT.z); add('capBolt', cylY(0.02, 0.02, 6), mats.steel, PIVOT.x - 0.05, 0.305, side * PIVOT.z);
    add('pinNipple', new THREE.SphereGeometry(0.014, 8, 6), mats.brass, PIVOT.x, 0.3, side * PIVOT.z);
  }
  // 爪：板を重ねた形。片方は3枚、もう片方は2枚で、閉じると先がかみ合う。内側の縁はギザギザ
  const jaws = [];
  for (const side of [1, -1]) {
    const jaw = new THREE.Group(); jaw.position.set(PIVOT.x, 0, side * PIVOT.z); jaw.userData.side = side; flip.add(jaw);
    const put = adder(jaw);
    const w = (v) => v * side;                 // 外側を＋とした幅を、z に直す
    const pts = [[0.02, 0.13], [-0.35, 0.2], [-0.75, 0.16], [-1.05, 0.04], [-1.27, -0.21], [-1.12, -0.14], [-0.98, -0.07]];
    for (let x = -0.9; x < -0.3; x += 0.1) pts.push([x, -0.1], [x + 0.05, -0.055]);      // ギザギザ
    pts.push([-0.22, -0.1], [-0.02, -0.13], [0.3, -0.15], [0.38, -0.06], [0.2, 0.1]);
    const tine = shapeOf(pts.map(([x, v]) => [x, w(v)]));
    tine.holes.push(circle(-0.35, w(0.05), 0.05), circle(-0.6, w(0.04), 0.045), circle(-0.82, w(0.0), 0.035));
    const tineGeo = flatGeo(tine, 0.05);
    const layers = side > 0 ? [0.17, 0, -0.17] : [0.085, -0.085];
    for (const y of layers) {
      put('tine', tineGeo, mats.paint, 0, y + 0.025, 0);
      put('tipCap', new THREE.BoxGeometry(0.1, 0.056, 0.06), mats.steel, -1.2, y, w(-0.165)).rotation.y = side * 0.75;      // 先の当て金
    }
    const high = layers[0] - layers[layers.length - 1] + 0.05;
    put('hubSleeve', cylY(0.11, high, 18), mats.paint, 0, 0, 0);
    put('tineBar', cylY(0.04, high, 12), mats.paint, -0.47, 0, w(0.13));
    put('tineBar', cylY(0.035, high, 12), mats.paint, -0.9, 0, w(0.05));
    jaws.push(jaw);
  }

  root.userData.holes = { arm: { x: A.x, y: A.y }, link: { x: L.x, y: L.y } };
  root.userData.ports = ports;
  root.userData.axisY = tilt.position.y;
  root.userData.jaws = jaws;
  root.userData.setJaw = (open) => { for (const j of jaws) j.rotation.y = j.userData.side * open * JAW_OPEN; };
  // 裏返し：旋回の軸（長い向き）で半回転した姿
  root.userData.setFlip = (on) => { flip.rotation.x = on ? Math.PI : 0; };
  return root;
}

// ---- 油圧ブレーカー（側板で挟む型）----
// mats：{ body, plate, plateSide, dark, steel, fitting, brass, wood }
export function buildBreaker(mats) {
  const root = new THREE.Group();
  const add = adder(root);
  const yc = (A.y + L.y) / 2;                 // 軸の高さ（2つの穴の真ん中）
  const SEAT = yc - 0.26;                     // 側板の下の縁（りん木に載る）
  // 側板（2枚）：上の端が耳になり、ピン穴が2つ。ホースの口の所と、フロントヘッドの所は、縁を下げてある
  const side = new THREE.Shape();
  side.moveTo(-1.95, yc - 0.12); side.lineTo(-1.75, yc - 0.185); side.lineTo(-1.28, yc - 0.185); side.lineTo(-1.15, SEAT); side.lineTo(-0.34, SEAT);
  side.absarc(L.x, L.y, 0.13, -140 * Math.PI / 180, 0, false);
  side.absarc(A.x, A.y, 0.13, -30 * Math.PI / 180, 120 * Math.PI / 180, false);
  side.lineTo(-0.34, yc + 0.27); side.lineTo(-0.52, yc + 0.27); side.lineTo(-0.58, yc + 0.14); side.lineTo(-0.86, yc + 0.14); side.lineTo(-0.92, yc + 0.27); side.lineTo(-1.15, yc + 0.27);
  side.lineTo(-1.28, yc + 0.185); side.lineTo(-1.75, yc + 0.185); side.lineTo(-1.95, yc + 0.12); side.closePath();
  side.holes.push(circle(A.x, A.y, HOLE_R), circle(L.x, L.y, HOLE_R), slot(-1.12, yc - 0.07, -0.74, yc + 0.07, 0.07), circle(-0.3, yc, 0.05));
  const sideGeo = plateGeo(side, PLATE_T);
  add('sidePlate', sideGeo, mats.plate, 0, 0, Z_FRONT); add('sidePlate', sideGeo, mats.plate, 0, 0, Z_BACK);
  for (const h of [A, L]) for (const z of [Z_FRONT + PLATE_T + 0.025, Z_BACK - 0.025]) add('boss', tubeGeo(HOLE_R, 0.085, 0.05), mats.plateSide, h.x, h.y, z);
  const zc = (Z_FRONT + Z_BACK + PLATE_T) / 2; const wide = Z_FRONT - Z_BACK - PLATE_T;      // 側板の間
  // 取り付けの板（バックヘッドの上）
  add('mountPlate', new THREE.BoxGeometry(0.04, 0.44, wide), mats.plate, -0.33, yc, zc);
  // 中の本体：バックヘッド → シリンダー → フロントヘッド。4本の通しボルトで締めてある
  add('backHead', new THREE.BoxGeometry(0.26, 0.32, wide - 0.01), mats.body, -0.49, yc, zc);
  add('gasValve', cylY(0.022, 0.05, 10), mats.steel, -0.47, yc + 0.185, zc + 0.04);
  add('gasCap', cylY(0.03, 0.02, 6), mats.fitting, -0.47, yc + 0.215, zc + 0.04);
  add('cylinder', new THREE.BoxGeometry(0.63, 0.23, 0.23), mats.body, -0.935, yc, zc);
  add('frontHead', new THREE.BoxGeometry(0.55, 0.34, wide - 0.01), mats.body, -1.525, yc, zc);
  add('nose', cylX(0.115, 0.15, 20), mats.body, -1.875, yc, zc);
  for (const sy of [1, -1]) for (const sz of [1, -1]) {
    add('throughBolt', cylX(0.022, 0.72, 10), mats.steel, -0.93, yc + sy * 0.135, zc + sz * 0.135);
    add('throughNut', cylX(0.04, 0.04, 6), mats.steel, -0.345, yc + sy * 0.12, zc + sz * 0.12);
  }
  // 側板を締めるボルト（手前と向こうの面）
  const bolts = [[-0.42, 0.1], [-0.42, -0.1], [-0.56, 0.1], [-0.56, -0.1], [-1.34, 0.115], [-1.34, -0.115], [-1.48, 0.115], [-1.48, -0.115], [-1.72, 0.1], [-1.72, -0.1]];
  for (const [x, dy] of bolts) for (const z of [Z_FRONT + PLATE_T + 0.012, Z_BACK - 0.012]) add('sideBolt', cylZ(0.033, 0.024, 6), mats.steel, x, yc + dy, z);
  // チゼル（先の棒）と、止めるピン、グリスの口
  add('chisel', cylX(0.065, 0.47, 18), mats.steel, -2.185, yc, zc);
  const tip = new THREE.ConeGeometry(0.065, 0.16, 18); tip.rotateZ(Math.PI / 2);
  add('chiselTip', tip, mats.steel, -2.5, yc, zc);
  for (const sy of [1, -1]) add('rodPin', cylZ(0.03, 0.46, 12), mats.dark, -1.6, yc + sy * 0.105, zc);
  const nipple = { x: -1.42, y: yc + 0.17 + 0.012, z: zc + 0.07 };
  add('nipple', new THREE.SphereGeometry(0.018, 8, 6), mats.brass, nipple.x, nipple.y, nipple.z);
  // 油圧ホースの口（シリンダーの上。側板の縁を下げた所）
  const ports = {};
  for (const i of [1, 2]) {
    const px = i === 1 ? -0.66 : -0.79;
    add('portBase', new THREE.BoxGeometry(0.09, 0.03, 0.09), mats.dark, px, yc + 0.13, zc + 0.04);
    add('port', cylY(0.026, 0.08, 6), mats.fitting, px, yc + 0.185, zc + 0.04);
    ports[i] = { x: px, y: yc + 0.225, z: zc + 0.04 };
  }
  // りん木（地面に置いたまま。ブレーカーを吊っても、動かない）
  const rest = new THREE.Group(); rest.name = 'rest';
  const lay = adder(rest);
  for (const x of [-0.52, -1.02]) lay('timber', new THREE.BoxGeometry(0.15, SEAT - 0.004, 0.9), mats.wood, x, (SEAT - 0.004) / 2, zc);

  root.userData.holes = { arm: { x: A.x, y: A.y }, link: { x: L.x, y: L.y } };
  root.userData.ports = ports;
  root.userData.nipple = nipple;
  root.userData.tip = { x: -2.58, y: yc, z: zc };
  root.userData.seatY = SEAT;
  root.userData.rest = rest;
  return root;
}

// 使い込んだ塗装の材料（Zフォーク：朱色。ブレーカー：側板はくすんだ青、本体は黒っぽい灰色）
export function attMaterials(version) {
  const lambert = (color) => new THREE.MeshLambertMaterial({ color });
  const worn = (color, wear, seed) => new THREE.MeshLambertMaterial({ map: wornPaintTexture(color, wear, seed) });
  const both = (m) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
  const common = { fitting: lambert(0xa39a78), brass: lambert(0xd9b13a), chrome: lambert(0xd3d8dc), mark: lambert(0xe8b10c), wood: lambert(0xc9a46a) };
  if (version === 'fork') { const paint = worn('#bf4a1c', 0.85, 11); return { ...common, paint, paintSide: both(paint), dark: worn('#3b3937', 0.3, 5), steel: worn('#8d9298', 0.3, 3) }; }
  const plate = worn('#3f5873', 0.7, 23);
  return { ...common, plate, plateSide: both(plate), body: worn('#34383d', 0.5, 31), dark: lambert(0x2c2e31), steel: worn('#8d9298', 0.4, 3) };
}
