// VR版：バケット・耳の板・ブッシュ・ピン・カラー・ロックボルト・ナット・泥・アームの先・リンク、と仮の車体。
// 形は、スマホ版の手元の画面（swapjob.js のバケット）と同じ。寸法は attgeo.js。実物の大きさ（UNIT 倍）で置く。
// 「手元の画面の長さ」で作った物は、まとめて U 倍する（unit の中）。メーカーの名前・ロゴは入れない。

import * as THREE from '../../vendor/three.module.min.js';
import { GEO, H, BOSS, PIN, EAR, BUSH, SHIM, SEAT, COLLAR as COLLAR_DIM, KNOCK, BUCKET } from '../attgeo.js';
import { pinSeatParts } from '../attmodels.js';
import { wornPaintTexture, soilTexture, gravelTexture, skyTexture } from '../textures.js';
import { SITE } from '../world.js';
import * as L from './layout.js';

const U = L.U;
const SIT = GEO.sit; const A = SIT.A;
const HEAD_Z = EAR.in + EAR.t + SEAT.t + PIN.head.t;
const UP = new THREE.Vector3(0, 1, 0);
const ARM_LEN = 1.95 / U;                    // アームの長さ（world.js の HOE_DIM.arm × HOE.scale）を、手元の画面の長さで
const BOOM_LEN = 3.6;                        // ブームの長さ（m）
const PIVOT_Y = 1.25;                        // ブームの根元の高さ（m。7〜8tクラスのめやす）

