// Ascensos en el Top 3 del LIVE: los puntos bajo el nombre y el emblema 3D (oro, plata o bronce) con el puesto.
import { THREE, E, seg, hit, clamp01, letters3D, counter3D, canvasTexture, glow, shockRing, addSelf, M } from './kit.js';
import { digits } from './topInfo.js';

const METAL = {
  1: { color: 0xffbd3c, ink: ['#e8900f', '#ffd564', '#fffbe0'], halo: 0xffc860 },
  2: { color: 0x9fb0c6, ink: ['#8195b0', '#eaf2fb', '#ffffff'], halo: 0xcfe2ff },
  3: { color: 0xcf7436, ink: ['#a14a17', '#f0a468', '#ffe9d2'], halo: 0xff9a5a }
};
/**
 * Línea de datos bajo el nombre: «NIVEL 50» al subir de nivel o «24,800 PTS» en un top, con la letra y el metal de cada escena.
 * lvl.userData.count(k) hace correr el número de 0 a su valor (k de 0 a 1).
 */
export function statRow(person, { font, material, label = 'NIVEL', word, num, wordX = -0.72, numX = 0.9, maxW = 5 }) {
  const row = new THREE.Group(), inner = new THREE.Group(), top = person.top;
  row.add(inner);
  let count;
  if (!top) {
    const w = letters3D(label, { font, material, ...word }), n = counter3D({ font, material, ...num });
    w.position.x = wordX; n.position.x = numX;
    inner.add(w, n);
    row.userData.dispose = n.userData.dispose;
    count = (k) => n.userData.set(Math.max(1, Math.round(person.level * k)));
  } else {
    // El número crece pegado a su unidad: así no baila mientras cuenta
    const n = counter3D({ font, material, ...num, align: 'right' }), nw = n.userData.width(digits.format(top.score)), cap = num.size * 0.72;
    const u = letters3D(top.unit, { font, material, ...word, maxW: 9, maxH: cap * 0.56 }), uw = u.userData.w, gap = num.size * 0.26, all = nw + gap + uw;
    n.position.x = nw - all / 2;
    u.position.set(all / 2 - uw / 2, -cap * 0.22, 0);
    inner.add(n, u);
    inner.scale.setScalar(Math.min(0.94, (maxW * 0.92) / all));
    row.userData.dispose = n.userData.dispose;
    count = (k) => n.userData.set(digits.format(Math.round(top.score * k)));
  }
  row.userData.count = count;
  return row;
}

const rosette = (r, n, a) => {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 12; i++) { const q = (i / (n * 12)) * Math.PI * 2, rr = r * (1 - a + a * Math.abs(Math.cos((q * n) / 2))); if (i) s.lineTo(Math.cos(q) * rr, Math.sin(q) * rr); else s.moveTo(rr, 0); }
  return s;
};
const crownShape = () => {
  const s = new THREE.Shape();
  s.moveTo(-0.44, 0); s.lineTo(-0.56, 0.44); s.lineTo(-0.27, 0.22); s.lineTo(0, 0.58); s.lineTo(0.27, 0.22); s.lineTo(0.56, 0.44); s.lineTo(0.44, 0); s.closePath();
  return s;
};
const bandShape = (w, h) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2 - h * 0.36, 0); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.lineTo(-w / 2 + h * 0.36, 0); s.closePath();
  return s;
};

