// La avenida de la costa para el póster del drift: letreros de neón, hoteles art déco, coches rivales, luces de verbena,
// avioneta con pancarta, veleros y gaviotas. Todo se coloca según el borde real de la pantalla (view.w), sea celular, iPad o tele.
import { THREE, E, seg, hit, lerp, springy, seeded } from './kit.js';
import { drawing, drawText } from './fx2d.js';
import { createCar } from './coche.js';

const INK = '#1c1140', CREAM = '#ffe2b4', ORANGE = '#ff7a1a', PINK = '#ff2e7e', TEAL = '#12a7a0', GOLD = '#ffc247', NIGHT = '#2a1152';
const rr = (x, a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
const star = (x, cx, cy, R, r, n = 5, rot = -Math.PI / 2) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); };
/** Tubo de neón: halo de color y alma clara. */
const neon = (x, c, w, path) => { x.lineJoin = x.lineCap = 'round'; for (const [lw, a, col, bl] of [[w * 2.6, 0.35, c, w * 3], [w, 1, c, w * 1.6], [w * 0.42, 0.95, '#fff6e0', 0]]) { x.save(); x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = lw; x.shadowColor = c; x.shadowBlur = bl; path(); x.stroke(); x.restore(); } };

/** Dibujo con una segunda capa encendida encima (lo que brilla). userData.lit = opacidad de la luz. */
function litSign(px, py, w, base, light, order) {
  const g = new THREE.Group(), a = drawing(px, py, w, base, { order }), b = drawing(px, py, w, light, { order: order + 0.5, add: true });
  a.position.y = b.position.y = a.userData.h / 2; b.position.z = 0.02; g.add(a, b); g.userData = { h: a.userData.h, w, set lit(v) { b.material.opacity = v; } }; return g;
}

/** Letrero vertical estilo motel, con estrella, letras apiladas y flecha de bombillas. */
function blade(fonts, text, { w, c1, c2, order, flip = 1 }) {
  const PX = 300, PY = 1020, L = Array.from(text), box = (i) => { const h = 560 / L.length; return { x: 62, y: 210 + i * h, w: 176, h }; };
  const body = (x) => { x.beginPath(); x.moveTo(40, 190); x.lineTo(260, 160); x.lineTo(260, 800); x.lineTo(40, 800); x.closePath(); };
  const g = litSign(PX, PY, w, (x) => {
    x.fillStyle = INK; x.fillRect(128, 780, 18, 240); x.fillRect(158, 780, 18, 240); x.fillStyle = '#4a2a7a'; x.fillRect(132, 780, 5, 240);
    body(x); x.fillStyle = INK; x.lineWidth = 26; x.strokeStyle = INK; x.stroke(); body(x); x.fillStyle = CREAM; x.lineWidth = 12; x.strokeStyle = CREAM; x.stroke(); const G = x.createLinearGradient(0, 160, 0, 800); G.addColorStop(0, c1); G.addColorStop(1, c2); x.fillStyle = G; body(x); x.fill();
    x.save(); body(x); x.clip(); x.fillStyle = 'rgba(255,255,255,.10)'; for (let i = 0; i < 9; i++) { x.save(); x.translate(40, 150 + i * 90); x.rotate(-0.4); x.fillRect(-20, 0, 340, 30); x.restore(); } x.restore();
    L.forEach((c, i) => drawText(x, fonts, 'BebasNeue', c, box(i), { layers: [{ stroke: INK, lw: 0.16, dx: 0.03, dy: 0.03 }, { stroke: INK, lw: 0.12 }, { fill: CREAM }], pad: 0.05 }));
    star(x, 150, 104, 108, 46); x.fillStyle = INK; x.fill(); star(x, 150, 104, 88, 38); x.fillStyle = GOLD; x.fill(); star(x, 150, 104, 52, 22); x.fillStyle = '#fff3d0'; x.fill();
  }, (x) => {
    neon(x, '#ff5aa0', 9, () => { x.beginPath(); x.moveTo(56, 204); x.lineTo(244, 178); x.lineTo(244, 786); x.lineTo(56, 786); x.closePath(); });
    L.forEach((c, i) => drawText(x, fonts, 'BebasNeue', c, box(i), { layers: [{ fill: '#ffb060', blur: 0.18, shadow: '#ff8a2a', alpha: 0.8 }], pad: 0.05 }));
    neon(x, '#ffd25a', 7, () => star(x, 150, 104, 70, 30));
  }, order);
  g.scale.x = 1; void flip; return g;
}

