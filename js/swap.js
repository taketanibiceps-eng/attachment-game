// アタッチメント交換の手順の決まり。画面は持たない。
// 版：'bucket'（バケットを外して、別のバケットを付ける）／'fork'（バケットを外して、Zフォークを付ける）／'breaker'（バケットを外して、油圧ブレーカーを付ける）
// ブレーカー版の、ブレーカーだけの所（高圧側と戻り側・配管の切り替え・チゼルのグリス・空打ち）は、勉強会には無く、一般的な取り扱いに合わせた。
// 手順は、2026-04-18 のアタッチメント交換勉強会の内容に合わせてある。
// 外し方・付け方は、2026-12-04 に受け取った作業手順（ロックボルト＋ダブルナットの機械）に合わせた。Zフォーク・ブレーカーも、同じ骨組みで付ける：
//   外す：エンジン停止とロック → オペに伝える → 掃除 → ロックボルト（外側のナット → 内側のナット → ボルト）を2か所 → リンク側のピン → アーム側のピン → リンクを逃がす
//   付ける：アーム側を合わせてピン（手で入れる）→ リンク側を合わせてピン → エンジン停止とロック → ロックボルト（ボルト → 内側のナット → 外側のナット）を2か所 → 確かめる
//   （2026-12-02 の解説動画に合わせた「アームに仮の棒 → リンク側 → アーム側」は、やめた）

export const VERSIONS = ['bucket', 'fork', 'breaker'];
export const TOL = 3;            // 穴が合っているとみなす、ずれ（mm）
export const BIG = 30;           // 合図「大きく」1回で動く量（mm）
export const SMALL = 5;          // 合図「ちょい」1回で動く量（mm）
export const DRIVE_HITS = 4;     // ピンを抜くのに叩く回数
export const INSERT_PUSH = 3;    // ピンを、手で押し込む回数（穴が合っていれば、叩かずに入る）
const EXTRA_SIGNAL = 0.02;       // 余計な合図1回につき、出来から引く割合
const EXTRA_MAX = 0.3;

export const SWAP_MISTAKES = ['twoSignal', 'pressure', 'gripRod', 'pinDirty', 'pinOrder', 'forcePin', 'wrongPin', 'pinSide', 'upsideDown', 'singleNut', 'nutDeep', 'twist', 'noLeakCheck', 'hoseCross', 'modeWrong', 'chiselGrease', 'blankFire', 'pressDown', 'floating', 'noLeverLock', 'aimEdge', 'pinDrop', 'pinchHand', 'ringNoCheck',
  'noTell', 'gapNoLook', 'nutOrder', 'boltLost', 'pinFront', 'nutNoCheck', 'noRecheck', 'leakTouch'];
// 不安全行動（けがにつながる行い）
export const SWAP_UNSAFE = ['pressure', 'gripRod', 'forcePin', 'singleNut', 'floating', 'noLeverLock', 'pinDrop', 'pinchHand', 'noTell', 'pinFront', 'leakTouch'];
export const SWAP_BAD = ['finger'];   // ピン穴に指を入れた：労災事故で終わり

// その作業に使える道具（手に持つ物）
export const USES = {
  hammer: ['sethammer', 'hammer'],
  driver: ['driver'],
  shino: ['shino', 'driver'],
  grease: ['grease'],
  cleaner: ['cleaner'],
  spanner: ['spanner'],      // 油圧ホースの口（36・41）。モンキーは使わない
  nut: ['spanner', 'monkey'],   // ロックボルトのナット（ダブルナット）。スパナ2丁（メガネレンチ）が基本。モンキーでも回せる
  brush: ['brush'],          // ロックボルトのねじを掃除する（ワイヤブラシ）
  waste: ['waste'],          // ピンまわりの泥を拭く
};

const XS = [20, -25, 35, -15, 40, -30, 10, -45, 25];
const YS = [-15, 30, -35, 20, -10, 40, -25, 15, -40];
const LS = [25, -20, -35, 15, 30, -10, 40, -25, 20];

