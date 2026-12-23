// VR版：革手袋の手。ゴーグルが読んだ骨組み（25か所）に合わせて、関節ごとに曲がる。手首から先に、そで口。
// 玉（関節）と筒（骨）を、まとめて描く（InstancedMesh）。てのひらは、角を丸めた板。

import * as THREE from '../../vendor/three.module.min.js';
import { JOINTS, BONES } from '../hand/handpose.js';

const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
// 手袋の太さ（半径。m）。素手より、ひとまわり太い
function radiusOf(name) {
  if (name === 'wrist') return 0.024;
  if (name.startsWith('thumb')) return name.endsWith('tip') ? 0.0105 : name.includes('distal') ? 0.012 : name.includes('proximal') ? 0.0135 : 0.016;
  const thin = name.startsWith('pinky') ? 0.0015 : 0;
  if (name.endsWith('metacarpal')) return 0.014;
  if (name.endsWith('tip')) return 0.0088 - thin;
  if (name.includes('distal')) return 0.0098 - thin;
  if (name.includes('intermediate')) return 0.0108 - thin;
  return 0.012 - thin;                                       // 指の付け根
}

function leatherTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#c9a56c'; g.fillRect(0, 0, 128, 128);
  let s = 23; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(110,80,40,${0.05 + rnd() * 0.12})` : `rgba(240,215,170,${0.05 + rnd() * 0.1})`; g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, 0.6 + rnd() * 2.4, 0.5 + rnd() * 1.6, rnd() * 3, 0, 6.3); g.fill(); }
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(70,50,30,${0.08 + rnd() * 0.12})`; g.beginPath(); g.ellipse(rnd() * 128, rnd() * 128, 8 + rnd() * 16, 5 + rnd() * 10, rnd() * 3, 0, 6.3); g.fill(); }   // 汚れ
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let shared = null;
function materials() {
  if (!shared) {
    shared = {
      leather: new THREE.MeshStandardMaterial({ map: leatherTexture(), roughness: 0.88, metalness: 0 }),
      cuff: new THREE.MeshStandardMaterial({ color: 0xb48f58, roughness: 0.9 }),
      sleeve: new THREE.MeshStandardMaterial({ color: 0x3d4a5c, roughness: 0.95 }),
    };
  }
  return shared;
}
// 角を丸めた板（1×1×1）。てのひら
function palmGeometry() {
  const r = 0.28; const s = new THREE.Shape();
  s.moveTo(-0.5 + r, -0.5); s.lineTo(0.5 - r, -0.5); s.quadraticCurveTo(0.5, -0.5, 0.5, -0.5 + r); s.lineTo(0.5, 0.5 - r); s.quadraticCurveTo(0.5, 0.5, 0.5 - r, 0.5);
  s.lineTo(-0.5 + r, 0.5); s.quadraticCurveTo(-0.5, 0.5, -0.5, 0.5 - r); s.lineTo(-0.5, -0.5 + r); s.quadraticCurveTo(-0.5, -0.5, -0.5 + r, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.12, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -0.3); g.rotateX(Math.PI / 2);          // 厚みが Y
  return g;
}

export function createGlove() {
  const M = materials();
  const group = new THREE.Group(); group.visible = false;
  const names = JOINTS.filter((n) => !n.endsWith('metacarpal') || n === 'thumb-metacarpal');
  const bones = BONES.filter(([a, b]) => !(a === 'wrist' && b !== 'thumb-metacarpal') && !(a.endsWith('metacarpal') && a !== 'thumb-metacarpal'));
  // 指の付け根の間を埋める（指のまた）
  const webs = [0, 1, 2].map((i) => [`${FINGERS[i]}-phalanx-proximal`, `${FINGERS[i + 1]}-phalanx-proximal`]);
  const rods = [...bones, ...webs];
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), M.leather, names.length);
  const tubes = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), M.leather, rods.length);
  for (const m of [balls, tubes]) { m.frustumCulled = false; m.castShadow = true; group.add(m); }
  const palm = new THREE.Mesh(palmGeometry(), M.leather); palm.castShadow = true; group.add(palm);
  const cuffGeo = new THREE.CylinderGeometry(0.04, 0.032, 1, 14, 1, true); cuffGeo.translate(0, 0.5, 0);
  const cuff = new THREE.Mesh(cuffGeo, M.cuff); cuff.material.side = THREE.DoubleSide; cuff.castShadow = true; group.add(cuff);
  const sleeveGeo = new THREE.CylinderGeometry(0.046, 0.037, 1, 14, 1, false); sleeveGeo.translate(0, 0.5, 0);
  const sleeve = new THREE.Mesh(sleeveGeo, M.sleeve); sleeve.castShadow = true; group.add(sleeve);

  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3(); const a = new THREE.Vector3(); const b = new THREE.Vector3(); const d = new THREE.Vector3();
  const X = new THREE.Vector3(); const Y = new THREE.Vector3(); const Z = new THREE.Vector3(); const UP = new THREE.Vector3(0, 1, 0); const c = new THREE.Vector3();
  const v = (p, out) => out.set(p[0], p[1], p[2]);

  return {
    group,
    // joints：{ 名前: [x, y, z] }（まわりの座標）。読めていなければ null
    update(joints) {
      group.visible = !!joints;
      if (!joints) return;
      names.forEach((name, i) => { const r = radiusOf(name); m4.compose(v(joints[name], a), q.identity(), sc.set(r, r, r)); balls.setMatrixAt(i, m4); });
      rods.forEach(([n0, n1], i) => {
        v(joints[n0], a); v(joints[n1], b); d.subVectors(b, a); const l = Math.max(d.length(), 1e-5);
        const r = Math.min(radiusOf(n0), radiusOf(n1)) * (i >= bones.length ? 0.92 : 1);
        q.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
        m4.compose(a.addScaledVector(d, l / 2), q, sc.set(r, l, r)); tubes.setMatrixAt(i, m4);
      });
      balls.instanceMatrix.needsUpdate = true; tubes.instanceMatrix.needsUpdate = true;
      // てのひら：手首と、指の付け根の列の間
      const w = joints.wrist; const pi = joints['index-finger-phalanx-proximal']; const pp = joints['pinky-finger-phalanx-proximal'];
      v(pi, a); v(pp, b); X.subVectors(a, b); const width = X.length() + 0.024; X.normalize();
      c.addVectors(a, b).multiplyScalar(0.5); Z.set(c.x - w[0], c.y - w[1], c.z - w[2]); const length = Z.length() + 0.012;
      Z.addScaledVector(X, -Z.dot(X)).normalize(); Y.crossVectors(Z, X);
      m4.makeBasis(X, Y, Z); q.setFromRotationMatrix(m4);
      palm.position.set((c.x + w[0]) / 2, (c.y + w[1]) / 2, (c.z + w[2]) / 2); palm.quaternion.copy(q); palm.scale.set(width / 1.24, 0.03, length / 1.24);
      // そで口と、そで：手首から、ひじの側へ
      d.copy(Z).multiplyScalar(-1); c.crossVectors(X, d);       // 筒の向き：Y＝ひじの側、X＝手の幅、Z＝手の厚み
      m4.makeBasis(X, d, c); q.setFromRotationMatrix(m4);
      cuff.position.set(w[0], w[1], w[2]).addScaledVector(d, -0.012); cuff.quaternion.copy(q); cuff.scale.set(1, 0.08, 0.74);
      sleeve.position.set(w[0], w[1], w[2]).addScaledVector(d, 0.055); sleeve.quaternion.copy(q); sleeve.scale.set(1, 0.2, 0.78);
    },
  };
}