/** Hotel art déco de playa: franjas pastel, ventanas encendidas y corona escalonada. */
function hotel(fonts, name, { w, wall, trim, order, seed = 1, cols = 5, rows = 6 }) {
  const PX = 760, PY = 900, rnd = seeded(seed), wins = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) wins.push([92 + c * (576 / cols), 260 + r * 92, 576 / cols - 26, 58, rnd()]);
  return litSign(PX, PY, w, (x) => {
    const S = [[250, 20, 260, 80], [170, 90, 420, 70], [60, 150, 640, 750]]; x.fillStyle = INK; for (const [a, b, c, d] of S) x.fillRect(a - 12, b - 12, c + 24, d + 24);
    S.forEach(([a, b, c, d], i) => { x.fillStyle = i ? wall : trim; x.fillRect(a, b, c, d); x.fillStyle = 'rgba(28,17,64,.22)'; x.fillRect(a + c * 0.72, b, c * 0.28, d); });
    x.fillStyle = trim; for (let r = 0; r <= rows; r++) x.fillRect(60, 238 + r * 92, 640, 9); x.fillStyle = INK; x.fillRect(340, 150, 80, 750); x.fillStyle = trim; x.fillRect(352, 150, 56, 750); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(358, 150, 8, 750);
    for (const [a, b, c, d, q] of wins) { if (a + c > 332 && a < 428) continue; x.fillStyle = INK; x.fillRect(a - 5, b - 5, c + 10, d + 10); x.fillStyle = q > 0.42 ? '#ffd98a' : '#5a3a9a'; x.fillRect(a, b, c, d); x.fillStyle = 'rgba(255,255,255,.28)'; x.beginPath(); x.moveTo(a, b + d); x.lineTo(a + c * 0.55, b); x.lineTo(a + c * 0.8, b); x.lineTo(a + c * 0.25, b + d); x.fill(); x.fillStyle = trim; x.fillRect(a - 9, b + d + 5, c + 18, 7); }
    x.fillStyle = INK; x.fillRect(100, 168, 560, 62); x.fillStyle = PINK; x.fillRect(106, 174, 548, 50); drawText(x, fonts, 'BebasNeue', name, { x: 112, y: 176, w: 536, h: 46 }, { layers: [{ fill: CREAM }], track: 0.1, pad: 0.02 });
  }, (x) => {
    for (const [a, b, c, d, q] of wins) { if (q < 0.42 || (a + c > 332 && a < 428)) continue; x.save(); x.shadowColor = '#ffb040'; x.shadowBlur = 26; x.fillStyle = 'rgba(255,170,70,.42)'; x.fillRect(a, b, c, d); x.restore(); }
    neon(x, '#ff5aa0', 7, () => { x.beginPath(); x.moveTo(74, 900); x.lineTo(74, 163); x.lineTo(182, 163); x.lineTo(182, 103); x.lineTo(262, 103); x.lineTo(262, 34); x.lineTo(498, 34); x.lineTo(498, 103); x.lineTo(578, 103); x.lineTo(578, 163); x.lineTo(686, 163); x.lineTo(686, 900); });
    neon(x, '#4af0e0', 6, () => { x.beginPath(); x.moveTo(380, 250); x.lineTo(380, 900); });
    drawText(x, fonts, 'BebasNeue', name, { x: 112, y: 176, w: 536, h: 46 }, { layers: [{ fill: '#ffc27a', blur: 0.3, shadow: '#ff7a3a' }], track: 0.1, pad: 0.02 });
  }, order);
}

