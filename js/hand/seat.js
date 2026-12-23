// 突き棒の先を、ピンの端に当てる。画面を持たない。芯に当たっているか（core）、ふちか（edge）を決める。
// 棒の先は、握った手から数十cm先にあり、関節のふるえが何倍にもなる。1コマの位置で決めると、芯に当てていてもふちになる。
// そこで、ずれをならして見て、いったん芯に付いたら、大きく外れるまで芯のままにする。

// core：ずれ ÷ ピンの半径 がこれ以下なら芯、leave：芯に付いたあと、これを超えたらふち、
// hold：当たっていない・手を見失った時間がこれを超えたら「離れた」（秒）、tau：ならす時間（秒）
export function createSeat({ core = 0.6, leave = 0.9, hold = 0.25, tau = 0.12 } = {}) {
  let on = null; let mean = null; let gone = 0;
  return {
    get on() { return on; },
    // aim：芯からのずれ ÷ ピンの半径（当てていなければ null）。戻り：{ on：'core' / 'edge' / null }
    step({ aim }, dt) {
      if (aim === null || aim === undefined) {
        gone += dt;
        if (gone > hold) { on = null; mean = null; }
        return { on };
      }
      gone = 0;
      mean = mean === null ? aim : mean + (aim - mean) * (1 - Math.exp(-dt / tau));
      if (on === null) on = mean <= core ? 'core' : 'edge';
      else if (on === 'core' && mean > leave) on = 'edge';
      else if (on === 'edge' && mean <= core) on = 'core';
      return { on };
    },
    reset() { on = null; mean = null; gone = 0; },
  };
}
