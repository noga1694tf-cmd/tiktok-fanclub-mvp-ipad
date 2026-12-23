// Letras de consola de 16 bits: fuente de mapa de bits propia de 5×7, rótulos en un lienzo y letras hechas de cubos.
import { THREE, graphemes, isEmoji } from './kit.js';

const F = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'sihhhis', E: 'vggugg v', F: 'vggu ggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '.': '00000cc', ',': '0000c48', '!': '4444004', '¡': '4004444', '?': 'eh12404', '¿': '40 48ghe', '-': '000v000', _: '000000v', ':': '0cc0cc0', "'": 'c480000', '"': 'aaa0000', '@': 'eh1dlle', '#': 'aavavaa', '/': '01248g0', '+': '044v440', '=': '00v0v00', '(': '2488842', ')': '8422248', '*': '04lel40', '%': 'op248j3', '&': 'cik8lid', $: '4fke5u4', '♥': '0avve40', '★': '44veerh', '×': '0ha4ah0', '…': '000000l', '|': '4444444', '~': '008l200', '[': 'e88888e', ']': 'e22222e', '►': '8cefec8' };
for (const k in F) F[k] = Array.from(F[k].replace(/ /g, ''), (c) => parseInt(c, 32));
const MARK = { '\u0301': [2, 4], '\u0308': [0, 10], '\u0303': [13, 22], '\u0300': [8, 4], '\u0302': [4, 10], '\u030a': [4, 4] };
let probe;
/** Letra que no está en la fuente (otros alfabetos, símbolos, emojis): se dibuja en grande y se reduce a una rejilla de 9×9. */
const odd = (g) => {
  const S = 90, n = 9, k = S / n; probe ||= Object.assign(document.createElement('canvas'), { width: S, height: S }); const x = probe.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, S, S); x.font = `900 ${S * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(g, S / 2, S * 0.54);
  const d = x.getImageData(0, 0, S, S).data, out = [], color = isEmoji(g);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 0, r = 0, q = 0, b = 0; for (let v = 1; v < k; v += 2) for (let u = 1; u < k; u += 2) { const o = ((j * k + v) * S + i * k + u) * 4, w = d[o + 3]; a += w; r += d[o] * w; q += d[o + 1] * w; b += d[o + 2] * w; } if (a / 25 > 105) out.push({ x: i, y: j - 2, c: color ? [r / a / 255, q / a / 255, b / a / 255] : null }); }
  return { w: n, cells: out };
};
const cache = new Map(), glyph = (g) => {
  if (cache.has(g)) return cache.get(g);
  let r; const up = isEmoji(g) ? g : g.toLocaleUpperCase('es'), d = Array.from(up.normalize('NFD')), rows = F[d[0]] || F[up];
  if (rows && (d.length === 1 || MARK[d[1]])) { r = { w: 5, cells: [] }; const put = (v, y) => { for (let i = 0; i < 5; i++) if (v & (16 >> i)) r.cells.push({ x: i, y }); }; rows.forEach(put); MARK[d[1]]?.forEach((v, y) => put(v, y - 2)); if (/[.,!¡:'|I1]/.test(d[0]) && d.length === 1) { const lo = Math.min(...r.cells.map((c) => c.x)), hi = Math.max(...r.cells.map((c) => c.x)); r = { w: hi - lo + 1, cells: r.cells.map((c) => ({ ...c, x: c.x - lo })) }; } } else { const n = up.normalize('NFKC'); r = n !== up && Array.from(n).every((c) => F[c.normalize('NFD')[0]?.toUpperCase()]) ? join(n) : odd(up); }
  cache.set(g, r); return r;
};
const join = (s) => { let x = 0; const cells = []; for (const g of graphemes(s)) { const q = glyph(g); for (const c of q.cells) cells.push({ ...c, x: c.x + x }); x += q.w + 1; } return { w: Math.max(1, x - 1), cells }; };

/** Reparte uno o varios renglones centrados. Devuelve { w, h, cells: [{ x, y, c, i, r }] } en píxeles, con el origen arriba a la izquierda. */
export function pixelLayout(lines, gap = 4) {
  const rows = (Array.isArray(lines) ? lines : [lines]).map((s) => { let x = 0, n = 0; const cells = []; for (const g of graphemes(String(s))) { if (g === ' ') { x += 4; continue; } const q = glyph(g); for (const c of q.cells) cells.push({ ...c, x: c.x + x, i: n }); x += q.w + 1; n++; } return { w: Math.max(1, x - 1), cells, n }; });
  const w = Math.max(...rows.map((r) => r.w)), top = 2; let at = 0;
  const cells = rows.flatMap((r, j) => { const o = Math.floor((w - r.w) / 2), y0 = top + j * (7 + gap), base = at; at += r.n; return r.cells.map((c) => ({ ...c, x: c.x + o, r: c.y, y: c.y + y0, i: c.i + base })); });
  return { w, h: top + rows.length * 7 + (rows.length - 1) * gap, cells, n: at };
}

/** Escribe en un lienzo de baja resolución. s = tamaño del píxel. align: 0 izquierda, .5 centro, 1 derecha. */
export function pixelText(x, str, px, py, { s = 1, color = '#fff', color2 = null, outline = null, shadow = null, align = 0.5 } = {}) {
  const L = pixelLayout(str), ox = Math.round(px - L.w * s * align), oy = Math.round(py - 2 * s);
  if (outline) { x.fillStyle = outline; for (const c of L.cells) x.fillRect(ox + (c.x - 1) * s, oy + (c.y - 1) * s, 3 * s, 3 * s + (shadow ? s : 0)); }
  if (shadow && !outline) { x.fillStyle = shadow; for (const c of L.cells) x.fillRect(ox + (c.x + 1) * s, oy + (c.y + 1) * s, s, s); }
  for (const c of L.cells) { x.fillStyle = c.c ? `rgb(${c.c.map((v) => Math.round(v * 255)).join()})` : color2 && c.r > 3 ? color2 : color; x.fillRect(ox + c.x * s, oy + c.y * s, s, s); }
  return L.w * s;
}

/** Color plano con la luz pintada por caras (frente claro, techo más claro, costados oscuros): los cubos mantienen su color de paleta. */
export const cubeMat = (side = 0.58, top = 1.12) => new THREE.ShaderMaterial({ vertexShader: `varying vec3 vC;void main(){vC=vec3(1.);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
vec3 p=position;
#ifdef USE_INSTANCING
p=(instanceMatrix*vec4(p,1.)).xyz;
#endif
vC*=normal.z>.5?1.:normal.y>.5?${top.toFixed(2)}:${side.toFixed(2)};gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}' });

