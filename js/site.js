// 作業ヤードの動かない物（地面、仮囲い、詰所、道具置き場、予備のアタッチメント など）を組み立てる。
// 配置は world.js の数字に合わせる。

import * as THREE from '../vendor/three.module.min.js';
import { SITE, BLOCKS, HOE } from './world.js';
import { concreteTexture, labelPlane } from './textures.js';
import { buildBreaker, attMaterials } from './attmodels.js';
import { WORLD_SCALE } from './attgeo.js';

function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}
// 波板（道具置き場のコンテナ）
function corrugated(color) {
  return canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x, 0, 3, h); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 4, 0, 2, h); }
  }, 6, 1);
}

export function buildSite(props = new Map()) {
  const g = new THREE.Group();
  const lambert = (color) => new THREE.MeshLambertMaterial({ color });
  const M = {
    office: lambert(0xe9e6dc), roof: lambert(0x8b949c), door: lambert(0x5b6672), glass: lambert(0x8fb4cf),
    fenceBase: lambert(0x9aa0a6), steel: lambert(0x5d6268), rust: lambert(0x7a5a45), cone: lambert(0xe2572b), white: lambert(0xf1f1ec),
    store: new THREE.MeshLambertMaterial({ map: corrugated('#2f6b4f') }), shelf: lambert(0x8a8f96), wood: lambert(0xc9a46a),
  };
  const put = (name, x, z, ry = 0) => {
    if (!props.has(name)) return null;
    const m = props.get(name).clone(true);
    m.position.set(x, 0, z); m.rotation.y = ry;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, cast = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const blockOf = (id) => { const b = BLOCKS.find((k) => k.id === id); return { ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0 }; };

  // ---- 地面（コンクリートのヤード）----
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshLambertMaterial({ map: concreteTexture(46, 46) }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    g.add(ground);
    // 目地（5mごと）
    const line = lambert(0x8d8f90);
    for (let x = SITE.x0 + 5; x < SITE.x1; x += 5) box(0.04, 0.004, SITE.z1 - SITE.z0, line, x, 0.003, 0);
    for (let z = SITE.z0 + 5; z < SITE.z1; z += 5) box(SITE.x1 - SITE.x0, 0.004, 0.04, line, 0, 0.003, z);
  }

  // ---- 仮囲い（白い鋼板）。西は、出入口のぶん開ける ----
  {
    const H = 2.0;
    const panel = (len) => new THREE.MeshLambertMaterial({ map: canvasTexture(64, 64, (ctx, w, h) => {
      ctx.fillStyle = '#f1f1ec'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d3d5d2'; ctx.fillRect(0, 0, 3, h); ctx.fillRect(w / 2, 0, 2, h);
      ctx.fillStyle = '#c2c5c4'; ctx.fillRect(0, h - 5, w, 5);
    }, Math.max(1, Math.round(len)), 1) });
    const W = SITE.x1 - SITE.x0; const D = SITE.z1 - SITE.z0;
    box(W, H, 0.06, panel(W), 0, H / 2, SITE.z0 - 0.03); box(W, H, 0.06, panel(W), 0, H / 2, SITE.z1 + 0.03);
    box(0.06, H, D, panel(D), SITE.x1 + 0.03, H / 2, 0);
    const g0 = -3.5; const g1 = 3.5;
    box(0.06, H, g0 - SITE.z0, panel(g0 - SITE.z0), SITE.x0 - 0.03, H / 2, (SITE.z0 + g0) / 2);
    box(0.06, H, SITE.z1 - g1, panel(SITE.z1 - g1), SITE.x0 - 0.03, H / 2, (g1 + SITE.z1) / 2);
    if (!put('Gate', SITE.x0, 0)) for (const z of [g0, g1]) box(0.2, 3.0, 0.2, M.fenceBase, SITE.x0, 1.5, z, true);
    const banner = (text, w, x, z, ry, bg, fg) => { const p = labelPlane(text, { width: w, height: 0.5, bg, fg }); p.position.set(x, 1.45, z); p.rotation.y = ry; g.add(p); };
    banner('安全第一', 2.4, 4, SITE.z0 + 0.02, 0, '#ffffff', '#1e8e4e');
    banner('重機の作業半径内　立入禁止', 5.2, SITE.x1 - 0.02, 0, -Math.PI / 2, '#f2c21a', '#1a1a1a');
    banner('合図者は1人　大きな身ぶりで', 5.2, 8, SITE.z1 - 0.02, Math.PI, '#ffffff', '#14254a');
  }

  // ---- 詰所・仮設トイレ・掲示板 ----
  {
    const b = blockOf('office');
    const model = put('Office', b.cx, b.cz);
    if (!model) {
      box(b.w, 2.5, b.d, M.office, b.cx, 1.25, b.cz, true);
      box(b.w + 0.3, 0.12, b.d + 0.3, M.roof, b.cx, 2.56, b.cz, true);
      box(0.9, 1.9, 0.06, M.door, b.cx + 1.4, 0.95, b.z1 + 0.03);
      box(1.6, 0.9, 0.06, M.glass, b.cx - 0.9, 1.5, b.z1 + 0.03);
    }
    const sign = labelPlane('詰所', model ? { width: 0.86, height: 0.27, bg: '#ffffff', fg: '#14254a' } : { width: 1.2, height: 0.42, bg: '#14254a', fg: '#ffffff' });
    if (model) sign.position.set(b.cx - 0.1, 1.9, b.z1 + 0.035); else sign.position.set(b.cx - 0.9, 2.2, b.z1 + 0.04);
    g.add(sign);
    const t = blockOf('toilet');
    if (!put('Toilet', t.cx, t.cz)) box(0.9, 2.3, 0.9, M.office, t.cx, 1.15, t.cz, true);
    const bd = blockOf('board');
    if (!put('Board', bd.cx, bd.cz)) { box(2.4, 1.2, 0.05, M.white, bd.cx, 1.5, bd.cz, true); for (const dx of [-1.0, 1.0]) box(0.06, 2.1, 0.06, M.fenceBase, bd.cx + dx, 1.05, bd.cz); }
  }

  // ---- 道具置き場（コンテナ。北が開いている）----
  {
    const s = blockOf('store');
    const H = 2.3;
    box(s.w, H, 0.08, M.store, s.cx, H / 2, s.z1 - 0.04, true);
    box(0.08, H, s.d, M.store, s.x0 + 0.04, H / 2, s.cz, true); box(0.08, H, s.d, M.store, s.x1 - 0.04, H / 2, s.cz, true);
    box(s.w + 0.2, 0.08, s.d + 0.3, M.roof, s.cx, H + 0.04, s.cz, true);
    for (const y of [0.55, 1.1, 1.65]) box(3.0, 0.04, 0.5, M.shelf, s.x0 + 4.2, y, s.z1 - 0.5);       // 棚
    for (const x of [s.x0 + 2.75, s.x0 + 5.65]) box(0.05, 1.7, 0.5, M.shelf, x, 0.85, s.z1 - 0.5);
    const sign = labelPlane('道具置き場', { width: 2.0, height: 0.42, bg: '#14254a', fg: '#ffffff' });
    sign.position.set(s.cx, H + 0.33, s.z0 - 0.02); sign.rotation.y = Math.PI; g.add(sign);
  }

  // ---- 置いてある物（ダンプ・H形鋼・フレコン・ドラム缶）----
  {
    const d = blockOf('dump');
    if (!put('Dump', d.cx, d.cz)) { box(3.4, 1.2, 2.0, lambert(0x4a7a3a), d.cx + 0.9, 1.4, d.cz, true); box(1.6, 1.8, 2.0, M.white, d.cx - 1.8, 1.3, d.cz, true); }
    const hb = blockOf('hbeams');
    if (!put('Hbeams', hb.cx, hb.cz)) box(6, 0.6, 0.9, M.steel, hb.cx, 0.4, hb.cz, true);
    const fb = blockOf('flexbags');
    for (const [dx, dz, ry] of [[-0.55, 0.5, 0.1], [0.6, 0.5, -0.15], [0.0, -0.55, 0.4]]) if (!put('FlexBag', fb.cx + dx, fb.cz + dz, ry)) box(1, 1, 1, M.office, fb.cx + dx, 0.5, fb.cz + dz, true);
    const dr = blockOf('drums');
    for (const [dx, dz] of [[-0.31, -0.28], [0.31, -0.28], [0.0, 0.28]]) if (!put('Drum', dr.cx + dx, dr.cz + dz)) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 12), lambert(0x2f6fa8)); c.position.set(dr.cx + dx, 0.45, dr.cz + dz); c.castShadow = true; g.add(c); }
  }

  // ---- 予備のアタッチメント置き場（ブレーカーと、幅の狭いバケット。りん木の上）----
  {
    const s = blockOf('spare');
    for (const dx of [-1.0, 1.0]) box(0.12, 0.1, s.d - 0.2, M.wood, s.cx + dx, 0.05, s.cz);
    for (const dx of [-0.35, 0.35]) box(0.12, 0.1, s.d - 0.2, M.wood, s.cx + dx, 0.05, s.cz);
    // ブレーカー（寝かせてある。取り付けに使う物と同じ模型を、場内の大きさに縮めて、りん木の上に載せる）
    {
      const k = buildBreaker(attMaterials('breaker')); const size = WORLD_SCALE * HOE.scale;
      k.scale.setScalar(size); k.position.set(s.cx + 0.47, 0.1 - k.userData.seatY * size, s.cz - 0.55);
      g.add(k);
      box(0.12, 0.148, 0.5, M.wood, s.cx - 0.18, 0.074, s.cz - 0.55);      // 胴の先の下の、かい物
    }
    // 幅の狭いバケット
    box(0.7, 0.55, 0.45, M.rust, s.cx - 0.3, 0.38, s.cz + 0.5, true);
    box(0.3, 0.3, 0.5, M.steel, s.cx - 0.3, 0.76, s.cz + 0.5, true);
    const sign = labelPlane('アタッチメント置き場', { width: 2.2, height: 0.36, bg: '#ffffff', fg: '#14254a' });
    sign.position.set(s.cx, 0.85, s.z1 + 0.15); g.add(sign);
    box(0.05, 0.7, 0.05, M.fenceBase, s.cx, 0.35, s.z1 + 0.13);
  }

  // ---- 重機の作業半径を示すカラーコーン（間は歩いて通れる）----
  {
    const geo = new THREE.ConeGeometry(0.16, 0.7, 10); const base = new THREE.BoxGeometry(0.4, 0.04, 0.4);
    const band = new THREE.CylinderGeometry(0.1, 0.125, 0.12, 10);
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) * Math.PI / 6;
      const x = HOE.x + Math.cos(a) * HOE.radius; const z = HOE.z + Math.sin(a) * HOE.radius;
      if (x > SITE.x1 - 0.5) continue;
      const c = new THREE.Mesh(geo, M.cone); c.position.set(x, 0.37, z); c.castShadow = true; g.add(c);
      const b = new THREE.Mesh(base, M.cone); b.position.set(x, 0.02, z); g.add(b);
      const w = new THREE.Mesh(band, M.white); w.position.set(x, 0.42, z); g.add(w);
    }
  }
  return g;
}
