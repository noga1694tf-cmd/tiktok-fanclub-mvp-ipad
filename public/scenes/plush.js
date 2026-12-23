// Peluches hechos por código: cuerpo, cabeza y brazos son piezas aparte para poder actuar; los ojos parpadean y la boca cambia de gesto.
import { THREE } from './kit.js';
import { toonMat, inkOutline } from './fx2d.js';

/** Une piezas en una sola malla con color por vértice: [geometría, color, posición, escala, giro] */
export function weld(parts) {
  const P = [], N = [], C = [], I = [], m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (const [g, col, p = [0, 0, 0], s = 1, r = [0, 0, 0]] of parts) {
    const b = P.length / 3, S = Array.isArray(s) ? s : [s, s, s]; m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...S)); nm.getNormalMatrix(m); c.set(col); const a = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < a.count; i++) I.push(b + i);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.setIndex(I); return o;
}
const ball = new THREE.SphereGeometry(1, 26, 18), low = new THREE.SphereGeometry(1, 14, 10), cone = new THREE.ConeGeometry(1, 1.6, 20, 4), cap = new THREE.CapsuleGeometry(1, 1.6, 6, 16);
// Medidas: la cabeza mide ~1.25 de ancho y su centro está en el origen de su pieza; el cuello, en (0,0,0) del cuerpo
export const KINDS = {
  oso: { main: 0xe9a86a, light: 0xffe3bd, dark: 0xb8733d, head: (b) => [[b, 0xe9a86a, [0, 0.52, 0], [0.66, 0.58, 0.56]], [b, 0xe9a86a, [-0.48, 1.0, -0.02], [0.23, 0.23, 0.15]], [b, 0xe9a86a, [0.48, 1.0, -0.02], [0.23, 0.23, 0.15]], [b, 0xffb7c2, [-0.48, 1.0, 0.08], [0.14, 0.14, 0.09]], [b, 0xffb7c2, [0.48, 1.0, 0.08], [0.14, 0.14, 0.09]], [b, 0xffe3bd, [0, 0.36, 0.44], [0.25, 0.19, 0.18]], [b, 0x5a2f22, [0, 0.44, 0.61], [0.075, 0.055, 0.045]]] },
  gato: { main: 0xc9b0f2, light: 0xf6edff, dark: 0x9a7bd0, head: (b) => [[b, 0xc9b0f2, [0, 0.5, 0], [0.7, 0.56, 0.54]], [cone, 0xc9b0f2, [-0.42, 1.02, 0], [0.24, 0.27, 0.13], [0, 0, 0.32]], [cone, 0xc9b0f2, [0.42, 1.02, 0], [0.24, 0.27, 0.13], [0, 0, -0.32]], [cone, 0xffb7d5, [-0.415, 1.0, 0.075], [0.14, 0.17, 0.08], [0, 0, 0.32]], [cone, 0xffb7d5, [0.415, 1.0, 0.075], [0.14, 0.17, 0.08], [0, 0, -0.32]], [b, 0xf6edff, [0, 0.36, 0.42], [0.24, 0.16, 0.16]], [b, 0xff7fae, [0, 0.43, 0.57], [0.055, 0.04, 0.035]]] },
  conejo: { main: 0xffc6dc, light: 0xfff4f8, dark: 0xe88fb2, head: (b) => [[b, 0xffc6dc, [0, 0.5, 0], [0.64, 0.57, 0.54]], [cap, 0xffc6dc, [-0.26, 1.28, -0.05], [0.15, 0.24, 0.1], [0, 0, 0.12]], [cap, 0xffc6dc, [0.3, 1.24, -0.05], [0.15, 0.24, 0.1], [0, 0, -0.34]], [cap, 0xff8fb8, [-0.26, 1.28, 0.03], [0.085, 0.18, 0.06], [0, 0, 0.12]], [cap, 0xff8fb8, [0.3, 1.24, 0.03], [0.085, 0.18, 0.06], [0, 0, -0.34]], [b, 0xfff4f8, [0, 0.36, 0.42], [0.23, 0.16, 0.16]], [b, 0xff6f9f, [0, 0.43, 0.57], [0.05, 0.04, 0.035]]] },
  pulpo: { main: 0x8fe3cf, light: 0xdffff5, dark: 0x4fb8a2, head: (b) => [[b, 0x8fe3cf, [0, 0.58, 0], [0.72, 0.68, 0.62]], [b, 0xbdf5e6, [-0.36, 1.02, 0.28], [0.12, 0.09, 0.06], [0.6, -0.4, 0.3]], [b, 0xbdf5e6, [-0.14, 1.17, 0.24], [0.08, 0.06, 0.05], [0.8, 0, 0.3]]] },
  pollo: { main: 0xffd95c, light: 0xfff2b8, dark: 0xe8a820, head: (b) => [[b, 0xffd95c, [0, 0.52, 0], [0.64, 0.6, 0.56]], [cap, 0xffd95c, [0, 1.16, 0], [0.06, 0.08, 0.05], [0, 0, 0.3]], [cap, 0xffd95c, [0.08, 1.12, 0], [0.05, 0.07, 0.05], [0, 0, -0.6]], [b, 0xff8a2a, [0, 0.4, 0.54], [0.15, 0.085, 0.14]]] }
};