const std = (color, rough = 0.7, metal = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
function tubeGeo(r0, r1, len, seg = 26) {
  const pts = [[r0, -len / 2], [r1, -len / 2], [r1, len / 2], [r0, len / 2], [r0, -len / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, seg); g.rotateX(Math.PI / 2);
  return g;
}
function mesh(geo, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m; }
function stick(parent, p0, p1, r, mat, r1 = r, seg = 12) {
  const a = new THREE.Vector3(...p0); const b = new THREE.Vector3(...p1);
  const m = mesh(new THREE.CylinderGeometry(r1, r, a.distanceTo(b), seg), mat, parent);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}
// 2点を結ぶ板（x-y の面の中）
function bar(parent, p0, p1, w, d, mat, z = 0) {
  const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const m = mesh(new THREE.BoxGeometry(len, w, d), mat, parent, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, z);
  m.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  return m;
}

export function buildMaterials() {
  const paint = (hex, wear, seed) => { const t = wornPaintTexture(hex, wear, seed); t.anisotropy = 4; return t; };
  const M = {
    body: std(0xffffff, 0.82, 0.15, { map: paint('#8a6248', 0.9, 7) }),                       // バケットの胴（塗装がはげて、さびた色）
    ear: std(0xffffff, 0.8, 0.2, { map: paint('#77574a', 0.8, 11), side: THREE.DoubleSide }),
    arm: std(0xffffff, 0.6, 0.15, { map: paint('#e2a012', 0.45, 5) }),
    armSide: std(0xffffff, 0.6, 0.15, { map: paint('#e2a012', 0.45, 5), side: THREE.DoubleSide }),
    dark: std(0x2f3236, 0.7, 0.4), steel: std(0x9da3a8, 0.45, 0.75), pin: std(0xb4b9be, 0.35, 0.85),
    bush: std(0x3d4146, 0.55, 0.6, { side: THREE.DoubleSide }), shim: std(0xcfd4d8, 0.4, 0.8, { side: THREE.DoubleSide }),
    collar: std(0x858c92, 0.5, 0.7, { side: THREE.DoubleSide }), nut: std(0x767c82, 0.5, 0.75), bolt: std(0x8d9398, 0.45, 0.8),
    hole: new THREE.MeshBasicMaterial({ color: 0x0c0d0e }), liner: new THREE.MeshBasicMaterial({ color: 0x17181a, side: THREE.DoubleSide }),
    mud: std(0x5d452b, 0.95, 0), rust: std(0x7a4a2a, 0.95, 0), chrome: std(0xd5d9dc, 0.2, 0.9),
    glass: std(0x2a3a44, 0.15, 0.6), rubber: std(0x18191b, 0.9, 0),
  };
  return M;
}

// ---- 動かない物：バケット・耳・ブッシュ・アームの先・リンク・シリンダー ----
// 戻り：Group（まわりの座標に置いてある）
export function buildBucketArea(M) {
  const unit = new THREE.Group();
  unit.position.set(L.ORIGIN[0], BUCKET.drop * U, L.ORIGIN[2]); unit.scale.setScalar(U);
  const earGeo = (() => {
    const s = shapeOf([[-0.17, H - 0.2], [0.62, H - 0.2], [0.64, H + 0.1], [0.54, H + 0.21], [0.34, H + 0.2], [0.14, H + 0.15], [-0.04, H + 0.14], [-0.16, H + 0.06]]);
    for (const c of [A, SIT.L]) { const hole = new THREE.Path(); hole.absarc(c.x, c.y, EAR.hole, 0, Math.PI * 2, true); s.holes.push(hole); }
    return new THREE.ExtrudeGeometry(s, { depth: EAR.t, bevelEnabled: false, curveSegments: 20 });
  })();
  for (const z of [EAR.in, -(EAR.in + EAR.t)]) mesh(earGeo, M.ear, unit, 0, 0, z);
  for (const c of [A, SIT.L]) unit.add(...pinSeatParts(c, { bush: M.bush, shim: M.shim, seat: M.ear }));
  {
    // バケット。底を地面に置いてある。口と爪は重機の側（-x）、背は丸く、上に耳
    const W = BUCKET.W; const TH = 0.026; const TOP = BUCKET.top; const BOT = -BUCKET.drop; const R = (TOP - BOT) / 2; const CX = BUCKET.back - R; const CY = TOP - R; const LIP = BUCKET.lip; const EDGE = BUCKET.edge;
    const plate = new THREE.Shape();
    plate.moveTo(LIP, TOP); plate.lineTo(CX, TOP); plate.absarc(CX, CY, R, Math.PI / 2, -Math.PI / 2, true); plate.lineTo(EDGE, BOT);
    plate.lineTo(EDGE, BOT + TH); plate.lineTo(CX, BOT + TH); plate.absarc(CX, CY, R - TH, -Math.PI / 2, Math.PI / 2, false); plate.lineTo(LIP, TOP - TH); plate.closePath();
    const shellGeo = new THREE.ExtrudeGeometry(plate, { depth: W, bevelEnabled: false, curveSegments: 28 }); shellGeo.translate(0, 0, -W / 2);
    mesh(shellGeo, M.body, unit);
    const side = new THREE.Shape();
    side.moveTo(LIP, TOP); side.lineTo(CX, TOP); side.absarc(CX, CY, R, Math.PI / 2, -Math.PI / 2, true); side.lineTo(EDGE, BOT);
    side.quadraticCurveTo(LIP + 0.06, CY - 0.05, LIP, TOP);
    const sideGeo = new THREE.ExtrudeGeometry(side, { depth: 0.024, bevelEnabled: false, curveSegments: 28 });
    mesh(sideGeo, M.body, unit, 0, 0, W / 2 - 0.024); mesh(sideGeo, M.body, unit, 0, 0, -W / 2);
    mesh(new THREE.CylinderGeometry(0.032, 0.032, W, 14), M.body, unit, LIP + 0.005, TOP - 0.016, 0).rotation.x = Math.PI / 2;      // 口の上の補強パイプ
    mesh(new THREE.BoxGeometry(0.2, 0.036, W + 0.02), M.dark, unit, EDGE - 0.04, BOT + 0.018, 0);                                    // 刃先
    const toothGeo = new THREE.ExtrudeGeometry(shapeOf([[0.06, 0], [0.06, 0.06], [-0.06, 0.056], [-0.22, 0.014], [-0.22, 0]]), { depth: 0.075, bevelEnabled: false });
    toothGeo.translate(0, 0, -0.0375);
    for (const i of [-2, -1, 0, 1, 2]) mesh(toothGeo, M.steel, unit, EDGE - 0.1, BOT + 0.004, i * (W / 2 - 0.06) / 2);                  // 爪
    const cutGeo = new THREE.ExtrudeGeometry(shapeOf([[EDGE - 0.02, BOT + 0.04], [EDGE + 0.1, BOT + 0.04], [LIP + 0.03, CY - 0.02], [LIP - 0.05, CY - 0.02]]), { depth: BUCKET.cutter, bevelEnabled: false });
    mesh(cutGeo, M.dark, unit, 0, 0, W / 2); mesh(cutGeo, M.dark, unit, 0, 0, -W / 2 - BUCKET.cutter);                               // サイドカッター
    const a0 = Math.acos((0.64 - CX) / R);
    const foot = new THREE.Shape();
    foot.moveTo(CX, TOP + 0.002); foot.lineTo(0.64, TOP + 0.002); foot.lineTo(0.64, CY + R * Math.sin(a0)); foot.absarc(CX, CY, R, a0, Math.PI / 2, false); foot.closePath();
    const footGeo = new THREE.ExtrudeGeometry(foot, { depth: EAR.t, bevelEnabled: false, curveSegments: 10 });
    for (const z of [EAR.in, -(EAR.in + EAR.t)]) mesh(footGeo, M.ear, unit, 0, 0, z);                                                 // 耳の足
    for (const t of [-0.25, -0.75, -1.25]) mesh(new THREE.BoxGeometry(0.02, 0.07, W + 0.004), M.dark, unit, CX + (R + 0.006) * Math.cos(t), CY + (R + 0.006) * Math.sin(t), 0).rotation.z = t;      // 背の当て板
    // 耳の板どうしをつなぐ補強（上の面の上）
    mesh(new THREE.BoxGeometry(0.5, 0.012, EAR.in * 2 + EAR.t * 2 + 0.1), M.ear, unit, 0.24, TOP + 0.006, 0);
  }
  {
    // アーム（先のボス・リンク・バケットシリンダー）。アームの先は、ボスより細い
    const { L: LK, J, Q, DIR, along } = SIT;
    bar(unit, along(0.07), along(0.42), 0.24, BOSS.stubHalf * 2, M.arm); bar(unit, along(0.42), along(ARM_LEN), 0.26, 0.28, M.arm);
    mesh(tubeGeo(0.048, BOSS.arm.r, BOSS.arm.half * 2), M.armSide, unit, A.x, A.y, 0);
    const liner = (len) => { const g = new THREE.CylinderGeometry(0.047, 0.047, len, 22, 1, true); g.rotateX(Math.PI / 2); return g; };
    mesh(liner(BOSS.arm.half * 2), M.liner, unit, A.x, A.y, 0).castShadow = false;
    bar(unit, J, Q, 0.06, 0.05, M.dark, 0.15); bar(unit, J, Q, 0.06, 0.05, M.dark, -0.15);                                          // アーム側のリンク
    for (const c of [J, Q]) { const g = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 12); g.rotateX(Math.PI / 2); mesh(g, M.pin, unit, c.x, c.y, 0); }
    const out = { x: DIR.y, y: -DIR.x };
    const tj = (J.x - A.x) * DIR.x + (J.y - A.y) * DIR.y;
    const base = along(tj + 1.9); const r1 = { x: base.x + out.x * 0.14, y: base.y + out.y * 0.14 };
    bar(unit, J, r1, 0.06, 0.06, M.chrome); bar(unit, { x: J.x + (r1.x - J.x) * 0.42, y: J.y + (r1.y - J.y) * 0.42 }, r1, 0.12, 0.12, M.arm);   // バケットシリンダー（棒と筒）
    const lj = Math.hypot(J.x - LK.x, J.y - LK.y); const L2 = { x: LK.x + (J.x - LK.x) / lj * 0.065, y: LK.y + (J.y - LK.y) / lj * 0.065 };
    bar(unit, L2, J, 0.07, 0.03, M.dark, 0.125); bar(unit, L2, J, 0.07, 0.03, M.dark, -0.125);                                      // バケット側のリンク
    mesh(tubeGeo(0.048, BOSS.link.r, BOSS.link.half * 2), M.steel.clone(), unit, LK.x, LK.y, 0).material.side = THREE.DoubleSide;
    mesh(liner(BOSS.link.half * 2), M.liner, unit, LK.x, LK.y, 0).castShadow = false;
  }
  return unit;
}

// ---- 仮の車体（実物の比の箱組み。前半の確認用。作り直した模型は、後半で入れる）----
export function buildHoeBody(M) {
  const g = new THREE.Group();
  const a = L.HOLE.arm; const z = L.ORIGIN[2];
  const elbow = { x: a[0] + Math.cos(SIT.angle) * 1.95, y: a[1] + Math.sin(SIT.angle) * 1.95 };
  const pivot = { x: elbow.x - Math.sqrt(BOOM_LEN ** 2 - (elbow.y - PIVOT_Y) ** 2), y: PIVOT_Y };
  const cx = pivot.x - 0.75;                                                     // 旋回の中心
  const box = (w, h, d, mat, x, y, zz) => mesh(new THREE.BoxGeometry(w, h, d), mat, g, x, y, zz);
  for (const s of [-1, 1]) {                                                     // クローラ
    box(3.1, 0.5, 0.45, M.rubber, cx, 0.27, z + s * 0.955);
    for (const e of [-1, 1]) { const c = new THREE.CylinderGeometry(0.27, 0.27, 0.45, 16); c.rotateX(Math.PI / 2); mesh(c, M.rubber, g, cx + e * 1.55, 0.27, z + s * 0.955); }
    box(2.7, 0.28, 0.3, M.dark, cx, 0.3, z + s * 0.72);
  }
  box(1.5, 0.3, 1.3, M.dark, cx, 0.5, z);
  mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 24), M.dark, g, cx, 0.72, z);
  box(2.7, 0.22, 2.2, M.arm, cx - 0.35, 0.92, z);                                 // 旋回体の床
  box(1.25, 0.95, 2.2, M.arm, cx - 1.05, 1.5, z);                                 // 機械室
  box(0.45, 1.05, 2.26, M.dark, cx - 1.75, 1.45, z);                              // カウンターウエイト
  box(1.2, 0.75, 0.95, M.arm, cx + 0.3, 1.4, z + 0.6);                            // 右のタンク
  box(1.15, 1.67, 0.98, M.arm, cx + 0.35, 1.865, z - 0.6);                        // 運転席（屋根まで 約2.7m）
  box(1.17, 0.95, 0.9, M.glass, cx + 0.35, 2.05, z - 0.6); box(0.9, 0.95, 1.0, M.glass, cx + 0.35, 2.05, z - 0.6);
  // ブーム（くの字）とアームの根元
  const mid = { x: (pivot.x + elbow.x) / 2, y: (pivot.y + elbow.y) / 2 }; const bl = Math.hypot(elbow.x - pivot.x, elbow.y - pivot.y);
  const knee = { x: mid.x - (elbow.y - pivot.y) / bl * 0.55, y: mid.y + (elbow.x - pivot.x) / bl * 0.55 };
  const plank = (p0, p1, w, d, mat) => { const m = bar(g, p0, p1, w, d, mat, z); return m; };
  plank(pivot, knee, 0.42, 0.34, M.arm); plank(knee, elbow, 0.38, 0.32, M.arm);
  for (const c of [pivot, knee, elbow]) { const cg = new THREE.CylinderGeometry(0.2, 0.2, 0.36, 18); cg.rotateX(Math.PI / 2); mesh(cg, M.arm, g, c.x, c.y, z); }
  // ブームシリンダー・アームシリンダー
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const cyl = (p0, p1) => { plank(p0, lerp(p0, p1, 0.55), 0.17, 0.17, M.arm); plank(lerp(p0, p1, 0.5), p1, 0.08, 0.08, M.chrome); };
  cyl({ x: pivot.x + 0.45, y: PIVOT_Y - 0.25 }, lerp(pivot, knee, 0.75));
  const tail = { x: elbow.x + Math.cos(SIT.angle) * 0.35, y: elbow.y + Math.sin(SIT.angle) * 0.35 };
  cyl({ x: knee.x + 0.1, y: knee.y + 0.32 }, { x: tail.x, y: tail.y + 0.05 });
  return g;
}

