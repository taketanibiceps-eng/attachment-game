// VR版：外す作業の状態（掃除 → ロックボルト2か所 → ピン2本）。画面を持たない。
// スマホ版（swap.js）の「段を1つずつ進める仕組み」は使わない。体の動きは、段の並びどおりには起きないため。
// 間違いの名前・叩く回数は、スマホ版と同じ物。同じ種類の間違いは、ピン1本（ロックボルト1か所）につき1回だけ数える。

import { DRIVE_HITS } from '../swap.js';

const PINS = ['link', 'arm'];
const LOCK_PARTS = ['outer', 'inner', 'bolt'];
const NEED = 360;          // ナット1個を、ゆるめる量（度）
const ACT = 15;            // スパナをこれだけ回したら「回そうとした」（度。掛けただけでは数えない）
const ORDER = 45;          // 外側が付いたまま内側を・すきまを見ないまま、これだけ回したら間違い（それまでは一言。2個のナットは上下に17mmしか離れておらず、掛け違いがある。スパナは口が近づくと掛かるので、手のぶれでも少しは回る）
const GRIP_MIN = 0.2;      // 突き棒の、先（ピンに当てる端）から握りまで（m）。これより先を握ると、手を痛める（後ろを持つ）
const AIM_MAX = 0.6;       // 突き棒の先の、芯からのずれ ÷ ピンの半径。これより外は、ふち

