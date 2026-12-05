// 作業ヤードのつくりと、歩けるかどうかの判定。画面は持たない。
// 座標：x＝東、z＝南、地面の高さは0。向き0は北（-z）。

export const SITE = { x0: -20, x1: 20, z0: -15, z1: 15 };
export const BODY = 0.35;                                             // 人の体の半径
export const REACH = 1.8;                                             // 相手に届く距離

// バックホウ。前は東（+x）。scale：模型（3トン級の形）を、中型（7〜8tクラス。0.25〜0.28m3）の大きさにする倍率。radius：作業半径（動いている間は入らない）
// 2026-12-05 の指示：「重機のサイズは中型（7t〜13tクラス）。全幅 約2.2〜2.5m、全長 約6.0〜7.3m」
export const HOE = { x: 6.0, z: 0.0, radius: 6.4, scale: 1.5 };
// 模型の寸法（模型の単位）。pivot＝ブームの根元、rest＝アタッチメントを地面に置いたときのアームの先
export const HOE_DIM = { pivotX: 0.55, pivotY: 0.98, pivotZ: 0.25, boom: 2.4, arm: 1.3, restU: 2.6, pinH: 0.47, restAngle: -2.464 };
// 車体の大きさ（模型の単位。模型を測った値）。width＝全幅（クローラの外）、tail＝旋回の中心から後ろの端まで、height＝運転席の屋根まで
export const HOE_BODY = { width: 1.571, tail: 1.05, height: 2.4 };
// 実物の大きさ（m）。全長は、アームをたたんだ運ぶときの姿の、およその長さ（後ろの端 → ブームの先）
export function hoeSize() {
  const elbow = HOE_DIM.arm + 0.3;                                    // たたんだときの、ブームの先の高さ
  const front = HOE_DIM.pivotX + Math.sqrt(HOE_DIM.boom ** 2 - (elbow - HOE_DIM.pivotY) ** 2) + 0.15;
  return { width: HOE_BODY.width * HOE.scale, length: (HOE_BODY.tail + front) * HOE.scale, height: HOE_BODY.height * HOE.scale };
}
export const SWING_B = 0.75;                                          // 次のアタッチメントを置いてある向き（旋回の角度。＋は北寄り）

// 旋回 swing のとき、アームの先（ピン）が地面のどこの真上に来るか。u＝ブームの根元から前へ出した長さ（模型の単位）
export function tipSpot(swing, u = HOE_DIM.restU) {
  const fx = HOE_DIM.pivotX + u; const fz = HOE_DIM.pivotZ;
  return { x: HOE.x + HOE.scale * (fx * Math.cos(swing) + fz * Math.sin(swing)), z: HOE.z + HOE.scale * (-fx * Math.sin(swing) + fz * Math.cos(swing)) };
}
// アームの先を (u, v) に持って行くときの、ブームとアームの角度（u＝根元から前、v＝根元から上。模型の単位）
export function ik(u, v) {
  const a = HOE_DIM.boom; const b = HOE_DIM.arm;
  const d = Math.min(a + b - 0.02, Math.max(Math.abs(a - b) + 0.02, Math.hypot(u, v)));
  const elbow = Math.acos((a * a + b * b - d * d) / (2 * a * b));
  const boom = Math.atan2(v, u) + Math.acos((a * a + d * d - b * b) / (2 * a * d));
  return [boom, -(Math.PI - elbow)];
}
// はじめのバケットを下ろす所（A）と、次のアタッチメントを置いてある所（B）
export const SPOT_A = tipSpot(0);
export const SPOT_B = tipSpot(SWING_B);
// ピンの作業をするときに立つ所（アームの横）。yaw：そこからアタッチメントを見る向き
const beside = (spot, swing, side) => {
  const px = Math.sin(swing) * side; const pz = Math.cos(swing) * side;      // アームの向きに直角
  const x = spot.x + px * 1.6; const z = spot.z + pz * 1.6;
  return { x, z, yaw: Math.atan2(spot.x - x, -(spot.z - z)) };
};
export const STAND = { a: beside(SPOT_A, 0, 1), b: beside(SPOT_B, SWING_B, 1) };
export const SAFE_SPOT = { x: 13.2, z: 3.4, yaw: -0.85 };   // 作業半径の外で、合図を出す所

// 近づいて用を足す相手（立つ場所）
export const PLACES = {
  office: { x: -10.5, z: -6.6 },   // 職長（作業指示者）。朝の円陣もここ
  car: { x: -5.5, z: -8.7 },       // 車（装備と腰道具を積んである）
  store: { x: -15, z: 6.4 },       // 道具置き場（コンテナ）
};

