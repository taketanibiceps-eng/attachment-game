// アタッチメントの置き方と、穴・リンクの位置の決まり。画面は持たない。
// 置き方は3つ：
//   sit  … 底を地面に置く物（バケット）。穴は上に2つ並ぶ。アームは斜め上（重機の側）から来る
//   lie  … 寝かせて置く物（Zフォーク）。重機の側へ倒して置く。アームの穴が上、リンクの穴が下。
//          アームは、ほぼ真上から下りて来る（勉強会の動画の置き方）
//   back … 背を下にして寝かせる物（油圧ブレーカー。小型の、取付板が胴から大きく張り出す型）。チゼルは重機の側。
//          取付板の先（アームの穴）が高く上がり、リンクの穴は、そのほぼ真下
// 手元の画面の長さ（m）。x＝重機と反対の向き、y＝上。重機は −x の側にいる。

import { LINK } from './hoelink.js';
import { HOE_DIM } from './world.js';

export const H = 0.62;                        // アーム側のピン穴の高さ（バケット・Zフォーク）
const A = { x: 0, y: H };
const SPAN = Math.hypot(0.42, 0.07);          // 2つの穴の間隔
// ブレーカー：メーカーの製品写真（小型のシリーズ）から読んだ比。穴の間隔を 1 として、
//   胴の軸からアームの穴まで 2.19、取付板の背の縁から胴の軸まで 0.59、リンクの穴はアームの穴から胴の側へ（板の上の縁に沿って）
export const BREAKER_SHAPE = { axisToArm: 2.19 * SPAN, backToAxis: 0.59 * SPAN, timber: 0.09 };
export const HB = Math.round((BREAKER_SHAPE.axisToArm + BREAKER_SHAPE.backToAxis + BREAKER_SHAPE.timber) * 100) / 100;      // ブレーカーの、アーム側のピン穴の高さ
const AB = { x: 0, y: HB };

// angle：アームが伸びて行く向き（穴から根元へ）。L：リンク側の穴。J：リンクの上の継ぎ目（バケットシリンダーの先）
// hole：アーム側の穴。at：ホースの口とバルブの、穴からの距離
function geo(angle, L, J, hole = A, at = { joint: [0.8, 1.15], valve: [1.5, 1.8] }) {
  const DIR = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = (d) => ({ x: hole.x + DIR.x * d, y: hole.y + DIR.y * d });
  return {
    angle, DIR, along, A: hole, L, J,
    Q: along(0.5),                                        // アーム側のリンクの付け根
    HOLE: { arm: hole, link: L },
    JOINT: { 1: along(at.joint[0]), 2: along(at.joint[1]) },      // 油圧ホースの口
    VALVE: { 1: along(at.valve[0]), 2: along(at.valve[1]) },      // ストップバルブ
  };
}
// 2つの円の交わり（c0 から r0、c1 から r1）のうち、side の側（c0→c1 の右が＋）
function meet(c0, r0, c1, r1, side) {
  const d = Math.hypot(c1.x - c0.x, c1.y - c0.y); const ux = (c1.x - c0.x) / d; const uy = (c1.y - c0.y) / d;
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, r0 * r0 - a * a));
  return { x: c0.x + ux * a + uy * h * side, y: c0.y + uy * a - ux * h * side };
}

const LIE_TURN = -105 * Math.PI / 180;        // 寝かせた物の、アームの穴からリンクの穴への向き（ほぼ真下。少し重機の側）
const BACK_TURN = -84.2 * Math.PI / 180;      // ブレーカーの、アームの穴からリンクの穴への向き（ほぼ真下。少し重機と反対の側）
const lie = geo(100 * Math.PI / 180, { x: A.x + SPAN * Math.cos(LIE_TURN), y: A.y + SPAN * Math.sin(LIE_TURN) }, { x: 0.34, y: 0.8 });
// ブレーカー：リンクの長さ・シリンダーの先の棒の長さは、Zフォークのときと同じ（同じ重機）。継ぎ目の位置は、そこから決まる
const backL = { x: AB.x + SPAN * Math.cos(BACK_TURN), y: AB.y + SPAN * Math.sin(BACK_TURN) };
const backQ = { x: AB.x + Math.cos(100 * Math.PI / 180) * 0.5, y: AB.y + Math.sin(100 * Math.PI / 180) * 0.5 };
const hyp = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const GEO = {
  sit: geo(2.13, { x: 0.42, y: H + 0.07 }, { x: -0.2, y: H + 0.66 }),
  lie,
  back: geo(100 * Math.PI / 180, backL, meet(backL, hyp(lie.L, lie.J), backQ, hyp(lie.Q, lie.J), 1), AB, { joint: [0.7, 1.0], valve: [1.3, 1.55] }),
};

