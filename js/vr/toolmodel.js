// VR版：手に持つ道具と、置いてある物（バケツ・部品の容器と台・敷いたウエス）。実物の大きさ（m）。
// 道具の座標：原点＝握る所の中心、+X＝使う側の先（人さし指の側）、+Y＝てのひらの向いているほう。メーカーの名前・ロゴは入れない。

import * as THREE from '../../vendor/three.module.min.js';
import { SPANNER } from '../hand/wrench.js';
import * as L from './layout.js';

const std = (color, rough = 0.7, metal = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
function add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
const cylX = (r, len, seg = 14, r1 = r) => { const g = new THREE.CylinderGeometry(r1, r, len, seg); g.rotateZ(-Math.PI / 2); return g; };   // +X の側が r1

function clothTexture(base, seed) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) { g.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.05})`; g.fillRect(i, 0, 1, 128); g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; g.fillRect(0, i, 128, 1); }
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,30,20,${0.08 + rnd() * 0.16})`; g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, 4 + rnd() * 14, 3 + rnd() * 9, rnd() * 3, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#c69a5e'; g.fillRect(0, 0, 128, 32);
  let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(90,60,25,${0.1 + rnd() * 0.2})`; g.lineWidth = 0.6 + rnd(); const y = rnd() * 32; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y + rnd() * 4 - 2, 90, y + rnd() * 4 - 2, 128, y + rnd() * 3 - 1.5); g.stroke(); }
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(50,40,30,${0.1 + rnd() * 0.15})`; g.beginPath(); g.ellipse(rnd() * 128, rnd() * 32, 6 + rnd() * 12, 3 + rnd() * 5, 0, 0, 6.3); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildToolMaterials() {
  return {
    steel: std(0xb9bec4, 0.35, 0.85), dark: std(0x33363a, 0.55, 0.6), wood: std(0xffffff, 0.75, 0, { map: woodTexture() }),
    rag: std(0xffffff, 0.95, 0, { map: clothTexture('#b6602c', 3) }), ragB: std(0xffffff, 0.95, 0, { map: clothTexture('#c98a52', 9) }),
    wire: std(0x8f8a7c, 0.5, 0.7), zinc: std(0xa9b0b4, 0.5, 0.6, { side: THREE.DoubleSide }), tray: std(0x4d74a6, 0.6, 0.1, { side: THREE.DoubleSide }),
    stand: std(0x6b6f73, 0.7, 0.4), sheet: std(0xffffff, 0.97, 0, { map: clothTexture('#b6602c', 17) }),
  };
}

// 光らせる物（つかめる所に手が来たとき）を、まとめて持つ
function glowable(g, mats) { g.userData.glow = (on) => { for (const m of mats) m.emissive.setHex(on ? 0x8a6800 : 0x000000); }; return g; }

