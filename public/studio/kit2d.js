// Taller 2D de las Placas de Estudio. Técnicas de animación dibujada llevadas a la pantalla:
//  · hoja de tiempos: el dibujo cambia "a doses" (12 por segundo) mientras la cámara va fluida  → on()
//  · trazos que se pintan solos en el orden real de la mano                                    → StrokeMap + cel({ reveal })
//  · capas a distinta profundidad (cámara multiplano)                                          → cel({ z })
//  · dibujos clave que se doblan como marioneta                                                → warp()
import { THREE, E, seg, hit, lerp, clamp01, seeded, GLSL_NOISE, graphemes } from '../scenes/kit.js';

export { THREE, E, seg, hit, lerp, clamp01, seeded, GLSL_NOISE, graphemes };
export const TAU = Math.PI * 2;
export const on = (t, fps = 12) => Math.floor(t * fps + 1e-4) / fps;
export const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
export const v3 = (hex) => new THREE.Vector3(...rgb(hex));
export const css = (hex, a = 1) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;
export const rand = (i, s = 1) => { const q = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return q - Math.floor(q); };

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
export function tex(c, { mip = false, pixel = false, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = mip;
  t.minFilter = pixel ? THREE.NearestFilter : mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  if (pixel) t.magFilter = THREE.NearestFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- capas
const VERT = (warp) => `uniform float uTime;varying vec2 vUv,vP;${warp}
  void main(){vUv=uv;vec3 p=position;${warp ? 'warp(p,uv);' : ''}vP=p.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`;

/**
 * Capa dibujada. map: textura · w/h: tamaño · reveal: textura con el instante en que se pinta cada punto (0..1)
 * frag: GLSL extra con acceso a `c` (vec4), `uv`, `vP`, `uTime` · warp: función GLSL `void warp(inout vec3 p, vec2 uv)`
 */
export function cel({ map = null, w = 1, h = 1, z = 0, x = 0, y = 0, order = 0, alpha = 1, tint = null, uniforms = {}, head = '', frag = '', warp = '', seg: sg = 1, geo = null, blend = 'normal', reveal = null, soft = 0.03, flip = false, side = THREE.DoubleSide } = {}) {
  const u = { uTime: { value: 0 }, uAlpha: { value: alpha }, uTint: { value: tint ? (Array.isArray(tint) ? new THREE.Vector3(...tint) : v3(tint)) : new THREE.Vector3(1, 1, 1) }, uWhite: { value: 0 }, uWhiteC: { value: new THREE.Vector3(1, 1, 1) }, uGray: { value: 0 }, uFlip: { value: flip ? 1 : 0 } };
  if (map) u.uMap = { value: map };
  if (reveal) { u.uRev = { value: reveal }; u.uT = { value: 0 }; u.uSoft = { value: soft }; }
  Object.assign(u, uniforms);
  const type = (v) => (v?.isTexture ? 'sampler2D' : v?.isVector2 ? 'vec2' : v?.isVector3 ? 'vec3' : v?.isVector4 ? 'vec4' : Array.isArray(v) ? null : 'float');
  const decl = Object.entries(uniforms).map(([k, v]) => (type(v.value) ? `uniform ${type(v.value)} ${k};` : '')).join('');
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, side,
    blending: blend === 'add' ? THREE.AdditiveBlending : blend === 'mul' ? THREE.MultiplyBlending : THREE.NormalBlending, premultipliedAlpha: blend === 'mul',
    vertexShader: VERT(warp ? decl + warp : ''),
    fragmentShader: `${GLSL_NOISE} uniform float uTime,uAlpha,uWhite,uGray,uFlip;uniform vec3 uTint,uWhiteC;${map ? 'uniform sampler2D uMap;' : ''}${reveal ? 'uniform sampler2D uRev;uniform float uT,uSoft;' : ''}${decl}varying vec2 vUv,vP;${head}
      void main(){vec2 uv=vUv;if(uFlip>.5)uv.x=1.-uv.x;vec4 c=${map ? 'texture2D(uMap,uv)' : 'vec4(1.)'};
        ${reveal ? 'float rv=texture2D(uRev,vUv).r;float rk=smoothstep(rv,rv+uSoft,uT)*step(rv,.995);c.a*=rk;' : ''}
        ${frag}
        c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(.3,.59,.11))),uGray)*uTint;c.rgb=mix(c.rgb,uWhiteC,uWhite);c.a*=uAlpha;if(c.a<.003)discard;
        ${blend === 'mul' ? 'c.rgb=mix(vec3(1.),c.rgb,c.a);' : ''}gl_FragColor=c;}`
  });
  const mesh = new THREE.Mesh(geo || new THREE.PlaneGeometry(w, h, sg, sg), m);
  mesh.position.set(x, y, z);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  mesh.userData.u = u;
  mesh.u = u;
  return mesh;
}