// ---- グリスの口（グリスニップル）4か所 ----
// 勉強会の動画（全体実演 12:04〜13:10、撮りっぱなし 5:16〜7:00）で、実物を見て決めた：
//   アームの先のボス（アーム側のピンが通る筒）の両端に1つずつ。アームと耳の板のすき間の、アームの付け根のすぐ横
//   リンクのボス（リンク側のピンが通る筒）の両端寄りに1つずつ。ボスの下の面（リンクの板が出て行く向きの反対）の、外寄り。
//   底を置いたバケットでは、後ろ（重機と反対の側）の下を向く。下・後ろからさす
// ネットの動画（同じ中型の重機のグリスアップ）でも、同じ位置：アームの口は、アームの付け根の肩。リンクの口は、ボスの下の面
// 小さい重機には、ボスではなく、ピンの端の真ん中に口がある型もある（ゲームは、ボスに口がある型）
// 機種によっては、ボスの真ん中に1つの物もある（講師の話）。ゲームは、動画の重機の形にした
// ボスの太さ（r）と、長さの半分（half）。stubHalf：アームの厚みの半分（ボスは、アームより両側へ出ている）
export const BOSS = { arm: { r: 0.098, half: 0.155 }, link: { r: 0.08, half: 0.14 }, stubHalf: 0.1 };
const ARM_NIP_TURN = 20 * Math.PI / 180;      // アームの伸びる向きから、シリンダーの側へ回した所
const LINK_NIP_TURN = 30 * Math.PI / 180;     // リンクの板の反対側（ボスの下の面）から、外（アームと反対の側）へ回した所
export function nipplesOf(g) {
  const { A: a, L: l, J: j, angle } = g;
  const na = { x: Math.cos(angle - ARM_NIP_TURN), y: Math.sin(angle - ARM_NIP_TURN) };
  const len = Math.hypot(j.x - l.x, j.y - l.y); const lj = { x: (j.x - l.x) / len, y: (j.y - l.y) / len };
  let side = { x: lj.y, y: -lj.x };                                    // リンクに直角
  if (side.x * (a.x - l.x) + side.y * (a.y - l.y) > 0) side = { x: -side.x, y: -side.y };      // アームと反対の側
  const nl = { x: -lj.x * Math.cos(LINK_NIP_TURN) + side.x * Math.sin(LINK_NIP_TURN), y: -lj.y * Math.cos(LINK_NIP_TURN) + side.y * Math.sin(LINK_NIP_TURN) };
  const at = (c, r, n, z, on) => ({ x: c.x + n.x * r, y: c.y + n.y * r, z, n, on });
  const za = (BOSS.stubHalf + BOSS.arm.half) / 2; const zl = 0.085;
  return {
    'nip:1': at(a, BOSS.arm.r, na, za, 'arm'), 'nip:2': at(a, BOSS.arm.r, na, -za, 'arm'),
    'nip:3': at(l, BOSS.link.r, nl, zl, 'link'), 'nip:4': at(l, BOSS.link.r, nl, -zl, 'link'),
  };
}

export const layoutOf = (version) => (version === 'bucket' ? 'sit' : version === 'breaker' ? 'back' : 'lie');
export const isLying = (layout) => layout !== 'sit';

// ---- 場内（重機の模型）とのつながり ----
// 手元の画面の大きさ → 重機の模型の大きさ（穴の間隔を合わせる）
export const WORLD_SCALE = Math.hypot(LINK.l.x, LINK.l.y) / SPAN;
// 置いたときの、アタッチメントの傾き（重機の模型の角度）。寝かせた物は、手元の画面の穴の並びと同じ向きになる角度
export const REST_TILT = { sit: HOE_DIM.restAngle, lie: LIE_TURN - Math.atan2(LINK.l.y, LINK.l.x), back: BACK_TURN - Math.atan2(LINK.l.y, LINK.l.x) };
// 置いたときの、アーム側のピンの高さ（模型の単位）
export const PIN_H = { sit: HOE_DIM.pinH, lie: H * WORLD_SCALE, back: HB * WORLD_SCALE };
// ブレーカーを立てて打つときの傾き（寝かせた向きから90度起こす。先が真下）
export const STRIKE_TILT = REST_TILT.back + Math.PI / 2;

// ブレーカーを立てて、チゼルを地面に押し付けた姿（チゼルにグリスを入れるとき）。
// 寝かせて付け終えた姿を、アームの穴を軸に90度起こして、先が地面に着く高さまで上げる。tip：寝かせたときのチゼルの先
export function standUp(tip) {
  const top = AB.x - tip.x;                    // アームの穴の高さ（先の長さ）
  return {
    turn: Math.PI / 2,
    offset: { x: AB.x + AB.y, y: top - AB.x },      // 模型をまるごと動かすとき：turn だけ回してから、これだけずらす
    point: ([x, y, z]) => [AB.x - (y - AB.y), top + (x - AB.x), z],
  };
}

// アタッチメントの角度 theta（アームから見た回転）で、重機のリンクが届くか（伸び切り・たたみ切りの外は、届かない）
export function linkReach(theta) {
  const x = LINK.tip.x + LINK.l.x * Math.cos(theta) - LINK.l.y * Math.sin(theta) - LINK.q.x;
  const y = LINK.tip.y + LINK.l.x * Math.sin(theta) + LINK.l.y * Math.cos(theta) - LINK.q.y;
  const d = Math.hypot(x, y);
  return d < LINK.r1 + LINK.r2 && d > Math.abs(LINK.r1 - LINK.r2);
}
