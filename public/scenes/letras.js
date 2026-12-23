// Letras con piel propia: cada letra se pinta a su medida (costuras, incrustaciones, llamas, un paisaje que sigue de una a otra…).
// Todas las letras de la escena comparten un solo lienzo, así que da igual lo largo que sea el nombre.
import { THREE, clamp01, seeded, graphemes } from './kit.js';
import { trace } from './fx2d.js';

const INF = 1e9;
// Distancia al borde (transformada euclídea de Felzenszwalb) sobre una máscara pequeña
function edt(f, w, h) {
  const n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  const line = (at, step, len) => {
    for (let i = 0; i < len; i++) g[i] = f[at + i * step];
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    for (let q = 0, j = 0; q < len; q++) { while (z[j + 1] < q) j++; f[at + q * step] = (q - v[j]) ** 2 + g[v[j]]; }
  };
  for (let i = 0; i < w; i++) line(i, w, h);
  for (let j = 0; j < h; j++) line(j * w, 1, w);
  return f;
}

/**
 * Lienzo común de las letras de una escena.
 *   const sk = letterSkin(person.name), mat = toonMat({ map: sk.map, vertexColors: true });
 *   letters3D(nombre, { …, material: mat, paint: sk.paint((c, L) => { … }) });
 * En `draw` las medidas van en «emes» (1 = tamaño de la letra), con el origen en el centro de la letra y la y hacia abajo.
 * Hay que pintar todo el recuadro (L.fill): la propia letra hace de molde, y los cantos toman el color de su borde.
 */