// Fondo cuadrado que siempre cubre la pantalla a la profundidad z. mirror: en pantallas anchas continúa el dibujo en espejo en vez de ampliarlo
export function backdrop(ctx, map, { z = -6, margin = 1.12, order = -100, mirror = false, size = 1, ...o } = {}) {
  const v = ctx.view, k = (v.dist - z) / v.dist, side = (mirror ? v.h : Math.max(v.w, v.h)) * k * margin * size, w = mirror ? Math.max(side, v.w * k * margin) : side;
  const m = cel({ map, w, h: side, z, order, ...o });
  if (mirror) { map.wrapS = THREE.MirroredRepeatWrapping; const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + ((uv.getX(i) - 0.5) * w) / side); }
  m.userData.side = side;
  return m;
}
// Rectángulo que cubre toda la pantalla (color, líneas de velocidad, barridos…)
export function screen(ctx, o = {}) { const v = ctx.view, z = o.z || 0, k = ((v.dist - z) / v.dist) * 1.3; return cel({ w: v.w * k, h: v.h * k, uniforms: { uAsp: { value: v.w / v.h }, ...(o.uniforms || {}) }, ...o, ...(o.uniforms ? { uniforms: { uAsp: { value: v.w / v.h }, ...o.uniforms } } : {}) }); }

