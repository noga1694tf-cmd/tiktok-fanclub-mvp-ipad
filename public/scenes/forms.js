// Formas 3D hechas a mano que comparten varias escenas.
import { THREE, lerp, clamp01, E } from './kit.js';

/** Cuerpo torneado a partir de anillos: [{ z, x, y, rx, ry, egg }] de abajo arriba, con el eje en Z. egg estrecha la parte delantera (-Y). */
export function loft(rings, seg = 56, { capA = false, capB = false } = {}) {
  const pos = [], uv = [], idx = [], n = rings.length;
  rings.forEach((r, j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, s = Math.sin(a), e = 1 - (r.egg || 0) * (0.5 - 0.5 * s); pos.push((r.x || 0) + Math.cos(a) * r.rx * e, (r.y || 0) + s * r.ry, r.z); uv.push(i / seg, j / (n - 1)); } });
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const [on, j, flip] of [[capA, 0, true], [capB, n - 1, false]]) if (on) { const r = rings[j], c = pos.length / 3; pos.push(r.x || 0, r.y || 0, r.z); uv.push(0.5, 0.5); for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i; idx.push(...(flip ? [c, a + 1, a] : [c, a, a + 1])); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; // la costura no debe notarse
  for (let j = 0; j < n; j++) { const a = j * (seg + 1), b = a + seg, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

export function roundRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Caja con cantos redondeados centrada en el origen. */
export function roundBox(w, h, d, r = 0.12, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(roundRect(w - bevel * 2, h - bevel * 2, r), { depth: d - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 8 });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  return g;
}

/** Recorrido de cámara por puntos: [[t, [ojo], [mira], fov?], …] con paso suave entre cada uno. ease por tramo en el quinto lugar. */
export function camPath(keys) {
  const cat = (a, b, c, d, k) => 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k * k * k);
  return (t) => {
    let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const A = keys[Math.max(0, i - 1)], B = keys[i], C = keys[i + 1], D = keys[Math.min(keys.length - 1, i + 2)], k = (C[4] || E.io)(clamp01((t - B[0]) / (C[0] - B[0])));
    const smooth = !C[5], mix = (j) => [0, 1, 2].map((n) => (smooth ? cat(A[j][n], B[j][n], C[j][n], D[j][n], k) : lerp(B[j][n], C[j][n], k)));
    return { eye: mix(1), at: mix(2), fov: lerp(B[3] || 30, C[3] || 30, k) };
  };
}
