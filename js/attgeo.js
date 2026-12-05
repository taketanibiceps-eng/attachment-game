// アタッチメントの置き方と、穴・リンクの位置の決まり。画面は持たない。
// 置き方は2つ：
//   sit … 底を地面に置く物（バケット）。穴は上に2つ並ぶ。アームは斜め上（重機の側）から来る
//   lie … 寝かせて置く物（Zフォーク・油圧ブレーカー）。重機の側へ倒して置く。アームの穴が上、リンクの穴が下。
//         アームは、ほぼ真上から下りて来る（勉強会の動画の置き方）
// 手元の画面の長さ（m）。x＝重機と反対の向き、y＝上。重機は −x の側にいる。

import { LINK } from './hoelink.js';
import { HOE_DIM } from './world.js';

export const H = 0.62;                        // アーム側のピン穴の高さ（どちらの置き方でも同じ）
const A = { x: 0, y: H };
const SPAN = Math.hypot(0.42, 0.07);          // 2つの穴の間隔

// angle：アームが伸びて行く向き（穴から根元へ）。L：リンク側の穴。J：リンクの上の継ぎ目（バケットシリンダーの先）
function geo(angle, L, J) {
  const DIR = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = (d) => ({ x: A.x + DIR.x * d, y: A.y + DIR.y * d });
  return {
    angle, DIR, along, A, L, J,
    Q: along(0.5),                                        // アーム側のリンクの付け根
    HOLE: { arm: A, link: L },
    JOINT: { 1: along(0.8), 2: along(1.15) },             // 油圧ホースの口
    VALVE: { 1: along(1.5), 2: along(1.8) },              // ストップバルブ
  };
}

const LIE_TURN = -105 * Math.PI / 180;        // 寝かせた物の、アームの穴からリンクの穴への向き（ほぼ真下。少し重機の側）
export const GEO = {
  sit: geo(2.13, { x: 0.42, y: H + 0.07 }, { x: -0.2, y: H + 0.66 }),
  lie: geo(100 * Math.PI / 180, { x: A.x + SPAN * Math.cos(LIE_TURN), y: A.y + SPAN * Math.sin(LIE_TURN) }, { x: 0.34, y: 0.8 }),
};

export const layoutOf = (version) => (version === 'bucket' ? 'sit' : 'lie');

// ---- 場内（重機の模型）とのつながり ----
// 手元の画面の大きさ → 重機の模型の大きさ（穴の間隔を合わせる）
export const WORLD_SCALE = Math.hypot(LINK.l.x, LINK.l.y) / SPAN;
// 置いたときの、アタッチメントの傾き（重機の模型の角度）。寝かせた物は、手元の画面の穴の並びと同じ向きになる角度
export const REST_TILT = { sit: HOE_DIM.restAngle, lie: LIE_TURN - Math.atan2(LINK.l.y, LINK.l.x) };
// 置いたときの、アーム側のピンの高さ（模型の単位）
export const PIN_H = { sit: HOE_DIM.pinH, lie: H * WORLD_SCALE };
// ブレーカーを立てて打つときの傾き（寝かせた向きから90度起こす。先が真下）
export const STRIKE_TILT = REST_TILT.lie + Math.PI / 2;

// ブレーカーを立てて、チゼルを地面に押し付けた姿（チゼルにグリスを入れるとき）。
// 寝かせて付け終えた姿を、アームの穴を軸に90度起こして、先が地面に着く高さまで上げる。tip：寝かせたときのチゼルの先
export function standUp(tip) {
  const top = A.x - tip.x;                     // アームの穴の高さ（先の長さ）
  return {
    turn: Math.PI / 2,
    offset: { x: A.x + A.y, y: top - A.x },    // 模型をまるごと動かすとき：turn だけ回してから、これだけずらす
    point: ([x, y, z]) => [A.x - (y - A.y), top + (x - A.x), z],
  };
}

// アタッチメントの角度 theta（アームから見た回転）で、重機のリンクが届くか（伸び切り・たたみ切りの外は、届かない）
export function linkReach(theta) {
  const x = LINK.tip.x + LINK.l.x * Math.cos(theta) - LINK.l.y * Math.sin(theta) - LINK.q.x;
  const y = LINK.tip.y + LINK.l.x * Math.sin(theta) + LINK.l.y * Math.cos(theta) - LINK.q.y;
  const d = Math.hypot(x, y);
  return d < LINK.r1 + LINK.r2 && d > Math.abs(LINK.r1 - LINK.r2);
}