// ---------------------------------------------------------------- letras con contorno real (sirven para grafiti, tinta, neón…)
function glyphPath(gl) {
  if (gl._p) return gl._p;
  const p = new Path2D(), o = gl.o ? gl.o.split(' ') : [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, open = false;
  const n = () => Number(o[i++]), b = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  let i = 0;
  while (i < o.length) {
    const c = o[i++];
    if (c === 'm') { if (open) p.closePath(); const x = n(), y = n(); p.moveTo(x, -y); b(x, y); open = true; }
    else if (c === 'l') { const x = n(), y = n(); p.lineTo(x, -y); b(x, y); }
    else if (c === 'q') { const x = n(), y = n(), a = n(), d = n(); p.quadraticCurveTo(a, -d, x, -y); b(x, y); }
    else if (c === 'b') { const x = n(), y = n(), a = n(), d = n(), e = n(), f = n(); p.bezierCurveTo(a, -d, e, -f, x, -y); b(x, y); }
  }
  if (open) p.closePath();
  gl._p = { path: p, box: [x0, y0, x1, y1] };
  return gl._p;
}
// ---- Nombres: cualquier cosa que alguien pueda poner en su perfil
const isEmoji = (g) => /\p{Emoji_Presentation}|\p{Regional_Indicator}|\ufe0f|\u20e3/u.test(g) && !/^[\d#*]$/.test(g);
const SHAPED = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/; // alfabetos cuyas letras se unen: la palabra va entera
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const CODES = { smile: '😊', happy: '😄', angry: '😠', cry: '😭', embarrassed: '😳', surprised: '😲', wronged: '🥺', shout: '😱', flushed: '😳', yummy: '😋', complacent: '😌', drool: '🤤', scream: '😱', weep: '😭', speechless: '😶', funnyface: '🤪', laughwithtears: '😂', wicked: '😈', facewithrollingeyes: '🙄', sulk: '😒', thinking: '🤔', lovely: '🥰', greedy: '🤑', wow: '🤩', joyful: '😆', hehe: '😏', slap: '👋', tears: '😢', stun: '😵', cute: '🥰', blink: '😉', disdain: '😒', astonish: '😲', rage: '😡', cool: '😎', excited: '🤩', proud: '😤', smileface: '😊', evil: '😈', angel: '😇', laugh: '😂', pride: '😌', nap: '😴', loveface: '😍', awkward: '😅', shock: '😨', heart: '❤️', rose: '🌹', fire: '🔥' };
/** Deja un texto que se pueda dibujar: sin invisibles ni controles, con los códigos de TikTok hechos emoji y nunca vacío. */
export function cleanName(raw, fallback = 'MVP') {
  const s = String(raw ?? '').normalize('NFC').replace(/\[([a-z]+)\]/gi, (m, c) => CODES[c.toLowerCase()] || m).replace(/&(amp|lt|gt|quot|#39);/g, (m, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[c])
    .replace(/[\u2800\u3000\u00a0\t\r\n]/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff0-\uffff]/g, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim();
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(s)) return fallback;
  const g = graphemes(s);
  return g.length > 40 ? g.slice(0, 39).join('').trim() + '…' : s;
}
let probe = null;
const SYS = 'system-ui, "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", "Noto Sans", sans-serif', EM = 0.82;

/** Mide un texto y devuelve sus letras. Lo que la fuente no tiene (emojis, otros alfabetos) usa la fuente del aparato. */
export function layout(font, text, { upper = true, track = 0.02, mix = null } = {}) {
  probe ||= canvas(8, 8).getContext('2d');
  const d = font.data, k = 1 / d.resolution, parts = [];
  const cased = (g) => (upper && !isEmoji(g) ? g.toLocaleUpperCase('es') : g);
  for (const word of String(text).split(' ')) {
    if (parts.length) parts.push(' ');
    if (SHAPED.test(word)) { parts.push(word); continue; }
    for (const g of graphemes(word)) {
      if (isEmoji(g) || d.glyphs[cased(g)]) { parts.push(cased(g)); continue; }
      // 𝓦𝓲𝓵 → Wil · C̶a̶m̶ → Cam · ① → 1
      const n = g.normalize('NFKC').replace(/[\u0300-\u036f](?=[\u0300-\u036f])|[\u0334-\u0338\u20d0-\u20f0]/g, '') || g;
      for (const q of graphemes(n)) parts.push(...graphemes(cased(q)));
    }
  }
  if (RTL.test(text)) parts.reverse();
  let x = 0;
  const L = [];
  for (const g of parts) {
    if (g === ' ') { x += 0.3; continue; }
    const base = g.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), emoji = isEmoji(g);
    let gl = d.glyphs[g] || (base !== g ? d.glyphs[base] : null), kk = k, w;
    // mix: cada letra sale de una fuente distinta (recortes de revista)
    if (gl && mix) { const f = mix[Math.floor(rand(L.length, 7.3) * mix.length)].data, low = f.glyphs[g.toLowerCase()], m = rand(L.length, 2.9) > 0.78 && low ? low : f.glyphs[g]; if (m) { gl = m; kk = 1 / f.resolution; } }
    if (gl) w = gl.ha * kk;
    else { probe.font = `900 100px ${SYS}`; w = Math.max(0.16, (probe.measureText(g).width / 100) * (emoji ? EM : 1)); }
    L.push({ g, gl, k: kk, x, w, emoji });
    x += w + track;
  }
  if (!L.length) return layout(font, 'MVP', { upper, track });
  return { letters: L, w: Math.max(0.01, x - track) };
}

/**
 * Reparte un nombre en 1, 2 o 3 líneas eligiendo el corte que deja las letras MÁS GRANDES dentro del hueco.
 * Corta por espacios; si es una sola palabra larga, por signos, números o mayúsculas; y solo al final por la mitad.
 */
export function bestLines(font, name, { size = 1, maxW = 5, maxH = 2, gap = 1.05, maxLines = 3, ...o } = {}) {
  const S = (rows) => { const w = Math.max(...rows.map((r) => layout(font, r, o).w)); return Math.min(size, maxW / w, maxH / (0.72 + (rows.length - 1) * gap)); };
  const g = graphemes(name), cuts = [];
  if (!SHAPED.test(name) || name.includes(' ')) for (let i = 1; i < g.length; i++) {
    const a = g[i - 1], b = g[i];
    if (a === ' ') continue;
    if (b === ' ') cuts.push([i, 1]);
    else if (SHAPED.test(name)) continue;
    else if (/[_.\-|~·,/]/.test(a) || isEmoji(a) !== isEmoji(b) || (/\p{Ll}/u.test(a) && /\p{Lu}/u.test(b)) || /\d/.test(a) !== /\d/.test(b)) cuts.push([i, 0.86]);
    else if (g.length > 9 && i > 2 && i < g.length - 2) cuts.push([i, 0.66]);
  }
  const cut = (at) => { const e = [0, ...at, g.length]; return e.slice(1).map((q, i) => g.slice(e[i], q).join('').trim()).filter(Boolean); };
  let best = [name], score = S([name]) * 1.02;
  const test = (at, cost) => { const rows = cut(at); if (rows.length < 2) return; const v = S(rows) * cost; if (v > score) { score = v; best = rows; } };
  if (maxLines > 1) cuts.forEach(([i, c]) => test([i], c));
  if (maxLines > 2 && g.length > 13) for (let a = 0; a < cuts.length; a++) for (let b = a + 1; b < cuts.length; b++) test([cuts[a][0], cuts[b][0]], Math.min(cuts[a][1], cuts[b][1]) * 0.94);
  return best;
}

/** Pincel de una letra: el origen queda en su base izquierda y todo se mide en "cuerpos" de letra. */
export function pen(c, l, size) {
  const font = `900 ${size * (l.emoji ? EM : 1)}px ${SYS}`;
  let path = null, mask = null;
  if (l.gl) { path = new Path2D(); const k = size * l.k; path.addPath(glyphPath(l.gl).path, new DOMMatrix([k, 0, 0, k, 0, 0])); }
  const text = (q) => { q.font = font; q.textBaseline = 'alphabetic'; };
  // Un emoji no tiene contorno que trazar: se estampa su silueta alrededor, así encaja con el resto de letras
  const halo = (style, r) => {
    const col = typeof style === 'string' ? style : '#000', W = Math.ceil(l.w * size * 1.3) + 4, H = Math.ceil(size * 1.4), ox = Math.ceil(l.w * size * 0.12) + 2, oy = Math.ceil(size);
    mask ||= {};
    if (!mask[col]) { const m = canvas(W, H), q = m.getContext('2d'); text(q); q.fillText(l.g, ox, oy); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, W, H); mask[col] = m; }
    const n = r > 9 ? 20 : 12, blur = c.shadowBlur;
    if (blur) c.drawImage(mask[col], -ox, -oy); // el resplandor, una sola vez
    c.shadowBlur = 0;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; c.drawImage(mask[col], Math.cos(a) * r - ox, Math.sin(a) * r - oy); }
    c.shadowBlur = blur;
  };
  return {
    fill(style) { c.fillStyle = style; if (path) c.fill(path); else { text(c); c.fillText(l.g, 0, 0); } },
    stroke(style, width, join = 'round') { if (l.emoji) { halo(style, (width * size) / 2); return; } c.strokeStyle = style; c.lineWidth = width * size; c.lineJoin = join; c.miterLimit = 3; if (path) c.stroke(path); else { text(c); c.strokeText(l.g, 0, 0); } },
    clip(fn) { if (!path) return; c.save(); c.clip(path); fn(); c.restore(); },
    path, emoji: l.emoji, w: l.w * size, size
  };
}

