// Efectos de anime dibujados: tintas planas, contorno de tinta y pocos dibujos por segundo, como los hace un animador de efectos.
// Nada es una partícula genérica: las llamas nacen de la silueta del dibujo, los rayos se vuelven a trazar en cada paso y el humo se abre en medias lunas.
// Todo depende solo de `t`.
import { THREE, GLSL_NOISE, clamp01, lerp, seeded, hit } from './kit.js';
import { screenLayer, toonMat, inkOutline, smoothNormals } from './fx2d.js';

export const FUEGO = [0x3a0410, 0xc8141c, 0xff6a12, 0xffc83a, 0xfff8dc], AZUL = [0x08103e, 0x1b3cf0, 0x1fa2ff, 0x8df0ff, 0xf6ffff], VIOLETA = [0x1a0538, 0x6a18d8, 0xc03cff, 0xff9cf0, 0xfff2ff];
const h1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }, cinco = (c) => Object.fromEntries(c.map((x, i) => [`uC${i}`, { value: new THREE.Color(x) }])), TONOS = 'uniform vec3 uC0,uC1,uC2,uC3,uC4;';
const pinta = (u, c) => c.forEach((x, i) => u[`uC${i}`].value.set(x));

/** Llamas que crecen desde la silueta de un dibujo (r = acetato). `set(t, fuerza, {largo, sube:[x,y], cols})` */
export function llamarada(r, { pad = [0.45, 0.42], order = 9, fps = 15 } = {}) {
  const g = r.plane.geometry.parameters, w = g.width * (1 + pad[0] * 2), h = g.height * (1 + pad[1] * 2), u = { uMap: r.u.uMap, uTime: { value: 0 }, uK: { value: 0 }, uLen: { value: 0.3 }, uR: { value: g.width / g.height }, uUp: { value: new THREE.Vector2(0, 1) }, uGl: { value: 0.35 }, ...cinco(FUEGO) };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vU;void main(){vU=(uv-.5)*vec2(${(1 + pad[0] * 2).toFixed(3)},${(1 + pad[1] * 2).toFixed(3)})+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uK,uLen,uR,uGl;uniform vec2 uUp;${TONOS} varying vec2 vU;
      float al(vec2 q,float l){vec2 u=q/vec2(uR,1.),d=max(vec2(0.),abs(u-.5)-.5);return textureLod(uMap,clamp(u,0.,1.),l).a*smoothstep(.05,.0,max(d.x,d.y));}
      void main(){if(uK<.004)discard;float t=floor(uTime*${fps.toFixed(1)})/${fps.toFixed(1)};vec2 q=vU*vec2(uR,1.),up=normalize(uUp),sd=vec2(up.y,-up.x);float s=dot(q,sd),h=dot(q,up);
        float n1=vn(vec2(s*7.2+1.1*sin(h*5.-t*4.),h*2.1-t*2.9)),n2=vn(vec2(s*16.+3.,h*4.6-t*6.4)),n3=vn(vec2(s*13.-9.+sin(h*9.-t*6.)*.8,h*3.2-t*4.8)),pk=pow(smoothstep(.12,.92,n1),1.7);float L=uLen*uK*(.05+1.75*pk+.45*n2*pk+.08*n2),f=0.,g=0.,W=(n2-.5)*.10+(n1-.5)*.14,px=float(textureSize(uMap,0).y);L=.8*(1.-exp(-L/.8));
        for(int i=0;i<15;i++){float x=(float(i)+.2)/15.,k=pow(x,1.5),dk=1.5*sqrt(x)/15.;vec2 p=q-up*k*L+sd*(W+.045*sin(k*7.-t*8.+s*10.))*k*uK;float a=al(p,clamp(log2(dk*L*px*1.15+1.),1.6,6.2));f=max(f,smoothstep(.12,.60,a)*(1.-k*k*.62-k*.38));g=max(g,smoothstep(.20,.70,a)*(1.-k*(.62+3.0*n3)));}
        float gl=al(q,6.2)*.7+al(q-up*L*.4,6.8)*.6;f+=(n2-.5)*.26*smoothstep(1.,.35,f)*step(.02,f);f*=smoothstep(.0,.25,uK);g*=smoothstep(.0,.25,uK);
        // lenguas sueltas que se desprenden de la punta
        float ch=vn(vec2(s*21.-7.,h*8.-t*8.2))*vn(vec2(s*9.+9.,h*3.-t*5.));f=max(f,smoothstep(.36,.62,ch)*.50*smoothstep(.10,.55,gl)*uK);
        float vt=vn(vec2(s*20.+n1*5.,h*2.6-t*5.2)),e=fwidth(f)*1.2+.004,eg=fwidth(g)*1.2+.004,ev=fwidth(vt)*1.2+.004;
        vec3 c=mix(uC1,uC2,smoothstep(.40,.40+e,f));c=mix(c,uC1,smoothstep(.62,.62+ev,vt)*step(.40,f)*.9);vec3 y=mix(uC3,uC2,smoothstep(.70,.70+ev,vt));c=mix(c,y,smoothstep(.36,.36+eg,g));c=mix(c,uC4*1.03,smoothstep(.72,.72+eg,g));
        float ink=smoothstep(.245,.245+e,f),a=smoothstep(.165,.165+e,f);c=mix(uC0,c,ink);
        vec3 o=c*a+uC2*gl*uGl*uK*(1.-a)*.8;gl_FragColor=vec4(o,a);}` }));
  m.position.copy(r.plane.position); m.position.z = -0.01; m.renderOrder = order; m.frustumCulled = false; r.root.add(m); m.visible = false;
  return { mesh: m, u, set(t, k, o = {}) { m.visible = k > 0.004; u.uTime.value = t; u.uK.value = k; if (o.largo !== undefined) u.uLen.value = o.largo; if (o.sube) u.uUp.value.set(...o.sube); if (o.cols) pinta(u, o.cols); if (o.halo !== undefined) u.uGl.value = o.halo; } };
}

/** Rayos: líneas quebradas con ramas, gruesas y finas, vueltas a trazar `fps` veces por segundo. draw(t, [{a, b, w, j, c, on, s}]) */
export function rayos(ctx, { max = 12, order = 30, fps = 14, depthTest = false } = {}) {
  const S = 15, R = 3, RS = 5, per = (S + R * RS) * 6, N = max * per, P = new Float32Array(N * 3), A = new Float32Array(N), C = new Float32Array(N * 3), g = new THREE.BufferGeometry(), V = (x) => new THREE.BufferAttribute(x[0], x[1]).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', V([P, 3])); g.setAttribute('aS', V([A, 1])); g.setAttribute('aC', V([C, 3]));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, vertexShader: 'attribute float aS;attribute vec3 aC;varying float vS;varying vec3 vC;void main(){vS=aS;vC=aC;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vS;varying vec3 vC;void main(){float a=abs(vS);vec3 c=a<.40?vec3(1.9,1.85,1.75):a<.74?vC*1.5:vC*.10;gl_FragColor=vec4(c,1.);}' })); m.frustumCulled = false; m.renderOrder = order; (ctx.root || ctx).add(m);
  const col = new THREE.Color(); let n = 0;
  const strip = (pts, w) => { const k = pts.length; for (let i = 0; i < k - 1; i++) { const nx = (a) => { const p = pts[Math.max(0, a - 1)], q = pts[Math.min(k - 1, a + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }, na = nx(i), nb = nx(i + 1), a = pts[i], b = pts[i + 1], wa = w * a[3], wb = w * b[3], q = [[a[0] + na[0] * wa, a[1] + na[1] * wa, a[2], 1], [a[0] - na[0] * wa, a[1] - na[1] * wa, a[2], -1], [b[0] + nb[0] * wb, b[1] + nb[1] * wb, b[2], 1], [b[0] - nb[0] * wb, b[1] - nb[1] * wb, b[2], -1]]; for (const j of [0, 1, 2, 2, 1, 3]) { if (n >= N) return; P[n * 3] = q[j][0]; P[n * 3 + 1] = q[j][1]; P[n * 3 + 2] = q[j][2]; A[n] = q[j][3]; C[n * 3] = col.r; C[n * 3 + 1] = col.g; C[n * 3 + 2] = col.b; n++; } } };
  return { mesh: m, draw(t, L) {
    n = 0; const F = Math.floor(t * fps);
    L.forEach((o, id) => {
      if (id >= max || o.on === 0) return; const s = F * 17.13 + (o.s ?? id) * 53.7; if (h1(s + 0.5) > (o.p ?? 0.72) * (o.on ?? 1)) return; col.set(o.c ?? 0xffb030); const [ax, ay, az = 0] = o.a, [bx, by, bz = 0] = o.b, dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, j = (o.j ?? 0.16) * l, w = o.w ?? 0.07, off = new Float32Array(S + 1);
      for (let st = S + 1, amp = 1, lv = 0; lv < 4; lv++, amp *= 0.52) { const parts = [2, 4, 8, 15][lv]; for (let i = 1; i < S; i++) { const x = (i / S) * parts, a = Math.floor(x), q = x - a; off[i] += amp * lerp(h1(s + lv * 31 + a) - 0.5, h1(s + lv * 31 + a + 1) - 0.5, q); } st = 0; }
      const pts = []; for (let i = 0; i <= S; i++) { const q = i / S, e = Math.sin(Math.PI * Math.min(1, q * 1.15 + 0.06)); pts.push([ax + dx * q + nx * off[i] * j * (q > 0 && q < 1 ? 1 : 0), ay + dy * q + ny * off[i] * j * (q > 0 && q < 1 ? 1 : 0), lerp(az, bz, q), i === 0 ? 0.5 : i === S ? 0.02 : (0.55 + 0.75 * h1(s + i * 3.3)) * (0.35 + 0.65 * e)]); } strip(pts, w);
      for (let r = 0; r < R; r++) { if (h1(s + r * 7.7) > 0.72) continue; const i0 = 3 + Math.floor(h1(s + r * 5.1) * (S - 6)), p = pts[i0], sg = h1(s + r * 9.1) < 0.5 ? -1 : 1, an = Math.atan2(dy, dx) + sg * (0.45 + 0.6 * h1(s + r)), ll = l * (0.14 + 0.20 * h1(s + r * 2.2)), b = []; for (let i = 0; i <= RS; i++) { const q = i / RS, o2 = i && i < RS ? (h1(s + r * 13 + i) - 0.5) * ll * 0.35 : 0; b.push([p[0] + Math.cos(an) * ll * q - Math.sin(an) * o2, p[1] + Math.sin(an) * ll * q + Math.cos(an) * o2, p[2], 0.72 * (1 - q)]); } strip(b, w * 0.8); }
    });
    g.setDrawRange(0, n); m.visible = n > 0; for (const k of ['position', 'aS', 'aC']) g.attributes[k].needsUpdate = true;
  }, dispose() { g.dispose(); m.material.dispose(); } };
}

/** Trozo de roca con caras irregulares */
const piedraRota = (seed) => { const g = new THREE.IcosahedronGeometry(0.62, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 9) * 3.1 + Math.round(p.getY(i) * 9) * 7.7 + Math.round(p.getZ(i) * 9) * 13.3 + seed, d = 0.72 + 0.5 * h1(k); p.setXYZ(i, p.getX(i) * d * 1.15, p.getY(i) * d * 0.85, p.getZ(i) * d); } g.computeVertexNormals(); return g; };
/** Escombros que saltan por el aire. E = [{t, p, n, v, dir, abre, s}] ; cada golpe usa los mismos cubos */
export function escombros(ctx, E, { n = 46, color = 0x8a5a78, light = [-0.55, 0.7, 0.6], shade = [0.40, 0.32, 0.68], rimC = 0xffa45a, seed = 5, order = 0 } = {}) {
  const m = new THREE.InstancedMesh(smoothNormals(piedraRota(seed)), toonMat({ color, light, shade, rim: 0.9, rimC, spec: 0 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), rnd = seeded(seed), D = Array.from({ length: n }, () => ({ a: rnd() * 6.283, r: Math.sqrt(rnd()), v: 0.35 + rnd() * 0.9, s: 0.25 + Math.pow(rnd(), 2.4) * 1.5, w: [rnd() * 9 - 4.5, rnd() * 9 - 4.5, rnd() * 9 - 4.5], l: 0.65 + rnd() * 0.5, d: rnd() * 0.05, k: [0.7 + rnd() * 0.7, 0.7 + rnd() * 0.7, 0.7 + rnd() * 0.7] }));
  m.frustumCulled = false; m.renderOrder = order; inkOutline(m, { width: 0.07 }); (ctx.root || ctx).add(m); m.visible = false;
  return { mesh: m, draw(t) { let e = null; for (const x of E) if (t >= x.t && t < x.t + (x.vida || 1.7)) e = x; m.visible = !!e; if (!e) return; const [dx, dy, dz] = e.dir || [0, 1, 0.3], L = Math.hypot(dx, dy, dz), open = e.abre ?? 0.9;
    D.forEach((c, i) => { const q = t - e.t - c.d, vida = (e.vida || 1.7) * c.l; if (q < 0 || q > vida || i >= (e.n ?? n)) { M.makeScale(0, 0, 0); m.setMatrixAt(i, M); return; } const f = Math.floor(q * 24) / 24, v = (e.v || 9) * c.v, ex = (1 - Math.exp(-f * 2.6)) / 2.6, ox = Math.cos(c.a) * c.r * open, oy = Math.sin(c.a) * c.r * open; V.set(e.p[0] + (dx / L + ox) * v * ex, e.p[1] + (dy / L + oy * 0.7) * v * ex - (e.g ?? 5) * f * f * 0.5, (e.p[2] || 0) + (dz / L + Math.sin(c.a * 2.3) * 0.6 * open) * v * ex); U.set(c.w[0] * f, c.w[1] * f, c.w[2] * f); const s = (e.s || 0.3) * c.s * Math.min(1, 0.4 + f * 9) * (1 - Math.pow(q / vida, 4)); M.compose(V, Q.setFromEuler(U), S.set(s * c.k[0], s * c.k[1], s * c.k[2])); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; } };
}

/** Humo y polvo de tinta plana: nubes de círculos con dos tonos que se abren a agujeros. E = [{t, p, n, r, v, dir, s, vida, sube, cols}] */
export function humo(ctx, E, { order = 12, seed = 3, cols = [0xfff3dc, 0xe8b894, 0x7a3a44], ink = 0x1c0a16, fps = 15, depthTest = false } = {}) {
  const rnd = seeded(seed), I = []; E.forEach((e, k) => { for (let i = 0; i < (e.n || 12); i++) { const a = e.aro ? (i / e.n) * 6.283 + rnd() * 0.3 : (rnd() - 0.5) * (e.abre ?? 6.283) + (e.hacia ?? 1.571); I.push({ e, k, a, v: 0.5 + rnd() * 0.75, s: 0.55 + rnd() * 0.75, d: rnd() * (e.lapso || 0.06), l: 0.7 + rnd() * 0.5, r: rnd() * 6.28, q: rnd() * 50, z: rnd() }); } });
  const n = I.length, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); const T = new Float32Array(n * 4), X = new Float32Array(n * 4), at = (x) => new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', at(T)); g.setAttribute('aX', at(X)); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uA: { value: new THREE.Color(cols[0]) }, uB: { value: new THREE.Color(cols[1]) }, uD: { value: new THREE.Color(cols[2]) }, uI: { value: new THREE.Color(ink) } }, transparent: true, depthWrite: false, depthTest, vertexShader: 'attribute vec4 aT,aX;varying vec2 vP;varying vec4 vX;void main(){vP=uv*2.-1.;vX=aX;vec4 q=modelViewMatrix*vec4(aT.xyz,1.);q.xy+=(uv-.5)*2.*aT.w;gl_Position=projectionMatrix*q;}',
    fragmentShader: `${GLSL_NOISE} uniform vec3 uA,uB,uD,uI;varying vec2 vP;varying vec4 vX;void main(){float s=vX.x,q=vX.y,ro=vX.z;vec2 p=vP;float d=9.,dl=9.;for(int i=0;i<7;i++){float f=float(i),a=ro+f*.898+h21(vec2(s,f))*.7;float R=i==0?.50:.24+.17*h21(vec2(f,s+3.));vec2 c=i==0?vec2(0.):vec2(cos(a),sin(a))*(.40+.12*h21(vec2(s+f,7.)));d=min(d,length(p-c)-R);dl=min(dl,length(p-c-vec2(-.10,.13))-R*.80);}
      float n=vn(p*2.2+s*7.);vec2 o=vec2(cos(ro*1.7+s),abs(sin(ro+s))*.8)*.50;float hr=mix(-.35,1.28,smoothstep(.30,1.,q))+(n-.5)*.22;d=max(d,hr-length(p-o));float e=fwidth(d)*1.1;if(d>.045)discard;vec3 c=dl<0.?uA:uB;c=mix(c,uD,step(.0,dot(p,vec2(.55,-.84))-.42)*step(0.,dl));c=mix(c,uI,smoothstep(-.012-e,-.012+e,d));gl_FragColor=vec4(c,smoothstep(.045,.045-e,d)*vX.w);}` })); m.frustumCulled = false; m.renderOrder = order; (ctx.root || ctx).add(m);
  return { mesh: m, draw(t) { let c = 0; for (const o of I) { const e = o.e, vida = (e.vida || 1) * o.l, q0 = t - e.t - o.d; if (q0 < 0 || q0 >= vida) continue; const f = Math.floor(q0 * fps) / fps, q = f / vida, ex = (1 - Math.exp(-f * (e.freno || 3.4))) / (e.freno || 3.4), v = (e.v || 6) * o.v, ap = e.aplasta ?? 1; T.set([e.p[0] + Math.cos(o.a) * ((e.r || 0) + v * ex), e.p[1] + Math.sin(o.a) * ((e.r || 0) + v * ex) * ap + (e.sube || 0.5) * f, (e.p[2] || 0) + (o.z - 0.5) * 0.4 + (e.aro ? Math.sin(o.a) * (e.r || 0) * 0.6 : 0), (e.s || 0.8) * o.s * (0.45 + 0.75 * (1 - Math.exp(-f * 6))) * (1 - 0.35 * Math.pow(q, 2.5))], c * 4); X.set([o.q, Math.pow(q, 1.25), o.r + f * 0.7, 1], c * 4); c++; } g.instanceCount = c; m.visible = c > 0; g.attributes.aT.needsUpdate = g.attributes.aX.needsUpdate = true; }, dispose() { g.dispose(); m.material.dispose(); } };
}

/** Estrella de impacto a pantalla: púas de tinta que cambian en cada fotograma. set(t, t0, dur, {x, y, r, cols}) */
export function estrella(ctx, { order = 66 } = {}) {
  const l = screenLayer(ctx, `vec2 q=p-uC;float r=length(q),a=atan(q.y,q.x)/6.2832+.5;float R=0.;for(int i=0;i<3;i++){float f=float(i),n=11.+f*8.,x=a*n+uF*.37*(f+1.),id=floor(x),h=h21(vec2(mod(id,n),uF*3.1+f*17.));float tr=1.-abs(fract(x)-.5)*2.;R=max(R,(.26+.95*h*h)*pow(tr,1.5+f*.5));}R=max(R,.20)*uS;float d=r/max(R,.001);float e=.018/uS;if(d>1.24)discard;vec3 c=d<.50?uK0:d<.78?uK1:d<1.?uK2:uK3;o=vec4(c,1.);`, { uC: new THREE.Vector2(), uF: 0, uS: 1, uK0: '#ffffff', uK1: '#ffe14d', uK2: '#ff5a1a', uK3: '#14060f' }, { order }); l.visible = false; const u = l.userData.u;
  return { mesh: l, set(t, t0, dur, o = {}) { const q = (t - t0) / dur; l.visible = q >= 0 && q < 1; if (!l.visible) return; const F = Math.floor((t - t0) * 24); u.uF.value = F + (o.s || 0); u.uC.value.set(o.x || 0, o.y || 0); u.uS.value = (o.r || 1) * (F === 0 ? 1.25 : 1 - 0.55 * q * q); const c = o.cols || ['#ffffff', '#ffe14d', '#ff5a1a', '#14060f'], K = F % 2 ? c : [c[0], c[0], c[1], c[3]]; K.forEach((x, i) => u[`uK${i}`].value.set(x)); } };
}

/** Bola de fuego dibujada: núcleo blanco, remolinos y lenguas que suben. set(t, fuerza, cols) */
export function bola(ctx, { w = 3, order = 28 } = {}) {
  const u = { uTime: { value: 0 }, uK: { value: 0 }, uV: { value: new THREE.Vector2(0, 1) }, ...cinco(FUEGO) }, m = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${GLSL_NOISE} uniform float uTime,uK;uniform vec2 uV;${TONOS} varying vec2 vP;void main(){float t=floor(uTime*18.)/18.;vec2 v=normalize(uV),sd=vec2(v.y,-v.x);vec2 p=vec2(dot(vP,sd),dot(vP,v))+vec2(0.,.34);float R=.27*uK;if(R<.004)discard;
      float n=vn(vec2(p.x*7.,p.y*3.4-t*5.5)),n2=vn(vec2(p.x*16.+5.,p.y*7.-t*9.));vec2 q=p;q.x+=(n-.5)*.34*smoothstep(0.,.7,p.y);float up=max(0.,q.y),w=R*(1.+.10*sin(t*31.))*mix(1.,.0,pow(clamp(up/(R*4.6+.001),0.,1.),.75));float d=q.y<0.?length(q)-R:abs(q.x)-w;float pt=1.-smoothstep(R*2.2,R*4.0,q.y);d+=((n2-.5)*.16*smoothstep(-.1,.4,p.y)+(n-.5)*.06)*pt+(1.-pt)*.03;float f=clamp(-d/R,-1.,1.);
      float a=atan(p.y,p.x),r=length(p)/R;float sw=step(.72,fract(a/6.2832*3.+r*1.1-t*2.6))*step(r,.96)*step(.30,r);vec3 c=uC1;c=mix(c,uC2*1.1,step(.16,f));c=mix(c,uC3*1.25,step(.36,f));c=mix(c,uC4*1.6,step(.60,f));c=mix(c,uC2*.9,sw*step(f,.62));c=mix(c,uC4*1.6,step(r,.46+.05*sin(t*40.)));float e=fwidth(f)+.01;float al=smoothstep(-.10,-.10+e,f);c=mix(uC0,c,smoothstep(.02,.02+e,f));
      float gl=exp(-length(vP+v*.10)*3.4)*uK*smoothstep(1.,.7,length(vP));gl_FragColor=vec4(c*al+uC2*gl*.55*(1.-al),al);}` })); m.renderOrder = order; m.frustumCulled = false; (ctx.root || ctx).add(m);
  return { mesh: m, u, set(t, k, cols, v) { m.visible = k > 0.01; u.uTime.value = t; u.uK.value = k; if (cols) pinta(u, cols); if (v) u.uV.value.set(...v); } };
}

