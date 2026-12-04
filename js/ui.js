// 操作画面（3Dの上に重ねる DOM）。帯、ボタン、持ち物、吹き出し、止めて出す文、倉庫、結果。
// 説明文は自動では出さない。出すのは「説明」を押したときだけ。

import { BUTTON, TITLE, INTRO, CONTROLS, ROTATE, MISTAKE_TITLE, ORDER, STORE, BAG, RESULT, HAND_NONE } from './text.js';
import { PAD } from './input.js';

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const ARM_DELAY_MS = 400;    // ボタンが出てから受け付けるまでの間

// 退場の画面に出す、元請けの顔（鬼の形相）
const ANGRY_FACE = '<svg viewBox="0 0 120 104" width="92" height="80" aria-hidden="true">' + '<circle cx="60" cy="62" r="38" fill="#d8281e" stroke="#1a1a1a" stroke-width="3"/>' + '<path d="M20 52 A40 40 0 0 1 100 52 L108 57 L12 57 Z" fill="#ffffff" stroke="#1a1a1a" stroke-width="3" stroke-linejoin="round"/>' + '<path d="M30 62 L54 73 M90 62 L66 73" stroke="#1a1a1a" stroke-width="6" stroke-linecap="round"/>' + '<circle cx="46" cy="76" r="5" fill="#ffffff"/><circle cx="74" cy="76" r="5" fill="#ffffff"/>' + '<circle cx="47" cy="76" r="2.2" fill="#1a1a1a"/><circle cx="73" cy="76" r="2.2" fill="#1a1a1a"/>' + '<path d="M42 92 Q60 82 78 92 L75 98 Q60 91 45 98 Z" fill="#ffffff" stroke="#1a1a1a" stroke-width="2.5" stroke-linejoin="round"/>' + '<path d="M52 90 V95 M60 88.5 V93.5 M68 90 V95" stroke="#1a1a1a" stroke-width="1.6"/>' + '<path d="M104 22 l8 -6 M108 30 l10 0 M100 14 l2 -9" stroke="#d8281e" stroke-width="4" stroke-linecap="round"/>' + '<path d="M16 22 l-8 -6 M12 30 l-10 0 M20 14 l-2 -9" stroke="#d8281e" stroke-width="4" stroke-linecap="round"/>' + '</svg>';

// 「素手」の絵（道具の絵と並べる）
const BARE_HAND = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><g fill="#f1c9a2" stroke="#6b4a2e" stroke-width="1.6" stroke-linejoin="round"><rect x="21" y="5" width="5" height="17" rx="2.5"/><rect x="27" y="3" width="5" height="19" rx="2.5"/><rect x="33" y="5" width="5" height="17" rx="2.5"/><rect x="39" y="9" width="4.6" height="14" rx="2.3"/><path d="M20.5 18h23.5v8a11 11 0 0 1-11 11h-4a11 11 0 0 1-9.5-5.5l-6.3-10.6a2.6 2.6 0 0 1 4.4-2.8l2.9 3.9z"/></g></svg>');

