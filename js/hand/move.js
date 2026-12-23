// 床の印を指して、つまんで移動する。画面を持たない。

const FAR = 6;             // これより遠い床は、指していないことにする（m）
const PICK = 0.6;          // 指した所から、印までの遠さ（m）
const PINCH_ON = 0.018;    // 親指と人さし指のすき間が、これより狭くなったら「つまんだ」（m）
const PINCH_OFF = 0.04;    // これより広がったら、戻る
const AIM_SEC = 0.25;      // 印をこれだけ指し続けてから、つまむ（指したとたんのつまみでは動かない）
const GRACE = 0.3;         // つまむ動きで指す先が外れても、これだけの間は、さっきの印を指していることにする

// 肩のあたり。head：頭の位置、yaw：頭の向き（ラジアン。0＝−Z、＋で左へ）
export function shoulderOf(head, yaw, side) {
  const s = side === 'right' ? 1 : -1;
  return [head[0] + Math.cos(yaw) * 0.18 * s, head[1] - 0.22, head[2] - Math.sin(yaw) * 0.18 * s];
}

// 肩から手（人さし指の付け根）を通る線が、床に当たる所。指していなければ null
export function pointAt({ shoulder, hand }) {
  const dy = hand[1] - shoulder[1];
  if (dy > -0.02) return null;
  const t = -shoulder[1] / dy;
  const x = shoulder[0] + (hand[0] - shoulder[0]) * t; const z = shoulder[2] + (hand[2] - shoulder[2]) * t;
  if (Math.hypot(x - shoulder[0], z - shoulder[2]) > FAR) return null;
  return { x, z };
}

// 肩から手を通る線に、いちばん近い向きの物（maxDeg 度以内）。targets：[{ id, at: [x, y, z] }]。戻り：id か null
// 床の印だけでなく、立っている札も指せる（物の陰になる印へ移るとき）
export function pickByRay({ shoulder, hand }, targets, maxDeg = 10) {
  const d = [hand[0] - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]];
  const dl = Math.hypot(d[0], d[1], d[2]);
  if (dl < 1e-6) return null;
  let best = null; let bestCos = Math.cos(maxDeg * Math.PI / 180);
  for (const t of targets) {
    const v = [t.at[0] - shoulder[0], t.at[1] - shoulder[1], t.at[2] - shoulder[2]];
    const vl = Math.hypot(v[0], v[1], v[2]);
    if (vl < 1e-6) continue;
    const c = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / (dl * vl);
    if (c >= bestCos) { best = t.id; bestCos = c; }
  }
  return best;
}

export function pickMarker(hit, markers) {
  if (!hit) return null;
  let best = null; let bestD = PICK;
  for (const m of markers) { const d = Math.hypot(m.x - hit.x, m.z - hit.z); if (d <= bestD) { best = m; bestD = d; } }
  return best;
}

export function createPinch() {
  const p = {
    held: false,
    // gap：親指と人さし指のすき間（m）。読めなければ null。戻り：{ down：今つまんだ }
    step(gap) {
      if (gap === null || gap === undefined) { p.held = false; return { down: false }; }
      if (!p.held && gap < PINCH_ON) { p.held = true; return { down: true }; }
      if (p.held && gap > PINCH_OFF) p.held = false;
      return { down: false };
    },
  };
  return p;
}

export function createJump() {
  let aimed = null; let sec = 0; let away = 0;
  return {
    get aimed() { return aimed; },
    get ready() { return aimed !== null && sec >= AIM_SEC; },
    // picked：指している印の名前（無ければ null）、pinchDown：今つまんだか。戻り：移動する印の名前か null
    step({ picked, pinchDown }, dt) {
      if (picked !== null) { if (picked !== aimed) { aimed = picked; sec = 0; } away = 0; }
      else if (aimed !== null) { away += dt; if (away > GRACE) { aimed = null; sec = 0; } }
      const go = pinchDown && aimed !== null && sec >= AIM_SEC ? aimed : null;
      if (picked !== null) sec += dt;
      if (go) { aimed = null; sec = 0; }
      return go;
    },
  };
}
