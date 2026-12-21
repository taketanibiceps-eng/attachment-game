// 確認ページの場面：床・台・スパナ・ボルトとナット・床の印・表示板。確認用の簡単な作り。

import * as THREE from '../../vendor/three.module.min.js';
import { SPANNER } from './wrench.js';

// 置き場所（m）。自分ははじめ (0, 0) に立ち、−Z（台のほう）を向く
export const MARKERS = [{ id: 'table', x: 0, z: 0 }, { id: 'bolt', x: 1.8, z: 0 }];
export const NUT = { pos: [1.8, 1.15, -0.45], axis: [0, 0, 1], need: 360 };
export const AT_RADIUS = 0.8;        // 印からこの中にいれば、その場所に「いる」
// スパナの置き場所（握る所の中心）。台の上と、ボルトの横の受け皿
export const RESTS = { table: [0.08, 0.9 + SPANNER.thick / 2, -0.45], bolt: [1.42, 1.0 + SPANNER.thick / 2, -0.42] };

const FONT = '"Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", sans-serif';

function box(w, h, d, color, x, y, z, extra = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...extra }));
  m.position.set(x, y, z);
  return m;
}

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8b8f92'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#6d7174'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// スパナ。原点は握る所の中心、+X が口のほう、平らな面は XY
function buildSpanner() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.35, metalness: 0.85, emissive: 0x000000 });
  const { reach, tail, width, thick } = SPANNER;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(reach + tail - 0.03, width, thick), steel);
  handle.position.x = (reach - 0.03 - tail) / 2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, thick, 20), steel);
  neck.rotation.x = Math.PI / 2; neck.position.x = reach - 0.026;
  g.add(handle, neck);
  for (const s of [-1, 1]) {                                   // 口の2本のあご
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.013, thick), steel);
    jaw.position.set(reach + 0.006, s * 0.0275, 0);
    g.add(jaw);
  }
  g.userData.steel = steel;
  return g;
}

// 文の板。set({ title, main, sub, rows }) で書き直す
function buildBoard() {
  const W = 1280; const H = 720;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const geo = new THREE.PlaneGeometry(1.6, 0.9);
  let shown = '';
  function wrap(text, x, y, max, size, color, weight = 'bold') {
    g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color;
    let line = ''; let yy = y;
    for (const ch of text) {
      if (g.measureText(line + ch).width > max) { g.fillText(line, x, yy); line = ch; yy += size * 1.35; } else line += ch;
    }
    g.fillText(line, x, yy);
    return yy + size * 1.35;
  }
  return {
    make(x, y, z, ry = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; return m; },
    set(t) {
      const key = JSON.stringify(t);
      if (key === shown) return;
      shown = key;
      g.fillStyle = '#14254a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e8e4e'; g.fillRect(0, 0, W, 70);
      g.textBaseline = 'top';
      g.font = `bold 40px ${FONT}`; g.fillStyle = '#ffffff'; g.fillText(t.title, 32, 14);
      let y = wrap(t.main, 32, 100, W - 64, 52, '#f6c21c');
      y = wrap(t.sub, 32, y + 6, W - 64, 34, '#ffffff', 'normal');
      y = Math.max(y + 14, 380);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(32, y, W - 64, 3); y += 20;
      for (const row of t.rows) { g.font = `normal 36px ${FONT}`; g.fillStyle = '#dfe8ff'; g.fillText(row, 32, y); y += 56; }
      tex.needsUpdate = true;
    },
  };
}