// Esmalte del centro: rayos, sombra hacia el borde y dos ramas de laurel del metal del puesto
const enamel = (accent, metal) => canvasTexture(768, 768, (x, w) => {
  const c = w / 2, base = new THREE.Color(accent), css = (k) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  const g = x.createRadialGradient(c, c * 0.9, c * 0.05, c, c, c);
  g.addColorStop(0, css(1.5)); g.addColorStop(0.55, css(0.95)); g.addColorStop(1, css(0.34));
  x.fillStyle = g; x.fillRect(0, 0, w, w);
  x.save(); x.translate(c, c); x.fillStyle = 'rgba(255,255,255,.085)';
  for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); x.beginPath(); x.moveTo(0, 0); x.lineTo(c, -c * 0.066); x.lineTo(c, c * 0.066); x.fill(); }
  x.restore();
  const leaf = (px, py, a, l) => {
    x.save(); x.translate(px, py); x.rotate(a);
    const q = x.createLinearGradient(0, -l * 0.25, 0, l * 0.25); q.addColorStop(0, metal[2]); q.addColorStop(0.5, metal[1]); q.addColorStop(1, metal[0]);
    x.fillStyle = q; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 8; x.shadowOffsetY = 4;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -l * 0.34, l, 0); x.quadraticCurveTo(l * 0.45, l * 0.34, 0, 0); x.fill(); x.restore();
  };
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const a = 0.95 - i * 0.215, r = c * 0.76, px = c + s * Math.cos(a) * r, py = c + Math.sin(a) * r, up = s > 0 ? a - Math.PI / 2 : Math.PI * 1.5 - a, l = c * (0.25 - i * 0.012);
    leaf(px, py, up - s * 0.5, l); leaf(px, py, up + s * 0.42, l * 0.92);
  }
});

/**
 * Emblema del puesto. Cada escena dice dónde va: top = { x, y, z, s, at, accent, paper }
 * (medidas para un cuadro de 7 de ancho; en celular se encoge con él; gain baja el brillo donde la escena tiene mucha luz). Devuelve la función que lo anima.
 */
