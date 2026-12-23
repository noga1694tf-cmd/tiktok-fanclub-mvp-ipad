// Sombrero de paja modelado a mano: tiras trenzadas cosidas en espiral como uno de verdad, cinta roja con cabos al viento,
// ala deshilachada con un remiendo de hilo y pajas sueltas. Todo se dobla y ondea con el aire.
import { THREE, seeded, GLSL_NOISE } from './kit.js';
import { toonMat } from './fx2d.js';

const TAU = Math.PI * 2, PROF = [[0, 0.47], [0.14, 0.468], [0.28, 0.45], [0.385, 0.405], [0.452, 0.325], [0.482, 0.22], [0.5, 0.11], [0.522, 0.03], [0.58, -0.012], [0.7, -0.04], [0.86, -0.062], [1.02, -0.058], [1.16, -0.022]];
const WARP = `{float R=length(transformed.xz),an=atan(transformed.z,transformed.x),b=smoothstep(.5,1.16,R);b*=b;
  transformed.y+=b*(uBend*.34*cos(an-uDir)+uFlex*.10*sin(an*2.+uT*9.)+uFlex*.05*sin(an*3.-uT*13.)+.022*sin(an*3.+1.3)+.014*sin(an*5.+.4));transformed.xz*=1.-b*abs(uBend)*.05;}`;