// told：オペに「抜け止めを外します」と伝えたか、load：ピンにかかっている力（＋＝押さえ込み、－＝吊られている、0＝フリー）、
// frontClear：ピンの抜ける側の正面が空いているか
export function createRemove({ told = true, load = { link: 0, arm: 0 }, frontClear = true } = {}) {
  const mud = { link: 1, arm: 1 }; const grime = { link: 1, arm: 1 };
  const looked = { link: false, arm: false };
  const parts = {}; const deg = {};
  for (const p of PINS) { for (const k of [...LOCK_PARTS, 'collar', 'pin']) parts[`${k}:${p}`] = 'on'; deg[`outer:${p}`] = 0; deg[`inner:${p}`] = 0; }
  const pin = { link: { hits: 0 }, arm: { hits: 0 } };
  const loads = { ...load }; let front = frontClear; let isTold = told;
  const mistakes = []; const counted = new Set();

  const no = (note) => (note ? { ok: false, note } : { ok: false });
  // はじめての間違いだけ、数える。2回目からは again で名前だけ返す
  const mistake = (name, key, extra = {}) => {
    if (counted.has(`${name}:${key}`)) return { ok: false, again: name, ...extra };
    counted.add(`${name}:${key}`); mistakes.push(name);
    return { ok: false, mistake: name, ...extra };
  };
  const untold = () => (isTold ? null : mistake('noTell', 'all'));
  const onPin = (id) => parts[id] === 'on' || parts[id] === 'loose';
  const lockOn = (p) => LOCK_PARTS.some((k) => onPin(`${k}:${p}`));
  const stray = () => PINS.flatMap((p) => LOCK_PARTS.map((k) => `${k}:${p}`)).filter((id) => parts[id] !== 'tray' && !onPin(id));

  function phase() {
    if (PINS.some((p) => mud[p] > 0)) return 'wipe';
    if (PINS.some((p) => grime[p] > 0)) return 'brush';
    for (const p of PINS) if (lockOn(p)) return `lock:${p}`;
    for (const p of PINS) if (parts[`pin:${p}`] !== 'sheet') return `pin:${p}`;
    return stray().length ? 'tidy' : 'done';
  }
  const cleaning = () => ['wipe', 'brush'].includes(phase());

  const r = {
    MISTAKE_NAMES: ['noTell', 'gapNoLook', 'nutOrder', 'boltLost', 'pinOrder', 'pinFront', 'gripRod', 'aimEdge', 'pinDrop', 'pinDirty'],
    mud, grime, looked, pin, mistakes,
    get phase() { return phase(); },
    get done() { return phase() === 'done'; },
    get told() { return isTold; },
    part: (id) => parts[id],
    turned: (id) => deg[id],
    tell() { isTold = true; },
    setLoad(p, v) { loads[p] = v; },
    setFront(clear) { front = clear; },

    // ウエスで拭く・ワイヤブラシで磨く。share：このぶんだけ減らす（0〜1）
    wipe(p, share) { return untold() || rubOff(mud, p, share); },
    brush(p, share) { return untold() || rubOff(grime, p, share); },
    // ナットとボスのすきまを、よく見た
    look(p) { looked[p] = true; return { ok: true }; },

    // スパナを回す。which：'outer'（外側＝下のナット）／'inner'。delta：このコマにゆるむ向きへ回した度、
    // swing：掛けてからの正味の度、held：もう1丁が、内側のナットに掛かっているか、
    // outerBusy：（内側を回すとき）もう1丁が、外側のナットに掛かっているか。掛かっていれば、この手は「押さえ」
    turn(p, which, { delta = 0, swing = 0, held = false, outerBusy = false } = {}) {
      const u = untold(); if (u) return u;
      const tried = swing >= ACT;
      if (cleaning()) return no(tried && 'notYet');
      if (p === 'arm' && lockOn('link')) return no(tried && 'lockOrder');
      const id = `${which}:${p}`;
      if (parts[id] !== 'on') return no();
      if (which === 'inner' && outerBusy && parts[`outer:${p}`] === 'on') return { ok: false, hold: true };      // 押さえの手は、動いても数えない
      if (!looked[p]) return swing >= ORDER ? mistake('gapNoLook', p) : no(tried && 'lookFirst');
      if (which === 'outer') {
        if (!held) return no(tried && 'needHold');
      } else {
        const outer = parts[`outer:${p}`];
        if (outer === 'on') return swing >= ORDER ? mistake('nutOrder', p) : no(tried && 'innerNut');
        if (outer === 'loose') return no(tried && 'takeOuter');
      }
      deg[id] = Math.min(NEED, deg[id] + Math.max(0, delta));
      if (deg[id] >= NEED) parts[id] = 'loose';
      return { ok: true, turned: deg[id], done: deg[id] >= NEED };
    },

    // つまんで取る（握って取る）。id：'outer:link'・'inner:link'・'bolt:link'・'collar:link'・'pin:link'（arm も同じ）
    take(id) {
      const [kind, p] = id.split(':'); const s = parts[id];
      if (s === 'ground' || (s === 'sheet' && kind === 'collar')) { parts[id] = 'hand'; return { ok: true }; }
      if (s === 'loose') {
        if (kind === 'inner' && onPin(`outer:${p}`)) return no('takeOuter');
        parts[id] = 'hand'; return { ok: true };
      }
      if (s !== 'on') return no();
      if (kind === 'outer' || kind === 'inner') return no('stillTight');
      if (kind === 'bolt') { if (onPin(`outer:${p}`) || onPin(`inner:${p}`)) return no('stillTight'); parts[id] = 'hand'; return { ok: true }; }
      if (kind === 'collar') { if (onPin(`bolt:${p}`)) return no('stillTight'); parts[id] = 'hand'; return { ok: true }; }
      return no('notLoose');                                 // ピンは、pull で抜く
    },
    // 放す。where：'tray'（容器）／'sheet'（ウエス）／'ground'
    put(id, where) {
      const [kind, p] = id.split(':');
      if (parts[id] !== 'hand') return no();
      if (kind === 'collar') { parts[id] = where; return { ok: true }; }                // カラーの置き場所は、採点しない
      const good = kind === 'pin' ? 'sheet' : 'tray';
      if (where === good) { parts[id] = good; return { ok: true }; }
      parts[id] = 'ground';
      return mistake(kind === 'pin' ? 'pinDirty' : 'boltLost', p);
    },

    // ハンマーで叩く。via：'direct'（じかに）／'rod'（突き棒ごし）。grip：突き棒の、先（ピンに当てる端）から握りまで（m）、aim：芯からのずれ ÷ ピンの半径
    hit(p, { via = 'direct', grip = 1, aim = 0 } = {}) {
      const u = untold(); if (u) return u;
      if (!phase().startsWith('pin:')) return no(phase() === 'done' || phase() === 'tidy' ? null : 'notYet');
      if (parts[`pin:${p}`] !== 'on') return no();
      if (p === 'arm' && parts['pin:link'] === 'on') return mistake('pinOrder', 'all');
      if (loads[p] !== 0) return no(loads[p] > 0 ? 'pressed' : 'hung');
      if (!front) return mistake('pinFront', p);
      if (pin[p].hits >= DRIVE_HITS) { parts[`pin:${p}`] = 'ground'; return mistake('pinDrop', p, { dropped: true }); }
      if (via === 'direct') { if (pin[p].hits > 0) return no('useRod'); }
      else if (grip < GRIP_MIN) return mistake('gripRod', p);
      else if (aim > AIM_MAX) return mistake('aimEdge', p);
      const collarFell = parts[`collar:${p}`] === 'on';
      if (collarFell) parts[`collar:${p}`] = 'ground';
      pin[p].hits += 1;
      return { ok: true, hits: pin[p].hits, loose: pin[p].hits >= DRIVE_HITS, collarFell };
    },
    // 抜けかけのピンを、手で抜き取る
    pull(p) {
      if (parts[`pin:${p}`] !== 'on' || pin[p].hits < DRIVE_HITS) return no('notLoose');
      parts[`pin:${p}`] = 'hand';
      return { ok: true };
    },

    // 今やること。sub：立て札の文の名前、targets：さわる所（輪の印を出す所）
    next() {
      const ph = phase(); const out = (sub, targets, p) => ({ phase: ph, sub, p, targets });
      if (ph === 'wipe') return out('wipe', PINS.filter((p) => mud[p] > 0).map((p) => `mud:${p}`));
      if (ph === 'brush') return out('brush', PINS.filter((p) => grime[p] > 0).map((p) => `grime:${p}`));
      if (ph === 'done') return out('done', []);
      const [kind, p] = ph.split(':');
      // 手に持っている部品・地面に落ちている部品が先
      const loose = stray();
      if (loose.some((id) => parts[id] === 'hand')) return out('toTray', ['tray'], p);
      if (loose.length) return out('toTray', loose, p);
      if (kind === 'lock') {
        if (!looked[p]) return out('look', [`outer:${p}`], p);
        const o = parts[`outer:${p}`]; const i = parts[`inner:${p}`];
        if (o === 'on') return out('outer', [`outer:${p}`], p);
        if (o === 'loose') return out('takeOuter', [`outer:${p}`], p);
        if (i === 'on') return out('inner', [`inner:${p}`], p);
        if (i === 'loose') return out('takeInner', [`inner:${p}`], p);
        return out('bolt', [`bolt:${p}`], p);
      }
      const s = parts[`pin:${p}`];
      if (s === 'hand') return out('toSheet', ['sheet'], p);
      if (s === 'ground') return out('pickPin', [`pin:${p}`], p);
      if (parts[`collar:${p}`] === 'on') return out('collar', [`collar:${p}`], p);
      if (pin[p].hits === 0) return out('hitDirect', [`tip:${p}`], p);
      if (pin[p].hits < DRIVE_HITS) return out('hitRod', [`tip:${p}`], p);
      return out('pull', [`head:${p}`], p);
    },
  };
  function rubOff(map, p, share) {
    map[p] = Math.max(0, map[p] - Math.max(0, share));
    if (map[p] < 1e-6) map[p] = 0;
    return { ok: true, left: map[p], done: map[p] === 0 };
  }
  return r;
}