export function rankEmblem(ctx, { x = 0, y = 0, z = 2, s = 1, at = 6, accent = 0x8a1020, paper = false, gain = 1 }) {
  const { rank, short } = ctx.person.top, metal = METAL[rank], k = Math.min(1.04, ctx.view.safeW / 7);
  const g = new THREE.Group(), font = ctx.fonts.Montserrat;
  const dim = (c) => new THREE.Color(c).multiplyScalar(gain);
  const skin = (o = {}) => (paper ? M.paper({ color: metal.color, ...o }) : addSelf(new THREE.MeshPhysicalMaterial({ color: dim(metal.color), metalness: 0.86, roughness: 0.24, envMapIntensity: 1.25, clearcoat: 0.5, clearcoatRoughness: 0.1, ...o }), 0.3));
  const cloth = (c, o = {}) => (paper ? M.paper({ color: c, ...o }) : addSelf(new THREE.MeshPhysicalMaterial({ color: dim(c), metalness: 0.1, roughness: 0.42, envMapIntensity: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.16, ...o }), 0.34));
  const solid = (shape, depth, mat, dz, bevel = 0.03) => {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: !paper, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 8 }), mat);
    m.position.z = dz; m.castShadow = true; g.add(m); return m;
  };
  const ink = (text, o) => letters3D(text, { font, material: paper ? M.paper({ color: 0xffffff, vertexColors: true }) : M.goldText({ color: dim(0xffffff), envMapIntensity: 0.8 }), depth: 0.12, bevel: paper ? 0 : 0.03, ...o });

  const face = skin();
  solid(rosette(1, 16, 0.09), 0.12, face, -0.12, 0.045);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48), cloth(0xffffff, { map: enamel(accent, metal.ink) })); disc.position.z = 0.07; g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.045, paper ? 4 : 10, 64), face); ring.position.z = 0.075; g.add(ring);
  if (!paper) {
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), face, 48), m4 = new THREE.Matrix4();
    for (let i = 0; i < 48; i++) beads.setMatrixAt(i, m4.makeTranslation(Math.cos((i / 48) * Math.PI * 2) * 0.885, Math.sin((i / 48) * Math.PI * 2) * 0.885, 0.055));
    beads.frustumCulled = false; g.add(beads);
  }
  const word = ink('TOP', { size: 0.4, maxW: 0.8, maxH: 0.19, gradient: metal.ink, tracking: 0.12 }); word.position.set(0, 0.5, 0.15);
  const num = ink(String(rank), { size: 1.4, depth: 0.26, bevel: paper ? 0 : 0.05, maxW: 0.8, maxH: 0.7, gradient: metal.ink }); num.position.set(0, -0.02, 0.24);
  // Banda con el tipo de top
  const band = new THREE.Color(accent);
  for (const s of [-1, 1]) { const tail = solid(bandShape(0.7, 0.36), 0.04, cloth(band.clone().multiplyScalar(0.5)), 0.06, 0.015); tail.position.set(s * 0.92, -0.75, 0.04); }
  solid(new THREE.Shape([[-0.97, -0.23], [0.97, -0.23], [0.97, 0.23], [-0.97, 0.23]].map((p) => new THREE.Vector2(...p))), 0.05, face, 0.13, 0.02).position.y = -0.64;
  solid(new THREE.Shape([[-0.94, -0.175], [0.94, -0.175], [0.94, 0.175], [-0.94, 0.175]].map((p) => new THREE.Vector2(...p))), 0.06, cloth(band.clone().multiplyScalar(1.15)), 0.16, 0.015).position.y = -0.64;
  const kind = ink(short, { size: 0.3, depth: 0.05, bevel: 0.008, maxW: 1.66, maxH: 0.2, gradient: ['#ffe9c4', '#ffffff'], tracking: 0.06 }); kind.position.set(0, -0.64, 0.28);
  g.add(word, num, kind);
  if (rank === 1) {
    solid(crownShape(), 0.1, face, 0.0, 0.045).position.y = 0.94;
    solid(new THREE.Shape([[-0.47, -0.08], [0.47, -0.08], [0.47, 0.08], [-0.47, 0.08]].map((p) => new THREE.Vector2(...p))), 0.12, face, 0.06, 0.035).position.y = 0.95;
    const gem = cloth(0xe0103c, { roughness: 0.08, envMapIntensity: 1.2 }), ball = new THREE.SphereGeometry(0.07, 14, 10), cut = new THREE.OctahedronGeometry(0.075);
    for (const bx of [-0.28, 0, 0.28]) { const b = new THREE.Mesh(cut, gem); b.position.set(bx, 0.95, 0.22); b.scale.set(1.15, 0.8, 0.6); g.add(b); }
    for (const [bx, by] of [[-0.56, 1.42], [0, 1.56], [0.56, 1.42]]) { const b = new THREE.Mesh(ball, gem); b.position.set(bx, by, 0.08); g.add(b); }
  }
  const halo = glow({ color: metal.halo, size: 4.6, gain: 0.9, order: 11 }), wave = shockRing({ color: metal.halo, size: 6, gain: 1.2 });
  // Siempre entero dentro del cuadro, también en celular y con la corona del primer puesto
  const size = s * k, v = ctx.view, near = (v.dist - z) / v.dist, side = (v.w / 2) * near - 1.3 * size, px = Math.max(-side, Math.min(side, x * k));
  y = Math.min(y, (v.h / 2) * near - 0.5 - (rank === 1 ? 1.66 : 1.02) * size); // y por debajo de los botones de arriba
  halo.position.set(px, y, z - 0.5); wave.position.set(px, y, z + 0.3);
  if (!paper) ctx.root.add(halo, wave);
  ctx.root.add(g);

  // Cae girando desde la cámara, golpea y queda meciéndose para que la luz le recorra el metal
  return (t) => {
    const q = clamp01((t - at) / 0.55), land = E.in2(q), h = hit(t, at + 0.55, 5);
    g.visible = q > 0;
    g.position.set(px, y + (1 - land) * 0.7, z + (1 - land) * 4);
    g.scale.setScalar(size * (0.9 + 0.1 * q) * (1 + h * Math.sin((t - at - 0.55) * 22) * 0.1));
    g.rotation.set((1 - land) * -0.5, (1 - seg(t, at, at + 0.7, E.out3)) * -4.4 + Math.sin((t - at) * 1.25) * 0.24 * q, (1 - land) * 0.6 + Math.sin((t - at) * 0.8) * 0.03);
    halo.material.uniforms.uAlpha.value = (0.28 + 0.06 * Math.sin(t * 2.2)) * seg(t, at + 0.5, at + 0.8) + h * 0.7;
    wave.userData.at(t, at + 0.55, 0.8);
  };
}
