// ハンマーで叩く。画面を持たない。ハンマー1丁・的1つにつき1つ作る。
// 頭が、的（ピンの端・突き棒の尻）へ、決めた速さ以上で当たると「叩いた」。
// 速く振ると1コマで通り抜けるので、前のコマからの線分で見る。振っている途中で手を見失っても、少しの間は続きで見る。
// 的の近くで止めているだけ（関節のふるえ）や、的が少し動いただけでは、数えない：的から離れて振りかぶってから、当てる。

import { add, sub, scale, dot, len } from './vec.js';

// speed：叩く向きの速さがこれ以上（m/秒）、radius：的からこの中を通れば当たり（m）、
// rearm：的からこれより離れて（振りかぶって）からでないと、数えない（m）。当たったあとも同じ、
// coast：見失ってから、続きで見る時間（秒）、span：速さを見るコマの数（1コマの差だと、関節のふるえが速さに化ける）
export function createStrike({ speed = 0.8, radius = 0.06, rearm = 0.15, coast = 0.2, span = 3 } = {}) {
  let prev = null; let vel = [0, 0, 0]; let armed = false; let lostSec = 0; let clock = 0; let trail = [];
  // 線分 a→b の上で、p にいちばん近い点までの遠さ
  const nearest = (a, b, p) => {
    const ab = sub(b, a); const l2 = dot(ab, ab);
    const t = l2 > 1e-12 ? Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2)) : 0;
    return len(sub(add(a, scale(ab, t)), p));
  };
  const forget = () => { prev = null; vel = [0, 0, 0]; lostSec = 0; trail = []; };
  return {
    // head：ハンマーの頭の位置（見失ったら null）、target：的、dir：叩く向き（長さ1）。戻り：{ hit, speed }
    step({ head, target, dir }, dt) {
      let now = head; clock += dt;
      if (!now) {
        lostSec += dt;
        if (!prev || lostSec > coast) { forget(); return { hit: false, speed: 0 }; }
        now = add(prev, scale(vel, dt));                     // 直前の速さのまま進んだことにする
      } else if (lostSec > 0) {
        forget();                                            // 見失って戻ったコマ：位置が飛ぶので、速さは取り直す
      } else if (trail.length && clock > trail[0].t) vel = scale(sub(now, trail[0].p), 1 / (clock - trail[0].t));
      let hit = false; const v = dot(vel, dir);
      if (len(sub(now, target)) > rearm) armed = true;
      if (prev && armed && nearest(prev, now, target) <= radius && v >= speed) { hit = true; armed = false; }
      prev = now; trail.push({ p: now, t: clock }); if (trail.length > span) trail.shift();
      return { hit, speed: hit ? v : 0 };
    },
    // 的が変わった・しばらく止まった：動きだけ忘れる。振りかぶり直すまで数えないのは、そのまま
    reset() { forget(); },
    // 道具を放した：はじめから
    clear() { forget(); armed = false; },
  };
}
