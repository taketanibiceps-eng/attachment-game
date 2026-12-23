// こする（ウエスで拭く・ワイヤブラシで磨く）。画面を持たない。
// 当てている間に動いた長さと、往復の折り返しの数を数える。

import { sub, dot, len, norm } from './vec.js';

const JUMP = 0.1;         // 1コマでこれより大きく動いたら、読み違いとして数えない（m）
const STROKE = 0.02;      // 同じ向きにこれだけ動いてから向きを変え、戻りもこれだけ動くと、折り返し1回（m）

export function createRub() {
  let prev = null; let dist = 0; let strokes = 0; let dir = null; let run = 0; let wasLong = false;
  return {
    // point：こする物の当たる所（見失ったら null）、on：こする所に当たっているか。戻り：{ dist, strokes }
    step({ point, on }) {
      if (!point || !on) { prev = null; return { dist, strokes }; }
      if (prev) {
        const d = sub(point, prev); const l = len(d);
        if (l > JUMP) { prev = point; return { dist, strokes }; }
        dist += l;
        if (l > 1e-5) {
          if (!dir || dot(d, dir) < 0) { wasLong = !!dir && run >= STROKE; dir = norm(d); run = l; }   // 向きが変わった
          else run += dot(d, dir);
          if (wasLong && run >= STROKE) { strokes += 1; wasLong = false; }      // 小さなふるえは、折り返しに数えない
        }
      }
      prev = point;
      return { dist, strokes };
    },
    get dist() { return dist; },
    get strokes() { return strokes; },
    reset() { prev = null; dist = 0; strokes = 0; dir = null; run = 0; wasLong = false; },
  };
}
