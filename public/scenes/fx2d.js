// Efectos 2D para mezclar con el 3D: capas a pantalla completa, letreros de cómic, líneas de velocidad, tinta, tramas y dibujo animado sobre modelos.
import { THREE, E, seg, hit, clamp01, lerp, seeded, springy, chain, graphemes, splitName, canvasTexture, GLSL_NOISE } from './kit.js';

const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);

// ---------------------------------------------------------------- capas pegadas a la pantalla
/**
 * Capa que cubre siempre la pantalla (no le afecta la cámara). `frag` escribe en `vec4 o` (color y transparencia);
 * dispone de p (centrado, alto de -1 a 1, corregido por la forma de la pantalla), vUv, uTime, uAsp y las funciones de ruido.
 * order < 0: fondo opaco. z: profundidad en el mundo (los objetos 3D que estén delante la tapan); sin z se pinta encima de todo.
 */
export function screenLayer(ctx, frag, uniforms = {}, { order = 60, add = false, uni = '', z = null } = {}) {
  const u = { uTime: { value: 0 }, uNz: { value: 0 }, uAsp: { value: ctx.view.aspect }, uAlpha: { value: 1 }, ...Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: Array.isArray(v) ? new THREE.Vector3(...v) : typeof v === 'string' ? new THREE.Color(v) : v }])) };
  const type = (v) => (v?.isTexture ? 'sampler2D' : v?.isVector3 || v?.isColor ? 'vec3' : v?.isVector2 ? 'vec2' : 'float');
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: order >= 0, depthWrite: false, depthTest: z !== null, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'uniform float uNz;varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy*2.,uNz,1.);}',
    fragmentShader: `${GLSL_NOISE}\n${Object.entries(u).map(([k, x]) => `uniform ${type(x.value)} ${k};`).join('')}varying vec2 vUv;\n${uni}\nvoid main(){vec2 p=(vUv*2.-1.)*vec2(uAsp,1.);vec4 o=vec4(0.);${frag}\no.a*=uAlpha;if(o.a<.003)discard;gl_FragColor=o;}`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.u = u; mesh.userData.z = z;
  if (z !== null) mesh.onBeforeRender = (_r, _s, cam) => { const e = cam.matrixWorldInverse.elements, d = Math.max(cam.near * 1.01, -(e[10] * mesh.userData.z + e[14])), n = cam.near, f = cam.far; u.uNz.value = Math.min(0.99999, (f + n) / (f - n) - (2 * f * n) / ((f - n) * d)); m.uniformsNeedUpdate = true; };
  ctx.root.add(mesh);
  return mesh;
}

/** Grupo pegado al encuadre: lo que se ponga dentro usa las medidas de la toma normal aunque la cámara vuele. Llamar en cada cuadro con el rig ya puesto. */
export function pinned(ctx) {
  const g = new THREE.Group(), f = new THREE.Vector3(), half = Math.tan(Math.PI / 12); ctx.root.add(g);
  g.userData.follow = (rig, k = 0.5) => {
    const e = rig.eye || [rig.x, rig.y, ctx.D + rig.z], a = rig.eye ? rig.at : [rig.lx + rig.x * 0.12, rig.ly + rig.y * 0.12, 0];
    f.set(a[0] - e[0], a[1] - e[1], a[2] - e[2]).normalize(); g.position.set(...e).addScaledVector(f, ctx.D * k); g.up.set(0, 1, 0); g.lookAt(...e); g.scale.setScalar((k * Math.tan(((rig.fov || 30) * Math.PI) / 360)) / half);
  };
  return g;
}

/** Líneas de acción de manga: convergen en un punto y cambian de dibujo a saltos, como en papel. */
export function speedLines(ctx, { color = '#000000', back = null, count = 90, inner = 0.42, fps = 14, order = 62, add = false, soft = 0.012 } = {}) {
  return screenLayer(ctx, `
    vec2 q=p-uC;float r=length(q),a=atan(q.y,q.x)/6.2832+.5,f=floor(uTime*${fps.toFixed(1)});
    float n=${count.toFixed(1)},k=a*n,id=floor(k),h=h21(vec2(id,f)),h2=h21(vec2(id+7.3,f)),w=.10+.38*h2;
    float st=uIn*(.72+.6*h),d=abs(fract(k)-.5),t=smoothstep(st,st+.9,r);
    float l=smoothstep(w*t+${soft.toFixed(3)}/max(r,.2)*n*.16,w*t-.01,d)*step(st,r)*step(.18,h);
    o=vec4(uCol,l);${back ? 'o=vec4(mix(uBack,uCol,l),1.);' : ''}`, { uC: V2(), uIn: inner, uCol: color, ...(back ? { uBack: back } : {}) }, { order, add });
}