/** Arcos de tajo y aros de presión en 2D: medias lunas que se afinan. lista de {x,y,z,r,a,rot,q,w,c} */
export function tajos(ctx, n = 6, { order = 31 } = {}) {
  const L = Array.from({ length: n }, () => { const u = { uQ: { value: 0 }, uW: { value: 0.2 }, uA: { value: 1 }, uC: { value: new THREE.Color(0xffc83a) }, uS: { value: 0 } }, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_NOISE} uniform float uQ,uW,uA,uS;uniform vec3 uC;varying vec2 vP;void main(){float r=length(vP),a=atan(vP.y,vP.x)/6.2832;float l=(a+.5*uA)/uA;if(l<0.||l>1.)discard;float hd=clamp(uQ*1.5,0.,1.),tl=clamp(uQ*1.7-.7,0.,1.);if(l>hd||l<tl)discard;float k=(l-tl)/max(hd-tl,.001),w=uW*pow(k,.65)*smoothstep(1.,.93,k)*(1.-.25*step(.62,vn(vec2(l*22.,r*46.+uS))));float d=(.94-r)/max(w,.001);if(d<0.||d>1.)discard;vec3 c=d<.14||d>.90?vec3(.05,.01,.04):d<.46?vec3(1.8,1.75,1.6):uC*1.25;gl_FragColor=vec4(c,1.);}` })); m.renderOrder = order; m.visible = false; m.frustumCulled = false; (ctx.root || ctx).add(m); return m; });
  return { L, draw(o) { L.forEach((m, i) => { const e = o[i]; m.visible = !!e && e.q > 0 && e.q < 1; if (!m.visible) return; m.position.set(e.x, e.y, e.z || 0); m.scale.set(e.r * (e.sx || 1), e.r * (e.sy || 1), 1); m.rotation.z = e.rot || 0; const u = m.material.uniforms; u.uQ.value = e.q; u.uW.value = e.w ?? 0.2; u.uA.value = e.a ?? 0.5; u.uC.value.set(e.c ?? 0xffc83a); u.uS.value = i * 7; }); } };
}

/** Líneas de velocidad de tinta: agujas que nacen en punta y engordan hacia el borde. uIn: radio libre en el centro */
export const agujas = (ctx, { color = '#12060f', count = 96, order = 62 } = {}) => screenLayer(ctx, `vec2 q=p-uC;float r=length(q),a=atan(q.y,q.x)/6.2832+.5,f=floor(uTime*14.),K=0.,px=fwidth(r)*1.2;for(int i=0;i<2;i++){float n=${count.toFixed(1)}*(i==0?1.:.46),x=a*n+f*.37*float(i+1),id=mod(floor(x),n),h=h21(vec2(id,f+float(i)*31.)),h2=h21(vec2(id+7.3,f));if(h<.34)continue;float st=uIn*(.70+.75*h2)+(i==0?.06:0.),w=max(0.,r-st)*(i==0?.012:.030)*(.35+h),d=abs(fract(x)-.5)/n*6.2832*r;K=max(K,smoothstep(px,-px,d-w)*step(st,r));}o=vec4(uCol,K);`, { uC: new THREE.Vector2(), uIn: 0.5, uCol: color }, { order });

/** Onda de choque que dobla la imagen (se añade al acabado de la escena): uOnda = (x, y, radio, fuerza) */
export const ONDA = { uniforms: { uOnda: new THREE.Vector4(0.5, 0.5, 0, 0), uZoom: 0 }, uv: `{vec2 a=vec2(uRes.x/uRes.y,1.),q=(uv-uOnda.xy)*a;float r=length(q),w=.085;float k=(r-uOnda.z)/w;uv-=q/max(r,.001)*exp(-k*k)*k*uOnda.w/a;uv=.5+(uv-.5)*(1.-uZoom);}` };
export const onda = (post, t, L) => { const v = post.uOnda.value; v.w = 0; for (const o of L) { const q = t - o.t, d = o.d || 0.7; if (q < 0 || q > d) continue; const f = q / d; v.set(o.x ?? 0.5, o.y ?? 0.5, 0.05 + (o.r || 1.3) * (1 - Math.pow(1 - f, 2.2)), (o.k || 0.06) * (1 - f)); } };

/** Muro de llamas que sube desde el borde de abajo. uH: alto en pantalla (1 = media pantalla) */
export function hoguera(ctx, { order = 6, z = null, fps = 15, cols = FUEGO } = {}) {
  const l = screenLayer(ctx, `if(uH<.01)discard;float t=floor(uTime*${fps.toFixed(1)})/${fps.toFixed(1)},y=vUv.y*2./max(uH,.01);if(y>1.6)discard;vec3 c=vec3(0.);float A=0.,px=1.5*fwidth(p.x);
    for(int i=0;i<4;i++){float fi=float(i),n=1.7+fi*.75,hh=1.36-fi*.33,x=p.x*n+fi*.41+uX*(1.+fi*.3)+.16*sin(y*3.6-t*(5.+fi)+fi*2.)*y,d=-9.,uu=0.;for(int j=-1;j<2;j++){float id=floor(x)+float(j),r=h21(vec2(id,fi*7.+3.)),H=hh*(.30+.86*vn(vec2(id*3.7+fi,t*(2.1+r)))),u=y/H,sw=.52*sin(t*3.6+r*9.)+.30*(r-.5);
        if(u<1.){float cx=id+.5+(r-.5)*.4+u*u*sw+.10*sin(u*6.5-t*9.+r*6.)*u,w=(.86-.34*u)*pow(1.-u,1.12)*(1.+.20*sin(u*8.-t*11.+r*7.)*u);float dd=(w-abs(x-cx))/n;if(dd>d){d=dd;uu=u;}}
        if(i<3&&r>.35){float v=fract(t*(.8+r*.5)+r*5.),a=v*(1.-v)*4.;vec2 q=vec2(x-id-.5-sw*1.1-.12*sin(t*6.+r*9.),(y-H*1.04-v*.40)*uH*.5*n);float k=.105*a,z=clamp(q.y/(k*3.4+.001),0.,1.);d=max(d,(k*(1.-z)-length(vec2(q.x,min(q.y,0.)))*step(q.y,0.)-abs(q.x)*step(0.,q.y)-step(k*3.4,q.y)*9.)/n);}}
      if(d>0.){vec3 k=i==0?uC1*.55:i==1?uC1:i==2?uC2:uC3;c=mix(i==0?uC0:c,k,smoothstep(.010,.010+px,d));if(i>0)c=mix(uC0,c,smoothstep(.0,.006,d));vec3 k2=i==0?uC1:i==1?uC2:i==2?uC3:uC4;float in2=.055+.20*uu*uu+.035*sin(uu*9.-t*10.+fi);c=mix(c,k2,smoothstep(in2,in2+px,d));A=max(A,smoothstep(0.,px,d));}}
    if(A<.01)discard;o=vec4(c,A);`, { uH: 0.5, uX: 0, ...Object.fromEntries(cols.map((x, i) => [`uC${i}`, new THREE.Color(x)])) }, { order, z });
  l.visible = false; const u = l.userData.u; return { mesh: l, set(t, h, c) { l.visible = h > 0.01; u.uTime.value = t; u.uH.value = h; if (c) pinta(u, c); } };
}

/** El dibujo escribe su profundidad: así las cintas de fuego pasan de verdad por delante y por detrás */
export function silueta(r, order = 21) {
  const m = new THREE.Mesh(r.plane.geometry, new THREE.ShaderMaterial({ uniforms: { uMap: r.u.uMap }, transparent: true, depthWrite: true, depthTest: true, colorWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D uMap;varying vec2 vUv;void main(){if(texture2D(uMap,vUv).a<.5)discard;gl_FragColor=vec4(0.);}' })); m.position.copy(r.plane.position); m.renderOrder = order; m.frustumCulled = false; r.root.add(m); return m;
}
export { clamp01, hit };