// 種（seed）ごとの出題
//   load：ピンにかかっている力（＋＝押さえ込んでいる → 上げてもらう、－＝吊られている → 下げてもらう）
//   off：付けるときの穴のずれ（mm。x＋＝アームが前に出すぎ、y＋＝アームが高い）
//   flipped：Zフォークが裏返って置いてある／nutMissing：ナットが1個しか付いて来ていない／leak：動かしたあとに漏れる口（0＝漏れない）
export function plan(seed) {
  const n = Math.max(1, Math.floor(seed) || 1);
  const i = (n - 1) % 9;
  return {
    load: { link: [1, -1, 2, -2][(n - 1) % 4], arm: n % 2 ? -1 : 1 },
    off: { arm: { x: XS[i], y: YS[i] }, link: { x: LS[i] } },
    flipped: n % 3 === 0,
    nutMissing: n % 2 === 0,
    leak: n % 3,
  };
}

// そのずれ（mm）を 0 にするのに要る、合図の最少の回数
export function minSignals(v) {
  const a = Math.abs(v);
  const lo = Math.floor(a / BIG); const hi = Math.ceil(a / BIG);
  return Math.min(lo + (a - lo * BIG) / SMALL, hi + (hi * BIG - a) / SMALL);
}

const opt = (id, ok, mistake) => (ok ? { id, ok: true } : { id, ok: false, mistake });
const choice = (id, options) => ({ id, kind: 'choice', options });
const tapStep = (id, target, tool, count = 1, extra = {}) => ({ id, kind: 'tap', target, tool, count, progress: 0, ...extra });
const multi = (id, targets, tool, extra = {}) => ({ id, kind: 'multi', targets, tool, doneSet: new Set(), ...extra });
const NIPPLES = ['nip:1', 'nip:2', 'nip:3', 'nip:4'];