/** Líneas rectas que cruzan la pantalla (velocidad en una dirección). */
export function flowLines(ctx, { a = '#0b1030', b = '#2a4bff', c = '#ffffff', angle = 0.2, speed = 6, rows = 38, order = 5, cover = true } = {}) {
  return screenLayer(ctx, `
    float cs=cos(uAng),sn=sin(uAng);vec2 q=mat2(cs,-sn,sn,cs)*p;float y=q.y*${rows.toFixed(1)}*.5,id=floor(y),h=h21(vec2(id,3.)),h2=h21(vec2(id,9.));
    float x=q.x*.35+uTime*uSpd*(.25+.75*h)+h2*20.;float s=vn(vec2(x,id*7.7)),l=smoothstep(.45,.8,s)*smoothstep(.5,.2+.3*(1.-h2),abs(fract(y)-.5));
    vec3 col=mix(uA,uB,.5+.5*sin(id*.7+h*3.)*.6);col=mix(col,uW,l*step(.55,h));o=vec4(col,${cover ? '1.' : 'l'});`, { uAng: angle, uSpd: speed, uA: a, uB: b, uW: c }, { order });
}

/** Mancha o rasgado que tapa y destapa la pantalla (transición). uK de 0 a 1 cubre; uK2 de 0 a 1 vuelve a destapar. */
export function inkWipe(ctx, { color = '#050507', order = 80, angle = 0.5, edge = 0.16, paper = null } = {}) {
  return screenLayer(ctx, `
    float cs=cos(uAng),sn=sin(uAng);vec2 q=mat2(cs,-sn,sn,cs)*p;float x=q.x/(1.+uAsp)*.5+.5;
    float n=fbm(vec2(q.y*3.,floor(uTime*12.)*.13+q.x*1.4))+.25*vn(vec2(q.y*22.,q.x*3.));float e=(n-.6)*uEdge;
    float a=smoothstep(-.006,.006,uK*1.3-.15-x+e)*(1.-smoothstep(-.006,.006,uK2*1.3-.15-x+e));o=vec4(uCol,a);
    ${paper ? 'float d=abs(uK*1.3-.15-x+e);o.rgb=mix(uPap,o.rgb,smoothstep(.0,.035,d));' : ''}`, { uAng: angle, uEdge: edge, uK: 0, uK2: 0, uCol: color, ...(paper ? { uPap: paper } : {}) }, { order });
}

// ---------------------------------------------------------------- letras dibujadas
const GEN = 'Montserrat, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
/** Mide y reparte un renglón: usa los trazos de la fuente 3D (siempre disponible) y, si falta un signo, la letra del sistema. */
function layout(font, str, upper) {
  const G = font.data.glyphs, res = font.data.resolution, s = upper ? str.toLocaleUpperCase('es') : str, x = canvasTexture.probe || (canvasTexture.probe = document.createElement('canvas').getContext('2d'));
  let w = 0; const cells = graphemes(s).map((g) => {
    let adv; const ok = Boolean(G[g]);
    if (g === ' ') adv = 0.32; else if (ok) adv = G[g].ha / res; else { x.font = `900 100px ${GEN}`; adv = Math.max(0.3, x.measureText(g).width / 100); }
    const c = { g, ok, x: w, adv }; w += adv; return c;
  });
  return { cells, w };
}
export function trace(x, o, k, ox, oy) {
  const a = o._cachedOutline || (o._cachedOutline = o.o.split(' '));
  for (let i = 0; i < a.length;) {
    const op = a[i++], X = () => ox + a[i++] * k, Y = () => oy - a[i++] * k;
    if (op === 'm') { const u = X(), v = Y(); x.moveTo(u, v); } else if (op === 'l') { const u = X(), v = Y(); x.lineTo(u, v); } else if (op === 'q') { const u = X(), v = Y(), a1 = X(), b1 = Y(); x.quadraticCurveTo(a1, b1, u, v); } else if (op === 'b') { const u = X(), v = Y(), a1 = X(), b1 = Y(), a2 = X(), b2 = Y(); x.bezierCurveTo(a1, b1, a2, b2, u, v); }
  }
}
/**
 * Dibuja un texto en un lienzo dentro del rectángulo {x,y,w,h} (centrado) sin salirse nunca. Capas: [{ stroke, lw, fill, dx, dy, blur }] de atrás hacia delante
 * (lw relativo al alto de la letra). fill puede ser un color o una función (contexto, alto) que devuelve un degradado. Devuelve el alto de letra usado.
 */
