// VR版だけの文。間違いの文・力のかかり方の一言は、スマホ版（text.js）の物を使う。画面を持たない。

import { MISTAKE, NOTE as PHONE_NOTE } from '../text.js';

export const TITLE = 'アタッチメント交換 VR版（前半：バケットのピンを抜く）';
export const ENTRY = {
  ready: 'Meta Quest のブラウザで開き、コントローラーを置いて「VRで始める」を押してください。素手で道具を持って、バケットのピンを2本抜く所までを試します。まわりに、両手を広げて1歩動ける広さが要ります。',
  noXr: 'このページは、パソコン・スマホでは遊べません。Meta Quest のブラウザで開いてください。',
  failed: 'VRを始められませんでした：',
};
export const NO_HANDS = { main: '手の読み取りが使えません', sub: 'コントローラーを置いて、手を見せてください。映らないときは、ゴーグルの設定で「ハンドトラッキング」を入にして、入り直してください。' };

const PIN_NAME = { link: 'リンク側', arm: 'アーム側' };
// そのピンが、今立っている所から見て、右か左か（リンク側は、重機と反対の側）
export const sideOf = (p, at) => ((p === 'link') === (at !== 'far') ? '右' : '左');
export const pinName = (p, at) => (p ? `${PIN_NAME[p]}（${sideOf(p, at)}）` : '');

// 立て札：今やること。{p}＝ピンの名前、{n}＝残りの回数
export const STEP = {
  wipe: { main: 'ウエスで、ピンまわりの泥を拭く（2か所）', sub: '左のバケツからウエスを握って取り、ピンの先の泥に当ててこすります。道具は、手を開くとバケツへ戻ります。' },
  brush: { main: 'ワイヤブラシで、ロックボルトのねじを磨く（2か所）', sub: 'ナットの下に出ているねじに、ブラシを当てて往復させます（4往復）。' },
  look: { main: '{p}：ナットとボスのすきまを、よく見ておく', sub: 'ナットに顔を近づけて（40cmまで）、1秒見ます。輪の印が緑になれば、見えています。付けるときに、同じすきまを残して止めます。' },
  outer: { main: '{p}：外側（下）のナットを、スパナ2丁でゆるめる', sub: '1丁を内側（上）のナットに掛けて押さえ、もう1丁を外側（下）のナットに掛けて、右から手前へ引いて回します。掛かったナットは光ります（押さえ＝青、回すほう＝黄）。戻す動きは空回りです（1回転でゆるむ）。' },
  takeOuter: { main: '{p}：ゆるんだ外側のナットを、つまんで外す', sub: '親指と人さし指でつまみ、右の容器の上で指を開きます。' },
  inner: { main: '{p}：内側のナットを、スパナでゆるめる', sub: 'スパナ1丁を掛けて回します（1回転）。' },
  takeInner: { main: '{p}：ゆるんだ内側のナットを、つまんで外す', sub: 'つまんで、右の容器へ入れます。' },
  bolt: { main: '{p}：ロックボルトを、上へ抜く', sub: 'カラーの上に出ているボルトの頭をつまみ、容器へ入れます。' },
  toTray: { main: '外した物を、容器に入れる', sub: '右の台の上の容器の上で、指を開きます。地面に落ちた物は、つまんで拾います。' },
  collar: { main: '{p}：カラーを、ピンの先から外す', sub: 'ピンの先の輪をつまんで、手前へ抜きます。右のウエスの上へ置きます。' },
  hitDirect: { main: '{p}のピン：1発目は、石頭ハンマーで、ピンの先をじかに叩く', sub: 'ハンマーの柄を握り、振りかぶって、ピンの先（手前の端）を、向こうへ叩きます。' },
  hitRod: { main: '{p}のピン：突き棒を当てて、その尻を叩く（あと{n}回）', sub: '突き棒の後ろ寄りを握り、先をピンの芯にまっすぐ当てます（輪の印が緑＝芯、赤＝ふち）。もう片方の手のハンマーを振りかぶって、突き棒の尻を叩きます。突き棒は手前へ0.6m出るので、1歩よけて、振れる所に立ちます。' },
  pull: { main: '{p}のピン：向こう側へ回り、頭を握って抜き取る', sub: '道具を放し、あいた手で、バケットの向こうに立っている「向こう側」の札を指して、親指と人さし指をつまむと、移動します。ピンの頭を握って、まっすぐ手前へ引きます。もう叩きません。' },
  toSheet: { main: '抜いたピンを、ウエスの上に置く', sub: '「手前」の札を指して戻り、右の地面のウエスの上で、手を開きます。' },
  pickPin: { main: '落ちたピンを、握って拾う', sub: '拾って、ウエスの上に置きます。' },
  done: { main: 'ここまでです（前半の確認）', sub: 'ピンが2本とも抜けました。下の数字を、あとで教えてください。終わるときは、ゴーグルのメニューから終わります。' },
};
STEP.tidy = STEP.toTray;

