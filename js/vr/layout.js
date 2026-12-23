// VR版の置き場所。実物の大きさ（m）・まわりの座標（x＝東、y＝上、z＝南。重機は −x の側）。画面を持たない。
// 形と寸法は、スマホ版の手元の画面の決まり（attgeo.js）を、実物の大きさ（UNIT 倍）にして使う。
// 手元の画面の向き（x＝重機と反対、y＝上、z＝重機の右）は、まわりの座標と同じ向き。

import { GEO, UNIT, BUCKET, PIN, EAR, SEAT, COLLAR as COLLAR_DIM, KNOCK } from '../attgeo.js';
import { SPOT_A } from '../world.js';
import { DRIVE_HITS } from '../swap.js';

export { DRIVE_HITS };
export const U = UNIT;
// はじめのバケットを下ろす所（アーム側のピンの真下の地面）
export const ORIGIN = [SPOT_A.x, 0, SPOT_A.z];
// 手元の画面の長さ [x, y, z] → まわりの座標（地面は、バケットの深さの分だけ下）
export const toWorld = ([x, y, z]) => [ORIGIN[0] + x * U, (y + BUCKET.drop) * U, ORIGIN[2] + z * U];

export const PINS = ['link', 'arm'];             // 外す順
const SIT = GEO.sit;
const HEAD_Z = EAR.in + EAR.t + SEAT.t + PIN.head.t;       // 入り切ったピンの、頭の外の面（向こう側）
const at = (p, dy, z) => toWorld([SIT.HOLE[p].x, SIT.HOLE[p].y + dy, z]);
const each = (fn) => Object.fromEntries(PINS.map((p) => [p, fn(p)]));

export const HOLE = each((p) => at(p, 0, 0));                       // 穴の中心（バケットの幅の真ん中）
export const PIN_TIP = each((p) => at(p, 0, PIN.front));            // ピンの先（手前の端。ここを叩く）
export const PIN_HEAD = each((p) => at(p, 0, -HEAD_Z));             // ピンの頭の外の面（向こうの端）
export const PIN_R = PIN.r * U;
export const PIN_LEN = (PIN.front + HEAD_Z) * U;
export const PIN_HEAD_R = PIN.head.r * U;
export const COLLAR = each((p) => at(p, 0, EAR.in + EAR.t + COLLAR_DIM.len / 2));
export const COLLAR_R = COLLAR_DIM.r1 * U;
export const MUD = each((p) => at(p, 0, PIN.front));                // 泥は、ピンの先とカラーのまわり
// ロックボルト（ノックボルト）。上から通す。頭が上、ナット2個は下（内側が上、外側が下）。高さは、スマホ版の模型と同じ
export const BOLT = { head: 0.096, inner: -0.106, outer: -0.134, thread: -0.166, nutT: 0.024, nutR: 0.03, headR: 0.028, headT: 0.022, len: 0.27, mid: -0.035 };
export const LOCK = each((p) => ({
  boltHead: at(p, BOLT.head, KNOCK.z), inner: at(p, BOLT.inner, KNOCK.z), outer: at(p, BOLT.outer, KNOCK.z), thread: at(p, BOLT.thread, KNOCK.z),
  axis: [0, -1, 0],                                               // ナットの面が向いているほう（下）
}));

export const HIT_STEP = 0.03;                                       // 1回叩くと、ピンが動く長さ
// ピンの先が、向こうの耳の外の座を抜けるまでの長さ（ここまで出ると、抜け切る）
export const PULL_OUT = (PIN.front + EAR.in + EAR.t + SEAT.t) * U;

// バケットの置いてある所（上から見た四角）
export const BUCKET_BOX = { x0: ORIGIN[0] + BUCKET.tip * U, x1: ORIGIN[0] + BUCKET.back * U, z0: ORIGIN[2] - (BUCKET.W / 2 + BUCKET.cutter) * U, z1: ORIGIN[2] + (BUCKET.W / 2 + BUCKET.cutter) * U };