function buildSteps(version, p) {
  const remove = [
    { id: 'stop', kind: 'do' },
    choice('role', [opt('one', true), opt('two', false, 'twoSignal')]),
    // 機体の固定：バケットの置き方 → エンジン停止とロック → 「抜け止めを外す」と伝える
    choice('setDown', [opt('press', false, 'pressDown'), opt('light', true), opt('float', false, 'floating')]),
    choice('lever', [opt('lock', true), opt('go', false, 'noLeverLock')]),
    choice('tell', [opt('tell', true), opt('silent', false, 'noTell')]),
    // 掃除：ピンまわりの泥 → ロックボルトのねじ（ワイヤブラシ）→ ナットとボスのすきまを見ておく
    multi('wipe', ['pin:link', 'pin:arm'], 'waste'),
    multi('brush', ['lock:link', 'lock:arm'], 'brush'),
    choice('gap', [opt('look', true), opt('skip', false, 'gapNoLook')]),
    // ロックボルトを、2か所とも外す（外側のナット → 内側のナット → ボルト。スパナ2丁）。外した物は容器に入れて点検
    choice('loosen', [opt('outer', true), opt('inner', false, 'nutOrder')]),
    tapStep('unlock:link', 'lock:link', 'nut', 3),
    tapStep('unlock:arm', 'lock:arm', 'nut', 3),
    choice('boltKeep', [opt('tray', true), opt('ground', false, 'boltLost')]),
    // リンク側のピン：力を抜く → 突き棒の持ち方・当て方 → 抜ける側の正面を空ける → 叩く（1発目は直接、あとは突き棒）→ 最後は手で受ける → 置く
    { id: 'free:link', kind: 'free', pin: 'link' },
    choice('grip', [opt('front', false, 'gripRod'), opt('back', true)]),
    choice('aim', [opt('center', true), opt('edge', false, 'aimEdge')]),
    choice('where', [opt('clear', true), opt('go', false, 'pinFront')]),
    tapStep('drive:link', 'pin:link', 'hammer', DRIVE_HITS, { trap: { 'pin:arm': 'pinOrder' } }),
    choice('catch', [opt('drop', false, 'pinDrop'), opt('hold', true)]),
    choice('keep', [opt('stand', true), opt('roll', false, 'pinDirty')]),
    // アーム側のピン
    { id: 'free:arm', kind: 'free', pin: 'arm' },
    tapStep('drive:arm', 'pin:arm', 'hammer', DRIVE_HITS),
    // 2本とも抜けたら、バケットシリンダーを縮めてリンクを逃がしてもらう
    choice('relief', [opt('hands', false, 'pinchHand'), opt('clear', true)]),
    { id: 'lift', kind: 'do' },
    // ゴムパッキンは、アームとバケットの間にある。ピンが2本とも抜けて、アームが上がってからでないと外せない
    tapStep('ringOff', 'ring', null),
  ];
  // 付ける骨組み（3つの版とも同じ）：アーム側のピン → リンク側のピン（バケットシリンダーで合わせる）→ エンジン停止とロック → ロックボルト2か所。ピンは手で入れる
  //   ring：ゴムパッキンを見て、バケットに付ける段を入れる（バケット）／side：ピンを入れる側を選ぶ（バケット）／nut：ナットの数を選ぶ（Zフォーク・ブレーカー）
  const pins = ({ ring = false, side = false, nut = false } = {}) => [
    multi('coat', ['pin:arm', 'pin:link'], 'grease'),    // ピンにグリスを塗ってから入れる
    ...(ring ? [
      choice('ringCheck', [opt('skip', false, 'ringNoCheck'), opt('look', true)]),   // ゴムパッキンに、傷・切れが無いかを見る
      tapStep('ringOn', 'ring', null),                                             // アームとバケットの間に入る物。アームが来る前に、バケットの決まった所（耳の内側、ピン穴の口）へ付けておく
    ] : []),
    // 付ける物の準備が済んでから、離れて合図し、アームを下ろしてもらう（それまで、アームは手前で止めてある）
    { id: 'bring', kind: 'do' },
    { id: 'align:arm', kind: 'align', pin: 'arm', axes: ['x', 'y'], probed: false },
    choice('pick', [opt('arm', true), opt('link', false, 'wrongPin')]),
    ...(side ? [choice('side', [opt('left', true), opt('right', false, 'pinSide')])] : []),
    tapStep('insert:arm', 'pin:arm', null, INSERT_PUSH),
    { id: 'align:link', kind: 'align', pin: 'link', axes: ['x'], probed: false },
    tapStep('insert:link', 'pin:link', null, INSERT_PUSH),
    // ロックボルト：手を出す前に、もう一度エンジン停止とロック → 穴を合わせる → ボルト → 内側のナット（すきまを残す）→ 外側のナット
    choice('lockAgain', [opt('stop', true), opt('go', false, 'noLeverLock')]),
    tapStep('hole:arm', 'lock:arm', 'driver'),
    ...(nut ? [choice('nutCount', p.nutMissing ? [opt('tight1', false, 'singleNut'), opt('tell', true)] : [opt('single', false, 'singleNut'), opt('double', true)])] : []),
    choice('nutPos', [opt('flush', true), opt('deep', false, 'nutDeep')]),
    tapStep('lock:arm', 'lock:arm', 'nut', 3),
    tapStep('hole:link', 'lock:link', 'driver'),
    tapStep('lock:link', 'lock:link', 'nut', 3),
    choice('nutFeel', [opt('check', true), opt('skip', false, 'nutNoCheck')]),   // 手で回らないこと・すきまを確かめる
  ];
  // 動かしてもらったあと、ロックボルトとナットをもう一度見る
  const recheck = choice('recheck', [opt('look', true), opt('done', false, 'noRecheck')]);
  if (version === 'bucket') {
    return [...remove,
      ...pins({ ring: true, side: true }),
      multi('grease', NIPPLES, 'grease'),
      { id: 'test', kind: 'do' },
      recheck,
    ];
  }
  // 油圧ホース2本。between：口を掃除したあと、つなぐ前に入れる段
  const hoses = (between = []) => [
    multi('clean', ['joint:1', 'joint:2'], 'cleaner'),
    ...between,
    multi('thread', ['joint:1', 'joint:2'], null),
    choice('hold', [opt('free', false, 'twist'), opt('hold', true)]),
    multi('tighten', ['joint:1', 'joint:2'], 'spanner'),
    multi('valves', ['valve:1', 'valve:2'], null),
  ];
  const tail = [{ id: 'test', kind: 'do' }, recheck, { id: 'leak', kind: 'leak', checked: false }];
  if (version === 'fork') {
    return [...remove,
      choice('face', [opt('asIs', !p.flipped, 'upsideDown'), opt('ask', true)]),
      tapStep('bush', 'bush', null),                    // ブッシュを、両側から押し込んでおく
      ...pins({ nut: true }), ...hoses(),
      multi('grease', NIPPLES, 'grease'),
      ...tail,
    ];
  }
  // ブレーカー：高圧側と戻り側を確かめてつなぐ／配管をブレーカー用に切り替えてもらう／チゼルのグリスは押し付けた状態で／空打ちしない
  return [...remove,
    ...pins({ nut: true }),
    ...hoses([choice('hosePort', [opt('any', false, 'hoseCross'), opt('mark', true)])]),
    choice('mode', [opt('ask', true), opt('skip', false, 'modeWrong')]),
    multi('grease', NIPPLES, 'grease'),
    choice('chisel', [opt('hang', false, 'chiselGrease'), opt('press', true)]),
    tapStep('greaseChisel', 'chisel', 'grease'),
    choice('strike', [opt('press', true), opt('air', false, 'blankFire')]),
    ...tail,
  ];
}

