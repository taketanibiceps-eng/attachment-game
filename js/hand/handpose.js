// 手の骨組み（WebXR の手。25か所の位置）から、握り具合・つまみ・握っている所を読む。画面を持たない。
// 手：{ 'wrist': [x, y, z], 'index-finger-tip': [...], … }。読めていない手は null

import { add, sub, scale, dot, cross, dist, norm, mid } from './vec.js';

const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
export const JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  ...FINGERS.flatMap((f) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((p) => `${f}-${p}`))];
// 骨（つなぐ2か所）。手を描くのに使う
export const BONES = [
  ['wrist', 'thumb-metacarpal'], ['thumb-metacarpal', 'thumb-phalanx-proximal'], ['thumb-phalanx-proximal', 'thumb-phalanx-distal'], ['thumb-phalanx-distal', 'thumb-tip'],
  ...FINGERS.flatMap((f) => [['wrist', `${f}-metacarpal`], [`${f}-metacarpal`, `${f}-phalanx-proximal`], [`${f}-phalanx-proximal`, `${f}-phalanx-intermediate`], [`${f}-phalanx-intermediate`, `${f}-phalanx-distal`], [`${f}-phalanx-distal`, `${f}-tip`]]),
];

const GRIP_FINGERS = ['middle-finger', 'ring-finger', 'pinky-finger'];   // 人さし指は、指さしに使うので数えない
const OPEN_RATIO = 1.8;     // 指先〜手首 ÷ 付け根〜手首。伸ばした指
const FIST_RATIO = 0.95;    // 握った指
const IN_PALM = 0.03;       // 握った棒の中心は、指の付け根の列から、てのひら側へこれだけ（m）

const has = (h, names) => !!h && names.every((n) => h[n]);

// 握り具合（0＝開いている、1＝握っている）。手の大きさによらない
export function curlOf(h) {
  if (!has(h, ['wrist', ...GRIP_FINGERS.flatMap((f) => [`${f}-phalanx-proximal`, `${f}-tip`])])) return null;
  let sum = 0;
  for (const f of GRIP_FINGERS) {
    const ratio = dist(h[`${f}-tip`], h.wrist) / dist(h[`${f}-phalanx-proximal`], h.wrist);
    sum += Math.min(1, Math.max(0, (OPEN_RATIO - ratio) / (OPEN_RATIO - FIST_RATIO)));
  }
  return sum / GRIP_FINGERS.length;
}

// 親指の先と人さし指の先のすき間（m）
export function pinchGap(h) {
  return has(h, ['thumb-tip', 'index-finger-tip']) ? dist(h['thumb-tip'], h['index-finger-tip']) : null;
}

// つまんでいる所
export function pinchPoint(h) {
  return has(h, ['thumb-tip', 'index-finger-tip']) ? mid(h['thumb-tip'], h['index-finger-tip']) : null;
}

// 指す所（肩からここを通る線で、床の印を指す）。人さし指の付け根：つまんでも握っても動かない
export function aimPoint(h) {
  return has(h, ['index-finger-phalanx-proximal']) ? h['index-finger-phalanx-proximal'] : null;
}

// 握っている所。pos：棒の中心、axis：棒の向き（小指の側 → 親指の側）、palm：てのひらの向いているほう
export function gripFrame(h, side) {
  if (!has(h, ['wrist', 'index-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal'])) return null;
  const i = h['index-finger-phalanx-proximal']; const p = h['pinky-finger-phalanx-proximal'];
  const axis = norm(sub(i, p));
  let n = cross(sub(i, h.wrist), sub(p, h.wrist));
  if (side === 'left') n = scale(n, -1);
  const palm = norm(sub(n, scale(axis, dot(n, axis))));      // 棒と直角にそろえる
  return { pos: add(mid(i, p), scale(palm, IN_PALM)), axis, palm };
}
