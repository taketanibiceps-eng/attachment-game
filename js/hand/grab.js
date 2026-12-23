// 道具を、つかむ・放す。画面を持たない。手1本につき1つ作る。
// 開いた手を近づけて握ると、つかむ。手を開くと放す。持っている手を見失っても、持ったままにする
// （道具を提げて歩くと、手はゴーグルのカメラから外れる）。

const CLOSE = 0.6;        // これより握ったら、つかむ
const OPEN = 0.4;         // これより開いていれば、「開いた手」（つかむ用意ができた）
const RELEASE = 0.3;      // 持っている間、これより開いたら放す
const RELEASE_SEC = 0.15; // 開いて見えた時間がこれだけ続いたら放す（一瞬の読み違いでは放さない）

export function createGrab() {
  let holding = false; let armed = false; let lost = false; let openSec = 0; let stuck = false;

  const grab = {
    get holding() { return holding; },
    get lost() { return holding && lost; },
    // sticky の物を持った手が、見失っている間に開いて戻って来た。握り直すまで、放さない
    get stuck() { return holding && stuck; },
    // sticky：見えない所で開いても落とさない物（ピン）を持っているか。
    // tracked：手が読めているか、curl：握り具合（0〜1）、dist：道具の握る所までの遠さ（0＝届いている、届かなければ大きな数）
    // 戻り：{ holding, event }。event：'grab' / 'release' / 'lost' / 'found' / null
    step({ tracked, curl, dist, sticky = false }, dt) {
      let event = null;
      if (!tracked || curl === null || curl === undefined) {
        if (holding && !lost) { lost = true; event = 'lost'; }
        armed = false; openSec = 0;
        return { holding, event };
      }
      if (holding) {
        if (lost) { lost = false; stuck = sticky && curl < RELEASE; return { holding, event: 'found' }; }
        if (stuck) { if (curl > CLOSE) stuck = false; return { holding, event }; }
        openSec = curl < RELEASE ? openSec + dt : 0;
        if (openSec >= RELEASE_SEC) { holding = false; armed = true; openSec = 0; event = 'release'; }
        return { holding, event };
      }
      if (curl < OPEN) armed = true;
      else if (curl > CLOSE) {
        if (armed && dist <= 0) { holding = true; lost = false; stuck = false; openSec = 0; event = 'grab'; }
        armed = false;
      }
      return { holding, event };
    },
    drop() { holding = false; lost = false; stuck = false; armed = false; openSec = 0; },
  };
  return grab;
}