/** Peluche para actuar. Devuelve el grupo; userData: { head, arms: [i, d], legs, face(t, { blink, mood, open }) , mats } . mood: 'feliz' | 'triste' */
export function plush(kind, { outline = 0.022, ink = 0x5b2a58 } = {}) {
  const K = KINDS[kind], mat = toonMat({ vertexColors: true, light: [-0.45, 0.75, 0.6], shade: [0.84, 0.66, 0.86], steps: [-0.12, 0.16], rim: 0.42, rimC: 0xfff0fa, spec: 0, frag: 'c*=.955+.09*vn(vO.xy*46.+vO.z*31.);' }), mats = [mat], mk = (parts) => { const m = new THREE.Mesh(weld(parts), mat); mats.push(inkOutline(m, { width: outline, color: ink }).material); return m; };
  const g = new THREE.Group(), head = new THREE.Group(), oct = kind === 'pulpo';
  const body = oct ? null : mk([[ball, K.main, [0, -0.36, 0], [0.44, 0.48, 0.38]], [ball, K.light, [0, -0.38, 0.13], [0.3, 0.34, 0.27]]]); if (body) g.add(body);
  head.add(mk(K.head(ball))); g.add(head);
  const limb = (x, y, s, len) => { const p = new THREE.Group(); p.position.set(x, y, 0.04); p.add(mk([[ball, K.main, [0, -len * 0.5, 0], [s, len * 0.62, s]], [ball, kind === 'pollo' ? 0xffc23a : K.light, [0, -len * 0.98, 0.05], [s * 0.72, s * 0.6, s * 0.72]]])); g.add(p); return p; };
  const arms = [], legs = [];
  if (oct) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52, p = new THREE.Group(); p.position.set(Math.cos(a) * 0.38, 0.12, Math.sin(a) * 0.3); p.rotation.y = -a; const h = new THREE.Group(); h.add(mk([[ball, K.main, [0.1, -0.16, 0], [0.2, 0.3, 0.19], [0, 0, 0.35]], [ball, K.main, [0.3, -0.4, 0], [0.2, 0.15, 0.17]], [ball, K.light, [0.34, -0.5, 0], [0.13, 0.07, 0.12]]])); p.add(h); g.add(p); (i < 2 ? arms : legs).push(h); }
  else { arms.push(limb(-0.36, -0.1, 0.15, 0.42), limb(0.36, -0.1, 0.15, 0.42)); legs.push(limb(-0.22, -0.72, 0.17, 0.3), limb(0.22, -0.72, 0.17, 0.3)); arms[0].rotation.z = -0.7; arms[1].rotation.z = 0.7; legs.forEach((l) => { l.rotation.x = -1.0; }); }
  // Cara
  const dk = new THREE.MeshBasicMaterial({ color: 0x2b1230 }), wh = new THREE.MeshBasicMaterial({ color: 0xffffff }), pk = new THREE.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.75, depthWrite: false }), rd = new THREE.MeshBasicMaterial({ color: 0xe8466e }), blue = new THREE.MeshBasicMaterial({ color: 0x8fd4ff });
  const z = oct ? 0.53 : 0.46, ey = oct ? 0.56 : 0.55, ray = new THREE.Raycaster(), piel = (x, y, d) => { ray.set(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1)); const h = ray.intersectObject(head.children[0], false)[0]; return h ? h.point.z : d; }; // la cara se apoya en la superficie real de cada cabeza
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.26, ey, piel(s * 0.26, ey, z) - 0.006); e.rotation.y = s * 0.42; const b = new THREE.Mesh(low, dk); b.scale.set(0.088, 0.115, 0.045); const h = new THREE.Mesh(low, wh); h.scale.setScalar(0.034); h.position.set(-0.025, 0.045, 0.038); const h2 = new THREE.Mesh(low, wh); h2.scale.setScalar(0.017); h2.position.set(0.03, -0.035, 0.042); e.add(b, h, h2); head.add(e); const ck = new THREE.Mesh(low, pk); ck.scale.set(0.105, 0.06, 0.02); ck.position.set(s * 0.42, ey - 0.17, piel(s * 0.42, ey - 0.17, z - 0.13) + 0.004); ck.rotation.y = s * 0.8; head.add(ck); const te = new THREE.Mesh(low, blue); te.scale.set(0.05, 0.085, 0.03); te.position.set(s * 0.31, ey - 0.16, piel(s * 0.31, ey - 0.2, z) + 0.02); te.visible = false; head.add(te); e.userData.tear = te; return e; });
  const arc = (a, r = 0.075) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.017, 6, 16, Math.PI), dk); m.rotation.z = a; return m; }, my = kind === 'pollo' ? 0.4 : oct ? 0.42 : 0.33, mz = oct ? 0.6 : kind === 'pollo' ? 0.69 : 0.6, smile = arc(Math.PI), sad = arc(0), open = new THREE.Mesh(low, rd); smile.position.set(0, my, mz); sad.position.set(0, my - 0.07, mz); open.position.set(0, my - 0.03, mz - 0.03); open.scale.set(0.085, 0.09, 0.05); if (kind === 'pollo') smile.visible = false; head.add(smile, sad, open);
  Object.assign(g.userData, { head, arms, legs, body, mats, face(t, { blink = null, mood = 'feliz', open: o = 0 } = {}) { const c = (t + kind.length * 0.73) % 2.9, b = blink ?? Math.max(0, 1 - Math.abs(c - 1.4) / 0.08); eyes.forEach((e, i) => { e.scale.y = Math.max(0.09, 1 - b * 0.92); const te = e.userData.tear; te.visible = mood === 'triste'; if (te.visible) { const q = (t * 1.6 + i * 0.4) % 1; te.position.y = ey - 0.12 - q * 0.3; te.scale.setScalar(1).set(0.05 * (1 - q * 0.4), 0.085 * (1 - q * 0.4), 0.03); } }); smile.visible = mood === 'feliz' && o < 0.15 && kind !== 'pollo'; sad.visible = mood === 'triste' && kind !== 'pollo'; open.visible = o >= 0.15; open.scale.y = 0.04 + o * 0.09; } });
  return g;
}

