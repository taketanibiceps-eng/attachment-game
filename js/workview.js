// 作業の見せ方の決まり：その段でどこを見るか・押したときにどんな動作をするか・オペへの指示かどうか。画面は持たない。
// 2026-12-04 の指示：「全ての作業は目の前に視点が来るように」「拭く・磨くなどの行為は必ず動作として」「オペに指示を出す際は必ず手を挙げて」

// 動作の名前（動きそのものは swapjob.js が持つ）
export const ACTION_KINDS = ['wipe', 'brush', 'ring', 'nut', 'nut2', 'boltOut', 'boltIn', 'hammer', 'hammerRod', 'push', 'driver', 'gun', 'spray', 'twist', 'wrench', 'lever'];

// 動作の長さ（ミリ秒）と、効く時（0〜1。ここで、拭けた・回った・抜けた、になる）
const TIMING = {
  gun: [1700, 0.6], hammer: [900, 0.6], hammerRod: [900, 0.6], push: [900, 0.55], ring: [1100, 0.45],
  boltOut: [1100, 0.5], boltIn: [1100, 0.6], lever: [1000, 0.5], twist: [1300, 0.65],
};
const STEP_KIND = {
  wipe: 'wipe', brush: 'brush', ringOff: 'ring', ringOn: 'ring', insert: 'push', bush: 'push', hole: 'driver',
  coat: 'gun', grease: 'gun', greaseChisel: 'gun', clean: 'spray', thread: 'twist', tighten: 'wrench', valves: 'lever',
};

// 押したときの動作。step：今の段（progress は、押す前の数）。戻り：{ kind, ms, hit }。動作が無ければ null
export function actionOf(step, target) {
  if (!step) return null;
  const what = step.id.split(':')[0];
  let kind = STEP_KIND[what] || null;
  if (step.kind === 'leak') kind = 'wrench';                                             // 漏れている口を締め直す
  else if (what === 'unlock') kind = ['nut2', 'nut', 'boltOut'][step.progress || 0];     // 外側のナット（スパナ2丁）→ 内側 → ボルトを抜く
  else if (what === 'lock') kind = ['boltIn', 'nut', 'nut2'][step.progress || 0];        // ボルトを通す → 内側 → 外側（スパナ2丁）
  else if (what === 'drive') kind = step.progress ? 'hammerRod' : 'hammer';              // 1発目は直接、あとは突き棒ごし
  if (!kind) return null;
  const [ms, hit] = TIMING[kind] || [1300, 0.7];
  return { kind, ms, hit, target };
}

// その段で見る所。戻り：{ targets: [押す所の名前…], view: 'front'｜'side'｜'top' }。全体を見る段は null
const LOCKS = ['lock:link', 'lock:arm'];
const JOINTS = ['joint:1', 'joint:2'];
const CHOICE_FOCUS = {
  gap: LOCKS, nutFeel: LOCKS, recheck: LOCKS, loosen: ['lock:link'], nutCount: ['lock:arm'], nutPos: ['lock:arm'],
  ringCheck: ['ring'], pick: ['pin:arm'], side: ['pin:arm'], hold: JOINTS, hosePort: JOINTS, chisel: ['chisel'], strike: ['chisel'],
};
const CHOICE_SIDE = { grip: ['pin:link'], aim: ['pin:link'], where: ['pin:link'], catch: ['pin:link'] };
export function focusOf(step) {
  if (!step) return null;
  const what = step.id.split(':')[0];
  const side = what === 'drive' || what === 'insert';
  // ゴムパッキンを付ける段：置いてあるゴムパッキンと、付ける先（耳の内側、ピン穴の口）を、上からのぞく。アームを下ろしてもらう前も、耳の間を見る
  if (step.id === 'ringOn') return { targets: ['ring', 'pin:arm'], view: 'top' };
  if (step.id === 'bring') return { targets: ['pin:arm'], view: 'top' };
  // ゴムパッキンを外す段：耳の板の間なので、上からのぞく
  // ピンを入れる段：ピンは、頭のある側（向こう＝重機の左）から入れる。向こう側へ回って見る
  if (step.kind === 'tap') return { targets: [step.target, ...Object.keys(step.trap || {})], view: what === 'insert' ? 'far' : side ? 'side' : step.id === 'ringOff' ? 'top' : 'front' };
  // グリスを入れる段：口は、耳の板の間のボスに付いている。後ろ（重機と反対の側）の上から、全体を見る
  if (step.kind === 'multi') return { targets: [...step.targets], view: step.id === 'grease' ? 'rear' : 'front' };
  if (step.kind === 'free') return { targets: ['pin:' + step.pin], view: 'side' };
  if (step.kind === 'align') return { targets: ['pin:' + step.pin], view: 'far' };                // 穴を合わせる：ピンを入れる側（向こう）から見る
  if (step.kind === 'leak') return { targets: [...JOINTS], view: 'front' };
  if (step.kind === 'choice') {
    if (CHOICE_FOCUS[step.id]) return { targets: [...CHOICE_FOCUS[step.id]], view: 'front' };
    if (CHOICE_SIDE[step.id]) return { targets: [...CHOICE_SIDE[step.id]], view: 'side' };
  }
  return null;
}

