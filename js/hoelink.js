// 重機のバケットまわりのリンク（4節）と、3本の油圧シリンダーの形を決める。画面は持たない。長さは模型の単位。
// 模型（hoe.glb）には、リンクとシリンダーが「ある1つの姿勢」で焼き付けてあり、動かすとつながって見えなかった。
// ここで決めた点を使って、動きに合わせて引き直す（swapjob.js）。

const HOE_BOOM = 2.4;                           // ブームの長さ（world.js の HOE_DIM.boom と同じ）
const BOOM_FOOT = { x: 0.55, y: 0.36 };         // ブームの根元（上部旋回体の座標）
const J0 = { x: 1.02, y: 0.215 };               // 模型に焼き付けてあった継ぎ目（バケットの角度 0 のとき）
const TIP = { x: 1.3, y: 0 };                   // アームの先のピン（アームの座標）
const Q = { x: 1.115, y: 0 };                   // アーム側のリンクの付け根（アームの座標）
const L = { x: 0.03, y: 0.17 };                 // バケットの、リンク側のピン（バケットの座標）
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = (p, t) => ({ x: p.x * Math.cos(t) - p.y * Math.sin(t), y: p.x * Math.sin(t) + p.y * Math.cos(t) });

export const LINK = {
  tip: TIP, q: Q, l: L,
  r1: dist(J0, Q),                                                   // アーム側のリンクの長さ
  r2: dist(J0, { x: TIP.x + L.x, y: TIP.y + L.y }),                  // バケット側のリンクの長さ
  bucketCyl: { base: { x: 0.095, y: 0.305 }, barrel: 0.56 },         // バケットシリンダー：根元（アームの座標）と筒の長さ
  armCyl: { base: { x: 1.29, y: 0.705 }, barrel: 0.75, tail: { x: -0.07, y: 0.215 } },   // アームシリンダー：根元（ブームの座標）、先はアームの尻（アームの座標）
  boomCyl: { base: { x: 0.79, y: 0.115 }, barrel: 0.52, end: { x: 1.0, y: 0.265 } },     // ブームシリンダー：根元（上部旋回体の座標）、先はブームの腹（ブームの座標）
};

// バケットの角度 theta（アームから見た回転）のときの、リンク側のピン（アームの座標）
export function linkPin(theta) {
  const p = turn(L, theta);
  return { x: TIP.x + p.x, y: TIP.y + p.y };
}

// 2本のリンクの継ぎ目（アームの座標）。バケットシリンダーの先も、ここに付く
export function linkJoint(theta) {
  const l = linkPin(theta);
  const dx = l.x - Q.x; const dy = l.y - Q.y;
  const real = Math.hypot(dx, dy) || 1e-9;
  // 届かない姿勢（リンクが伸び切る・たたみ切る）では、いちばん近い形で止める
  const d = Math.min(LINK.r1 + LINK.r2 - 1e-6, Math.max(Math.abs(LINK.r1 - LINK.r2) + 1e-6, real));
  const a = (LINK.r1 * LINK.r1 - LINK.r2 * LINK.r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, LINK.r1 * LINK.r1 - a * a));
  const ux = dx / real; const uy = dy / real;
  // 2つある交点のうち、シリンダーの側（付け根からピンを見て左）
  return { x: Q.x + ux * a - uy * h, y: Q.y + uy * a + ux * h };
}

// アームシリンダーの先（アームの尻）。アームの角度 a のとき（ブームの座標）
export function armTail(a) {
  const p = turn(LINK.armCyl.tail, a);
  return { x: HOE_BOOM + p.x, y: p.y };
}

// ブームシリンダーの先（ブームの腹）。ブームの角度 b のとき（上部旋回体の座標）
export function boomEnd(b) {
  const p = turn(LINK.boomCyl.end, b);
  return { x: BOOM_FOOT.x + p.x, y: BOOM_FOOT.y + p.y };
}

// 模型の面を、つながったかたまり（部品）ごとに分け、drop が true を返したかたまりを外す。
// positions：頂点の位置（x, y, z の並び）、indices：三角形の頂点番号。戻り：残す三角形の頂点番号（indices と同じ型）
// drop({ min, max, tris })：かたまりの大きさ（min・max は [x, y, z]）と三角形の数
export function dropParts(positions, indices, drop) {
  const count = positions.length / 3;
  // 同じ位置の頂点は、1つに束ねる（面ごとに頂点が分かれているため）
  const keyOf = new Map(); const weld = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const k = Math.round(positions[i * 3] * 2000) + ',' + Math.round(positions[i * 3 + 1] * 2000) + ',' + Math.round(positions[i * 3 + 2] * 2000);
    if (!keyOf.has(k)) keyOf.set(k, keyOf.size);
    weld[i] = keyOf.get(k);
  }
  const parent = Array.from({ length: keyOf.size }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < indices.length; t += 3) {
    const a = find(weld[indices[t]]);
    parent[find(weld[indices[t + 1]])] = a; parent[find(weld[indices[t + 2]])] = a;
  }
  const parts = new Map();
  for (let t = 0; t < indices.length; t += 3) {
    const r = find(weld[indices[t]]);
    if (!parts.has(r)) parts.set(r, { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], tris: 0 });
    const p = parts.get(r); p.tris += 1;
    for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) {
      const v = positions[indices[t + q] * 3 + k];
      if (v < p.min[k]) p.min[k] = v;
      if (v > p.max[k]) p.max[k] = v;
    }
  }
  const gone = new Set();
  for (const [r, p] of parts) if (drop(p)) gone.add(r);
  const kept = [];
  for (let t = 0; t < indices.length; t += 3) if (!gone.has(find(weld[indices[t]]))) kept.push(indices[t], indices[t + 1], indices[t + 2]);
  return Array.isArray(indices) ? kept : new indices.constructor(kept);
}