/**
 * Letras sueltas: una lámina por letra (todas en una sola textura) para animarlas una a una.
 * Con un texto (no una lista) reparte las líneas solo para que siempre quepa. paint(c, p, info) dibuja la letra. Devuelve un grupo centrado: group.letters = [{ mesh, x, y, i, n, w }]
 */
// Puntos de pantalla por unidad: las letras se dibujan a la medida en la que se van a ver
let detail = 150;
export const setDetail = (v) => { detail = v; };

export function letters(lines, { font, size = 1, maxW = 5.4, maxH = 2, gap = 1.05, pad = 0.35, px = 150, upper = true, track = 0.02, mix = null, paint, order = 20, z = 0, uniforms = null, head = '', frag = '', maxLines = 3 } = {}) {
  if (typeof lines === 'string') lines = bestLines(font, lines, { size, maxW, maxH, gap, maxLines, upper, track, mix });
  const rows = lines.map((s) => layout(font, s, { upper, track, mix })), group = new THREE.Group();
  const widest = Math.max(...rows.map((r) => r.w)), cap = 0.72;
  const S = Math.min(size, maxW / widest, maxH / (cap + (rows.length - 1) * gap)), total = rows.reduce((n, r) => n + r.letters.length, 0);
  // Atlas en filas
  const need = rows.reduce((n, r) => n + r.letters.reduce((m, l) => m + l.w + pad * 2, 0), 0) * (1.25 + pad * 2); // superficie de todas las láminas, en cuerpos de letra
  const P = Math.min(Math.max(px, Math.min(280, S * detail)), Math.sqrt(6.5e6 / need), 2000 / Math.max(3, ...rows.map((q) => Math.max(...q.letters.map((l) => l.w)) + pad * 2))), cell = P * (1.25 + pad * 2);
  let ax = 0, ay = 0, W = 0;
  const spots = [];
  rows.forEach((r, j) => r.letters.forEach((l) => { const w = Math.ceil((l.w + pad * 2) * P); if (ax + w > 2048) { ax = 0; ay += cell; } spots.push({ l, j, x: ax, y: ay, w }); ax += w + 2; W = Math.max(W, ax); }));
  const cv = canvas(W, ay + cell), c = cv.getContext('2d');
  spots.forEach((s, i) => { c.save(); c.beginPath(); c.rect(s.x, s.y, s.w, cell); c.clip(); c.translate(s.x + pad * P, s.y + (pad + 0.95) * P); paint(c, pen(c, s.l, P), { i, n: total, row: s.j, g: s.l.g, size: P, w: s.l.w * P, cap: cap * P }); c.restore(); });
  const map = tex(cv, { mip: true });
  map.anisotropy = 4;
  group.letters = spots.map((s, i) => {
    const w = (s.w / P) * S, h = (cell / P) * S, g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let q = 0; q < 4; q++) uv.setXY(q, (s.x + uv.getX(q) * s.w) / cv.width, 1 - (s.y + (1 - uv.getY(q)) * cell) / cv.height);
    const mesh = cel({ map, geo: g, order: order + i * 0.01, z, head, frag, uniforms: uniforms ? uniforms(i, s.l.w * S, S) : {} });
    // el centro de la lámina respecto al centro de la letra
    const r = rows[s.j], cx = (s.l.x + s.l.w / 2 - r.w / 2) * S, cy = ((rows.length - 1) / 2 - s.j) * gap * S;
    g.translate(0, (0.325 - cap / 2) * S, 0); // centra las mayúsculas en el origen
    const holder = new THREE.Group();
    holder.add(mesh);
    holder.position.set(cx, cy, 0);
    group.add(holder);
    return { mesh, holder, x: cx, y: cy, i, n: total, w: s.l.w * S, row: s.j, u: mesh.u };
  });
  Object.assign(group, { rows: rows.length, size: S, w: widest * S, h: (cap + (rows.length - 1) * gap) * S, map });
  return group;
}