// 一言（間違いに数えない）
export const NOTE = {
  notYet: PHONE_NOTE.notNow,
  lockOrder: 'ロックボルトは、リンク側から外します。',
  needHold: '内側（上）のナットを、もう1丁のスパナで押さえます。',
  innerNut: 'いま掛かっているのは、内側（上）のナットです。外側（下）のナットから回します。',
  closer: 'もっと顔を近づけます。',
  takeOuter: 'ゆるんだ外側のナットを、先に、つまんで外します。',
  stillTight: 'まだ外せません。',
  lookFirst: '回す前に、ナットとボスのすきまを見ます（顔を40cmまで近づけて、1秒）。',
  stuck: '手が見えない所では、放せません。握り直して（つまみ直して）から、見える所で放します。',
  notLoose: 'まだ抜けません。叩いて、抜けかけにします。',
  useRod: '2発目からは、突き棒を当てて、その尻を叩きます。',
  collarFell: 'カラーが落ちました。',
  looked: 'すきまを見ました。',
  loose: 'ピンが抜けかけました。もう叩きません。向こう側へ回って、手で抜き取ります。',
  pressed: PHONE_NOTE.pressed, hung: PHONE_NOTE.hung,
  // 同じ間違いの2回目から（数えない）
  gripRod: '突き棒の後ろを持ちます。', aimEdge: 'ピンの芯に、まっすぐ当てます。', gapNoLook: '先に、ナットとボスのすきまを見ます。', nutOrder: '外側（下）のナットが先です。',
  pinOrder: 'リンク側のピンが先です。', pinFront: '抜ける側の正面を、空けてもらいます。', noTell: '先に、オペに伝えます。', boltLost: '拾って、容器に入れます。', pinDirty: '拾って、ウエスの上に置きます。', pinDrop: '',
};
export const MISTAKE_TITLE = '間違い';
export const mistakeText = (name) => MISTAKE[name] || name;
// 結果の行に出す、間違いの短い名前
export const MISTAKE_SHORT = {
  noTell: '伝えずに始めた', gapNoLook: 'すきまを見ていない', nutOrder: 'ナットの順番', boltLost: '部品を地面に置いた', pinOrder: 'ピンの順番',
  pinFront: '正面に人', gripRod: '突き棒の先を握った', aimEdge: '突き棒がふち', pinDrop: 'ピンを叩き落とした', pinDirty: 'ピンを地面に置いた',
};

const fill = (text, v) => text.replace('{p}', v.p || '').replace('{n}', v.n ?? '');

// 立て札の文。info：{ next（remove.next()）, at, hitsLeft, handsOk, mistakes, lost, fps, seconds, note }
export function boardText(info) {
  const step = info.handsOk ? STEP[info.next.sub] || STEP.done : NO_HANDS;
  const v = { p: pinName(info.next.p, info.at), n: info.hitsLeft };
  const rows = [];
  const m = info.mistakes;
  rows.push(m.length ? `間違い ${m.length}回：${m.map((x) => MISTAKE_SHORT[x] || x).join('・')}` : '間違い 0回');
  rows.push(`手を見失った回数　左 ${info.lost.left}回・右 ${info.lost.right}回`);
  rows.push(info.fps.worst ? `表示の速さ　平均 ${Math.round(info.fps.average)}・最低 ${Math.round(info.fps.worst)} コマ/秒${info.shadowsOff ? '（重いので影を消しました）' : ''}` : '表示の速さ　測っています');
  const s = Math.floor(info.seconds);
  rows.push(`時間　${Math.floor(s / 60)}分${String(s % 60).padStart(2, '0')}秒`);
  return { title: TITLE, main: fill(step.main, v), sub: fill(step.sub, v), rows };
}