/** Sombrero de radio ~1.16, copa hacia +Y. userData.set({ t, bend, dir, flex, flash }) */
export function strawHat({ light = [-0.5, 0.72, 0.62], ink = 0x1d0b08, outline = 0.026 } = {}) {
  const rnd = seeded(91), curve = new THREE.CatmullRomCurve3(PROF.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal'), N = 27, SEG = 150, P = [], C = [], U = [], I = [];
  const len = curve.getLength(), at = (s) => { const p = curve.getPointAt(Math.min(1, Math.max(0, s))), q = curve.getTangentAt(Math.min(1, Math.max(0, s))); return { r: p.x, y: p.y, nr: -q.y, ny: q.x }; };
  const notch = (a, s) => { const d = Math.atan2(Math.sin(a - 0.95), Math.cos(a - 0.95)); return s > 0.8 ? Math.max(0, 1 - Math.abs(d) / 0.055) * 0.15 * ((s - 0.8) / 0.2) : 0; }, edge = Array.from({ length: SEG }, () => (rnd() - 0.5) * 0.02);
  const col = new THREE.Color(), push = (x, y, z, c, u, v) => { P.push(x, y, z); C.push(c.r, c.g, c.b); U.push(u, v); return P.length / 3 - 1; };
  // Tiras: cada una monta sobre la siguiente, abombada, con su propio número de pajas
  const strip = (i, side) => {
    const s0 = i / N, s1 = (i + 1.22) / N, m = at((s0 + s1) / 2), cnt = Math.max(5, Math.round((TAU * m.r) / 0.047)), K = side > 0 ? 6 : 3, first = P.length / 3, hue = 0.118 + (rnd() - 0.5) * 0.012, li = 0.6 + (rnd() - 0.5) * 0.05;
    for (let j = 0; j <= SEG; j++) { const a = (j / SEG) * TAU, ja = j % SEG; for (let q = 0; q < K; q++) { const v = q / (K - 1), s = s0 + (s1 - s0) * v, o = at(s), last = i === N - 1, off = side > 0 ? 0.008 + Math.sin(Math.PI * Math.min(1, v * 1.02)) * 0.013 + (1 - v) * 0.006 : -0.012, r = Math.max(0.002, o.r + o.nr * off - notch(a, s) * (last || i > N - 5 ? 1 : 0) + (last ? edge[ja] * v : 0)), y = o.y + o.ny * off; col.setHSL(hue, side > 0 ? 0.86 : 0.7, side > 0 ? li : li * 0.62); push(Math.cos(a) * r, y, Math.sin(a) * r, col, (j / SEG) * cnt, v * 0.998); } }
    for (let j = 0; j < SEG; j++) for (let q = 0; q < K - 1; q++) { const a = first + j * K + q, b = a + K; if (side > 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  for (let i = 0; i < N; i++) { strip(i, 1); strip(i, -1); }
  // Tubo que sigue una lista de puntos (pajas sueltas, hilo del remiendo)
  const tube = (pts, r0, r1, c, kind) => { const M = 5, first = P.length / 3; pts.forEach((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), u = new THREE.Vector3(0.3, 1, 0.2).cross(q).normalize(), w = q.clone().cross(u), r = r0 + (r1 - r0) * (i / (pts.length - 1)); for (let j = 0; j < M; j++) { const a = (j / M) * TAU; push(p.x + (u.x * Math.cos(a) + w.x * Math.sin(a)) * r, p.y + (u.y * Math.cos(a) + w.y * Math.sin(a)) * r, p.z + (u.z * Math.cos(a) + w.z * Math.sin(a)) * r, c, j / M, kind + 0.5); } }); for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < M; j++) { const a = first + i * M + j, b = first + i * M + ((j + 1) % M); I.push(a, b, a + M, b, b + M, a + M); } };
  const V = (r, y, a) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  for (let i = 0; i < 74; i++) { const a = rnd() * TAU, e = at(1), l = 0.02 + rnd() * rnd() * rnd() * 0.2, da = (rnd() - 0.5) * 0.9, up = (rnd() - 0.4) * 0.4; col.setHSL(0.118 + rnd() * 0.02, 0.85, 0.52 + rnd() * 0.2); tube([V(e.r - 0.05, e.y, a), V(e.r + l * 0.4, e.y + l * up * 0.4, a + da * l * 0.4), V(e.r + l, e.y + l * up, a + da * l)], 0.0075, 0.003, col, 4); }
  for (let i = 0; i < 26; i++) { const a = rnd() * TAU, s = 0.12 + rnd() * 0.8, o = at(s), l = 0.05 + rnd() * 0.09, da = (rnd() - 0.5) * 1.6; col.setHSL(0.12, 0.85, 0.62); tube([V(o.r, o.y + 0.012, a), V(o.r + o.nr * l * 0.4, o.y + 0.02 + o.ny * l * 0.35, a + da * l), V(o.r + o.nr * l * 0.6, o.y + 0.02 + o.ny * l * 0.45, a + da * l * 2.2)], 0.0055, 0.002, col, 4); }
  col.set('#c4161f'); for (let i = 0; i < 4; i++) { const s = 0.835 + i * 0.043, o = at(s), w = 0.05 + i * 0.012, sl = (i % 2 ? 1 : -1) * 0.012; tube([V(o.r + sl, o.y - 0.005, 0.95 - w), V(o.r + sl * 0.5, o.y + 0.04, 0.95 - w * 0.6), V(o.r - sl * 0.5, o.y + 0.04, 0.95 + w * 0.6), V(o.r - sl, o.y - 0.005, 0.95 + w)], 0.0085, 0.0085, col, 4); }
  // Cinta: rodea la copa con pliegues y se cruza a un lado
  const band = (a0, a1, lift, y0, y1, slope) => { const S = 120, K = 9, first = P.length / 3; for (let j = 0; j <= S; j++) { const a = a0 + ((a1 - a0) * j) / S; for (let q = 0; q < K; q++) { const v = q / (K - 1), y = y0 + (y1 - y0) * v + slope * (j / S) + 0.006 * Math.sin(a * 5 + v * 2), f = (y - 0.03) / 0.3, r = 0.527 - 0.052 * Math.max(0, f) - 0.05 * Math.max(0, f) ** 2 + 0.018 + lift + 0.007 * Math.sin(v * Math.PI * 3 + a * 2.2) + 0.006 * Math.sin(v * Math.PI); col.set('#d3141e'); push(Math.cos(a) * r, y, Math.sin(a) * r, col, a, 2 + v * 0.99); } } for (let j = 0; j < S; j++) for (let q = 0; q < K - 1; q++) { const a = first + j * K + q, b = a + K; I.push(a, a + 1, b, b, a + 1, b + 1); } };
  band(0, TAU, 0, 0.02, 0.185, 0); band(2.05, 2.75, 0.014, 0.01, 0.2, 0);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
  const un = { uBend: { value: 0 }, uDir: { value: 0 }, uFlex: { value: 0 } };
  const weave = `if(vUv.y<1.5){float v=vUv.y,x=vUv.x+abs(v-.5)*1.25,s=fract(x),id=floor(x),aa=fwidth(vUv.x)*1.4,fa=1.-smoothstep(.35,1.1,aa);
      float tone=h11(id*1.37+floor(vO.y*7.)*3.1),ln=smoothstep(.02,.13+aa,min(s,1.-s)),mid=smoothstep(.0,.07+aa*.6,abs(v-.5));
      c*=mix(1.,.86+.26*tone,fa);c=mix(c,c*vec3(.60,.42,.24),(1.-ln*mid)*.85*fa);c*=mix(1.,1.13,smoothstep(.3,.0,abs(s-.42))*fa);
      c=mix(c*vec3(.50,.33,.20),c,smoothstep(.0,.10,v)*smoothstep(1.,.90,v)*.75+.25);d+=(s-.5)*.16*fa;}
    else if(vUv.y<3.5){float v=vUv.y-2.;float f=sin(v*17.+sin(vUv.x*3.)*1.3+vUv.x*.7);c*=.90+.16*f;c=mix(c,c*vec3(.45,.30,.42),smoothstep(.72,.98,-f)*.75);float st=step(.35,fract(vUv.x*17.));c=mix(c,vec3(1.,.55,.45),st*(smoothstep(.022,.008,abs(v-.08))+smoothstep(.022,.008,abs(v-.92)))*.8);}`;
  const mat = toonMat({ light, vertexColors: true, shade: [0.74, 0.47, 0.42], rim: 0.3, rimC: 0xfff0c0, spec: 0.1, gain: 1.06, vertex: WARP, uniforms: un, frag: weave, side: THREE.DoubleSide });
  const g = new THREE.Group(), hat = new THREE.Mesh(geo, mat); hat.frustumCulled = false; g.add(hat);
  // Silueta de tinta con su propia cáscara lisa: así no ensucia las trenzas
  const shell = []; for (let i = 0; i <= 34; i++) { const o = at(i / 34); shell.push(new THREE.Vector2(o.r + o.nr * 0.02 + (i > 30 ? 0.006 : 0), o.y + o.ny * 0.02)); } for (let i = 34; i >= 0; i--) { const o = at(i / 34); shell.push(new THREE.Vector2(Math.max(0, o.r - o.nr * 0.016), o.y - o.ny * 0.016)); }
  const lg = new THREE.LatheGeometry(shell.reverse(), 110), hullM = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uT: mat.uniforms.uT, uW: { value: outline }, uCol: { value: new THREE.Color(ink) }, ...un }, vertexShader: `uniform float uT,uW,uBend,uDir,uFlex;void main(){vec3 transformed=position;${WARP} transformed+=normal*uW;gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);}`, fragmentShader: 'uniform vec3 uCol;void main(){gl_FragColor=vec4(uCol,1.);}' });
  { const p = lg.attributes.position, n = lg.attributes.normal; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)); if (r > 0.95) { const q = 1 - (notch(a, 1) * Math.min(1, (r - 0.95) / 0.2)) / r; p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } if (n.getY(i) < 0 === false && r < 0.01) n.setXYZ(i, 0, 1, 0); } }
  const hull = new THREE.Mesh(lg, hullM); hull.frustumCulled = false; hull.renderOrder = -1; g.add(hull);
  // Cabos de la cinta
  const tails = [[2.32, 0.62, 0.0], [2.52, 0.5, 1.7]].map(([a, L, ph]) => { const G = new THREE.PlaneGeometry(1, 1, 22, 4), un2 = { ...un, uPh: { value: ph }, uLn: { value: L } }, deform = `float x=uv.x,wv=uv.y-.5;float e=x*(1.+.5*uFlex);float tip=smoothstep(.78,1.,x)*(1.-abs(wv)*2.);transformed=vec3(x*uLn-tip*.10,wv*(.15-.02*x)+sin(x*6.-uT*(5.+uFlex*7.)+uPh)*(.03+.09*uFlex)*x+(.10*sin(x*3.14)-.16*x*x)*(1.-uFlex*.7),sin(x*5.-uT*(4.+uFlex*6.)+uPh+wv*1.5)*(.03+.12*uFlex)*x+.035*x);nrm=normalize(vec3(-cos(x*5.-uT*(4.+uFlex*6.)+uPh)*.5*x,.25,1.));`;
    const m = toonMat({ light, color: 0xd3141e, shade: [0.6, 0.34, 0.42], side: THREE.DoubleSide, rim: 0, spec: 0.08, uniforms: un2, vertex: deform, frag: 'float w2=abs(vUv.y-.5);c=mix(c,c*vec3(.35,.22,.32),smoothstep(.40,.44,w2));c*=.94+.12*sin(vUv.x*26.+vUv.y*6.);' }); const q = new THREE.Mesh(G, m); q.frustumCulled = false; const h = new THREE.Group(); h.position.set(Math.cos(a) * 0.545, 0.1, Math.sin(a) * 0.545); h.rotation.y = -a + 0.5; h.add(q); g.add(h); return m; });
  g.userData.set = ({ t = 0, bend = 0, dir = 0, flex = 0, flash = 0 } = {}) => { for (const m of [mat, ...tails]) { m.uniforms.uT.value = t; m.uniforms.uFlash.value = flash; } un.uBend.value = bend; un.uDir.value = dir; un.uFlex.value = flex; };
  g.userData.mesh = hat; void GLSL_NOISE; void len; return g;
}
