// 道具置き場の道具・車の装備と、版ごとの区分。画面は持たない。
// 区分：need＝要る／ok＝あってもよい／forbidden＝使ってはいけない／それ以外＝要らない（extra）

export const TOOLS = [
  { id: 'sethammer', name: '石頭ハンマー' },
  { id: 'hammer', name: '大ハンマー' },
  { id: 'tsukibo', name: '突き棒' },
  { id: 'grease', name: 'グリスガン' },
  { id: 'cleaner', name: 'ブレーキクリーナー' },
  { id: 'spanner', name: 'スパナ（2丁）' },
  { id: 'monkey', name: 'モンキーレンチ' },
  { id: 'brush', name: 'ワイヤブラシ' },
  { id: 'waste', name: 'ウエス' },
  { id: 'bar', name: 'バール' },
  { id: 'kakeya', name: '掛矢' },
  { id: 'kensaki', name: '剣先スコップ' },
];

export const JOB_TOOLS = {
  // ロックボルトのダブルナットは、スパナ2丁（メガネレンチ）で回す：内側を押さえて、外側を回す。ねじは、先にワイヤブラシで掃除する。
  // モンキーレンチは、角をなめやすいので「あってもよい」（持って行っても減点しない。2026-12-04 に決めた）
  // バケット → バケット
  bucket: { need: ['sethammer', 'tsukibo', 'grease', 'spanner', 'brush', 'waste'], ok: ['hammer', 'cleaner', 'monkey'], forbidden: [] },
  // バケット → Zフォーク（油圧ホースがある。口はブレーキクリーナーで掃除し、スパナで締める）
  fork: { need: ['sethammer', 'tsukibo', 'grease', 'cleaner', 'spanner', 'brush', 'waste'], ok: ['hammer', 'monkey'], forbidden: [] },
  // バケット → 油圧ブレーカー（Zフォークと同じ道具）
  breaker: { need: ['sethammer', 'tsukibo', 'grease', 'cleaner', 'spanner', 'brush', 'waste'], ok: ['hammer', 'monkey'], forbidden: [] },
};

export const EXTRA_SECONDS = 5;   // 要らない道具1つにつき足す時間
// 道具置き場に置いてあるバケツ。選んだ道具は、これに入れてまとめて運ぶ（数の限りは無い。2026-12-04 に決めた）
export const PAIL = { id: 'pail', name: 'バケツ' };

export function classOf(job, id) {
  const j = JOB_TOOLS[job];
  if (j.need.includes(id)) return 'need';
  if (j.ok.includes(id)) return 'ok';
  if (j.forbidden.includes(id)) return 'forbidden';
  return 'extra';
}

// 持って行った道具の判定。使ってはいけない道具も、持って行けば余計な道具に数える
export function judge(job, ids) {
  const j = JOB_TOOLS[job];
  const missing = j.need.filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => ['extra', 'forbidden'].includes(classOf(job, id)));
  return { missing, extra, penaltySeconds: extra.length * EXTRA_SECONDS };
}

export function createInventory() {
  const held = [];
  const check = (id) => { if (!TOOLS.some((t) => t.id === id)) throw new Error('道具の一覧に無い: ' + id); };
  return {
    add(id) { check(id); if (!held.includes(id)) held.push(id); },
    remove(id) { const i = held.indexOf(id); if (i >= 0) held.splice(i, 1); },
    toggle(id) { check(id); if (held.includes(id)) { held.splice(held.indexOf(id), 1); return false; } held.push(id); return true; },
    has: (id) => held.includes(id),
    list: () => [...held],
  };
}

// 車に積んである装備と腰道具（身に着ける物）。ウエスは、道具置き場に置く（2026-12-04）
export const GEAR = [
  // 腰道具・ポケット
  { id: 'driver', name: 'マイナスドライバー' },
  { id: 'shino', name: 'シノ' },
  { id: 'kanazuchi', name: 'ハンマー（腰）' },
  { id: 'scale', name: 'スケール' },
  { id: 'cutter', name: 'カッター' },
  // 足・目・手
  { id: 'nagagutsu', name: '安全長靴' },
  { id: 'sneaker', name: 'スニーカー' },
  { id: 'megane', name: '保護メガネ' },
  { id: 'sunglass', name: 'サングラス' },
  { id: 'tebukuro', name: '革手袋' },
  { id: 'gomute', name: 'ゴム手袋' },
  { id: 'gunte', name: '軍手' },
];
// 足もとと手は、これが無いと作業を始められない（手は、革手袋かゴム手袋のどちらか）
export const GEAR_FEET = 'nagagutsu';
export const GEAR_HANDS = ['tebukuro', 'gomute'];
const GEAR_NEED = ['driver', 'shino', 'nagagutsu', 'megane'];
const GEAR_OK = ['kanazuchi', 'scale', 'tebukuro', 'gomute'];

// 身に着けた物の判定。違う物は1つにつき5秒足す（減点）
export function judgeGear(ids) {
  const missing = GEAR_NEED.filter((id) => !ids.includes(id));
  if (!GEAR_HANDS.some((id) => ids.includes(id))) missing.push('tebukuro');
  const wrong = ids.filter((id) => !GEAR_NEED.includes(id) && !GEAR_OK.includes(id));
  return { missing, wrong, penaltySeconds: wrong.length * EXTRA_SECONDS };
}

export const toolName = (id) => (TOOLS.find((t) => t.id === id) || GEAR.find((t) => t.id === id) || { name: id }).name;