/** Radiocasete ochentero; los altavoces son piezas aparte para que latan. */
function boombox(w, order) {
  const g = new THREE.Group(), PX = 900, PY = 520, u = w / PX, b = drawing(PX, PY, w, (x) => {
    rr(x, 210, 14, 480, 120, 50); x.lineWidth = 34; x.strokeStyle = INK; x.stroke(); x.lineWidth = 16; x.strokeStyle = CREAM; x.stroke(); rr(x, 20, 100, 860, 400, 44); x.fillStyle = INK; x.fill(); rr(x, 36, 116, 828, 368, 32); const G = x.createLinearGradient(0, 116, 0, 484); G.addColorStop(0, '#ff5a8c'); G.addColorStop(1, '#d81b60'); x.fillStyle = G; x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(56, 128, 788, 12);
    [ORANGE, GOLD, TEAL].forEach((c, i) => { x.fillStyle = c; x.fillRect(36, 408 + i * 16, 828, 16); }); rr(x, 332, 170, 236, 74, 10); x.fillStyle = INK; x.fill(); x.fillStyle = '#6af2e4'; for (let i = 0; i < 9; i++) x.fillRect(344 + i * 24, 186 + ((i * 7) % 4) * 8, 16, 46 - ((i * 7) % 4) * 8); rr(x, 332, 262, 236, 122, 12); x.fillStyle = INK; x.fill(); rr(x, 346, 276, 208, 94, 8); x.fillStyle = CREAM; x.fill(); for (const q of [404, 496]) { x.beginPath(); x.arc(q, 322, 26, 0, 7); x.fillStyle = INK; x.fill(); x.beginPath(); x.arc(q, 322, 11, 0, 7); x.fillStyle = CREAM; x.fill(); }
    x.fillStyle = CREAM; for (let i = 0; i < 6; i++) x.fillRect(340 + i * 38, 134, 28, 22);
  }, { order }), sp = [-1, 1].map((s) => { const m = drawing(256, 256, 250 * u, (x) => { for (const [r, c] of [[126, INK], [114, CREAM], [100, '#3a1f6a'], [70, INK], [60, '#5a35a0'], [26, CREAM], [18, ORANGE]]) { x.beginPath(); x.arc(128, 128, r, 0, 7); x.fillStyle = c; x.fill(); } }, { order: order + 1 }); m.position.set(s * 278 * u, (PY / 2 - 278) * u, 0.02); g.add(m); return m; });
  b.position.y = 0; g.add(b); g.userData = { h: PY * u, beat(q) { sp.forEach((m) => m.scale.setScalar(1 + q * 0.12)); b.scale.set(1 + q * 0.012, 1 - q * 0.02, 1); } }; return g;
}