// 通れない物
export const BLOCKS = [
  { id: 'office', x0: -18, x1: -13, z0: -13, z1: -10 },
  { id: 'foreman', x0: -10.8, x1: -10.2, z0: -8.0, z1: -7.4 },
  { id: 'car', x0: -6.4, x1: -4.6, z0: -14.3, z1: -9.6 },
  { id: 'toilet', x0: -12.65, x1: -11.75, z0: -13.0, z1: -12.1 },
  { id: 'board', x0: -11.0, x1: -8.6, z0: -14.0, z1: -13.8 },
  { id: 'store', x0: -18, x1: -12, z0: 7, z1: 9.4 },
  { id: 'dump', x0: -3.2, x1: 2.2, z0: 9.4, z1: 11.5 },
  { id: 'hbeams', x0: 8.0, x1: 14.0, z0: 11.6, z1: 12.6 },
  { id: 'flexbags', x0: 15.1, x1: 17.3, z0: -13.2, z1: -11.1 },
  { id: 'drums', x0: -18.95, x1: -17.65, z0: 10.7, z1: 11.9 },
  { id: 'spare', x0: 13.4, x1: 16.6, z0: -8.6, z1: -6.4 },                 // 予備のアタッチメント置き場
  { id: 'hoe', x0: HOE.x - 1.93, x1: HOE.x + 1.82, z0: HOE.z - 1.34, z1: HOE.z + 1.34 },
  { id: 'attachA', x0: SPOT_A.x - 0.75, x1: SPOT_A.x + 0.45, z0: SPOT_A.z - 0.5, z1: SPOT_A.z + 0.5 },
  { id: 'attachB', x0: SPOT_B.x - 0.7, x1: SPOT_B.x + 0.55, z0: SPOT_B.z - 0.65, z1: SPOT_B.z + 0.65 },
];

// 寝かせて置く物（Zフォーク・ブレーカー）は、置いた所から重機の側へ長い。その胴の分を、通れない物に足す・外す
export function setLying(on) {
  for (let i = BLOCKS.length - 1; i >= 0; i--) if (BLOCKS[i].id.startsWith('lyingB')) BLOCKS.splice(i, 1);
  if (!on) return;
  for (const [i, d] of [0.8, 1.3].entries()) {
    const x = SPOT_B.x - Math.cos(SWING_B) * d; const z = SPOT_B.z + Math.sin(SWING_B) * d;
    BLOCKS.push({ id: 'lyingB' + i, x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 });
  }
}

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

// その場所がどこに当たるか：ground（歩ける地面）／void（場外）
export function zoneOf(x, z) {
  if (x < SITE.x0 + BODY || x > SITE.x1 - BODY || z < SITE.z0 + BODY || z > SITE.z1 - BODY) return 'void';
  return 'ground';
}
export const groundY = () => 0;
export const surfaceY = () => 0;

function canStand(x, z) {
  if (zoneOf(x, z) === 'void') return false;
  return !BLOCKS.some((b) => inRect(x, z, b, BODY));
}

// pos から delta だけ動こうとした結果の場所。物では止まり、物に沿って滑る。
export function move(pos, delta) {
  let { x, z } = pos;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(delta.dx), Math.abs(delta.dz)) / 0.2));
  const sx = delta.dx / n; const sz = delta.dz / n;
  for (let i = 0; i < n; i++) {
    if (sx && canStand(x + sx, z)) x += sx;
    if (sz && canStand(x, z + sz)) z += sz;
  }
  return { x, z };
}

// 動いている重機の作業半径の中か
export function inSwing(pos, hoe) {
  return !!hoe.working && Math.hypot(pos.x - hoe.x, pos.z - hoe.z) < hoe.radius;
}

// 届く範囲で一番近い相手
export function nearest(pos) {
  let best = null;
  for (const [id, p] of Object.entries(PLACES)) {
    const distance = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (distance <= REACH && (!best || distance < best.distance)) best = { id, distance };
  }
  return best;
}

// 歩きの視点（カメラ）の位置。後ろ3.3m・足もとから2.05m上
export function cameraSpot(pos, yaw) {
  const fx = Math.sin(yaw); const fz = -Math.cos(yaw);
  return { x: pos.x - fx * 3.3, y: pos.y + 2.05, z: pos.z - fz * 3.3 };
}