/** El mismo peluche en una sola pieza, para montones con muchas copias */
export function plushGeo(kind) {
  const K = KINDS[kind], z = kind === 'pulpo' ? 0.55 : 0.46, y = kind === 'pulpo' ? 0.56 : 0.55, p = [...K.head(low), [low, 0x2b1230, [-0.26, y, z], [0.09, 0.115, 0.05], [0, -0.4, 0]], [low, 0x2b1230, [0.26, y, z], [0.09, 0.115, 0.05], [0, 0.4, 0]], [low, 0xffffff, [-0.28, y + 0.05, z + 0.05], 0.034], [low, 0xffffff, [0.235, y + 0.05, z + 0.05], 0.034], [low, 0xff9fbc, [-0.44, y - 0.17, z - 0.12], [0.1, 0.06, 0.03], [0, -0.8, 0]], [low, 0xff9fbc, [0.44, y - 0.17, z - 0.12], [0.1, 0.06, 0.03], [0, 0.8, 0]]];
  if (kind === 'pulpo') for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.5; p.push([low, K.main, [Math.cos(a) * 0.55, -0.08, Math.sin(a) * 0.45], [0.22, 0.24, 0.2]]); }
  else p.push([low, K.main, [0, -0.36, 0], [0.44, 0.48, 0.38]], [low, K.light, [0, -0.38, 0.13], [0.3, 0.34, 0.27]], [low, K.main, [-0.48, -0.26, 0.1], [0.15, 0.28, 0.15], [0, 0, -0.8]], [low, K.main, [0.48, -0.26, 0.1], [0.15, 0.28, 0.15], [0, 0, 0.8]], [low, K.main, [-0.24, -0.76, 0.2], [0.17, 0.17, 0.28]], [low, K.main, [0.24, -0.76, 0.2], [0.17, 0.17, 0.28]]);
  return weld(p);
}
