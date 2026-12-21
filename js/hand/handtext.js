// 確認ページの文。画面を持たない。

export const TITLE = '手で道具を持つ確認';

export const STEP_TEXT = {
  hands: { main: '① コントローラーを置いて、両手を顔の前に出してください', sub: '手が青く映れば、読み取れています。' },
  grab: { main: '② 台の上のスパナを、握ってつかんでください', sub: '開いた手を柄に近づけると、柄が黄色く光ります。そこで握ります。' },
  release: { main: '③ 手を開いて、スパナを放してください', sub: '放したスパナは、台に戻ります。' },
  carry: { main: '④ もう一度つかんで、右のボルトの前（黄色い印）へ移動してください', sub: '歩いて行く。または、あいている手で印を指し、親指と人さし指をつまむ。どちらでも移動できます。' },
  turn: { main: '⑤ スパナの口をナットに当てて、時計回りに回してください', sub: '戻す向きは空回りします。くり返し回して、360度で締め終わりです。' },
  back: { main: '⑥ 締め終わりました', sub: 'はじめの場所へ、自動で戻ります。' },
  done: { main: '確認はここまでです。そのまま続けて試せます', sub: '下の数字を、あとで教えてください。終わるときは、ゴーグルのメニューから終わります。' },
};

export const NO_HANDS = { main: '手の読み取りが使えません', sub: 'ゴーグルの設定で「ハンドトラッキング」を入にして、コントローラーを置いてから、入り直してください。' };
export const ENTRY = {
  ready: 'Meta Quest のブラウザで開き、コントローラーを置いて「VRで始める」を押してください。素手で、スパナをつかんでナットを回します。',
  noXr: 'このブラウザは、VRに対応していません。Meta Quest のブラウザで開いてください。',
  failed: 'VRを始められませんでした：',
};

const mark = (ok) => (ok ? '○' : '×');

// info：{ state, left, right, count, turned, need, fps, countdown, handsOk }
export function boardText(info) {
  const c = info.count;
  let step = STEP_TEXT[info.state];
  if (!info.handsOk) step = NO_HANDS;
  else if (info.state === 'back' && info.countdown !== null && info.countdown > 0) step = { main: `⑥ 締め終わりました。${info.countdown}秒後に、自動ではじめの場所へ戻ります`, sub: STEP_TEXT.back.sub };
  return {
    title: TITLE,
    main: step.main,
    sub: step.sub,
    rows: [
      `手の読み取り　左 ${mark(info.left)}　右 ${mark(info.right)}　（見失った回数　左 ${c.lost.left}回・右 ${c.lost.right}回）`,
      `スパナ　つかんだ ${c.grabs}回・放した ${c.releases}回`,
      `ナット　締めた量 ${Math.round(info.turned)} / ${info.need}度`,
      `移動　歩いて ${c.moves.walk}回・つまんで ${c.moves.pinch}回・自動 ${c.moves.auto}回`,
      `表示の速さ　${Math.round(info.fps)}コマ/秒`,
    ],
  };
}