export function drawText(x, fonts, font, text, box, { layers = [{ fill: '#fff' }], upper = true, track = 0.02, skew = 0, align = 'center', jitter = 0, seed = 3, arc = 0, pad = 0.12, lineGap = 1.12 } = {}) {
  const f = fonts[font] || fonts.Montserrat, lines = (Array.isArray(text) ? text : [text]).map((s) => layout(f, String(s), upper)), rnd = seeded(seed);
  const tall = lines.some((l) => l.cells.some((c) => /[ÁÉÍÓÚÀÈÌÒÙÂÊÎÔÛÄËÏÖÜÑ]/.test(c.g))) ? 0.14 : 0;
  const wide = Math.max(...lines.map((l) => l.w + track * l.cells.length)), hh = 0.72 + tall + (lines.length - 1) * lineGap;
  const S = Math.min(box.w / (wide + pad * 2 + Math.abs(skew) * 0.7), box.h / (hh + pad * 2));
  x.save(); x.translate(box.x + box.w / 2, box.y + box.h / 2); if (skew) x.transform(1, 0, -skew, 1, 0, 0);
  x.lineJoin = 'round'; x.lineCap = 'round';
  const at = lines.map((l, li) => {
    const lw = (l.w + track * l.cells.length) * S, ox = align === 'left' ? -box.w / 2 + pad * S : align === 'right' ? box.w / 2 - lw - pad * S : -lw / 2, base = (-hh / 2 + tall + 0.72 + li * lineGap) * S;
    return l.cells.map((c, i) => { const u = l.cells.length > 1 ? i / (l.cells.length - 1) * 2 - 1 : 0; return { c, px: ox + (c.x + track * i) * S, py: base + arc * S * u * u + (rnd() - 0.5) * jitter * S, r: arc ? arc * u * 0.6 : (rnd() - 0.5) * jitter * 0.8 }; });
  }).flat();
  for (const L of layers) {
    x.save(); x.translate((L.dx || 0) * S, (L.dy || 0) * S); if (L.blur) { x.shadowColor = L.shadow || L.fill || L.stroke; x.shadowBlur = L.blur * S; }
    if (L.alpha !== undefined) x.globalAlpha = L.alpha;
    const fill = typeof L.fill === 'function' ? L.fill(x, S) : L.fill;
    for (const { c, px, py, r } of at) {
      if (c.g === ' ') continue;
      x.save(); x.translate(px + c.adv * S / 2, py - 0.36 * S); x.rotate(r); x.translate(-c.adv * S / 2, 0.36 * S);
      if (c.ok) { x.beginPath(); trace(x, f.data.glyphs[c.g], S / f.data.resolution, 0, 0); if (L.stroke) { x.strokeStyle = L.stroke; x.lineWidth = L.lw * S; x.stroke(); } if (fill) { x.fillStyle = fill; x.fill(); } }
      else { x.font = `900 ${S * 0.92}px ${GEN}`; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; if (L.stroke) { x.strokeStyle = L.stroke; x.lineWidth = L.lw * S; x.strokeText(c.g, 0, 0); } if (fill) { x.fillStyle = fill; x.fillText(c.g, 0, 0); } }
      x.restore();
    }
    x.restore();
  }
  x.restore();
  return S;
}
export const vgrad = (...stops) => (x, S) => { const g = x.createLinearGradient(0, -S * 0.45, 0, S * 0.45); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };

/** Plano con un dibujo de lienzo. w en unidades de la escena; el alto sale de la proporción px. */
export function drawing(px, py, w, draw, { order = 30, depthTest = true, add = false, data = false } = {}) {
  const tex = canvasTexture(px, py, draw, { data });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, (w * py) / px), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }));
  m.renderOrder = order; m.userData.w = w; m.userData.h = (w * py) / px;
  return m;
}

