// 進行。作業の細かい手順は swap.js が持つ。ここは、はじめ → 朝の円陣 → 作業 → 結果 の大きな流れと、間違いの数え方。

import { SWAP_MISTAKES, SWAP_UNSAFE, SWAP_BAD, VERSIONS } from './swap.js';

export const STATES = ['intro', 's1_brief', 'j_work', 'result'];
export const JOBS = VERSIONS;
export const MISTAKES = ['noGear', 'swing', ...SWAP_MISTAKES];
// 不安全行動（けがにつながる行い）。3回目で、元請けが飛んできて退場になる。手順や出来の間違いは数えない
export const UNSAFE = ['noGear', 'swing', ...SWAP_UNSAFE];
export const UNSAFE_LIMIT = 3;
// 結末（ここで終わり）：finger＝ピン穴に指を入れて労災事故／ejected＝不安全行動3回で退場
export const BAD_ENDS = [...SWAP_BAD, 'ejected'];

// その操作に要る道具（どれか1つあればよい）
const NEEDS = {
  drive: ['sethammer', 'hammer'],
  rod: ['tsukibo'],
  unlock: ['driver'],
  probe: ['shino', 'driver'],
  grease: ['grease'],
  clean: ['cleaner'],
  nut: ['spanner', 'monkey'],   // ロックボルトのナット：スパナ（2丁）が基本。モンキーでも回せる
  hose: ['spanner'],
  wipe: ['waste'],
  brush: ['brush'],          // ロックボルトのねじを掃除する
  wrench2: ['spanner'],      // ダブルナット：内側を押さえるもう1丁（スパナ2丁の組）
};

// ctx：has(id)＝その道具を持っているか、jobDone()＝交換の手順が最後まで済んだか
export function createFlow(ctx) {
  const flow = {
    state: 'intro',
    job: 'bucket',
    bad: null,          // 悪い結末で終わったとき、その種類
    mistakes: 0,
    mistakeLog: [],
    carrying: false,
    get unsafe() { return flow.mistakeLog.filter((m) => UNSAFE.includes(m)).length; },   // 不安全行動の回数
    lacks(action) {
      const list = NEEDS[action];
      if (!list) throw new Error('操作の一覧に無い: ' + action);
      return list.some((id) => ctx.has(id)) ? null : list[0];
    },
    send(event) {
      const s = flow.state;
      const live = s !== 'intro' && s !== 'result';
      if (event.startsWith('mistake:')) {
        const name = event.slice(8);
        if (!MISTAKES.includes(name)) throw new Error('間違いの一覧に無い: ' + name);
        return live ? mistake(name) : no();
      }
      if (event === 'swing') return live ? mistake('swing') : no();
      if (event.startsWith('bad:')) {          // 悪い結末：そこで終わり
        const kind = event.slice(4);
        if (!BAD_ENDS.includes(kind)) throw new Error('結末の一覧に無い: ' + kind);
        if (!live) return no();
        flow.bad = kind;
        return to('result');
      }
      if (event.startsWith('start:')) {        // はじめる（版を選ぶ）
        const job = event.slice(6);
        if (!JOBS.includes(job)) throw new Error('版の一覧に無い: ' + job);
        if (s !== 'intro') return no();
        flow.job = job;
        return to('s1_brief');
      }
      if (event === 'brief') return s === 's1_brief' ? to('j_work') : live ? { ok: true } : no();
      if (event === 'store') return s === 'j_work' ? { ok: true } : { ok: false, note: 'needBrief' };
      if (event === 'report') {
        if (s === 'j_work' && ctx.jobDone()) return to('result');
        return { ok: false, note: 'notYet' };
      }
      return no();
    },
  };
  const no = () => ({ ok: false });
  const to = (state) => { flow.state = state; return { ok: true }; };
  // eject：これが3回目の不安全行動（退場）
  const mistake = (name) => { flow.mistakes += 1; flow.mistakeLog.push(name); return { ok: false, mistake: name, eject: UNSAFE.includes(name) && flow.unsafe >= UNSAFE_LIMIT }; };
  return flow;
}