export function letterSkin(name = '', { size = 2048, base = '#ffffff' } = {}) {
  const n = graphemes(String(name)).length, PX = n <= 14 ? 330 : n <= 24 ? 270 : 215;
  const cv = document.createElement('canvas'), tmp = document.createElement('canvas'), cut = document.createElement('canvas'), pc = document.createElement('canvas'); cv.width = cv.height = size;
  const x = cv.getContext('2d'), y2 = tmp.getContext('2d'), y3 = cut.getContext('2d'), pq = pc.getContext('2d', { willReadFrequently: true });
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  let cx = 0, cy = 0, rowH = 0, S = PX;

  const paint = (draw) => (geo, ch, { font, size: em, fat = 0, real = 1, i = 0, n: count = 1, x: X = 0, y: Y = 0, w: NW = 1, h: NH = 1 }) => {
    geo.computeBoundingBox();
    const b = geo.boundingBox, pad = 0.05, gl = font.data.glyphs[ch], x0 = b.min.x / em - pad, x1 = b.max.x / em + pad, y0 = -b.max.y / em - pad, y1 = -b.min.y / em + pad;
    let w = Math.ceil((x1 - x0) * S), h = Math.ceil((y1 - y0) * S);
    if (cx + w > size) { cx = 0; cy += rowH + 2; rowH = 0; }
    if (cy + h > size) { S *= 0.7; w = Math.ceil((x1 - x0) * S); h = Math.ceil((y1 - y0) * S); if (cy + h > size) { cx = cy = 0; } } // no debería pasar: antes de quedarse sin sitio, más pequeñas
    const ox = cx, oy = cy, s = S; cx += w + 2; rowH = Math.max(rowH, h);
    const path = (c) => { c.beginPath(); trace(c, gl, 1 / font.data.resolution, -gl.ha / font.data.resolution / 2, 0.36); };
    const view = (c, px, py) => { c.setTransform(s, 0, 0, s, px - x0 * s, py - y0 * s); c.lineJoin = 'round'; c.lineCap = 'round'; };

    // Mapa de distancias al borde, a baja resolución (solo si alguien lo pide)
    let dist = null; const DP = 72, dw = Math.ceil((x1 - x0) * DP), dh = Math.ceil((y1 - y0) * DP);
    const field = () => {
      if (dist) return dist;
      pc.width = dw; pc.height = dh; pq.setTransform(DP, 0, 0, DP, -x0 * DP, -y0 * DP); path(pq); pq.fillStyle = pq.strokeStyle = '#000'; pq.fill(); if (fat) { pq.lineWidth = fat * 2; pq.lineJoin = 'round'; pq.stroke(); }
      const a = pq.getImageData(0, 0, dw, dh).data; dist = new Float32Array(dw * dh); for (let k = 0; k < dist.length; k++) dist[k] = a[k * 4 + 3] > 127 ? INF : 0;
      edt(dist, dw, dh); for (let k = 0; k < dist.length; k++) dist[k] = Math.sqrt(dist[k]) / DP;
      return dist;
    };
    const rnd = seeded(i * 71 + ch.codePointAt(0) + 3);
    const L = {
      /** 1 en letras grandes; baja cuando el nombre es largo y la letra pequeña, para aligerar los adornos. */
      fine: clamp01(real / 0.95),
      ch, i, n: count, X: X / em, Y: -Y / em, NW: NW / em, NH: NH / em, x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, top: -0.36, bot: 0.36, rnd,
      fill: (style) => { x.fillStyle = style; x.fillRect(x0, y0, x1 - x0, y1 - y0); },
      path: () => path(x),
      /** Distancia al borde más cercano desde un punto (0 fuera de la letra). */
      d: (px, py) => { const f = field(), u = Math.round((px - x0) * DP), v = Math.round((py - y0) * DP); return u < 0 || v < 0 || u >= dw || v >= dh ? 0 : f[v * dw + u]; },
      /** Franja que recorre la letra por dentro: de `off` a `off + wd` del borde. */
      line: (off, wd, style, alpha = 1) => {
        // Lo que queda a más de `a` del borde (negativo: por fuera del trazo original, en letras engordadas)
        const inner = (a) => { cut.width = w; cut.height = h; view(y3, 0, 0); path(y3); y3.fillStyle = y3.strokeStyle = '#000'; y3.fill(); if (a) { if (a > 0) y3.globalCompositeOperation = 'destination-out'; y3.lineWidth = Math.abs(a) * 2; y3.stroke(); } return cut; };
        const mask = (op, a) => { y2.save(); y2.setTransform(1, 0, 0, 1, 0, 0); y2.globalCompositeOperation = op; y2.drawImage(inner(a), 0, 0); y2.restore(); };
        tmp.width = w; tmp.height = h; view(y2, 0, 0); y2.fillStyle = style; y2.fillRect(x0, y0, x1 - x0, y1 - y0); if (off > 0) mask('destination-in', off - fat); mask('destination-out', off + wd - fat);
        x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = alpha; x.drawImage(tmp, ox, oy); x.restore();
      },
      /** Puntos cada `step` siguiendo el borde por dentro, a `off` de él: fn(x, y, ángulo, k). */
      along: (off, step, fn) => {
        const k = 1 / font.data.resolution; let m = 0;
        for (const sh of font.generateShapes(ch, 1)) for (const c of [sh, ...sh.holes]) {
          const len = c.getLength(), q = Math.max(3, Math.round(len / step)), pts = c.getSpacedPoints(q);
          for (let j = 0; j < q; j++) {
            const a = pts[(j + q - 1) % q], b1 = pts[(j + 1) % q], p = pts[j], tx = b1.x - a.x, ty = b1.y - a.y, l = Math.hypot(tx, ty) || 1;
            let best = null; for (const sd of [1, -1]) { const o = (off - fat) * sd, px = p.x - (ty / l) * o - (gl.ha * k) / 2, py = 0.36 - (p.y + (tx / l) * o), e = L.d(px, py); if (e > off * 0.82 && (!best || Math.abs(e - off) < best.e)) best = { px, py, e: Math.abs(e - off) }; }
            if (best) fn(best.px, best.py, Math.atan2(-ty, tx), m++);
          }
        }
      },
      /** Costura: puntadas a `off` del borde. */
      stitch: (off, len, gap, wd, style) => { x.strokeStyle = style; x.lineWidth = wd; L.along(off, len + gap, (px, py, a) => { x.beginPath(); x.moveTo(px - Math.cos(a) * len / 2, py - Math.sin(a) * len / 2); x.lineTo(px + Math.cos(a) * len / 2, py + Math.sin(a) * len / 2); x.stroke(); }); },
      /** Los mejores huecos de la letra para un adorno, de más a menos ancho: [{ x, y, r }]. */
      spots: (max, sep = 0.2, min = 0.05) => {
        const f = field(), all = []; for (let v = 1; v < dh - 1; v++) for (let u = 1; u < dw - 1; u++) { const q = f[v * dw + u]; if (q > min && q >= f[v * dw + u - 1] && q >= f[v * dw + u + 1] - 1e-4 && q >= f[(v - 1) * dw + u] && q >= f[(v + 1) * dw + u] - 1e-4) all.push({ x: x0 + u / DP, y: y0 + v / DP, r: q, k: q + rnd() * 0.03 }); }
        all.sort((a, c) => c.k - a.k); const out = []; for (const p of all) { if (out.length >= max) break; if (out.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > sep)) out.push(p); } return out;
      }
    };
    x.save(); x.beginPath(); x.rect(ox, oy, w, h); x.clip(); view(x, ox, oy); draw(x, L); x.restore();
    const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let k = 0; k < p.count; k++) { uv[k * 2] = (ox + (p.getX(k) / em - x0) * s) / size; uv[k * 2 + 1] = 1 - (oy + (-p.getY(k) / em - y0) * s) / size; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); map.needsUpdate = true;
  };
  return { map, paint, dispose: () => map.dispose() };
}

