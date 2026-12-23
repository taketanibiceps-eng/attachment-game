// 小さい物（ナット・ボルト・カラー）を、親指と人さし指でつまんで持つ・放す。画面を持たない。手1本につき1つ作る。
// 開いた指を近づけて、つまむと拾う。指を開くと放す。持っている手を見失っても、持ったままにする。

const ON = 0.018;         // 親指と人さし指のすき間が、これより狭くなったら「つまんだ」（m）
const OFF = 0.045;        // これより広がったら「開いた」
const DROP_SEC = 0.12;    // 開いて見えた時間がこれだけ続いたら放す（一瞬の読み違いでは放さない）

export function createPinchHold() {
  let holding = false; let armed = false; let lost = false; let openSec = 0; let stuck = false;
  const hold = {
    get holding() { return holding; },
    get lost() { return holding && lost; },
    // 見失っている間に開いた手が、戻って来た。つまみ直すまで、放さない（見えない所で落として、間違いにしない）
    get stuck() { return holding && stuck; },
    // tracked：手が読めているか、gap：すき間（m）、dist：つまむ物までの遠さ（0＝届いている、届かなければ大きな数）
    // 戻り：{ holding, event }。event：'pick' / 'drop' / 'lost' / 'found' / null
    step({ tracked, gap, dist }, dt) {
      let event = null;
      if (!tracked || gap === null || gap === undefined) {
        if (holding && !lost) { lost = true; event = 'lost'; }
        armed = false; openSec = 0;
        return { holding, event };
      }
      if (holding) {
        if (lost) { lost = false; stuck = gap > OFF; return { holding, event: 'found' }; }
        if (stuck) { if (gap < ON) stuck = false; return { holding, event }; }
        openSec = gap > OFF ? openSec + dt : 0;
        if (openSec >= DROP_SEC) { holding = false; armed = true; openSec = 0; event = 'drop'; }
        return { holding, event };
      }
      if (gap > OFF) armed = true;
      else if (gap < ON) {
        if (armed && dist <= 0) { holding = true; lost = false; stuck = false; openSec = 0; event = 'pick'; }
        armed = false;
      }
      return { holding, event };
    },
    drop() { holding = false; lost = false; stuck = false; armed = false; openSec = 0; },
  };
  return hold;
}
