// 手を描く（骨組みに沿った、青い手袋の色の丸と棒）。確認ページ用の簡単な作り。

import * as THREE from '../../vendor/three.module.min.js';
import { JOINTS, BONES } from './handpose.js';

const KNUCKLES = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
// てのひらを埋める棒（指の付け根どうし・手の付け根どうし）
const PALM = [...[0, 1, 2].flatMap((i) => [[`${KNUCKLES[i]}-phalanx-proximal`, `${KNUCKLES[i + 1]}-phalanx-proximal`], [`${KNUCKLES[i]}-metacarpal`, `${KNUCKLES[i + 1]}-metacarpal`]]), ['thumb-metacarpal', 'index-finger-metacarpal'], ['thumb-phalanx-proximal', 'index-finger-phalanx-proximal']];
const UP = new THREE.Vector3(0, 1, 0);

export function createHandMesh() {
  const group = new THREE.Group(); group.visible = false;
  const mat = new THREE.MeshStandardMaterial({ color: 0x2264c8, roughness: 0.55, metalness: 0.05 });
  const ball = new THREE.SphereGeometry(1, 10, 8); const rod = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const balls = new Map();
  for (const name of JOINTS) {
    const m = new THREE.Mesh(ball, mat);
    m.scale.setScalar(name === 'wrist' ? 0.017 : name.includes('metacarpal') ? 0.012 : name.endsWith('tip') ? 0.0075 : 0.0095);
    balls.set(name, m); group.add(m);
  }
  const rods = [...BONES.map((b) => [b, b[0] === 'wrist' || b[1].includes('proximal') && !b[0].includes('phalanx') ? 0.0115 : 0.0085]), ...PALM.map((b) => [b, 0.0115])].map(([b, r]) => {
    const m = new THREE.Mesh(rod, mat); m.userData = { a: b[0], b: b[1], r }; group.add(m); return m;
  });
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const d = new THREE.Vector3();

  return {
    group,
    // joints：{ 名前: [x, y, z] }（まわりの座標）。読めていなければ null
    update(joints) {
      group.visible = !!joints;
      if (!joints) return;
      for (const [name, m] of balls) { const p = joints[name]; m.visible = !!p; if (p) m.position.set(p[0], p[1], p[2]); }
      for (const m of rods) {
        const p = joints[m.userData.a]; const q = joints[m.userData.b];
        m.visible = !!(p && q);
        if (!m.visible) continue;
        a.set(p[0], p[1], p[2]); b.set(q[0], q[1], q[2]); d.subVectors(b, a);
        const l = d.length();
        m.position.copy(a).addScaledVector(d, 0.5);
        m.scale.set(m.userData.r, Math.max(l, 1e-4), m.userData.r);
        if (l > 1e-6) m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
      }
    },
  };
}