/** Pegatina: imagen recortada con transparencia. h o w en unidades de la escena. */
export function sprite(tex, { w = 0, h = 0, order = 10, lit = false, color = 0xffffff, double = true, alphaTest = 0.01, depthTest = true, depthWrite = false, seg: sg = 1 } = {}) {
  const r = tex.image.width / tex.image.height; if (!w) w = h * r; if (!h) h = w / r;
  const o = { map: tex, transparent: !depthWrite, depthWrite, depthTest, alphaTest: depthWrite ? 0.5 : alphaTest, color, side: double ? THREE.DoubleSide : THREE.FrontSide };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, sg, sg), lit ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.9 }) : new THREE.MeshBasicMaterial(o));
  m.renderOrder = order; m.userData.w = w; m.userData.h = h;
  return m;
}

/** Onomatopeya de cómic (¡DON!, ¡TOC!): entra de golpe, tiembla y se va. userData.at(t, desde, hasta). */
export function sfx(ctx, text, { font = 'Knewave', w = 4, fill = ['#fff36b', '#ff7a00'], stroke = '#16060a', rim = '#ffffff', skew = 0.18, order = 70, arc = 0, jitter = 0.05, burst: star = null, ratio = 0.5, rot = 0.1 } = {}) {
  const PX = 1024, PY = Math.round(PX * ratio);
  const mesh = drawing(PX, PY, w, (x) => {
    if (star) {
      const n = 22, r = seeded(12); x.save(); x.translate(PX / 2, PY / 2);
      for (const [k, c] of [[1, stroke], [0.94, star]]) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, q = (i % 2 ? 0.66 : 0.9 + r() * 0.1) * k; x.lineTo(Math.cos(a) * q * PX * 0.5, Math.sin(a) * q * PY * 0.5); } x.closePath(); x.fillStyle = c; x.fill(); }
      x.restore();
    }
    const m = star ? 0.17 : 0.02;
    drawText(x, ctx.fonts, font, text, { x: PX * m, y: PY * m, w: PX * (1 - m * 2), h: PY * (1 - m * 2) }, { skew, jitter, arc, pad: 0.2, layers: [{ stroke: rim, lw: 0.34, fill: rim }, { stroke, lw: 0.2, fill: stroke }, { stroke, lw: 0.12, fill: stroke, dx: 0.035, dy: 0.045 }, { fill: vgrad(...fill) }] });
  }, { order, depthTest: false });
  mesh.visible = false;
  mesh.userData.at = (t, a, b, k = 1) => {
    mesh.visible = t > a && t < b;
    if (!mesh.visible) return;
    const q = springy((u) => (u > a ? 1 : 0), t, 5, 0.42), out = seg(t, b - 0.16, b);
    mesh.scale.setScalar(Math.max(0.001, q * (1 + hit(t, a, 9) * 0.5) * (1 - out * 0.4)) * k);
    mesh.rotation.z = rot + Math.sin(Math.floor(t * 16) * 2.4) * 0.025;
    mesh.material.opacity = 1 - out;
  };
  return mesh;
}

// ---------------------------------------------------------------- dibujo animado sobre modelos 3D
/** Normales promediadas por posición: sin ellas el contorno se abre en las costuras del modelo. */
export function smoothNormals(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), out = new Float32Array(p.count * 3);
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  const ks = new Array(p.count);
  for (let i = 0; i < p.count; i++) { const k = ks[i] = key(i); let e = map.get(k); if (!e) map.set(k, e = [0, 0, 0]); e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); }
  for (let i = 0; i < p.count; i++) { const e = map.get(ks[i]), l = Math.hypot(...e) || 1; out.set([e[0] / l, e[1] / l, e[2] / l], i * 3); }
  geo.setAttribute('aN', new THREE.BufferAttribute(out, 3));
  return geo;
}

/**
 * Pintura plana de anime: dos o tres tonos, sombra teñida, brillo recortado y borde de luz. `vertex` puede mover `transformed` (y usa uT).
 */