/** Letras de cubos con contorno oscuro. set(texto, ancho, alto) reparte los cubos; place(fn) los anima: fn(cubo, objeto) cambia posición y escala. */
export function voxelText({ max = 1400, depth = 1.6, colors = ['#fff6a8', '#ffd23a', '#ff9a1f', '#e8541a'], ink = '#1a0f2e', material = null } = {}) {
  const g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = colors.map((c) => new THREE.Color(c)), K = new THREE.Color(ink), W1 = new THREE.Color(0xffffff), tmp = new THREE.Color();
  const mesh = new THREE.InstancedMesh(box, material || cubeMat(), max); mesh.frustumCulled = false; mesh.count = 0; g.add(mesh);
  let cells = [], last = '', px = 1;
  const rebuild = (lines, maxW, maxH) => {
    const L = pixelLayout(lines), on = new Set(L.cells.map((c) => c.x + ',' + c.y)), edge = new Map(); px = Math.min(maxW / (L.w + 2), maxH / (L.h + 1));
    for (const c of L.cells) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = c.x + u + ',' + (c.y + v); if (!on.has(k) && !edge.has(k)) edge.set(k, { x: c.x + u, y: c.y + v, i: c.i, r: c.r, ink: true }); }
    cells = [...L.cells, ...edge.values()].slice(0, max).map((c) => ({ ...c, X: (c.x + 0.5 - L.w / 2) * px, Y: (L.h / 2 - c.y - 0.5 + 0.5) * px, n: L.n }));
    // Luz arriba a la izquierda, sombra abajo a la derecha y tramado entre un tono y el siguiente, como los títulos de 16 bits
    const has = (u, v) => on.has(u + ',' + v), shade = (c) => {
      const up = !has(c.x, c.y - 1), dn = !has(c.x, c.y + 1), lf = !has(c.x - 1, c.y), rt = !has(c.x + 1, c.y), f = ((c.r + 0.5) / 7) * C.length, base = Math.min(C.length - 1, Math.max(0, Math.floor(f + ((c.x + c.r) % 2 ? 0.3 : -0.3)))); tmp.copy(C[base]);
      if (up && lf && !rt && !dn) return tmp.lerp(W1, 0.85); if (up && !dn) return tmp.lerp(W1, 0.28); if (dn && !up) return tmp.multiplyScalar(0.6); return tmp;
    };
    cells.forEach((c, i) => mesh.setColorAt(i, c.ink ? K : c.c ? tmp.setRGB(...c.c, THREE.SRGBColorSpace) : shade(c)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.count = cells.length; g.userData.w = L.w * px; g.userData.h = L.h * px; g.userData.px = px; g.userData.n = L.n;
  };
  g.userData.set = (lines, maxW, maxH) => { const key = JSON.stringify(lines); if (key === last) return; last = key; rebuild(lines, maxW, maxH); g.userData.place(); };
  const o = { x: 0, y: 0, z: 0, s: 1, r: 0 };
  g.userData.place = (fn = null) => { cells.forEach((c, i) => { o.x = c.X; o.y = c.Y; o.z = 0; o.s = 1; o.r = 0; fn?.(c, o); P.set(o.x, o.y, o.z - (c.ink ? px * depth * 0.18 : 0)); Q.set(0, 0, Math.sin(o.r / 2), Math.cos(o.r / 2)); S.set(px * 1.002 * o.s, px * 1.002 * o.s, px * depth * (c.ink ? 0.7 : 1) * o.s); M4.compose(P, Q, S); mesh.setMatrixAt(i, M4); }); mesh.instanceMatrix.needsUpdate = true; };
  return g;
}