/** Una frase completa en una sola lámina. paint(c, p, info) por letra; before(c, W, H) para fondos. */
export function label(text, { font, size = 0.4, maxW = 5, paint, pad = 0.35, px = 110, upper = true, track = 0.04, order = 21, z = 0, before = null } = {}) {
  const r = layout(font, text, { upper, track }), S = Math.min(size, maxW / r.w), P = Math.min(Math.max(px, Math.min(300, S * detail)), 1900 / (r.w + pad * 2)), cv = canvas((r.w + pad * 2) * P, (1.2 + pad * 2) * P), c = cv.getContext('2d');
  before?.(c, cv.width, cv.height, P);
  const n = r.letters.length;
  r.letters.forEach((l, i) => { c.save(); c.translate((l.x + pad) * P, (pad + 0.96) * P); paint(c, pen(c, l, P), { i, n, size: P, w: l.w * P, cap: 0.72 * P }); c.restore(); });
  const m = cel({ map: tex(cv, { mip: true }), w: (cv.width / P) * S, h: (cv.height / P) * S, order, z });
  m.size = S; m.w = r.w * S;
  return m;
}

// ---------------------------------------------------------------- trazos que se pintan solos
/**
 * Lienzo donde el gris de cada punto dice CUÁNDO se pinta (0 = al inicio, 1 = al final, blanco = nunca).
 * stroke(puntos, { t0, t1, r }) recorre la línea como lo haría la mano.
 */