// 見る点から、視点を決める。points：[[x, y, z], …]（手元の画面の座標。+z が手前）
// view：'front'（手前の少し右上から）｜'side'（ピンの軸の横から。抜ける・入るのが見える）｜'top'（上からのぞく。耳の板の間が見える）、close：動作の間（目の前まで寄る）
// far：向こう側（重機の左。ピンの頭のある側）の少し上から
const DIRS = { front: [0.32, 0.26, 1], side: [1, 0.32, 0.62], top: [0.3, 1, 0.7], machine: [-1, 0.2, 0.75], rear: [1, 0.62, 0.42], far: [0.32, 0.26, -1] };      // machine：重機の側の手前から（立てたブレーカーの、重機の側の面を見る）
// dir：向きを、じかに決めるとき（グリスの口。口ごとに、見える向きが違う）
export function frameCam(points, { view = 'front', close = false, dir: own = null } = {}) {
  const n = points.length;
  const look = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / n);
  const spread = Math.max(0, ...points.map((p) => Math.hypot(p[0] - look[0], p[1] - look[1], p[2] - look[2])));
  const far = view === 'side' ? 0.35 : 0;                                   // 横からは、突き棒・抜けるピンが入るよう、少し引く
  const d = (close ? 1.0 + spread * 0.8 : Math.min(2.6, 1.1 + spread * 2.1)) + far;      // 長さ1は、実物の約0.6m
  const dir = own || DIRS[view] || DIRS.front;
  const len = Math.hypot(...dir);
  return { pos: look.map((v, k) => v + dir[k] / len * d), look };
}

// グリスの口を見る向きの候補（見えやすい順）。n：口の向いている向き（x-y の面の中、長さ1）、side：口のある側（手前＝1、向こう＝−1）
// 口は、耳の板の間のボスに付いている。口の向いている側から、口のある側へ少し寄って見る。物に隠れる向きは、画面の側で飛ばす
export function greaseViews(n, side = 1) {
  const base = Math.atan2(n.y, n.x);
  // はじめは、少し斜めから（真正面だと、口金が点にしか見えない）。次に真正面、だめなら大きく回る
  const pair = (m) => (Math.sin(base + m) >= Math.sin(base - m) ? [m, -m] : [-m, m]);      // 上へ回るほうを先に
  // 終わりの2組は、口の真横・少し裏から（真下を向いた口を、地面より上から横にのぞくとき）
  const turns = [...pair(0.45), 0, ...pair(0.85), ...pair(1.15), ...pair(1.5), ...pair(1.85)];
  const list = [];
  for (const t of turns) for (const lean of [0.4, 0.65, 0.2]) {
    const d = [Math.cos(base + t), Math.sin(base + t), lean * side]; const len = Math.hypot(...d);
    list.push(d.map((v) => v / len));
  }
  return list;
}

// オペへの指示になる選択（声をかけて、動かしてもらう・止めてもらう・確かめてもらう）。このときは、必ず手を挙げる
const ASKS = { setDown: 'light', lever: 'lock', lockAgain: 'stop', tell: 'tell', relief: 'clear', face: 'ask', nutCount: 'tell', mode: 'ask', chisel: 'press' };
export const asksOperator = (stepId, optionId) => ASKS[stepId] === optionId;
