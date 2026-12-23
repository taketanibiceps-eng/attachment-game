// VR版：立て札（今やること）・床の印と札・輪の印・目の前の一言・指している線。

import * as THREE from '../../vendor/three.module.min.js';

const FONT = '"Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", sans-serif';

// 1行に入るだけ入れて、折り返す。戻り：次の行の y
function wrap(g, text, x, y, max, size, color, weight = 'bold') {
  g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color;
  let line = ''; let yy = y;
  for (const ch of text) {
    if (g.measureText(line + ch).width > max) { g.fillText(line, x, yy); line = ch; yy += size * 1.35; } else line += ch;
  }
  g.fillText(line, x, yy);
  return yy + size * 1.35;
}

// 立て札。set({ title, main, sub, rows }) で書き直す。同じ絵を、何枚でも立てられる
export function buildBoard() {
  const W = 1280; const H = 760;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const post = new THREE.MeshStandardMaterial({ color: 0x6b6f73, roughness: 0.7, metalness: 0.4 });
  let shown = '';
  return {
    // 板の中心の高さ y、向き ry
    make(x, y, z, ry = 0, w = 1.5) {
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry;
      const h = w * H / W;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.y = y; grp.add(m);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.02), post); back.position.set(0, y, -0.012); grp.add(back);
      for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, y, 0.04), post); leg.position.set(s * (w / 2 - 0.1), y / 2, -0.03); grp.add(leg); }
      return grp;
    },
    set(t) {
      const key = JSON.stringify(t);
      if (key === shown) return;
      shown = key;
      g.fillStyle = '#14254a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e8e4e'; g.fillRect(0, 0, W, 70);
      g.textBaseline = 'top';
      g.font = `bold 38px ${FONT}`; g.fillStyle = '#ffffff'; g.fillText(t.title, 32, 15);
      let y = wrap(g, t.main, 32, 100, W - 64, 54, '#f6c21c');
      y = wrap(g, t.sub, 32, y + 6, W - 64, 36, '#ffffff', 'normal');
      y = Math.max(y + 14, 500);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(32, y, W - 64, 3); y += 18;
      for (const row of t.rows) { y = wrap(g, row, 32, y, W - 64, 32, '#dfe8ff', 'normal') + 4; }
      tex.needsUpdate = true;
    },
  };
}

// 床の印と、その後ろの札。m：{ x, z, yaw, sign, label }
export function buildMarker(m) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf6c21c, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.37, 40), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.set(m.x, 0.012, m.z); g.add(ring);
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (aimed) => {
    x.fillStyle = aimed ? '#ffffff' : '#f6c21c'; x.fillRect(0, 0, 512, 192);
    x.strokeStyle = '#14254a'; x.lineWidth = 10; x.strokeRect(5, 5, 502, 182);
    x.fillStyle = '#14254a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `bold 84px ${FONT}`; x.fillText(m.label, 256, 78);
    x.font = `bold 34px ${FONT}`; x.fillText('この札を指して、つまむと移動', 256, 150);
    tex.needsUpdate = true;
  };
  draw(false);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), new THREE.MeshBasicMaterial({ map: tex }));
  plate.position.set(m.sign[0], m.sign[1], m.sign[2]); plate.rotation.y = m.yaw + Math.PI;      // バケットの向こうから読める向き
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), new THREE.MeshBasicMaterial({ color: 0xc99a10 }));      // 裏は無地（文字が裏返って見えないように）
  back.position.copy(plate.position); back.rotation.y = m.yaw; g.add(back);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, m.sign[1], 8), new THREE.MeshStandardMaterial({ color: 0x6b6f73, roughness: 0.7 }));
  pole.position.set(m.sign[0], m.sign[1] / 2, m.sign[2] + (m.sign[2] > m.z ? 0.012 : -0.012));
  g.add(plate, pole);
  let was = false;
  g.userData.setAimed = (on) => { if (on === was) return; was = on; draw(on); ringMat.color.setHex(on ? 0xffffff : 0xf6c21c); };
  return g;
}

// 輪の印（今さわる所）。カメラのほうを向く
export function buildRing() {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.75, depthTest: false });
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 36), mat); m.renderOrder = 50; m.visible = false;
  m.userData.color = (hex) => mat.color.setHex(hex);
  m.userData.put = (pos, r, camera, t) => {
    m.visible = true; m.position.set(pos[0], pos[1], pos[2]); m.scale.setScalar(r * (1 + 0.08 * Math.sin(t * 5)));
    m.quaternion.copy(camera.quaternion); mat.opacity = 0.55 + 0.25 * Math.sin(t * 5);
  };
  return m;
}

// 目の前に出す一言（カメラに付ける）。show(text, kind)：kind＝'note' / 'mistake' / 'ok'
export function buildNotePlate() {
  const W = 1024; const H = 384;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62 * H / W), mat);
  m.position.set(0, 0.2, -0.95); m.rotation.x = 0.15; m.renderOrder = 90; m.visible = false;      // 手元の作業に重ならないよう、目の高さより上に出す
  let left = 0;
  m.userData.show = (text, kind = 'note', title = '') => {
    const bg = { note: 'rgba(20,37,74,0.9)', mistake: 'rgba(140,24,24,0.93)', ok: 'rgba(22,110,60,0.9)' }[kind];
    g.clearRect(0, 0, W, H); g.fillStyle = bg;
    g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 28); g.fill();
    g.textBaseline = 'top'; let y = 26;
    if (title) { g.font = `bold 44px ${FONT}`; g.fillStyle = '#ffd24a'; g.fillText(title, 32, y); y += 62; }
    const size = text.length > 70 ? 32 : text.length > 34 ? 38 : 46;
    wrap(g, text, 32, y, W - 64, size, '#ffffff');
    tex.needsUpdate = true; m.visible = true; mat.opacity = 1;
    left = kind === 'mistake' ? 8 : Math.max(2.5, text.length * 0.09);
    m.userData.text = text; m.userData.kind = kind;
  };
  m.userData.tick = (dt) => { if (!m.visible) return; left -= dt; if (left <= 0) m.visible = false; else if (left < 0.4) mat.opacity = left / 0.4; };
  m.userData.text = ''; m.userData.kind = '';
  return m;
}

// 指している線（手 → 札）
export function buildAimLine() {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf6c21c }));
  line.visible = false; line.frustumCulled = false;
  line.userData.set = (from, to) => {
    line.visible = !!from;
    if (from) { const p = line.geometry.attributes.position; p.setXYZ(0, from[0], from[1], from[2]); p.setXYZ(1, to[0], to[1], to[2]); p.needsUpdate = true; }
  };
  return line;
}