export class StrokeMap {
  constructor(w, h) { this.cv = canvas(w, h); this.c = this.cv.getContext('2d'); this.c.fillStyle = '#fff'; this.c.fillRect(0, 0, w, h); this.w = w; this.h = h; }
  stroke(pts, { t0 = 0, t1 = 1, r = 20, r1 = r, jitter = 0, seed = 1, step = 0.3 } = {}) {
    const P = smooth(pts), L = [0];
    for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const len = L[L.length - 1] || 1, c = this.c, n = Math.max(2, Math.ceil(len / (Math.min(r, r1) * step)));
    c.globalCompositeOperation = 'darken';
    for (let q = 0, i = 0; q <= n; q++) {
      const s = (q / n) * len; while (i < L.length - 2 && L[i + 1] < s) i++;
      const f = clamp01((s - L[i]) / (L[i + 1] - L[i] || 1)), k = q / n, g = Math.round(lerp(t0, t1, k) * 250), rr = lerp(r, r1, k) * (1 + (rand(q, seed) - 0.5) * jitter);
      c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath(); c.arc(lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f), rr, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    return this;
  }
  tex() { return tex(this.cv); }
}
export function smooth(pts, n = 14) {
  if (pts.length < 3) return pts;
  const o = [], g = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    o.push([f(0), f(1)]);
  }
  o.push(pts[pts.length - 1]);
  return o;
}

// Altura del bloque de texto: respeta el sitio pensado, pero nunca deja que se salga por abajo
export const fitY = (y, block, below = 0) => Math.max(y, -4.62 + block.h / 2 + below);

// ---------------------------------------------------------------- recursos de animación
// Líneas de velocidad radiales dibujadas a doses
export function speedLines(ctx, { color = 0x000000, order = 5, z = 0, inner = 0.34, density = 90, fps = 12, center = [0, 0], alpha = 1 } = {}) {
  return screen(ctx, { order, z, alpha, uniforms: { uC: { value: v3(color) }, uIn: { value: inner }, uCen: { value: new THREE.Vector2(...center) }, uDen: { value: density }, uK: { value: 0 } },
    frag: `vec2 q=(uv-.5)*vec2(uAsp,1.)*1.3-uCen*.1;float an=atan(q.y,q.x),r=length(q),k=floor(uTime*${fps.toFixed(1)});float id=floor((an/6.28318+.5)*uDen);float f=fract((an/6.28318+.5)*uDen);float h=h21(vec2(id,k)),w=.12+.42*h21(vec2(id,k+7.));
      float a=smoothstep(w,w-.08,abs(f-.5)*2.)*step(.45,h)*smoothstep(uIn+h*.28,uIn+h*.28+.35,r);c=vec4(uC,a);` });
}
// Cuadro de impacto: dibujo en blanco y negro invertido durante 2 o 3 fotogramas
export const impact = (t, t0, frames = 3) => { const k = Math.floor((t - t0) * 24); return t >= t0 && k < frames ? (k % 2 ? -1 : 1) : 0; };