/** Flamenco: cuerpo y cuello-cabeza por separado, para que picotee. */
function flamingo(w, order) {
  const g = new THREE.Group(), u = w / 420, body = drawing(420, 640, w, (x) => {
    x.lineCap = 'round'; for (const [c, lw] of [[INK, 26], [PINK, 13]]) { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); x.moveTo(218, 360); x.lineTo(214, 610); x.moveTo(262, 350); x.quadraticCurveTo(330, 420, 236, 470); x.stroke(); }
    x.beginPath(); x.moveTo(96, 290); x.bezierCurveTo(120, 190, 290, 170, 396, 330); x.bezierCurveTo(330, 360, 300, 400, 210, 392); x.bezierCurveTo(140, 388, 92, 350, 96, 290); x.lineWidth = 24; x.strokeStyle = INK; x.stroke(); x.fillStyle = '#ff5a96'; x.fill(); x.beginPath(); x.moveTo(170, 270); x.bezierCurveTo(230, 220, 320, 250, 384, 330); x.bezierCurveTo(300, 340, 220, 350, 170, 270); x.fillStyle = PINK; x.fill(); x.strokeStyle = '#ffb0cc'; x.lineWidth = 8; for (const q of [0, 26, 52]) { x.beginPath(); x.moveTo(214 + q, 284 + q * 0.3); x.quadraticCurveTo(270 + q, 270 + q * 0.4, 318 + q * 0.6, 312 + q * 0.2); x.stroke(); }
  }, { order }), neck = new THREE.Group(), nk = drawing(300, 380, 300 * u, (x) => {
    for (const [c, lw] of [[INK, 60], ['#ff5a96', 36]]) { x.strokeStyle = c; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(214, 346); x.bezierCurveTo(60, 330, 250, 170, 150, 92); x.stroke(); } x.beginPath(); x.ellipse(136, 82, 52, 40, -0.3, 0, 7); x.lineWidth = 22; x.strokeStyle = INK; x.stroke(); x.fillStyle = '#ff5a96'; x.fill(); x.beginPath(); x.moveTo(98, 60); x.quadraticCurveTo(26, 76, 34, 140); x.quadraticCurveTo(66, 124, 104, 112); x.closePath(); x.fillStyle = CREAM; x.lineWidth = 12; x.stroke(); x.fill(); x.beginPath(); x.moveTo(44, 96); x.quadraticCurveTo(28, 116, 34, 140); x.quadraticCurveTo(54, 130, 70, 122); x.closePath(); x.fillStyle = INK; x.fill(); x.beginPath(); x.arc(134, 72, 9, 0, 7); x.fill();
  }, { order: order + 1 });
  body.position.y = 320 * u; nk.position.set(-64 * u, 156 * u, 0.01); neck.position.set((150 - 210) * u, (640 - 300) * u, 0); neck.add(nk); g.add(body, neck); g.userData = { neck }; return g;
}

