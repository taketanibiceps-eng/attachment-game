// 確認の進み方と、数える物。画面を持たない。

export const STEPS = ['hands', 'grab', 'release', 'carry', 'turn', 'back', 'done'];
const BOTH_SEC = 1;        // 両手がこれだけ続けて映ったら、手の読み取りは「できている」
const BACK_SEC = 4;        // 締め終わってから、自動で戻るまで
const PINCH_SEC = 1;       // つまんで移動してから、これ以内に着いたら「つまんで移動」

export function createCheck() {
  const count = { grabs: 0, releases: 0, lost: { left: 0, right: 0 }, moves: { walk: 0, pinch: 0, auto: 0 } };
  const seen = { left: false, right: false };
  let state = 'hands'; let bothSec = 0; let backSec = 0; let autoSent = false;
  let at = null; let how = null; let howSec = 0;

  const check = {
    count, seen,
    get state() { return state; },
    // 起きたことを知らせる。what：'grab' / 'release' / 'lost' / 'pinch'（つまんで移動した）/ 'auto'（自動で移動した）
    note(what, side) {
      if (what === 'grab') count.grabs += 1;
      else if (what === 'release') count.releases += 1;
      else if (what === 'lost') count.lost[side] += 1;
      else if (what === 'pinch' || what === 'auto') { how = what; howSec = 0; }
    },
    // left・right：手が読めているか、holding：スパナを持っているか、at：今いる場所（'table' / 'bolt' / null）、nutDone：締め終わったか
    // 戻り：{ state, auto：今「自動で戻る」を出す, countdown：自動で戻るまでの秒（切り上げ。数えていなければ null） }
    step(input, dt) {
      if (input.left) seen.left = true;
      if (input.right) seen.right = true;
      // 場所が変わった：どうやって着いたかを数える
      howSec += dt;
      if (input.at && input.at !== at) {
        if (at !== null) { count.moves[how && howSec <= PINCH_SEC ? how : 'walk'] += 1; how = null; }
        at = input.at;                                       // はじめて印に着いたときは、数えない
      }
      let auto = false; let countdown = null;
      if (state === 'hands') {
        bothSec = input.left && input.right ? bothSec + dt : 0;
        if (bothSec >= BOTH_SEC) state = 'grab';
      } else if (state === 'grab') { if (count.grabs >= 1) state = 'release'; }
      else if (state === 'release') { if (count.releases >= 1) state = 'carry'; }
      else if (state === 'carry') { if (input.holding && input.at === 'bolt') state = 'turn'; }
      else if (state === 'turn') { if (input.nutDone) state = 'back'; }
      else if (state === 'back') {
        if (input.at === 'table' && autoSent) state = 'done';
        else {
          backSec += dt;
          countdown = Math.max(0, Math.ceil(BACK_SEC - backSec - 1e-9));
          if (backSec >= BACK_SEC && !autoSent) { autoSent = true; auto = true; }
        }
      }
      return { state, auto, countdown };
    },
  };
  return check;
}