// Chispas dibujadas: destellos de 4 puntas que nacen, giran y se apagan
export function sparkles({ n = 18, w = 6, h = 8, size = 0.34, color = 0xffffff, order = 30, z = 0.2, seed = 3, rate = 0.5, center = [0, 0], hole = 0 } = {}) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { let x, y, k = 0; do { x = (rand(i + k * 50, seed) - 0.5) * w; y = (rand(i + k * 50, seed + 1) - 0.5) * h; k++; } while (k < 20 && Math.hypot(x, y) < hole); a.set([x, y, rand(i, seed + 2), 0.5 + rand(i, seed + 3)], i * 4); }
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const u = { uTime: { value: 0 }, uAlpha: { value: 1 }, uC: { value: v3(color) }, uS: { value: size }, uRate: { value: rate } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aI;uniform float uTime,uS,uRate;varying vec2 vP;varying float vA;void main(){float k=uTime*uRate+aI.z*7.;float f=fract(k);vP=position.xy*2.;vA=sin(f*3.14159);float s=uS*aI.w*vA;gl_Position=projectionMatrix*modelViewMatrix*vec4(aI.xy+position.xy*s*2.,0.,1.);}',
    fragmentShader: 'uniform vec3 uC;uniform float uAlpha;varying vec2 vP;varying float vA;void main(){vec2 q=abs(vP);float a=max(0.,1.-(sqrt(q.x)+sqrt(q.y)));a=smoothstep(0.,.18,a)+.35*max(0.,1.-length(vP)*1.6);gl_FragColor=vec4(uC,a*vA*uAlpha);}' }));
  m.position.set(center[0], center[1], z); m.renderOrder = order; m.frustumCulled = false; m.u = u;
  return m;
}
// Trozos dibujados (papel, tinta, vidrio, pétalos) que salen volando. Todo depende solo del tiempo.
export function bits({ n = 40, map = null, cols = 1, color = [0xffffff], size = [0.1, 0.3], speed = [3, 8], grav = -6, spin = 6, life = 1.6, from = 0.2, order = 25, z = 0.1, seed = 5, dir = null, spread = TAU, shape = 0, drag = 1.2, fps = 0, asp = 1 } = {}) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(asp, 1)), a = new Float32Array(n * 4), b = new Float32Array(n * 4), cl = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const an = dir === null ? rand(i, seed) * TAU : dir + (rand(i, seed) - 0.5) * spread, sp = lerp(speed[0], speed[1], rand(i, seed + 1));
    a.set([Math.cos(an) * from, Math.sin(an) * from, Math.cos(an) * sp, Math.sin(an) * sp], i * 4);
    b.set([lerp(size[0], size[1], rand(i, seed + 2) ** 2), rand(i, seed + 3), (rand(i, seed + 4) - 0.5) * 2 * spin, lerp(0.6, 1, rand(i, seed + 5)) * life], i * 4);
    cl.set(rgb(color[i % color.length]), i * 3);
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(cl, 3)); g.instanceCount = n;
  const u = { uT: { value: -1 }, uAlpha: { value: 1 }, uG: { value: grav }, uDrag: { value: drag }, ...(map ? { uMap: { value: map } } : {}) };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, defines: { SH: shape },
    vertexShader: `attribute vec4 aA,aB;attribute vec3 aC;uniform float uT,uG,uDrag;varying vec2 vUv;varying vec3 vC;varying float vA,vS;void main(){float t=${fps ? `floor(uT*${fps.toFixed(1)})/${fps.toFixed(1)}` : 'uT'};float k=t/aB.w;vA=step(0.,uT)*step(k,1.);vUv=uv;vC=aC;vS=aB.y;float d=(1.-exp(-t*uDrag))/uDrag;vec2 p=aA.xy+aA.zw*d+vec2(0.,.5*uG*t*t);float an=aB.y*6.28+aB.z*t;float fl=cos(aB.z*t*1.7+aB.y*9.);vec2 q=position.xy*aB.x*vec2(1.,.35+.65*abs(fl))*smoothstep(1.,.75,k)*smoothstep(0.,.14,t);q=mat2(cos(an),sin(an),-sin(an),cos(an))*q;gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q,0.,1.);}`,
    fragmentShader: `${map ? 'uniform sampler2D uMap;' : ''}uniform float uAlpha;varying vec2 vUv;varying vec3 vC;varying float vA,vS;void main(){vec2 p=vUv*2.-1.;float a=1.;vec3 c=vC;
      #if SH==1
        float an=atan(p.y,p.x);a=smoothstep(1.,.93,length(p*vec2(1.,1.12))/(.8+.11*sin(an*2.+vS*40.)+.06*sin(an*3.+vS*70.)+.03*sin(an*5.+vS*90.)));
      #elif SH==2
        a=step(p.y,1.-abs(p.x+vS-.5)*2.2);
      #elif SH==3
        a=smoothstep(1.,.92,length(p*vec2(1.,1.9-.7*p.x)));c*=.86+.28*step(0.,p.y);
      #elif SH==4
        vec2 q=abs(p);a=smoothstep(0.,.1,1.-(sqrt(q.x)+sqrt(q.y)));
      #endif
      ${map ? `vec4 q=texture2D(uMap,vec2((vUv.x+floor(vS*${cols.toFixed(1)}))/${cols.toFixed(1)},vUv.y));c*=q.rgb;a*=q.a;` : ''}
      a*=vA*uAlpha;if(a<.01)discard;gl_FragColor=vec4(c,a);}` }));
  m.position.z = z; m.renderOrder = order; m.frustumCulled = false; m.u = u;
  return m;
}
// Polígono (viñetas, cristales, papeles) con las coordenadas de imagen ajustadas para "cubrir" su hueco
export function polyGeo(pts, { aspect = 1, zoom = 1, ox = 0, oy = 0 } = {}) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])))), p = g.attributes.position, xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0, a = w / h, kx = a > aspect ? 1 : a / aspect, ky = a > aspect ? aspect / a : 1, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 + (((p.getX(i) - x0) / w - 0.5) * kx) / zoom + ox; uv[i * 2 + 1] = 0.5 + (((p.getY(i) - y0) / h - 0.5) * ky) / zoom + oy; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export const PHOTO_CIRCLE = (r = 1, n = 64) => { const g = new THREE.CircleGeometry(r, n); return g; };