// ---- 地面と、まわり（前半の確認用の簡単な作り）----
export function buildGround() {
  const g = new THREE.Group();
  const soil = soilTexture(18); soil.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SITE.x1 - SITE.x0, SITE.z1 - SITE.z0), new THREE.MeshStandardMaterial({ map: soil, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  // 作業する所は、砕石
  const gravel = gravelTexture(6); gravel.anisotropy = 4;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(L.ORIGIN[0] - 1.5, 0.004, L.ORIGIN[2]); pad.receiveShadow = true; g.add(pad);
  // 空（上が青く、地平線が白っぽい。薄い雲）
  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }));
  sky.position.y = -2; g.add(sky);
  // 仮囲い（どこまでも続く地面にしない）
  const wall = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.8 });
  const w = SITE.x1 - SITE.x0; const d = SITE.z1 - SITE.z0;
  for (const [sx, sz, len, ry] of [[0, SITE.z0, w, 0], [0, SITE.z1, w, 0], [SITE.x0, 0, d, Math.PI / 2], [SITE.x1, 0, d, Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 3, 0.06), wall); m.position.set(sx, 1.5, sz); m.rotation.y = ry; g.add(m);
  }
  return g;
}

// ---- 動く物：ピン・カラー・ロックボルト・ナット・泥 ----
// どれも、原点＝ピンの軸の上（穴の中心。ロックボルト・ナットは、ボルトの軸の上）。まわりの座標に置き、U 倍して使う。
export function buildPin(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  const z0 = -(HEAD_Z - PIN.head.t); const len = PIN.front - z0;
  const shaftGeo = new THREE.CylinderGeometry(PIN.r, PIN.r, len, 22); shaftGeo.rotateX(Math.PI / 2);
  mesh(shaftGeo, M.pin, g, 0, 0, (PIN.front + z0) / 2);
  const headGeo = new THREE.CylinderGeometry(PIN.head.r, PIN.head.r, PIN.head.t, 24); headGeo.rotateX(Math.PI / 2);
  mesh(headGeo, M.pin, g, 0, 0, -(HEAD_Z - PIN.head.t / 2));
  mesh(new THREE.CylinderGeometry(KNOCK.r + 0.003, KNOCK.r + 0.003, PIN.r * 2 + 0.003, 12), M.hole, g, 0, 0, KNOCK.z).castShadow = false;      // ノックボルトの通る横穴
  return g;
}
export function buildCollar(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  const c = mesh(tubeGeo(COLLAR_DIM.r0, COLLAR_DIM.r1, COLLAR_DIM.len), M.collar, g);
  for (const s of [1, -1]) mesh(new THREE.CylinderGeometry(KNOCK.r + 0.003, KNOCK.r + 0.003, 0.004, 12), M.hole, c, 0, s * COLLAR_DIM.r1, KNOCK.z - (EAR.in + EAR.t + COLLAR_DIM.len / 2)).castShadow = false;
  return g;
}
// ロックボルト。原点＝ピンの軸の高さ。頭が上
export function buildBolt(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  const B = L.BOLT;
  mesh(new THREE.CylinderGeometry(KNOCK.r, KNOCK.r, B.len, 12), M.bolt, g, 0, B.mid, 0);
  mesh(new THREE.CylinderGeometry(B.headR, B.headR, B.headT, 6), M.nut, g, 0, B.head, 0);
  // ねじ山（下のほう）
  for (let i = 0; i < 9; i++) mesh(new THREE.TorusGeometry(KNOCK.r, 0.0016, 4, 12), M.bolt, g, 0, B.thread + 0.004 + i * 0.008, 0).rotation.x = Math.PI / 2;
  return g;
}
// ナット（六角）。原点＝ナットの中心。白い印で、回ったことが見える
export function buildNut(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  const B = L.BOLT;
  const steel = M.nut.clone();
  mesh(new THREE.CylinderGeometry(B.nutR, B.nutR, B.nutT, 6), steel, g);
  // スパナが掛かっている間、光る。'hold'（押さえ）は青、そのほか（回すほう）は黄
  g.userData.glow = (on) => steel.emissive.setHex(on === 'hold' ? 0x0f4f9a : on ? 0x8a6800 : 0x000000);
  const paint = mesh(new THREE.BoxGeometry(0.006, B.nutT + 0.001, 0.003), new THREE.MeshBasicMaterial({ color: 0xffffff }), g, 0, 0, B.nutR * 0.87);
  paint.castShadow = false;
  return g;
}
// ピンまわりの泥（厚みのある形）。原点＝ピンの先。set(left)：残り（1〜0）
export function buildMud(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const blobs = [];
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2; const d = i < 4 ? rnd() * 0.03 : 0.03 + rnd() * 0.055; const r = i < 4 ? 0.034 + rnd() * 0.012 : 0.016 + rnd() * 0.016;
    const b = mesh(geo, M.mud, g, Math.cos(a) * d, Math.sin(a) * d - 0.012, -0.006 + rnd() * 0.008);
    b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); b.userData.size = [r * (0.8 + rnd() * 0.5), r * (0.8 + rnd() * 0.5), r * (0.35 + rnd() * 0.25)]; b.userData.at = i / 16;
    blobs.push(b);
  }
  // left：残り（1〜0）。外のかたまりから落ち、残りは薄くなる
  g.userData.set = (left) => {
    g.visible = left > 0;
    for (const b of blobs) { const k = Math.max(0, Math.min(1, (left - (1 - b.userData.at) * 0.7) / 0.3)); b.visible = k > 0.03; const [x, y, z] = b.userData.size; b.scale.set(x * (0.5 + 0.5 * k), y * (0.5 + 0.5 * k), z * k); }
  };
  g.userData.set(1);
  return g;
}
// ねじの泥・さび。原点＝ねじの下の端
export function buildGrime(M) {
  const g = new THREE.Group(); g.scale.setScalar(U);
  const blobs = [[0.016, 0.012, 0.014, 0.017], [-0.015, 0.02, 0.012, 0.016], [0.004, 0.004, -0.016, 0.018], [-0.006, 0.03, -0.012, 0.014]].map(([x, y, z, r], i) => {
    const b = mesh(new THREE.SphereGeometry(r, 8, 6), i % 2 ? M.rust : M.mud, g, x, y, z); b.scale.y = 1.3; return b;
  });
  g.userData.set = (left) => { g.visible = left > 0; blobs.forEach((b, i) => { b.visible = left * blobs.length > i + 0.02; }); };
  return g;
}