// 立つ所。yaw：そこでの体の向き（0＝−z を向く、＋で左へ）。sign：札の中心（バケットの陰にならない高さ。立つ所の後ろ）
const MID_X = ORIGIN[0] + (SIT.HOLE.arm.x + SIT.HOLE.link.x) / 2 * U;
const STAND = 0.6;                                                  // バケットの真ん中から、立つ所まで（バケットの横の板から 約0.24m。腕が届く）
export const MARKERS = [
  { id: 'near', label: '手前', x: MID_X, z: ORIGIN[2] + STAND, yaw: 0, sign: [MID_X, 1.25, ORIGIN[2] + STAND + 0.6] },
  { id: 'far', label: '向こう側', x: MID_X, z: ORIGIN[2] - STAND, yaw: Math.PI, sign: [MID_X, 1.25, ORIGIN[2] - STAND - 0.6] },
];
export const AT_RADIUS = 0.8;        // 印からこの中に入ると、その場所に「いる」
export const LEAVE_RADIUS = 1.3;     // いったん入ったら、これより離れるまで「いる」（境目で、中腰が上がったり下がったりしないように）
// 頭の位置（x, z）が、どの印の所にいるか。prev：前のコマにいた印（無ければ null）
export function spot(x, z, prev) {
  for (const m of MARKERS) if (Math.hypot(x - m.x, z - m.z) <= AT_RADIUS) return m.id;
  const was = MARKERS.find((m) => m.id === prev);
  return was && Math.hypot(x - was.x, z - was.z) <= LEAVE_RADIUS ? was.id : null;
}
export const CROUCH = 0.35;          // 作業する所では、目の高さをこれだけ下げる（中腰）

// 部品の容器（台の上）。at：口の中心、r：半径。手前の印の、右ななめ前
export const TRAY = { at: [MID_X + 0.6, 0.8, ORIGIN[2] + STAND - 0.175], r: 0.13, depth: 0.05 };
// 敷いたウエス（抜いたピンを立てる所）。half：[x, z] の半分の大きさ。手前の印の、右ななめ後ろの地面
// （スマホ版の手元の画面の場所だと、VRでは容器の台と重なるので、ずらした）
export const SHEET = { at: [MID_X + 0.65, 0, ORIGIN[2] + STAND + 0.3], half: [0.37 * U, 0.3 * U] };
// 道具を入れたバケツ。手前の印の、左の地面
export const PAIL = { at: [ORIGIN[0] - 0.42, 0, ORIGIN[2] + STAND - 0.05], r: 0.15, h: 0.28 };

// 落とした物が止まる高さ（m）。バケットの上なら上の面（背は丸く下がる）、口の中なら底の板、外なら地面
export function restY(x, z) {
  const hx = (x - ORIGIN[0]) / U; const hz = Math.abs(z - ORIGIN[2]) / U;
  if (hz > BUCKET.W / 2 || hx < BUCKET.edge || hx > BUCKET.back) return 0;
  if (hx < BUCKET.lip) return 0.03;
  const r = (BUCKET.top + BUCKET.drop) / 2; const cx = BUCKET.back - r;
  if (hx <= cx) return (BUCKET.top + BUCKET.drop) * U;
  return (r + Math.sqrt(Math.max(0, r * r - (hx - cx) ** 2))) * U;
}

// 放した所が、どこの上か：'tray'（容器）／'sheet'（ウエス）／'ground'
export function where(p) {
  if (Math.hypot(p[0] - TRAY.at[0], p[2] - TRAY.at[2]) <= TRAY.r + 0.03 && p[1] >= TRAY.at[1] - TRAY.depth) return 'tray';
  if (Math.abs(p[0] - SHEET.at[0]) <= SHEET.half[0] + 0.03 && Math.abs(p[2] - SHEET.at[2]) <= SHEET.half[1] + 0.03 && p[1] < 1.0) return 'sheet';
  return 'ground';
}

// ---- 道具（実物の大きさ。m）----
// 道具の座標：原点＝握る所の中心、+X＝使う側の先（人さし指の側）、+Y＝てのひらの向いているほう
//   handle：握れる所（X の範囲）、work：使う所（叩く面の中心・毛の当たる所・拭く面）
export const TOOL = {
  spannerA: { kind: 'spanner', handle: [-0.07, 0.14] },
  spannerB: { kind: 'spanner', handle: [-0.07, 0.14] },
  sethammer: { kind: 'hammer', handle: [-0.08, 0.15], work: [0.2, 0, 0], head: [0.046, 0.046, 0.105] },
  tsukibo: { kind: 'rod', handle: [-0.27, 0.27], len: 0.6, r: 0.0125 },
  brush: { kind: 'brush', handle: [-0.07, 0.06], work: [0.165, 0.022, 0] },
  waste: { kind: 'rag', handle: [-0.05, 0.05], work: [0, 0.035, 0] },
};
export const TOOL_IDS = Object.keys(TOOL);
// バケツの中の立て方。angle：バケツの中心から見た向き（0＝+x）、y：握る所の高さ
export const PAIL_SLOT = {
  spannerA: { angle: 0.3, y: 0.235 }, spannerB: { angle: 1.25, y: 0.235 }, sethammer: { angle: 2.5, y: 0.235 },
  tsukibo: { angle: 3.6, y: 0.315 }, brush: { angle: 4.7, y: 0.24 }, waste: { angle: 5.6, y: 0.3 },
};