function spanner(M) {
  const g = new THREE.Group(); const steel = M.steel.clone();
  const { reach, tail, width, thick } = SPANNER;
  add(g, new THREE.BoxGeometry(reach + tail - 0.03, width, thick), steel, (reach - 0.03 - tail) / 2, 0, 0);
  const neck = new THREE.CylinderGeometry(0.03, 0.03, thick, 20); neck.rotateX(Math.PI / 2);
  add(g, neck, steel, reach - 0.026, 0, 0);
  for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.034, 0.013, thick), steel, reach + 0.006, s * 0.0275, 0);        // 口の2本のあご
  const ring = new THREE.TorusGeometry(0.017, 0.007, 8, 18);                                                               // 尻の輪（メガネの側）
  add(g, ring, steel, -tail - 0.004, 0, 0);
  return glowable(g, [steel]);
}
function hammer(M) {
  const g = new THREE.Group(); const wood = M.wood.clone(); const dark = M.dark.clone();
  const T = L.TOOL.sethammer; const [hx, hy, hz] = T.head;
  add(g, cylX(0.016, T.work[0] - T.handle[0], 12, 0.0145), wood, (T.work[0] + T.handle[0]) / 2, 0, 0);       // 柄（尻が太い）
  add(g, new THREE.SphereGeometry(0.017, 10, 8), wood, T.handle[0], 0, 0);
  add(g, new THREE.BoxGeometry(hx, hy, hz), dark, T.work[0], 0, 0);                                            // 頭（両口）
  for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(hx * 0.86, hy * 0.86, 0.006), M.steel, T.work[0], 0, s * (hz / 2 + 0.002));   // 叩く面（すれて光っている）
  return glowable(g, [wood, dark]);
}
function rod(M) {
  const g = new THREE.Group(); const steel = M.dark.clone(); steel.color.setHex(0x5a5e62);
  const T = L.TOOL.tsukibo;
  add(g, cylX(T.r, T.len, 14), steel);
  for (const s of [-1, 1]) add(g, cylX(T.r * 1.12, 0.012, 14, T.r * 0.95), M.steel, s * (T.len / 2 - 0.006), 0, 0).rotation.y = s > 0 ? 0 : Math.PI;   // 叩かれて、つぶれた端
  return glowable(g, [steel]);
}
function brush(M) {
  const g = new THREE.Group(); const wood = M.wood.clone();
  add(g, new THREE.BoxGeometry(0.29, 0.016, 0.028), wood, 0.075, 0, 0);
  add(g, new THREE.BoxGeometry(0.105, 0.02, 0.024), M.wire, 0.165, 0.018, 0);                                   // 毛（てのひらの側へ出る）
  for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.003, 0.021, 0.025), M.dark, 0.125 + i * 0.02, 0.018, 0);
  return glowable(g, [wood]);
}
function rag(M) {
  const g = new THREE.Group(); const a = M.rag.clone(); const b = M.ragB.clone();
  const lump = (mat, x, y, z, sx, sy, sz, rz) => { const m = add(g, new THREE.SphereGeometry(1, 10, 8), mat, x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz; return m; };
  lump(a, 0, 0.012, 0, 0.075, 0.03, 0.06, 0.2); lump(b, 0.025, 0.02, 0.02, 0.05, 0.022, 0.045, -0.4); lump(a, -0.03, 0.006, -0.02, 0.05, 0.024, 0.04, 0.5);
  return glowable(g, [a, b]);
}
const MAKE = { spanner, hammer, rod, brush, rag };
export function buildTool(M, id) { const g = MAKE[L.TOOL[id].kind](M); g.name = id; return g; }

// バケツ（亜鉛めっき）。原点＝底の中心
export function buildPail(M) {
  const g = new THREE.Group(); const { r, h } = L.PAIL;
  const pts = [[r * 0.78, 0], [r, h], [r + 0.006, h], [r + 0.006, h - 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  add(g, new THREE.LatheGeometry(pts, 26), M.zinc);
  const bottom = add(g, new THREE.CircleGeometry(r * 0.78, 26), M.zinc, 0, 0.004, 0); bottom.rotation.x = -Math.PI / 2;
  for (const y of [h * 0.35, h * 0.7]) add(g, new THREE.TorusGeometry(r * (0.78 + 0.22 * y / h) + 0.002, 0.003, 6, 26), M.zinc, 0, y, 0).rotation.x = Math.PI / 2;
  const bail = add(g, new THREE.TorusGeometry(r + 0.004, 0.003, 6, 24, Math.PI), M.dark, 0, h - 0.01, 0); bail.rotation.set(0.9, Math.PI / 2, 0);   // 取っ手（倒してある）
  return g;
}
// 部品の容器（浅い箱形の皿）と、それを載せる台。原点＝地面
export function buildTray(M) {
  const g = new THREE.Group(); const { r, depth } = L.TRAY; const top = L.TRAY.at[1];
  const pts = [[0, top - depth], [r * 0.9, top - depth], [r, top], [r + 0.008, top]].map(([x, y]) => new THREE.Vector2(x, y));
  add(g, new THREE.LatheGeometry(pts, 28), M.tray);
  add(g, new THREE.BoxGeometry(0.36, 0.03, 0.36), M.stand, 0, top - depth - 0.015, 0);
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) add(g, new THREE.BoxGeometry(0.03, top - depth - 0.03, 0.03), M.stand, x, (top - depth - 0.03) / 2, z);
  for (const y of [0.25, 0.55]) { add(g, new THREE.BoxGeometry(0.3, 0.02, 0.02), M.stand, 0, y, -0.15); add(g, new THREE.BoxGeometry(0.3, 0.02, 0.02), M.stand, 0, y, 0.15); }
  return g;
}
// 敷いたウエス。原点＝地面の上の中心
export function buildSheet(M) {
  const g = new THREE.Group(); const [hx, hz] = L.SHEET.half;
  const geo = new THREE.PlaneGeometry(hx * 2, hz * 2, 10, 8); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;                                             // 少し波打たせる
  for (let i = 0; i < p.count; i++) p.setY(i, 0.006 + 0.004 * Math.sin(p.getX(i) * 31) * Math.cos(p.getZ(i) * 27));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, M.sheet); m.receiveShadow = true; g.add(m);
  return g;
}