// ---------------------------------------------------------------- pinceles (medidas en emes, dibujan en el punto dado)
export const heart = (c, px, py, r, fill, a = 0) => { c.save(); c.translate(px, py); c.rotate(a); c.beginPath(); c.moveTo(0, r * 0.95); c.bezierCurveTo(-r * 1.7, -r * 0.2, -r * 0.8, -r * 1.35, 0, -r * 0.42); c.bezierCurveTo(r * 0.8, -r * 1.35, r * 1.7, -r * 0.2, 0, r * 0.95); c.fillStyle = fill; c.fill(); c.restore(); };
export const star = (c, px, py, r, fill, { n = 5, k = 0.45, a = 0 } = {}) => { c.save(); c.translate(px, py); c.rotate(a - Math.PI / 2); c.beginPath(); for (let i = 0; i < n * 2; i++) { const q = (i / (n * 2)) * Math.PI * 2, l = i % 2 ? r * k : r; c.lineTo(Math.cos(q) * l, Math.sin(q) * l); } c.closePath(); c.fillStyle = fill; c.fill(); c.restore(); };
export const dot = (c, px, py, r, fill) => { c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = fill; c.fill(); };
export const flower = (c, px, py, r, petal, core, { n = 6, a = 0 } = {}) => { for (let i = 0; i < n; i++) { const q = a + (i / n) * Math.PI * 2; c.save(); c.translate(px, py); c.rotate(q); c.beginPath(); c.ellipse(r * 0.6, 0, r * 0.44, r * 0.27, 0, 0, 7); c.fillStyle = petal; c.fill(); c.restore(); } dot(c, px, py, r * 0.27, core); };
/** Degradado vertical entre dos alturas de la letra. */
export const vert = (c, y0, y1, ...stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => { const [col, at] = Array.isArray(s) ? s : [s, i / (stops.length - 1)]; g.addColorStop(clamp01(at), col); }); return g; };

/**
 * Zarza en 3D que se enreda entre las letras: una rama asoma por delante solo al pie de las letras y la otra corre por detrás, para que el nombre se siga leyendo. Crece con userData.grow(k, t).
 */
export function bramble({ w = 5, h = 1, n = 8, r = 0.035, color = 0x3a2a26, rim = 0x9fc4dc, seed = 5, depth = 0.34 } = {}) {
  h = Math.min(h, 1.05);
  const g = new THREE.Group(), rnd = seeded(seed), parts = [];
  const mat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uR: { value: new THREE.Color(rim) } },
    vertexShader: 'varying vec3 vN,vV;void main(){vec4 p=vec4(position,1.);vec3 n=normal;\n#ifdef USE_INSTANCING\np=instanceMatrix*p;n=mat3(instanceMatrix)*n;\n#endif\nvec4 m=modelViewMatrix*p;vN=normalize(normalMatrix*n);vV=-normalize(m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform vec3 uC,uR;varying vec3 vN,vV;void main(){vec3 n=normalize(vN);float d=max(0.,dot(n,normalize(vec3(-.4,.8,.5)))),f=pow(1.-max(0.,dot(n,vV)),2.2);gl_FragColor=vec4(uC*(.35+1.1*d)+uR*(f*.55+pow(d,14.)*.5),1.);}' });
  for (const s of [1, -1]) {
    const pts = []; for (let i = 0; i <= n; i++) { const q = i / n; pts.push(new THREE.Vector3((q - 0.5) * w * s + (rnd() - 0.5) * 0.1, s > 0 ? (i % 2 ? 0.12 : -0.62 - rnd() * 0.12) * h : (i % 2 ? 0.66 + rnd() * 0.12 : -0.3) * h, s > 0 ? (i % 2 ? -1 : 1) * depth : -depth * (0.8 + rnd() * 0.4))); }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.6), SEG = n * 14, tube = new THREE.TubeGeometry(curve, SEG, r, 7), p = tube.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) { curve.getPointAt(i / SEG, c); const f = Math.min(1, (1 - i / SEG) * 5 + 0.12) * (0.85 + 0.3 * Math.sin(i * 1.7) ** 2); for (let j = 0; j <= 7; j++) { const o = i * 8 + j; v.fromBufferAttribute(p, o).sub(c).multiplyScalar(f).add(c); p.setXYZ(o, v.x, v.y, v.z); } }
    const NT = n * 4, th = new THREE.InstancedMesh(new THREE.ConeGeometry(r * 0.62, r * 4.6, 5).translate(0, r * 2.6, 0), mat, NT), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), N = new THREE.Vector3();
    for (let i = 0; i < NT; i++) { const q = (i + 0.5) / NT; curve.getPointAt(q, c); curve.getTangentAt(q, T); N.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.3).cross(T).normalize().addScaledVector(T, 0.45).normalize(); Q.setFromUnitVectors(U, N); const z = 0.65 + rnd() * 0.6; M.compose(c, Q, v.set(z, z, z)); th.setMatrixAt(i, M); }
    th.frustumCulled = false; const m = new THREE.Mesh(tube, mat); m.frustumCulled = false; g.add(m, th); parts.push({ tube, th, SEG, NT });
  }
  g.userData.grow = (k, t = 0) => { g.visible = k > 0.001; for (const p of parts) { p.tube.setDrawRange(0, Math.floor(p.SEG * k) * 7 * 6); p.th.count = Math.floor(p.NT * k); } g.rotation.z = Math.sin(t * 0.7) * 0.008; };
  g.userData.grow(0);
  return g;
}