export function createCosta(ctx, { k, W, fonts, world, title = '¡LEYENDA DEL LIVE!' }) {
  const { root, view } = ctx, H = view.w / 2, wide = Math.max(0, H - 3.9), rnd = seeded(77), g = new THREE.Group(), Y0 = -1.32; root.add(g);
  const edge = (m, max, z = 0) => Math.min(H * (1 - z / ctx.D) - m, max); // pegado al borde de la pantalla, sin alejarse demasiado del centro
  const add = (o, x, y, z, at, from = 'suelo') => { o.position.set(x, y, z); Object.assign(o.userData, { x, y, at, from }); g.add(o); return o; };

  // ---- Final: edificios al fondo, letreros delante de ellos
  const far = [], hs = H > 4.6 ? 1.15 : 0.92;
  far.push(add(hotel(fonts, 'HOTEL MAREA', { w: 4.5 * hs, wall: '#ff9a7a', trim: '#ffe2b4', order: 1, seed: 4 }), -edge(1.1, 7.0), Y0 - 0.1, -6.6, 0.55), add(hotel(fonts, 'OCEAN CLUB', { w: 4.7 * hs, wall: '#5fd0c4', trim: '#fff1d6', order: 1, seed: 9 }), edge(1.1, 7.2), Y0 - 0.1, -6.8, 0.65));
  if (wide > 2.2) far.push(add(hotel(fonts, 'EL DORADO', { w: 4.0, wall: '#ffc861', trim: '#ff5a8c', order: 0.4, seed: 15, rows: 5 }), -(H + 1.4), Y0 - 0.1, -8.2, 0.7), add(hotel(fonts, 'SOL Y MAR', { w: 4.2, wall: '#ff7fb0', trim: '#ffe2b4', order: 0.4, seed: 21, rows: 5 }), H + 1.5, Y0 - 0.1, -8.4, 0.8));
  const sL = add(blade(fonts, 'MOTEL', { w: 1.36 * k, c1: PINK, c2: '#7a1fb0', order: 3 }), -edge(0.95, 4.35), Y0 - 0.35, -2.9, 0.85), sR = add(blade(fonts, 'DISCO', { w: 1.36 * k, c1: TEAL, c2: '#1c4aa8', order: 3 }), edge(0.95, 4.35), Y0 - 0.35, -2.9, 0.95), signs = [sL, sR];

  // ---- Bombillas de verbena, de poste a poste
  const NB = Math.max(18, Math.round(view.w * 2.6)), bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }), NB * 2), halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;varying vec3 vC;void main(){vUv=uv;vC=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vUv;varying vec3 vC;void main(){float d=length(vUv-.5)*2.;gl_FragColor=vec4(vC*pow(max(0.,1.-d),2.4)*.7,1.);}' }), NB * 2), BC = [0xffd25a, 0xff5a96, 0x4af0e0, 0xff9a3c].map((c) => new THREE.Color(c)), M = new THREE.Matrix4(), cc = new THREE.Color(), bp = [];
  const ropeY = (u, j) => lerp(4.72, 4.0, 1 - Math.abs(u)) + (j ? 0.34 : 0) - Math.sin(((Math.abs(u) * (j ? 3 : 2)) % 1) * Math.PI) * 0.42;
  for (const j of [0, 1]) { const pts = []; for (let i = 0; i < NB; i++) { const u = ((i + 0.5) / NB) * 2 - 1, x = u * (H + 0.8); bp.push([x, ropeY(u, j) - 0.1, j]); } for (let i = 0; i <= 90; i++) { const u = (i / 90) * 2 - 1; pts.push(new THREE.Vector3(u * (H + 0.8), ropeY(u, j), 0)); } const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.016, 5), new THREE.MeshBasicMaterial({ color: 0x1c1140, transparent: true, depthWrite: false })); rope.position.z = -2.4 - j; rope.renderOrder = 1.6; rope.userData.rope = true; g.add(rope); }
  bulbs.renderOrder = 1.8; halo.renderOrder = 1.7; bulbs.frustumCulled = halo.frustumCulled = false; bulbs.setColorAt(0, BC[0]); halo.setColorAt(0, BC[0]); g.add(bulbs, halo);

  // ---- Delante, solo si la pantalla da espacio: radiocasete, flamencos y conos
  const front = H > 5.2, box = front ? add(boombox(2.3, 20), -edge(1.4, 5.9, 2.2), -3.15, 2.2, 1.25) : null, birds = front ? [[1.15, 6.9, 1.5, 0], [2.75, 5.5, 1.15, 1]].filter(([m]) => H * (1 - 2.1 / ctx.D) - m > 3.7).map(([m, mx, w, i]) => { const f = add(flamingo(w, 20 + i * 2), edge(m, mx, 2.1), -4.15 + i * 0.35, 2.1 - i * 0.5, 1.3 + i * 0.12); f.scale.x = 1; return f; }) : [];

  // ---- Cielo: avioneta con pancarta ondulante, gaviotas y veleros
  const plane = new THREE.Group(), pw = drawing(360, 210, 1.35, (x) => { x.lineJoin = 'round'; const P = [() => { x.beginPath(); x.moveTo(40, 110); x.quadraticCurveTo(120, 66, 280, 84); x.quadraticCurveTo(330, 92, 330, 116); x.quadraticCurveTo(320, 146, 250, 148); x.quadraticCurveTo(120, 146, 40, 110); }, () => { x.beginPath(); x.moveTo(36, 112); x.lineTo(24, 46); x.lineTo(60, 48); x.lineTo(98, 100); x.closePath(); }]; for (const p of P) { p(); x.lineWidth = 16; x.strokeStyle = INK; x.stroke(); } P[1](); x.fillStyle = TEAL; x.fill(); P[0](); x.fillStyle = CREAM; x.fill(); x.save(); P[0](); x.clip(); x.fillStyle = PINK; x.fillRect(20, 114, 330, 12); x.fillStyle = ORANGE; x.fillRect(20, 126, 330, 10); x.restore(); for (const y of [66, 158]) { rr(x, 160, y, 120, 18, 8); x.lineWidth = 12; x.strokeStyle = INK; x.stroke(); x.fillStyle = PINK; x.fill(); } x.strokeStyle = INK; x.lineWidth = 7; x.beginPath(); x.moveTo(180, 84); x.lineTo(180, 160); x.moveTo(258, 84); x.lineTo(258, 160); x.stroke(); x.beginPath(); x.arc(214, 78, 16, Math.PI, 0); x.fillStyle = INK; x.fill(); }, { order: 2 }), prop = drawing(40, 200, 0.12, (x) => { x.fillStyle = 'rgba(255,240,210,.85)'; x.beginPath(); x.ellipse(20, 100, 14, 96, 0, 0, 7); x.fill(); }, { order: 2 }); prop.position.x = 0.62;
  const bt = drawing(1500, 200, 5.2, (x, w, h) => { x.beginPath(); x.moveTo(6, 10); x.lineTo(w - 6, 10); x.lineTo(w - 6, h - 10); x.lineTo(6, h - 10); x.lineTo(56, h / 2); x.closePath(); x.fillStyle = CREAM; x.fill(); x.lineWidth = 12; x.strokeStyle = INK; x.stroke(); x.fillStyle = PINK; x.fillRect(70, 24, w - 90, 12); x.fillRect(70, h - 36, w - 90, 12); drawText(x, fonts, 'BebasNeue', `★ ${title} ★`, { x: 90, y: 40, w: w - 130, h: h - 80 }, { layers: [{ fill: INK }], track: 0.05, pad: 0.02 }); }, { order: 2 }); bt.geometry.dispose(); bt.geometry = new THREE.PlaneGeometry(5.2, 0.69, 40, 1); const flat = bt.geometry.attributes.position.array.slice(); bt.position.x = -3.75; const cord = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.018), new THREE.MeshBasicMaterial({ color: 0x1c1140 })); cord.position.x = -0.9; cord.renderOrder = 2; plane.add(pw, prop, bt, cord); plane.position.z = -4.4; g.add(plane);
  const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.quadraticCurveTo(0.16, 0.13, 0.36, 0.02); wing.quadraticCurveTo(0.17, 0.065, 0, -0.045); const gulls = Array.from({ length: 6 }, (_, i) => { const o = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x2a1152, side: THREE.DoubleSide }), a = new THREE.Mesh(new THREE.ShapeGeometry(wing, 6), m), b = new THREE.Mesh(a.geometry, m); b.rotation.y = Math.PI; o.add(a, b); a.renderOrder = b.renderOrder = 2; o.userData = { a, b, x0: rnd() * 20, y: 2.0 + rnd() * 2.3, v: 0.32 + rnd() * 0.3, s: 0.55 + rnd() * 0.6, p: rnd() * 6 }; o.position.z = -5 - i * 0.2; g.add(o); return o; });
  const boats = [-1, 1].map((s, i) => { const b = drawing(200, 260, 0.78 + i * 0.16, (x) => { x.beginPath(); x.moveTo(104, 14); x.lineTo(176, 196); x.lineTo(104, 196); x.closePath(); x.fillStyle = CREAM; x.fill(); x.beginPath(); x.moveTo(92, 40); x.lineTo(92, 196); x.lineTo(30, 196); x.closePath(); x.fillStyle = i ? TEAL : PINK; x.fill(); x.beginPath(); x.moveTo(16, 206); x.lineTo(188, 206); x.lineTo(158, 244); x.lineTo(44, 244); x.closePath(); x.fillStyle = NIGHT; x.fill(); }, { order: 0.6 }); b.position.set(s * H * 0.6, -0.78, -7.6); b.userData.s = s; g.add(b); return b; });

  // ---- Coches rivales: llegan derrapando y se quedan a los lados con las luces encendidas
  const rx = edge(H > 4.6 ? 1.85 : 0.35, 5.7) / k, rivals = [createCar({ outline: 0.022, ink: 0x160a2c, paint: '#ff4f7f', low: '#2a0f3c', stripes: ['#ffe2b4', '#ffc247', '#ff7a1a'] }), createCar({ outline: 0.022, ink: 0x160a2c, paint: '#22b8ae', low: '#1c1140', stripes: ['#ffe2b4', '#ff2e7e', '#ff7a1a'] })]; rivals.forEach((c) => world.add(c));
  const cone = new THREE.LatheGeometry([[0.2, 0], [0.2, 0.04], [0.13, 0.05], [0.03, 0.5], [0, 0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 14), cg = cone.toNonIndexed(), cp = cg.attributes.position, col = new Float32Array(cp.count * 3); for (let i = 0; i < cp.count; i += 3) { const y = (cp.getY(i) + cp.getY(i + 1) + cp.getY(i + 2)) / 3, c = new THREE.Color(y > 0.2 && y < 0.34 ? 0xfff1dc : 0xff6a1a); for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3); } cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cones = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true }), 14); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.2; M.makeScale(1.3, 1.3, 1.3); M.setPosition(Math.cos(a) * 4.75, 0, Math.sin(a) * 4.75); cones.setMatrixAt(i, M); } cones.frustumCulled = false; world.add(cones);

  // ---- La carretera: lo que pasa por la ventanilla antes del derrape
  const pass = [[hotel(fonts, 'HOTEL MAREA', { w: 6.2, wall: '#ff9a7a', trim: '#ffe2b4', order: -12, seed: 5 }), 2, -9.5], [blade(fonts, 'MOTEL', { w: 1.9, c1: PINK, c2: '#7a1fb0', order: -9 }), 9, -5.6], [hotel(fonts, 'OCEAN CLUB', { w: 6.6, wall: '#5fd0c4', trim: '#fff1d6', order: -12, seed: 8 }), 17, -9.8], [blade(fonts, 'DISCO', { w: 1.9, c1: TEAL, c2: '#1c4aa8', order: -9 }), 25, -5.6], [hotel(fonts, 'EL DORADO', { w: 5.6, wall: '#ffc861', trim: '#ff5a8c', order: -12, seed: 15, rows: 5 }), 31, -9.6]].map(([o, x0, z]) => { o.userData.x0 = x0; o.position.z = z; world.add(o); return o; });

  return {
    /** t: segundo · S: metros recorridos · times: { DRIFT, STOP, SUN } · fest: segundo de la fiesta que toca · sun: x del centro */
    update(t, S, { DRIFT, SUN }, fest) {
      const late = t > SUN - 0.4, beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2)), 5), party = t > fest && t < fest + 1.9 ? 1 : 0, T0 = SUN + 0.35; g.visible = late;
      pass.forEach((o) => { o.visible = t < DRIFT + 0.5; if (!o.visible) return; o.position.x = ((((o.userData.x0 - S) % 40) + 40) % 40) - 20; o.userData.lit = 0.75 + 0.25 * Math.sin(t * 7 + o.userData.x0); });
      if (late) {
        far.forEach((o) => { const q = springy((v) => (v > T0 + o.userData.at ? 1 : 0), t, 1.7, 0.45); o.visible = q > 0.01; o.scale.set(lerp(0.7, 1, q), Math.max(0.001, q), 1); o.userData.lit = 0.8 + 0.2 * Math.sin(t * 2.2 + o.userData.x); });
        signs.forEach((o, i) => { const q = springy((v) => (v > T0 + o.userData.at ? 1 : 0), t, 1.8, 0.42), on = t - T0 - o.userData.at - 0.5, f = on < 0 ? 0 : on < 0.7 ? (Math.sin(on * 61 + i) > 0 ? 1 : 0.15) : Math.sin(t * 1.9 + i * 2) > 0.985 ? 0.35 : 1; o.visible = q > 0.01; o.scale.set(lerp(0.6, 1, q), Math.max(0.001, q), 1); o.rotation.z = (1 - q) * 0.12 * (i ? 1 : -1) + Math.sin(t * 1.1 + i) * 0.006; o.userData.lit = f * (0.86 + 0.14 * beat) + party * 0.2; });
        const rq = seg(t, T0 + 1.0, T0 + 2.1, E.out3); g.children.forEach((o) => { if (o.userData.rope) { o.visible = rq > 0; o.position.y = (1 - rq) * 2.4; } });
        bulbs.visible = halo.visible = rq > 0; if (rq > 0) { bp.forEach(([x, y, j], i) => { const sw = Math.sin(t * 1.3 + x * 0.5 + j) * 0.03, on = party ? (Math.floor(t * 9) + i) % 3 === 0 ? 1.5 : 0.35 : 0.62 + 0.5 * Math.pow(Math.max(0, Math.sin(t * 2.4 - i * 0.55)), 4); M.makeTranslation(x + sw, y + (1 - rq) * 2.4, -2.36 - j); bulbs.setMatrixAt(i, M); halo.setMatrixAt(i, M); cc.copy(BC[(i + j) % 4]).multiplyScalar(on); halo.setColorAt(i, cc); bulbs.setColorAt(i, cc.multiplyScalar(1.25).addScalar(0.18)); }); bulbs.count = halo.count = bp.length; for (const m of [bulbs, halo]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
        if (box) { const q = springy((v) => (v > T0 + box.userData.at ? 1 : 0), t, 2, 0.42); box.visible = q > 0.001; box.position.set(box.userData.x - (1 - q) * 4, box.userData.y + beat * 0.05, 2.2); box.rotation.z = Math.sin(t * Math.PI) * 0.03; box.userData.beat(beat); }
        birds.forEach((f, i) => { const q = springy((v) => (v > T0 + f.userData.at ? 1 : 0), t, 1.8, 0.45), d = Math.pow(Math.max(0, Math.sin(t * 0.9 + i * 2.1)), 6); f.visible = q > 0.001; f.position.x = f.userData.x + (1 - q) * 4; f.userData.neck.rotation.z = Math.sin(t * 1.4 + i) * 0.07 + d * 0.5; f.rotation.z = Math.sin(t * 0.8 + i) * 0.015; });
        const sp = H * 2 + 14, px = ((t - SUN - 1.2) * 1.55) % sp - H - 1.4; plane.visible = t > SUN + 1.2; plane.position.set(px, 3.15 + Math.sin(t * 0.9) * 0.12, -4.4); plane.rotation.z = 0.03 + Math.sin(t * 1.3) * 0.02; prop.scale.y = 0.4 + 0.6 * Math.abs(Math.sin(t * 60)); const P = bt.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = flat[i * 3], a = (2.6 - x) / 5.2; P.setY(i, flat[i * 3 + 1] + Math.sin(x * 2.2 + t * 6) * 0.11 * a); } P.needsUpdate = true;
        gulls.forEach((o) => { const u = o.userData, w = H * 2 + 6; o.position.x = ((u.x0 + t * u.v) % w) - w / 2; o.position.y = u.y + Math.sin(t * 0.7 + u.p) * 0.18; o.scale.setScalar(u.s); const f = Math.sin(t * 5 * (0.8 + u.v) + u.p) * (Math.sin(t * 0.5 + u.p) > -0.2 ? 0.55 : 0.08); u.a.rotation.z = f; u.b.rotation.z = -f; });
        boats.forEach((b, i) => { b.position.x = b.userData.s * H * 0.6 + Math.sin(t * 0.12 + i * 2) * 1.1; b.rotation.z = Math.sin(t * 1.1 + i) * 0.05; b.position.y = -0.8 + Math.sin(t * 1.4 + i) * 0.03; });
      }
      // Rivales
      rivals.forEach((c, i) => { const s = i ? 1 : -1, q = seg(t, DRIFT + 0.35 + i * 0.12, DRIFT + 1.35 + i * 0.12, E.out3), hop = party * Math.abs(Math.sin((t - fest) * 9 + i)) * 0.1, fl = hit(t, fest + 0.1 + i * 0.25, 4); c.visible = q > 0; if (!c.visible) return; c.position.set(s * lerp(rx + 11, rx, q), hop, -1.5); c.rotation.y = (s > 0 ? Math.PI + 0.62 : -0.62) + (1 - q) * s * 1.7; c.scale.setScalar(0.8); c.userData.set({ pop: 1, steer: s * 0.3, spin: q * 26, roll: (1 - q) * 0.1 * s + hop * 0.4, pitch: Math.sin(t * 1.3 + i * 2) * 0.004, bounce: Math.sin(t * 37 + i) * 0.004, head: 0.55 + fl * 0.9 + 0.25 * beat, tail: 0.5 }); });
      cones.visible = t > DRIFT && t < SUN + 0.5;
    }
  };
}