export function toonMat({ map = null, color = 0xffffff, light = [-0.5, 0.75, 0.65], shade = [0.52, 0.46, 0.72], steps = [0.02, 0.05], rim = 0.5, rimC = 0xffffff, spec = 0.25, gain = 1, vertex = '', uniforms = {}, side = THREE.FrontSide, frag = '', alphaTest = 0, vertexColors = false } = {}) {
  const u = { uT: { value: 0 }, uMap: { value: map }, uCol: { value: new THREE.Color(color) }, uL: { value: new THREE.Vector3(...light).normalize() }, uShade: { value: new THREE.Vector3(...shade) }, uRimG: { value: rim }, uRimC: { value: new THREE.Color(rimC) }, uSpec: { value: spec }, uGain: { value: gain }, uFlash: { value: 0 }, uAlpha: { value: 1 }, ...uniforms };
  const decl = Object.entries(uniforms).map(([k, x]) => `uniform ${x.value?.isTexture ? 'sampler2D' : x.value?.isVector3 || x.value?.isColor ? 'vec3' : x.value?.isVector2 ? 'vec2' : 'float'} ${k};`).join('');
  const m = new THREE.ShaderMaterial({
    uniforms: u, side, vertexColors, defines: { ...(map ? { MAP: 1 } : {}) },
    vertexShader: `${GLSL_NOISE} uniform float uT;${decl}varying vec2 vUv;varying vec3 vN,vV,vO;varying vec3 vCol;
      void main(){vUv=uv;vO=position;vCol=vec3(1.);
        #ifdef USE_COLOR
        vCol=color.rgb;
        #endif
        vec3 transformed=position,nrm=normal;${vertex}
        #ifdef USE_INSTANCING
        transformed=(instanceMatrix*vec4(transformed,1.)).xyz;nrm=mat3(instanceMatrix)*nrm;
        #ifdef USE_INSTANCING_COLOR
        vCol*=instanceColor;
        #endif
        #endif
        vec4 w=modelMatrix*vec4(transformed,1.);vN=normalize(mat3(modelMatrix)*nrm);vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `${GLSL_NOISE} uniform float uT,uRimG,uSpec,uGain,uFlash,uAlpha;uniform sampler2D uMap;uniform vec3 uCol,uL,uShade,uRimC;${decl}varying vec2 vUv;varying vec3 vN,vV,vO,vCol;
      void main(){vec4 tx=vec4(1.);
        #ifdef MAP
        tx=texture2D(uMap,vUv);
        #endif
        ${alphaTest ? `if(tx.a<${alphaTest.toFixed(2)})discard;` : ''}
        vec3 c=tx.rgb*uCol*vCol,n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(vV);float d=dot(n,uL),emi=0.;
        ${frag}
        float k=smoothstep(${steps[0].toFixed(3)},${steps[1].toFixed(3)},d),k2=smoothstep(.62,.65,d);
        vec3 o=c*mix(uShade,vec3(1.),k)*(1.+.14*k2);
        o+=uSpec*smoothstep(.93,.95,dot(n,normalize(uL+v)));
        float r=1.-max(0.,dot(n,v));o+=uRimC*uRimG*smoothstep(.66,.7,r)*(.35+.65*k)*(.3+c);
        o=mix(o,c*1.25,emi);o=mix(o*uGain,vec3(1.),uFlash);gl_FragColor=vec4(o,uAlpha);}`
  });
  return m;
}

/** Contorno de tinta: una segunda piel un poco más gruesa vista por dentro. Grosor en unidades del modelo. */
export function inkOutline(mesh, { width = 0.012, color = 0x140a12, vertex = '', uniforms = {} } = {}) {
  if (!mesh.geometry.attributes.aN) smoothNormals(mesh.geometry);
  const decl = Object.entries(uniforms).map(([k, x]) => `uniform ${x.value?.isVector3 ? 'vec3' : x.value?.isVector2 ? 'vec2' : 'float'} ${k};`).join('');
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uW: { value: width }, uCol: { value: new THREE.Color(color) }, ...uniforms }, side: THREE.BackSide,
    vertexShader: `${GLSL_NOISE} attribute vec3 aN;uniform float uT,uW;${decl}void main(){vec3 transformed=position,nrm=normal;${vertex} transformed+=aN*uW;
      #ifdef USE_INSTANCING
      transformed=(instanceMatrix*vec4(transformed,1.)).xyz;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);}`, fragmentShader: 'uniform vec3 uCol;void main(){gl_FragColor=vec4(uCol,1.);}' });
  let o;
  if (mesh.isInstancedMesh) { o = new THREE.InstancedMesh(mesh.geometry, m, mesh.count); o.instanceMatrix = mesh.instanceMatrix; } else o = new THREE.Mesh(mesh.geometry, m);
  o.frustumCulled = false; o.renderOrder = (mesh.renderOrder || 0) - 1;
  mesh.add(o);
  return o;
}

/**
 * Contornos de rótulo para letras y cifras 3D: [[grosor, color], …] de dentro afuera, en unidades de la escena. Cada uno va un poco más atrás, como capas de cartón.
 * Devuelve una función que hay que llamar en cada cuadro: las cifras que cuentan cambian de forma y su contorno las sigue.
 */
/**
 * Marca los vértices que rodean el hueco de una letra (A, R, O…) con lo que mide ese hueco, para que inkText pueda tratarlo aparte:
 * en `hulls`, el tercer valor 0 no entra en el hueco y 1 lo cierra del todo (los huecos anchos solo se perfilan).
 */
export function markHoles(group, wide = 0.12) {
  const font = group.userData.font, done = new Set();
  for (const l of group.userData.letters) {
    const m = l.holder.children[0], geo = m?.geometry; if (!l.g || !geo || done.has(geo)) continue; done.add(geo);
    const p = geo.attributes.position, a = new Float32Array(p.count), size = group.userData.em / (m.scale.x || 1), dx = (font.data.glyphs[l.g].ha / font.data.resolution) * size / 2, dy = size * 0.36;
    const near = (pts, x, y) => { let d = 1e9; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const A = pts[j], B = pts[i], ux = B.x - A.x, uy = B.y - A.y, t = clamp01(((x - A.x) * ux + (y - A.y) * uy) / (ux * ux + uy * uy || 1)); d = Math.min(d, Math.hypot(x - A.x - ux * t, y - A.y - uy * t)); } return d; };
    const out = [], ins = []; for (const s of font.generateShapes(l.g, size)) { out.push(s.getPoints(4)); for (const h of s.holes) { const pts = h.getPoints(4), xs = pts.map((q) => q.x), ys = pts.map((q) => q.y); let r = 0; const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = lerp(x0, x1, i / 10), y = lerp(y0, y1, j / 10); if (inside(pts, x, y)) r = Math.max(r, near(pts, x, y)); } ins.push({ pts, r }); } }
    // Los vértices se repiten en cada capa del bisel: se mide una sola vez cada punto, y solo cerca de un hueco
    const memo = new Map(), mg = size * 0.05; for (const h of ins) { const xs = h.pts.map((q) => q.x), ys = h.pts.map((q) => q.y); h.box = [Math.min(...xs) - mg, Math.max(...xs) + mg, Math.min(...ys) - mg, Math.max(...ys) + mg]; }
    if (ins.length) for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + dx, y = p.getY(i) + dy, k = Math.round(x * 5e3) * 1e5 + Math.round(y * 5e3); let v = memo.get(k);
      if (v === undefined) { v = 0; for (const h of ins) if (x > h.box[0] && x < h.box[1] && y > h.box[2] && y < h.box[3] && near(h.pts, x, y) < mg * 0.8 && near(h.pts, x, y) < Math.min(...out.map((q) => near(q, x, y)))) v = h.r / size < wide ? h.r * 1.5 : size * 0.055; memo.set(k, v); }
      a[i] = v;
    }
    geo.setAttribute('aH', new THREE.BufferAttribute(a, 1));
  }
  return group;
}
const inside = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i].y > y) !== (pts[j].y > y) && x < ((pts[j].x - pts[i].x) * (y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x) c = !c; return c; };

export function inkText(group, mat, hulls = [[0.05, 0x140a12], [0.1, 0xffffff]]) {
  const em = group.userData.em, thin = em ? Math.max(0.5, Math.min(1, em / 1.05)) : 1; // en nombres largos la letra encoge, y su contorno también
  const sets = new Map(), add = (m) => {
    const k = m.scale.x || 1, key = k.toFixed(3);
    if (!sets.has(key)) sets.set(key, hulls.map(([w, c, hueco = -1], i) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uH: { value: hueco }, uW: { value: (w * thin) / k }, uO: { value: (0.05 + i * 0.045) / k }, uCol: { value: new THREE.Color(c) } }, vertexShader: 'attribute vec3 aN;attribute float aH;uniform float uW,uO,uH;void main(){vec3 p=position;float l=length(aN.xy);p.xy+=aN.xy/max(l,.001)*mix(uW,uH*aH,step(.0001,aH)*step(0.,uH))*smoothstep(.02,.3,l);p.z=p.z*.8-uO;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'uniform vec3 uCol;void main(){gl_FragColor=vec4(uCol,1.);}' })));
    m.userData.hulls = sets.get(key).map((h) => { const o = new THREE.Mesh(m.geometry, h); o.userData.hull = true; m.add(o); return o; });
  };
  return () => {
    const list = [];
    group.traverse((m) => { if (m.isMesh && !m.userData.hull && (m.material === mat || m.material?.userData?.ink === mat) && m.geometry?.attributes?.position) list.push(m); });
    for (const m of list) {
      if (!m.geometry.attributes.aN) smoothNormals(m.geometry);
      if (!m.userData.hulls) add(m);
      for (const h of m.userData.hulls) if (h.geometry !== m.geometry) h.geometry = m.geometry;
    }
  };
}

/** Convierte un modelo entero a dibujo animado con contorno. Devuelve los materiales para animarlos juntos. */
export function toonify(model, { outline = 0.012, ink = 0x140a12, vertex = '', uniforms = {}, ...o } = {}) {
  const mats = [], list = [];
  model.traverse((q) => { if (q.isMesh) list.push(q); });
  for (const q of list) {
    const src = q.material, map = src.map || null;
    q.material = toonMat({ map, color: map ? 0xffffff : src.color, vertex, uniforms, vertexColors: Boolean(q.geometry.attributes.color), ...o });
    mats.push(q.material);
    src.normalMap?.dispose(); src.roughnessMap?.dispose(); src.metalnessMap?.dispose(); src.dispose();
    q.frustumCulled = false;
    if (outline) mats.push(inkOutline(q, { width: outline, color: ink, vertex, uniforms }).material);
  }
  return mats;
}

/** Trama de puntos de imprenta para el acabado de una escena (se usa dentro de def.post.out). */
export const GLSL_HALFTONE = `
  float dots(vec2 uv,float cell,float ang,float v){float c=cos(ang),s=sin(ang);vec2 q=mat2(c,-s,s,c)*(uv*uRes)/cell;vec2 f=fract(q)-.5;return smoothstep(.06,-.06,length(f)-sqrt(clamp(v,0.,1.))*.62);}`;

/** Cinta o tira que se desenrolla: geometría plana con vueltas en la punta. progress de 0 a 1 en uP; el rollo queda en el extremo. */
export function ribbonMat(tex, { len = 6, r = 0.5, wave = 0.04, lit = true, back = 0.82 } = {}) {
  const u = { uMap: { value: tex }, uP: { value: 0 }, uT: { value: 0 }, uLen: { value: len }, uR: { value: r }, uWave: { value: wave }, uGain: { value: 1 } };
  return new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, transparent: true,
    vertexShader: `uniform float uP,uT,uLen,uR,uWave;varying vec2 vUv;varying float vL;varying float vB;
      void main(){vUv=uv;vec3 p=position;float s=uv.x*uLen,e=uP*uLen;vB=0.;float z=sin(s*2.2-uT*2.6)*uWave*smoothstep(0.,1.2,e-s);vL=1.-cos(s*2.2-uT*2.6)*uWave*1.6;
        if(s>e){float a=s-e,q=max(.05,uR*(1.-.5*a/uLen*1.6)),th=a/q;p.x=-uLen*.5+e+sin(th)*q;z=q-cos(th)*q;vL=.72+.28*cos(th);vB=step(1.57,mod(th,6.2832))*step(mod(th,6.2832),4.71);}
        p.z+=z;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform sampler2D uMap;uniform float uP,uGain;varying vec2 vUv;varying float vL,vB;void main(){vec4 c=texture2D(uMap,vUv);if(uP<.002||c.a<.02)discard;if(!gl_FrontFacing)c.rgb*=${back.toFixed(2)};gl_FragColor=vec4(c.rgb*${lit ? 'vL*' : ''}uGain,c.a);}` });
}

export { E, seg, hit, clamp01, lerp, seeded, splitName, chain, V2 };
