// スパナをナットに掛けて、回して締める（loosen を付けると、ゆるめる）。画面を持たない。
// 戻す向きは空回り。掛け直さなくても、続けて回せる作りにしてある。

import { sub, scale, dot, cross, len, norm, dist } from './vec.js';

// スパナの寸法（m）。reach：握る所の中心から、口の中心まで
export const SPANNER = { reach: 0.19, tail: 0.07, width: 0.022, thick: 0.007 };

const CATCH = 0.05;        // 口がナットにこれだけ近づいたら掛かる
const FLAT = 0.6;          // 柄がボルトの向きにこれ以上そろっていたら、掛からない（突き刺す向き）
const PULL_OFF = 0.12;     // 手前・奥へ、これ以上ずれたら外れる
const REACH_MIN = 0.07; const REACH_MAX = 0.33;   // ナットから手までの遠さが、この外なら外れる
const JUMP = 40;           // 1コマでこれ以上（度）向きが飛んだら、読み違いとして数えない
const NOTCH = 30;          // 音の合図を出す刻み（度）
const DEG = 180 / Math.PI;

// pos：ナットの中心、axis：ナットの面が向いているほう（作業する人の側）、need：回し終わりまでの量（度）
// loosen：true なら、axis の側から見て反時計回りで進む（ゆるめる）。付けなければ、時計回りで進む（締める）
export function createNut({ pos, axis, need = 360, loosen = false }) {
  const a = norm(axis);
  // ナットの面の上の、2本の向き（u：上、v：axis から見て左）
  const up = Math.abs(a[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0];
  const u = norm(sub(up, scale(a, dot(up, a)))); const v = cross(a, u);
  let engaged = false; let last = 0; let turned = 0; let swing = 0;

  const nut = {
    get engaged() { return engaged; },
    get turned() { return turned; },
    get done() { return turned >= need; },
    need,
    reset() { engaged = false; turned = 0; swing = 0; },
    // holding：スパナを持っているか、head：口の位置、bar：柄の向き（握る所 → 口）、grip：握っている所
    // 戻り：{ engaged, dir（掛かっている間の柄の向き：ナット → 手）, turned, done, tick,
    //         delta（このコマに、進む向きへ動いた度。戻す向きは負）, swing（掛かってからの、進む向きへの正味の度） }
    step({ holding, head, bar, grip }) {
      let tick = false; let delta = 0;
      const off = holding && grip ? sub(grip, pos) : null;
      const flat = off ? sub(off, scale(a, dot(off, a))) : null;
      const angle = flat ? Math.atan2(dot(flat, v), dot(flat, u)) * DEG : 0;
      if (!engaged) {
        if (holding && head && bar && dist(head, pos) < CATCH && Math.abs(dot(norm(bar), a)) < FLAT && len(flat) >= REACH_MIN) { engaged = true; last = angle; swing = 0; }
      } else if (!holding || Math.abs(dot(off, a)) > PULL_OFF || len(flat) < REACH_MIN || len(flat) > REACH_MAX) {
        engaged = false;
      } else {
        const d = ((angle - last + 540) % 360) - 180;        // 反時計回りが＋（作業する人から見て）
        last = angle;
        const work = loosen ? d : -d;                        // 進む向きが＋
        if (Math.abs(work) < JUMP) {
          delta = work; swing += work;
          if (work > 0 && turned < need) {
            const before = turned;
            turned = Math.min(need, turned + work);
            tick = Math.floor(turned / NOTCH + 1e-9) > Math.floor(before / NOTCH + 1e-9);
          }
        }
      }
      return { engaged, dir: engaged ? norm(flat) : null, turned, done: turned >= need, tick, delta, swing: engaged ? swing : 0 };
    },
  };
  return nut;
}