export function createUI(root, onAction, { screenPos } = {}) {
  root.textContent = '';
  const band = el('div', 'band');
  const tools = el('div', 'tools');
  const helpBtn = el('button', 'tool-btn', BUTTON.help);
  const soundBtn = el('button', 'tool-btn', BUTTON.soundOn);
  const orderBtn = el('button', 'tool-btn', BUTTON.order);
  for (const [b, ev] of [[helpBtn, 'help'], [soundBtn, 'sound'], [orderBtn, 'order']]) {
    b.type = 'button';
    b.addEventListener('click', (e) => { e.preventDefault(); if (!paused && !panel) onAction(ev); });
  }
  tools.append(helpBtn, soundBtn, orderBtn);
  const timer = el('div', 'timer');
  const chip = el('div', 'chip');
  const toast = el('div', 'toast');
  const bar = el('div', 'bar');
  const hand = el('div', 'hand');
  const side = el('div', 'side');           // 左に並べる点検の項目（矢板を切る場面）
  const inventory = el('button', 'inventory');
  inventory.type = 'button';
  inventory.addEventListener('click', (e) => { e.preventDefault(); if (!paused && !panel) onAction('bag'); });
  const stick = el('div', 'stick'); const knob = el('div', 'stick-knob'); stick.append(knob);
  const lookpad = el('div', 'lookpad', '◀　▶');
  const marks = el('div', 'marks');
  const bubbles = el('div', 'bubbles');
  const overlay = el('div', 'overlay');
  const rotate = el('div', 'rotate', ROTATE);
  root.append(marks, bubbles, band, tools, timer, chip, toast, bar, hand, side, inventory, stick, lookpad, overlay, rotate);
  for (const n of [band, tools, timer, chip, toast, hand, side, inventory, stick, lookpad, overlay]) n.hidden = true;
  let lastSide = '';

  let armedAt = 0;
  let lastButtons = '';
  let lastHand = '';
  let paused = false;        // 文を出して止めている（時計も止まる）
  let panel = null;          // 'store'｜'boards'：開いている間も時計は進む
  let toastTimer = 0;
  const liveBubbles = new Set();
  const markNodes = new Map();
  let storeButtons = null; let storeHeld = null; let storeLabel = STORE.held; let storeMax = 0;

  function button(label, kind, handler) {
    const b = el('button', 'btn btn-' + kind, label);
    b.type = 'button';
    b.addEventListener('click', (e) => { e.preventDefault(); handler(); });
    return b;
  }
  function card(...children) {
    overlay.textContent = '';
    const c = el('div', 'card');
    c.append(...children);
    overlay.append(c);
    overlay.hidden = false;
    return c;
  }
  function closeOverlay() { overlay.hidden = true; overlay.textContent = ''; paused = false; panel = null; storeButtons = null; }
  // 持ち物の目盛り（パラメーター）。count 個ぶんを塗る。max 以上で赤
  function gauge(count, max) {
    const g = el('span', 'gauge' + (count >= max ? ' is-full' : ''));
    for (let i = 0; i < max; i++) g.append(el('span', 'gauge-cell' + (i < count ? ' is-on' : '')));
    return g;
  }
  function list(className, lines) { const ul = el('ul', className); for (const line of lines) ul.append(el('li', '', line)); return ul; }

  const ui = {
    get paused() { return paused; },
    get panel() { return panel; },
    get armed() { return performance.now() >= armedAt; },
    portrait: () => window.innerHeight > window.innerWidth,
    close: closeOverlay,

    // はじめの画面。jobs：[[id, 名前], …]。作業を1つ選んで始める
    showIntro(touch, jobs = [['job1', BUTTON.start]]) {
      paused = true;
      const row = el('div', 'job-row');
      for (const [id, name] of jobs) { const b = button(name, 'primary', () => { closeOverlay(); onAction('start:' + id); }); b.dataset.job = id; row.append(b); }
      card(el('h1', 'title', TITLE), list('how', [...INTRO, touch ? CONTROLS.touch : CONTROLS.mouse]), row);
    },

    setStep(label) { if (band.textContent !== label) band.textContent = label; band.hidden = !label; },
    setTools(visible, orderVisible) { tools.hidden = !visible; orderBtn.hidden = !orderVisible; },
    setSound(on) { soundBtn.textContent = on ? BUTTON.soundOn : BUTTON.soundOff; },
    setTimer(text) { timer.hidden = text === null; if (text !== null && timer.textContent !== text) timer.textContent = text; },
    setChip(text) { chip.hidden = !text; if (text && chip.textContent !== text) chip.textContent = text; },

    // 右上のボタン。同じ並びなら作り直さない
    setButtons(items) {
      const key = items.map((b) => b.event + '=' + b.label).join('|');
      if (key === lastButtons) return;
      lastButtons = key;
      armedAt = performance.now() + ARM_DELAY_MS;
      bar.textContent = '';
      for (const { event, label, kind } of items) {
        bar.append(button(label, kind || 'act', () => { if (!paused && !panel && performance.now() >= armedAt) onAction(event); }));
      }
    },

    // 歩いているときの持ち物（名前の並び）。null で隠す
    // 歩いているときの持ち物。max：一度に運べる数。目盛りは、いっぱい（max 以上）で赤くなる
    setInventory(names, max = 5) {
      inventory.hidden = names === null;
      if (names === null) return;
      const key = names.join('|') + '>' + max;
      if (inventory.dataset.key === key) return;
      inventory.dataset.key = key;
      inventory.textContent = '';
      inventory.classList.toggle('is-full', names.length >= max);
      inventory.append(gauge(names.length, max), el('span', 'inv-text', BAG.count(names.length, max) + (names.length ? '：' + names.join('・') : '')));
    },

    // 作業の画面で、手に持つ道具を選ぶ並び。items：[{id, label}]、current：今の道具
    setHand({ visible, items = [], current = null, icons = new Map() }) {
      hand.hidden = !visible;
      if (!visible) return;
      // 文字ではなく、道具の絵を並べる。1列で絵が小さくなりすぎるときは、2列にする
      const n = items.length + 1;
      const room = window.innerHeight - hand.offsetTop - 16;
      const one = Math.floor((room - (n - 1) * 3) / n);
      const two = one < 34;
      hand.classList.toggle('is-two', two);
      const rows = two ? Math.ceil(n / 2) : n;
      const h = Math.max(28, Math.min(42, Math.floor((room - (rows - 1) * 3) / rows)));
      if (hand.dataset.h !== String(h)) { hand.dataset.h = String(h); hand.style.setProperty('--hand-h', h + 'px'); }
      const key = items.map((i) => i.id).join('|') + '>' + current + '>' + icons.size;
      if (key === lastHand) return;
      lastHand = key;
      hand.textContent = '';
      const all = [{ id: 'none', label: HAND_NONE }, ...items];
      for (const it of all) {
        const src = it.id === 'none' ? BARE_HAND : icons.get(it.id);
        const b = el('button', 'hand-btn' + ((current || 'none') === it.id ? ' is-on' : ''), src ? '' : it.label);
        b.type = 'button';
        b.dataset.tool = it.id;
        b.title = it.label; b.setAttribute('aria-label', it.label);
        if (src) { const img = el('img', 'hand-pic'); img.src = src; img.alt = ''; img.draggable = false; b.append(img); }
        // なぞっている指とは別の指でも持ち替えられるよう、pointerdown で受ける
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!paused) onAction('hand:' + it.id); });
        hand.append(b);
      }
      // 今、手に持っている物の名前だけ、並びの左上に小さく出す
      hand.append(el('div', 'hand-name', (all.find((it) => it.id === (current || 'none')) || all[0]).label));
    },

    // 持ち替える道具の絵を、しばらく光らせる
    hintHand(id) {
      const b = hand.querySelector('.hand-btn[data-tool="' + id + '"]');
      if (!b) return;
      b.classList.remove('is-hint'); void b.offsetWidth; b.classList.add('is-hint');
      setTimeout(() => b.classList.remove('is-hint'), 2600);
    },

    // 手に持つ道具の並びが、画面の右をどれだけ使っているか（px）
    handWidth: () => (hand.hidden ? 0 : hand.offsetWidth + 14),
    // 左に並べる点検の項目。items：[{event, label, on}]、null で隠す
    setPanel(items) {
      side.hidden = !items;
      if (!items) { lastSide = ''; return; }
      const key = items.map((i) => i.label + (i.on ? '*' : '')).join('|');
      if (key === lastSide) return;
      lastSide = key;
      side.textContent = '';
      for (const it of items) {
        const b = el('button', 'side-btn' + (it.on ? ' is-on' : ''), it.label);
        b.type = 'button'; b.dataset.event = it.event;
        b.addEventListener('click', (e) => { e.preventDefault(); if (!paused) onAction(it.event); });
        side.append(b);
      }
    },
    panelWidth: () => (side.hidden ? 0 : side.offsetWidth + 16),

    // 持ち物の一覧（持ち物の帯を押すと出る）
    showBag(items, icons = new Map()) {
      panel = 'bag';
      const grid = el('div', 'store-grid');
      for (const it of items) {
        const b = el('div', 'store-item');
        if (icons.has(it.id)) { const img = el('img', 'store-pic'); img.src = icons.get(it.id); img.alt = ''; b.append(img); }
        b.append(el('span', 'store-name', it.name));
        grid.append(b);
      }
      const head = el('div', 'store-head');
      head.append(el('div', 'store-title', BAG.title), el('div', 'store-hint', items.length ? BAG.total(items.length) : STORE.none), button(BUTTON.close, 'primary', closeOverlay));
      const c = card(head, grid);
      c.classList.add('card-store');
    },

    // 短い知らせ（操作への返事）。少しで消える
    toasts: [],
    toast(text, ms = 2600) {
      ui.toasts.push(text);
      toast.textContent = text; toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
    },

    bubble(who, text, ms = 1700) {
      const b = el('div', 'bubble bubble-' + who, text);
      const item = { who, node: b };
      bubbles.append(b);
      liveBubbles.add(item);
      ui.update();
      setTimeout(() => { b.remove(); liveBubbles.delete(item); }, ms);
    },

    // 画面を止めて、間違いの理由を出す。「わかった」で閉じる
    stop(text, extra) {
      paused = true;
      return new Promise((resolve) => {
        armedAt = performance.now() + ARM_DELAY_MS;
        const c = card(el('div', 'stop-title', MISTAKE_TITLE), el('p', 'stop-text', text), el('p', 'stop-extra', extra || ''),
          button(BUTTON.ok, 'primary', () => { if (performance.now() < armedAt) return; closeOverlay(); resolve(); }));
        c.classList.add('card-stop');
      });
    },

    showHelp({ title, lines }) {
      paused = true;
      const c = card(el('div', 'help-title', title), list('help-lines', lines), button(BUTTON.close, 'primary', closeOverlay));
      c.classList.add('card-help');
    },

    // 指示のカード。「わかった」で閉じる
    showOrder(order = ORDER) {
      paused = true;
      return new Promise((resolve) => {
        const c = card(el('div', 'order-title', order.title), el('div', 'order-from', order.from), list('order-lines', order.lines),
          button(BUTTON.ok, 'primary', () => { closeOverlay(); resolve(); }));
        c.classList.add('card-order');
      });
    },

    // 倉庫：道具を押して選ぶ。items：[{id, name}]、held：持っている id の並び
    // opts：{ title, hint, prefix }。prefix は出来事の名前の頭（'store'＝倉庫、'stash'＝作業場所に置いた道具）
    showStore(items, held, icons = new Map(), opts = {}) {
      const prefix = opts.prefix || 'store';
      panel = prefix;
      storeLabel = opts.held || STORE.held;
      storeMax = opts.max || 0;
      const grid = el('div', 'store-grid');
      storeButtons = new Map();
      for (const it of items) {
        const b = el('button', 'store-item');
        b.type = 'button'; b.dataset.tool = it.id;
        if (icons.has(it.id)) { const img = el('img', 'store-pic'); img.src = icons.get(it.id); img.alt = ''; img.draggable = false; b.append(img); }
        b.append(el('span', 'store-name', it.name));
        b.addEventListener('click', (e) => { e.preventDefault(); onAction(prefix + ':toggle:' + it.id); });
        storeButtons.set(it.id, b);
        grid.append(b);
      }
      storeHeld = el('div', 'store-held');
      const head = el('div', 'store-head');
      head.append(el('div', 'store-title', opts.title || STORE.title), el('div', 'store-hint', opts.hint || STORE.hint), button(opts.done || BUTTON.storeDone, 'primary', () => { closeOverlay(); onAction(prefix + ':done'); }));
      const c = card(head, grid, storeHeld);
      c.classList.add('card-store');
      ui.updateStore(held, items);
    },
    updateStore(held, items) {
      if (!storeButtons) return;
      for (const [id, b] of storeButtons) b.classList.toggle('is-on', held.includes(id));
      const names = held.map((id) => (items.find((t) => t.id === id) || { name: id }).name);
      storeHeld.textContent = '';
      if (storeMax) storeHeld.append(gauge(held.length, storeMax), el('span', 'inv-text', BAG.count(held.length, storeMax) + '　'));
      storeHeld.append(el('span', '', storeLabel + '：' + (names.length ? names.join('・') : STORE.none)));
    },

    showResult({ rank, lines }) {
      paused = true;
      const head = el('div', 'rank-row');
      head.append(el('div', 'rank rank-' + rank, rank), el('div', 'rank-word', RESULT.rankWord[rank]));
      const c = card(el('div', 'result-title', RESULT.title), head, list('result-lines', lines),
        button(BUTTON.retry, 'primary', () => onAction('retry')));
      c.classList.add('card-result');
    },

    // 悪い結末（労災事故・現場退場）
    // 画面を一瞬赤くする（けがをした瞬間）
    flash() { const f = el('div', 'flash'); root.append(f); setTimeout(() => f.remove(), 800); },

    showBad({ title, lines, face }) {
      paused = true;
      const parts = [el('div', 'bad-title', title), list('bad-lines', lines), button(BUTTON.retry, 'primary', () => onAction('retry'))];
      if (face) { const f = el('div', 'bad-face'); f.innerHTML = ANGRY_FACE; parts.unshift(f); }
      const c = card(...parts);
      c.classList.add('card-stop', 'card-bad');
    },

    // 移動の丸（左下）と視点の丸（右下）。歩いている間は、いつも出しておく
    setPads(visible, s, looking) {
      stick.hidden = !visible; lookpad.hidden = !visible;
      if (!visible) return;
      const base = root.getBoundingClientRect();
      const x = s.active ? s.ox - base.left : PAD; const y = s.active ? s.oy - base.top : base.height - PAD;
      stick.style.left = x + 'px'; stick.style.top = y + 'px';
      knob.style.transform = 'translate(' + (s.active ? s.x * 40 : 0) + 'px,' + (s.active ? s.y * 40 : 0) + 'px)';
      stick.classList.toggle('is-on', !!s.active);
      lookpad.classList.toggle('is-on', !!looking);
    },

    // 3Dの物に付ける札（数字や確認の印）。items：[{id, x, y, text, kind, event}]
    setMarks(items) {
      const base = root.getBoundingClientRect();
      const seen = new Set();
      for (const it of items) {
        seen.add(it.id);
        let node = markNodes.get(it.id);
        if (!node) {
          node = el(it.event ? 'button' : 'div', 'mark');
          if (it.event) { node.type = 'button'; node.addEventListener('click', (e) => { e.preventDefault(); if (!paused) onAction(node.dataset.event); }); }
          markNodes.set(it.id, node);
          marks.append(node);
        }
        if (it.event) node.dataset.event = it.event;
        const cls = 'mark mark-' + (it.kind || 'label');
        if (node.className !== cls) node.className = cls;
        if (node.textContent !== it.text) node.textContent = it.text;
        // 押す所の印：名前は長押し・読み上げ用。tag は、どちら側かを書く小さな字（要る所だけ）
        if (it.name !== undefined && node.title !== it.name) { node.title = it.name; node.setAttribute('aria-label', it.name); }
        if ((node.dataset.tag || '') !== (it.tag || '')) node.dataset.tag = it.tag || '';
        node.style.left = (it.x - base.left) + 'px'; node.style.top = (it.y - base.top) + 'px';
      }
      for (const [id, node] of markNodes) if (!seen.has(id)) { node.remove(); markNodes.delete(id); }
    },

    // 吹き出しを、話している人の頭の上に置き直す（毎コマ呼ぶ）
    update() {
      if (!screenPos) return;
      const base = root.getBoundingClientRect();
      const stacked = {};
      for (const { who, node } of liveBubbles) {
        const p = screenPos(who);
        // align つき（手元の画面）：決まった所に、左そろえ・右そろえで出す
        node.classList.toggle('is-left', p.align === 'left'); node.classList.toggle('is-right', p.align === 'right');
        // 同じ人の吹き出しが重なるときは、ずらして並べる（stack：+1 で下へ、-1 で上へ）
        if (p.align) { const n = stacked[who] || 0; stacked[who] = n + 1; node.style.left = (p.x - base.left) + 'px'; node.style.top = (p.y - base.top + n * 38 * (p.stack || 1)) + 'px'; continue; }
        const x = Math.min(Math.max(p.x - base.left, 90), base.width - 90);
        const y = Math.min(Math.max(p.y - base.top, 150), base.height - 60);   // 上のボタンの列には重ねない
        node.style.left = x + 'px'; node.style.top = y + 'px';
      }
    },
  };
  return ui;
}