export function createSwap(seed, version = 'bucket') {
  if (!VERSIONS.includes(version)) throw new Error('版の一覧に無い: ' + version);
  const p = plan(seed);
  const steps = buildSteps(version, p);
  const S = {
    version, seed, plan: p, steps,
    index: 0,
    get step() { return steps[S.index] || null; },
    get done() { return S.index >= steps.length; },
    attached: 'old',                         // 'old'（はじめのバケットが付いている）｜'none'｜'new'
    pins: { link: 'in', arm: 'in' },
    pinPos: { link: 1, arm: 1 },             // 1＝奥まで入っている、0＝抜けた
    locks: { link: true, arm: true },        // ロックボルトが通っているか
    clips: { link: true, arm: true },        // ロックボルトのナットが、2個（ダブル）掛かっているか
    nuts: { link: 2, arm: 2 },               // ロックボルトに掛かっているナットの数（2＝外側と内側、1＝内側だけ、0＝無し）
    holes: { link: false, arm: false },      // 付けるとき：ドライバーを差して、ロックボルトの穴を合わせたか
    wiped: { link: false, arm: false },      // 外す前に、ピンまわりの泥を拭いたか
    brushed: { link: false, arm: false },    // 外す前に、ロックボルトのねじをワイヤブラシで掃除したか
    oldRing: 'seated',                       // 外すバケットのゴム（Oリング）：'seated'（アームとバケットの間）｜'off'（アームが上がったあとで、外した）
    relieved: false,                         // リンク側を抜いたあと、リンクを逃がしてもらったか
    kept: { link: null, arm: null },         // 抜いたピンの置き方
    rings: 'none',                           // 付けるバケットのゴム（Oリング）：'none'｜'set'（バケットの決まった所に付けた。アームを下ろす前）
    hoses: { 1: { clean: false, thread: false, tight: false }, 2: { clean: false, thread: false, tight: false } },
    valves: { 1: false, 2: false },
    greased: new Set(),
    coated: { link: false, arm: false },     // 入れる前に、ピンにグリスを塗ったか
    bushed: false,                           // Zフォーク：ブッシュを押し込んだか
    chiselGreased: false,                    // ブレーカー：チゼルにグリスを入れたか
    load: 0,
    off: { x: 0, y: 0 },
    flipped: version === 'fork' && p.flipped,
    leaking: 0,
    signals: 0,
    mistakeLog: [],

    do(id) {
      const st = S.step;
      if (!st || st.kind !== 'do' || st.id !== id) return no();
      if (id === 'lift') { S.attached = 'none'; S.locks = { link: false, arm: false }; S.clips = { link: false, arm: false }; S.nuts = { link: 0, arm: 0 }; S.holes = { link: false, arm: false }; S.rings = 'none'; }
      if (id === 'test' && version !== 'bucket') S.leaking = p.leak;
      return next();
    },
    choose(id) {
      const st = S.step;
      if (!st || st.kind !== 'choice') return no();
      const o = st.options.find((x) => x.id === id);
      if (!o) return no();
      if (!o.ok) return mistake(o.mistake);
      if (st.id === 'keep') { S.kept.link = id; S.kept.arm = id; }
      if (st.id === 'relief') S.relieved = true;
      if (st.id === 'face') S.flipped = false;      // 裏返っていたら、オペに返してもらう
      return next();
    },
    // 合図。dir：'up'｜'down'｜'fwd'（アームを前へ）｜'back'（手前へ）、size：'big'｜'small'
    signal(dir, size = 'small') {
      const st = S.step;
      if (!st) return no();
      if (st.kind === 'free') {
        if (dir !== 'up' && dir !== 'down') return no();
        S.load += dir === 'up' ? -1 : 1;
        S.signals += 1;
        return { ok: true };
      }
      if (st.kind !== 'align') return no();
      const axis = dir === 'up' || dir === 'down' ? 'y' : dir === 'fwd' || dir === 'back' ? 'x' : null;
      if (!axis || !st.axes.includes(axis)) return no();
      const amount = (size === 'big' ? BIG : SMALL) * (dir === 'up' || dir === 'fwd' ? 1 : -1);
      S.off[axis] += amount;
      S.signals += 1;
      st.probed = false;                              // 動かしたら、確かめ直す
      return { ok: true };
    },
    // ピンを軽く叩いて、力がかかっていないか確かめる
    feel() {
      const st = S.step;
      if (!st || st.kind !== 'free') return no();
      return { ok: true, free: S.load === 0, state: S.load > 0 ? 'pressed' : S.load < 0 ? 'hung' : 'free' };
    },
    // 穴の合いを確かめる。how：'finger'（指を入れる）｜'shino'（シノ・ドライバーを差す）
    probe(how) {
      const st = S.step;
      if (!st || st.kind !== 'align') return no();
      if (how === 'finger') return { ok: false, bad: 'finger' };
      const aligned = Math.abs(S.off.x) <= TOL && Math.abs(S.off.y) <= TOL;
      st.probed = aligned;
      return { ok: true, aligned, hint: { x: Math.sign(S.off.x), y: Math.sign(S.off.y) } };
    },
    // 次へ進める（フリーにする段：「これで抜く」、穴を合わせる段：「ピンを入れる」）
    proceed() {
      const st = S.step;
      if (!st) return no();
      if (st.kind === 'free') {
        if (S.load !== 0) return mistake('pressure');
        return next();
      }
      if (st.kind !== 'align') return no();
      if (Math.abs(S.off.x) > TOL || Math.abs(S.off.y) > TOL) return mistake('forcePin');
      if (!st.probed) return { ok: false, note: 'probeFirst' };
      return next();
    },
    // 物を押す。hand：手に持っている道具（null＝何も持っていない）
    // dry：下見（できるかどうかだけ答えて、何も変えない。間違いも数えない）。動作を見せてから、本番を呼ぶために使う
    tap(target, hand = null, dry = false) {
      const st = S.step;
      if (!st) return no();
      const miss = (name) => (dry ? { ok: false, mistake: name } : mistake(name));
      const fine = { ok: true, dry: true };
      if (st.kind === 'align') {
        return { ok: false, note: 'notNow' };
      }
      if (st.kind === 'leak') {
        if (!target.startsWith('joint:')) return { ok: false, note: 'notNow' };
        if (!st.checked) return { ok: false, note: 'checkFirst' };
        if (S.leaking !== Number(target.slice(6))) return { ok: false, note: 'notNow' };
        if (!USES.spanner.includes(hand)) return { ok: false, need: 'spanner' };
        if (dry) return fine;
        S.leaking = 0;
        return { ok: true, fixed: true };
      }
      if (st.kind !== 'tap' && st.kind !== 'multi') return { ok: false, note: 'notNow' };
      const targets = st.kind === 'tap' ? [st.target] : st.targets;
      if (!targets.includes(target)) return st.trap && st.trap[target] ? miss(st.trap[target]) : { ok: false, note: 'notNow' };
      if (st.wrong && st.wrong[hand]) return miss(st.wrong[hand]);
      if (st.tool && !USES[st.tool].includes(hand)) return { ok: false, need: st.tool };
      if (st.kind === 'multi') {
        if (st.doneSet.has(target)) return { ok: false, note: 'alreadyDone' };
        if (dry) return fine;
        st.doneSet.add(target);
        effect(st, target);
        return st.doneSet.size >= st.targets.length ? next() : { ok: true };
      }
      if (dry) return fine;
      st.progress += 1;
      const [what, pin] = st.id.split(':');
      // 外す：外側のナット → 内側のナット →（3回目で）ボルト。付ける：ボルト → 内側のナット →（3回目で）外側のナット
      if (what === 'unlock' && st.progress <= 2) { S.nuts[pin] = 2 - st.progress; S.clips[pin] = false; }
      if (what === 'lock' && st.progress === 1) S.locks[pin] = true;
      if (what === 'lock' && st.progress === 2) S.nuts[pin] = 1;
      if (what === 'drive') S.pinPos[pin] = 1 - st.progress / st.count;
      if (what === 'insert') S.pinPos[pin] = st.progress / st.count;
      if (st.progress < st.count) return { ok: true };
      effect(st, target);
      return next();
    },
    // 今の段で押す所。[{ target, done, left（残りの回数。2回以上の所だけ）, tag（どちら側かを書く所）}]
    // 出すのは、今やる所だけ。順番を間違えやすい段（リンク側のピンを先に抜く）は、間違いのほうも出す
    spots() {
      const st = S.step;
      if (!st) return [];
      if (st.kind === 'multi') return st.targets.map((t) => ({ target: t, done: st.doneSet.has(t) }));
      if (st.kind === 'leak') return st.checked && S.leaking ? [{ target: 'joint:' + S.leaking, done: false }] : [];
      if (st.kind !== 'tap') return [];
      const traps = Object.keys(st.trap || {});
      const main = { target: st.target, done: false };
      if (st.count > 1) main.left = st.count - st.progress;
      if (traps.length) main.tag = true;
      return [main, ...traps.map((t) => ({ target: t, done: false, tag: true }))];
    },
    // 動かしてもらったあと、ホースの口の油の漏れを確かめる。how：'eye'（目で見る）｜'hand'（手でさわる。高い圧の油で、けがをする）
    check(how = 'eye') {
      const st = S.step;
      if (!st || st.kind !== 'leak') return no();
      if (how === 'hand') return mistake('leakTouch');
      st.checked = true;
      return { ok: true, leak: S.leaking };
    },
    finish() {
      const st = S.step;
      if (!st || st.kind !== 'leak') return no();
      if (!st.checked) return mistake('noLeakCheck');
      if (S.leaking) return { ok: false, note: 'leakLeft' };
      return next();
    },
    // 出来：合図の回数（余計な合図が多いほど、点が下がる）
    result() {
      let min = 0;
      for (const st of steps) {
        if (st.kind === 'free') min += Math.abs(p.load[st.pin]);
        if (st.kind === 'align') min += st.pin === 'arm' ? minSignals(p.off.arm.x) + minSignals(p.off.arm.y) : minSignals(p.off.link.x);
      }
      const extra = Math.max(0, S.signals - min);
      return { signals: S.signals, minSignals: min, leftover: Math.min(EXTRA_MAX, extra * EXTRA_SIGNAL) };
    },
  };
  const no = () => ({ ok: false });
  const mistake = (name) => { S.mistakeLog.push(name); return { ok: false, mistake: name }; };
  function effect(st, target) {
    const [what, pin] = st.id.split(':');
    if (what === 'unlock') S.locks[pin] = false;
    else if (what === 'drive') { S.pins[pin] = 'out'; S.pinPos[pin] = 0; }
    else if (what === 'insert') { S.pins[pin] = 'in'; S.pinPos[pin] = 1; if (S.pins.link === 'in' && S.pins.arm === 'in') S.attached = 'new'; }
    else if (what === 'hole') S.holes[pin] = true;
    else if (what === 'lock') { S.locks[pin] = true; S.clips[pin] = true; S.nuts[pin] = 2; }
    else if (what === 'wipe') S.wiped[target.slice(4)] = true;
    else if (what === 'brush') S.brushed[target.slice(5)] = true;
    else if (what === 'ringOff') S.oldRing = 'off';
    else if (what === 'ringOn') S.rings = 'set';
    else if (what === 'coat') S.coated[target.slice(4)] = true;
    else if (what === 'bush') S.bushed = true;
    else if (what === 'nuts') { const k = target.slice(5); S.nuts[k] = 2; S.locks[k] = true; }
    else if (what === 'clean' || what === 'thread') S.hoses[target.slice(6)][what] = true;
    else if (what === 'tighten') S.hoses[target.slice(6)].tight = true;
    else if (what === 'valves') S.valves[target.slice(6)] = true;
    else if (what === 'grease') S.greased.add(target);
    else if (what === 'greaseChisel') S.chiselGreased = true;
  }
  // その段に入るときの用意
  function enter() {
    const st = S.step;
    if (!st) return;
    if (st.kind === 'free') S.load = p.load[st.pin];
    if (st.kind === 'align') S.off = st.pin === 'arm' ? { ...p.off.arm } : { x: p.off.link.x, y: 0 };
  }
  function next() { S.index += 1; enter(); return { ok: true, next: true }; }
  return S;
}
