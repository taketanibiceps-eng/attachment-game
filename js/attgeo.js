// アタッチメントの置き方と、穴・リンクの位置の決まり。画面は持たない。
// 置き方は3つ：
//   sit  … 底を地面に置く物（バケット）。穴は上に2つ並ぶ。アームは斜め上（重機の側）から来る
//   lie  … 寝かせて置く物（Zフォーク）。重機の側へ倒して置く。アームの穴が上、リンクの穴が下。
//          アームは、ほぼ真上から下りて来る（勉強会の動画の置き方）
//   back … 背を下にして寝かせる物（油圧ブレーカー。小型の、取付板が胴から大きく張り出す型）。チゼルは重機の側。
//          取付板の先（アームの穴）が高く上がり、リンクの穴は、そのほぼ真下
// 手元の画面の長さ。x＝重機と反対の向き、y＝上。重機は −x の側にいる。
// 長さ1は、実物の UNIT メートル（下のほう。約0.61m）。手・道具・人など、実物の大きさの物は、HAND 倍で置く。

import { LINK } from './hoelink.js';
import { HOE, HOE_DIM } from './world.js';

export const H = 0.62;                        // アーム側のピン穴の高さ（バケット・Zフォーク）
const A = { x: 0, y: H };
export const SPAN = Math.hypot(0.42, 0.07);   // 2つの穴の間隔
// ブレーカー：メーカーの製品写真（小型のシリーズ）から読んだ比。穴の間隔を 1 として、
//   胴の軸からアームの穴まで 2.19、取付板の背の縁から胴の軸まで 0.59、リンクの穴はアームの穴から胴の側へ（板の上の縁に沿って）
//   全長（取付板の上の端 → チゼルの先）5.7、チゼルの太さ 0.3
export const BREAKER_SHAPE = { axisToArm: 2.19 * SPAN, backToAxis: 0.59 * SPAN, timber: 0.09, total: 5.7 * SPAN, chisel: 0.3 * SPAN };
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
export const BOSS = { arm: { r: 0.098, half: 0.147 }, link: { r: 0.08, half: 0.14 }, stubHalf: 0.1 };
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
// 手元の画面の長さ1が、実物の何メートルか（場内の重機は、模型の HOE.scale 倍）
export const UNIT = WORLD_SCALE * HOE.scale;
// 手・道具・人・りん木など、実物の大きさで決まる物を、手元の画面に置くときの倍率
export const HAND = 1 / UNIT;
// 重機の大きさの組（めやすの実物の寸法。m）。7〜8tクラス（0.25〜0.28m3）：
//   ピンの太さ 50mm・アームの先の幅 200mm・バケットの幅 650mm（サイドカッター込み 750mm）は、中古のバケットの販売の表示（複数）、
//   2つの穴の間隔 270mm は、同じクラスの機種用の取付具の表示から。ブレーカーは、同じシリーズの 6〜9t 用（全長 1630mm、チゼル 86mm）
export const CLASS = { name: '7〜8tクラス（0.25〜0.28m3）', pin: 0.05, armWidth: 0.2, span: 0.27, bucketWidth: 0.65, bucketWidthCut: 0.75 };

// ---- ピンまわりの作り（2026-12-05 の指示：ブラケット・ブッシュ・ピン・カラー・シムの作りにする。抜け止めは、ノックボルト式）----
// ピンの軸は z。手前（+z）＝重機の右、向こう（−z）＝重機の左。
//   耳の板（ブラケット）の穴は、ピンより大きい（ブッシュ差込口）。そこへ、つば付きのブッシュが入る。つばは、耳の内側
//   つばとアームのボスの間に、シム（うすい輪）
//   ピンは頭つき。頭のある側（向こう＝重機の左）から入れる。頭は、向こうの耳の外の座に当たる
//   ピンの先（手前）に、カラーをはめ、ボルト（ノックボルト）を、カラーとピンに通して、ナット2個で止める
export const PIN = { r: 0.044, front: 0.26, head: { r: 0.066, t: 0.02 } };      // front：入り切ったときの、ピンの先
export const EAR = { in: 0.165, t: 0.035, hole: 0.058 };                         // in：耳の内側の面（片側）、hole：ブッシュ差込口の半径
export const BUSH = { r0: 0.045, r1: 0.058, flange: { r: 0.082, t: 0.012 } };
export const SHIM = { r0: 0.05, r1: 0.078, t: 0.004 };
export const SEAT = { r: 0.085, t: 0.02 };                                       // 向こうの耳の外の座（ピンの頭が当たる）
export const COLLAR = { r0: 0.047, r1: 0.082, len: 0.05 };
export const KNOCK = { z: 0.235, r: 0.014, nuts: 2 };                            // ノックボルト：通す位置（z）と太さ
// 軸に沿った並び（向こう → 手前）。z0〜z1 が、その部品の占める所
export function pinStack() {
  const e0 = EAR.in; const e1 = EAR.in + EAR.t; const f = e0 - BUSH.flange.t; const s = f - SHIM.t;
  return [
    { name: 'head', z0: -(e1 + SEAT.t + PIN.head.t), z1: -(e1 + SEAT.t) }, { name: 'seat', z0: -(e1 + SEAT.t), z1: -e1 }, { name: 'earBack', z0: -e1, z1: -e0 },
    { name: 'flangeBack', z0: -e0, z1: -f }, { name: 'shimBack', z0: -f, z1: -s }, { name: 'armBoss', z0: -BOSS.arm.half, z1: BOSS.arm.half },
    { name: 'shimFront', z0: s, z1: f }, { name: 'flangeFront', z0: f, z1: e0 }, { name: 'earFront', z0: e0, z1: e1 }, { name: 'collar', z0: e1, z1: e1 + COLLAR.len },
  ];
}

// ---- バケット（0.25〜0.28m3。底を地面に置いた姿）----
// W：幅（横板の外）、cutter：サイドカッターの厚み（片側）、top：胴の上の面の高さ、drop：底の深さ（y＝0 から下。手元の画面は、地面をこれだけ下げる）、
// lip：口の上の縁、edge：刃先、tip：爪の先、back：背のいちばん後ろ（x）
export const BUCKET = { W: 1.07, cutter: 0.06, top: H - 0.2, drop: 0.6, lip: -0.3, edge: -0.46, tip: -0.78, back: 0.82 };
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