function buildMarker(label) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 40), new THREE.MeshBasicMaterial({ color: 0xf6c21c, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(246,194,28,0.28)'; x.beginPath(); x.arc(128, 128, 120, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#14254a'; x.font = `bold 44px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.004;
  g.add(disc, ring);
  g.userData.ring = ring;
  return g;
}

export function buildScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfd4e6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x77736a, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 5, 3); scene.add(sun);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // まわりの壁（どこまでも続く床にしない）
  for (const [w, x, z, ry] of [[14, 0, -7, 0], [14, 0, 7, Math.PI], [14, -7, 0, Math.PI / 2], [14, 7, 0, -Math.PI / 2]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 2), new THREE.MeshStandardMaterial({ color: 0xe9e7e0, roughness: 0.9 }));
    wall.position.set(x, 1, z); wall.rotation.y = ry; scene.add(wall);
  }

  // 台（天板の高さ 0.9m）
  scene.add(box(1.0, 0.04, 0.5, 0x8a6a45, 0, 0.88, -0.55));
  for (const [x, z] of [[-0.45, -0.75], [0.45, -0.75], [-0.45, -0.35], [0.45, -0.35]]) scene.add(box(0.05, 0.86, 0.05, 0x55595d, x, 0.43, z));

  // ボルトの柱と、受け皿
  const [nx, ny, nz] = NUT.pos;
  scene.add(box(0.3, 1.45, 0.2, 0xd9a520, nx, 0.725, nz - 0.15));
  scene.add(box(0.34, 0.03, 0.14, 0x55595d, RESTS.bolt[0] + 0.06, 1.0 - 0.015, RESTS.bolt[2]));
  scene.add(box(0.03, 1.0, 0.03, 0x55595d, RESTS.bolt[0] + 0.06, 0.5, RESTS.bolt[2] - 0.04));
  const steel = new THREE.MeshStandardMaterial({ color: 0x8f959b, roughness: 0.4, metalness: 0.8 });
  const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 24), steel);
  washer.rotation.x = Math.PI / 2; washer.position.set(nx, ny, nz - 0.048);
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.075, 16), steel);
  bolt.rotation.x = Math.PI / 2; bolt.position.set(nx, ny, nz - 0.012);
  scene.add(washer, bolt);
  // ナット（六角）。白い印で、回ったことが見える
  const nut = new THREE.Group(); nut.position.set(nx, ny, nz);
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0235, 0.02, 6), new THREE.MeshStandardMaterial({ color: 0x5c6166, roughness: 0.45, metalness: 0.8 }));
  hex.rotation.x = Math.PI / 2;
  const paint = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.02, 0.002), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  paint.position.set(0, 0.012, 0.0105);
  nut.add(hex, paint); scene.add(nut);
  // 締め終わりの印（ナットのまわりの輪。締めた量で伸びる）
  const gauge = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.058, 48, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: 0x1e8e4e, side: THREE.DoubleSide }));
  gauge.position.set(nx, ny, nz - 0.045); scene.add(gauge);

  const spanner = buildSpanner(); scene.add(spanner);
  const markers = new Map();
  for (const m of MARKERS) { const g = buildMarker(m.id === 'table' ? 'はじめ' : 'ボルト'); g.position.set(m.x, 0, m.z); scene.add(g); markers.set(m.id, g); }
  // 指している線（手 → 床の印）
  const aim = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf6c21c }));
  aim.visible = false; aim.frustumCulled = false; scene.add(aim);

  const board = buildBoard();
  scene.add(board.make(0, 1.65, -1.45), board.make(nx + 0.95, 1.45, -1.05, -0.6));   // 台の向こうと、ボルトの右

  return {
    scene, spanner, nut, board, markers, aim,
    setGauge(share) {
      gauge.geometry.dispose();
      gauge.geometry = new THREE.RingGeometry(0.05, 0.058, 48, 1, Math.PI / 2 - Math.max(0.001, share) * Math.PI * 2, Math.max(0.001, share) * Math.PI * 2);
    },
    setNear(on) { spanner.userData.steel.emissive.setHex(on ? 0x9a7400 : 0x000000); },
    setAim(from, to, id) {
      aim.visible = !!from;
      if (from) { const p = aim.geometry.attributes.position; p.setXYZ(0, from[0], from[1], from[2]); p.setXYZ(1, to[0], to[1], to[2]); p.needsUpdate = true; }
      for (const [mid, g] of markers) g.userData.ring.material.color.setHex(mid === id ? 0xffffff : 0xf6c21c);
    },
  };
}

// 目の前に出す、こわれたときの知らせ
export function buildErrorSign() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: tex, depthTest: false }));
  m.position.set(0, -0.05, -1.1); m.renderOrder = 99; m.visible = false;
  m.userData.show = (text) => {
    g.fillStyle = '#7a1414'; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = '#ffffff'; g.font = `bold 34px ${FONT}`; g.textBaseline = 'top';
    const t = 'エラー：' + text; for (let i = 0; i < 5; i++) g.fillText(t.slice(i * 28, (i + 1) * 28), 20, 20 + i * 46);
    tex.needsUpdate = true; m.visible = true;
  };
  return m;
}
