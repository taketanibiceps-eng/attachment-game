// 採点。かかった時間と出来から、S〜E のランクを付ける。画面は持たない。

export const RANKS = ['S', 'A', 'B', 'C', 'D', 'E'];

export const MISTAKE_SECONDS = 10;  // 間違い1回につき足す秒数
export const EXTRA_SECONDS = 5;     // 要らない道具1つにつき足す秒数
// 版ごとの時間の基準 [満点までの秒数, 0点になる秒数]（仮。実際に遊んだ時間を聞いてから直す）
// 2026-12-04：押すたびに動作（拭く・磨く・回す・叩く）を見せるようにしたので、その分（約1分）を足した
export const TIME_BY_JOB = { bucket: [540, 990], fork: [660, 1170], breaker: [720, 1260] };
const FINISH_MAX = 60;              // 出来の点（満点）
const TIME_MAX = 40;                // 時間の点（満点）

// leftover：出来の残り（0＝文句なし、1＝何もできていない）
export function score({ leftover, seconds, mistakes, extraTools, job = 'bucket' }) {
  const [full, zero] = TIME_BY_JOB[job];
  const penaltySeconds = mistakes * MISTAKE_SECONDS + extraTools * EXTRA_SECONDS;
  const totalSeconds = seconds + penaltySeconds;
  const finishPoints = FINISH_MAX * (1 - leftover) * (1 - leftover);
  const timePoints = TIME_MAX * Math.min(1, Math.max(0, (zero - totalSeconds) / (zero - full)));
  const points = Math.round(finishPoints + timePoints);
  let rank = 'E';
  if (points >= 92 && leftover <= 0.02) rank = 'S';        // S は、余計な合図がほぼ無いことが条件
  else if (points >= 82 && leftover <= 0.08) rank = 'A';
  else if (points >= 70) rank = 'B';
  else if (points >= 58) rank = 'C';
  else if (points >= 45) rank = 'D';
  return { rank, points, finishPoints, timePoints, penaltySeconds, totalSeconds, leftover };
}

// 秒 → 「分:秒.1桁」
export function formatTime(seconds) {
  const tenths = Math.floor(seconds * 10);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return m + ':' + String(s).padStart(2, '0') + '.' + (tenths % 10);
}
