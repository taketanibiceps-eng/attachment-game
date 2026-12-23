// VR版の音。その場で作る（外から取った音は使わない）。

export function createVrSound() {
  let ctx = null; let noise = null;
  const now = () => ctx.currentTime;
  function tone(freq, sec, type = 'sine', gain = 0.08, slide = 0) {
    if (!ctx) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, now()); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now() + sec);
    g.gain.setValueAtTime(gain, now()); g.gain.exponentialRampToValueAtTime(0.0001, now() + sec);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(now() + sec);
  }
  function burst(freq, q, sec, gain) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, now()); g.gain.exponentialRampToValueAtTime(0.0001, now() + sec);
    s.connect(f).connect(g).connect(ctx.destination); s.start(now(), Math.random()); s.stop(now() + sec);
  }
  return {
    unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ctx = new A();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },
    grab: () => tone(520, 0.07, 'square', 0.05),
    release: () => tone(300, 0.09, 'square', 0.05),
    pick: () => tone(900, 0.05, 'triangle', 0.06),
    on: () => { burst(3000, 2, 0.05, 0.25); tone(820, 0.05, 'square', 0.04); },              // スパナが掛かる
    tick: () => burst(4200, 6, 0.035, 0.3),                                                   // ナットが回る
    loose: () => { tone(660, 0.12, 'sine', 0.09); setTimeout(() => tone(880, 0.2, 'sine', 0.09), 120); },
    // 叩く。kind：'direct'（ピンをじかに）／'rod'（突き棒ごし）／'dull'（動かない）
    clang(kind) {
      if (kind === 'dull') { burst(300, 1, 0.12, 0.6); tone(140, 0.15, 'sine', 0.2); return; }
      burst(kind === 'rod' ? 2600 : 1800, 1.2, 0.09, 0.8);
      for (const [f, s, a] of kind === 'rod' ? [[1740, 0.5, 0.12], [2890, 0.35, 0.08], [4310, 0.2, 0.05]] : [[820, 0.4, 0.14], [1930, 0.3, 0.08], [3350, 0.18, 0.05]]) tone(f, s, 'sine', a);
    },
    slide: () => burst(500, 0.8, 0.25, 0.35),                                                 // ピンが動く
    rub: () => burst(1400, 0.7, 0.09, 0.14),                                                  // 拭く
    scrape: () => burst(3600, 1.5, 0.07, 0.22),                                               // ワイヤブラシ
    clink: () => { tone(2400, 0.12, 'triangle', 0.08); tone(3700, 0.08, 'triangle', 0.05); }, // 部品が容器に入る
    thud: () => { burst(180, 0.8, 0.14, 0.7); },                                              // 物が地面に落ちる
    ok: () => { tone(660, 0.12, 'sine', 0.1); setTimeout(() => tone(990, 0.25, 'sine', 0.1), 130); },
    wrong: () => { tone(220, 0.25, 'sawtooth', 0.09, -90); },
    jump: () => tone(420, 0.12, 'sine', 0.08),
    done: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, i === 3 ? 0.5 : 0.14, 'sine', 0.1), i * 140)); },
  };
}
