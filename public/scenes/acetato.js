// Acetatos: anima un dibujo de verdad separado en piezas, como en un estudio. Huesos para cuerpo y brazos, muelles para el pelo
// (movidos por la aceleración real de la cabeza y por el viento), párpados, mirada y boca dentro del propio dibujo, y una pasada de luz al final.
// Todo se calcula por adelantado y depende solo de `t`, así que la escena se puede parar o adelantar sin que cambie nada.
import { THREE, clamp01, lerp } from './kit.js';

const DT = 1 / 60, SUB = 4, PRE = 1.4;
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
/** Curva por fotogramas clave: [[t, valor, suavizado], …]. El suavizado es el de llegada a esa clave. */
export const keys = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const a = K[i - 1], b = K[i], q = (t - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], (b[2] || smooth)(q)); } return K[K.length - 1][1]; };
/** Pose vacía */
export const pose = (o = {}) => ({ gx: 0, gy: 0, ga: 0, breath: 0, lean: 0, ha: 0, hx: 0, hy: 0, yaw: 0, pitch: 0, bones: {}, wind: 1, ...o });

/**
 * o.map: textura con las piezas · o.atlas: {w,h,p:{pieza:[x,y,w,h, X,Y,W,H]}} (hueco en la textura → sitio en el dibujo) · o.size: tamaño del dibujo · o.area: zona que se fotografía
 * o.layers: de atrás adelante {id, bind:'head'|'body'|'fix', chain, R, face, z} · o.chains: {id:{pts, root, f, wind, L}} · o.bones: {id:{p:[x,y], w:(x,y)=>0..1, on:[capas]}}
 * o.neck, o.hip, o.chest: puntos del cuerpo · o.face: {c, r} centro y tamaño de la cara · o.mouth
 * o.eyes: {c: centros, r: [medio ancho, alto hasta la pestaña], x: medios anchos distintos a cada lado, a: inclinación, lash: [pestaña arriba, abajo, tira de piel], i, ir: iris} · o.pose(t) → pose() · o.span: [desde, hasta] · o.sinFin: sigue después
 */
export function acetato(ctx, o) {
  const { renderer } = ctx, [aX, aY, aX1, aY1] = o.area || [0, 0, ...o.size], aW = aX1 - aX, aH = aY1 - aY;
  const map = o.map, crudo = (map) => { if (map.colorSpace !== THREE.NoColorSpace || !map.premultiplyAlpha) { map.colorSpace = THREE.NoColorSpace; map.premultiplyAlpha = true; map.anisotropy = 4; map.needsUpdate = true; } return map; }; crudo(map);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(aX, aX1, aY, aY1, -10, 10), neck = o.neck, hip = o.hip || [neck[0], neck[1] + 500], H = hip[1] - neck[1], chest = o.chest || [neck[0], neck[1] + H * 0.3], F = o.face || { c: neck, r: [1, 1] };
  const out = [0, 0], turn = (x, y, px, py, a) => { const c = Math.cos(a), s = Math.sin(a), u = x - px, v = y - py; out[0] = px + u * c - v * s; out[1] = py + u * s + v * c; };

  // ---------------------------------------------------------------- transformaciones de cuerpo y cabeza (en puntos del dibujo)
  const bodyT = (x, y, P) => { // respira desde el pecho y se inclina desde la cadera: nunca rígido, nunca de goma
    const up = clamp01((hip[1] - y) / H), w = up * up * (3 - 2 * up), ch = Math.exp(-(((y - chest[1]) / (H * 0.42)) ** 2)); y -= P.breath * (3.2 * w + 1.4 * ch); x += (x - chest[0]) * P.breath * 0.0075 * ch;
    if (P.lean) turn(x, y, hip[0], hip[1], P.lean * w); else { out[0] = x; out[1] = y; }
  };
  const headT = (x, y, P) => { // la cabeza gira sobre el cuello y «mira» desplazando la cara más que el contorno
    const fx = (x - F.c[0]) / F.r[0], fy = (y - F.c[1]) / F.r[1], d = Math.exp(-(fx * fx + fy * fy) * 0.9), b = clamp01((fy + 0.2) * -0.9); x += P.yaw * (d - 0.35 * b); y += P.pitch * (d - 0.3 * b);
    turn(x, y, neck[0], neck[1], P.ha + P.lean); const rx = out[0], ry = out[1]; bodyT(neck[0], neck[1], P); out[0] += rx - neck[0] + P.hx; out[1] += ry - neck[1] + P.hy;
  };
  const rootT = (c, x, y, P) => (c.root === 'body' ? bodyT(x, y, P) : c.root === 'fix' ? ((out[0] = x), (out[1] = y)) : headT(x, y, P));

  // ---------------------------------------------------------------- muelles: cada mechón es una cadena de péndulos
  // Con o.sinFin el dibujo sigue vivo mientras se muestre: los péndulos avanzan sobre la marcha y se guardan solo los últimos segundos
  const [T0, T1] = o.span, N = o.sinFin ? 512 : Math.ceil((T1 - T0) / DT) + 2, poses = o.sinFin ? null : Array.from({ length: N + 2 }, (_, i) => o.pose(T0 + i * DT)), chains = {};
  const ring = new Array(N), poseAt = (i) => { if (poses) return poses[i]; const r = ring[i % N]; return r?.i === i ? r.P : (ring[i % N] = { i, P: { ...o.pose(T0 + i * DT) } }).P; };
  Object.entries(o.chains || {}).forEach(([id, c], ci) => {
    const n = c.pts.length - 1, D = [], L = c.L || 260, f = c.f || [1.7, 0.95], z = c.z ?? 0.26, wind = c.wind ?? 0.05, A = new Float32Array(N * n), rx = [], ry = [], tag = new Int32Array(N + 2).fill(-1);
    for (let i = 0; i < n; i++) { const dx = c.pts[i + 1][0] - c.pts[i][0], dy = c.pts[i + 1][1] - c.pts[i][1], l = Math.hypot(dx, dy); D.push([dx / l, dy / l]); }
    const raiz = (i) => { const j = poses ? i : i % N; if (tag[j] === i) return j; tag[j] = i; const P = poseAt(i); rootT(c, c.pts[0][0], c.pts[0][1], P); rx[j] = out[0] + P.gx; ry[j] = out[1] + P.gy; return j; };
    if (poses) for (let i = 0; i < N + 2; i++) raiz(i);
    const acc = (a, i) => { i = Math.max(1, poses ? Math.min(N, i) : i); const v = (a[raiz(i + 1)] - 2 * a[raiz(i)] + a[raiz(i - 1)]) / (DT * DT); return Math.max(-5200, Math.min(5200, v)); }, sm = (a, i) => (acc(a, i - 1) + 2 * acc(a, i) + acc(a, i + 1)) / 4;
    const ph = new Float64Array(n), v = new Float64Array(n), h = DT / SUB, start = -Math.round(PRE / DT), base = (P) => (c.root === 'head' || !c.root ? P.ha + P.lean : c.root === 'body' ? P.lean * 0.8 : 0) + P.ga;
    const paso = (i, start) => {
      const k = Math.max(0, i), P = poseAt(k), ax = i > 1 ? sm(rx, k) : 0, ay = i > 1 ? sm(ry, k) : 0, b = base(P), t = T0 + i * DT; if (i === start) ph.fill(b);
      for (let s = 0; s < SUB; s++) for (let j = 0; j < n; j++) {
        const q = n > 1 ? j / (n - 1) : 1, w0 = 6.2832 * lerp(f[0], f[1], q), K = w0 * w0, up = j ? ph[j - 1] : b, tt = t + s * h, cs = Math.cos(ph[j]), sn = Math.sin(ph[j]), dx = D[j][0] * cs - D[j][1] * sn, dy = D[j][0] * sn + D[j][1] * cs;
        const gust = Math.sin(tt * 2.1 - j * 0.75 + ci * 1.9) + 0.55 * Math.sin(tt * 3.7 - j * 1.15 + ci * 4.1) + 0.35 * Math.sin(tt * 6.1 - j * 1.6 + ci * 2.3), torque = (-ax * dy * -1 - ay * dx) / L; // la inercia tira al revés que la cabeza
        v[j] += h * (K * 0.78 * (up - ph[j]) + K * 0.22 * (b * 0.35 - ph[j]) - 2 * z * w0 * v[j] + K * wind * P.wind * (0.45 + 0.75 * q) * gust * 0.5 + (P.blow || 0) * K * (0.3 + 0.7 * q) + torque * (0.6 + 0.4 * q)); ph[j] += h * v[j]; const lim = (c.lim || 0.75) * (0.55 + 0.45 * q); if (ph[j] - b > lim) { ph[j] = b + lim; v[j] *= 0.5; } else if (ph[j] - b < -lim) { ph[j] = b - lim; v[j] *= 0.5; }
      }
      if (i >= 0) for (let j = 0; j < n; j++) A[(i % N) * n + j] = ph[j] - P.ga; // el giro de todo el dibujo ya lo da el plano
    };
    let lo = 0, hi = 0; // cuadros guardados: [lo, hi)
    if (poses) { for (let i = start; i < N; i++) paso(i, start); hi = N; }
    // Asegura el cuadro i y el siguiente. Si se salta lejos o hacia atrás, se vuelve a asentar desde un poco antes
    const hasta = (i) => { if (poses || (i >= lo && i + 1 < hi)) return; if (i < lo || i > hi + 90) { const s = i + start; v.fill(0); for (let q = s; q < i; q++) paso(q, s); lo = hi = i; } while (hi < i + 2) paso(hi++, NaN); lo = Math.max(lo, hi - N + 4); };
    chains[id] = { ...c, n, A, hasta, J: new Float64Array((n + 1) * 2), a: new Float64Array(n) };
  });
  const solve = (c, t, P) => { const x = Math.max(0, poses ? Math.min(N - 1.001, (t - T0) / DT) : (t - T0) / DT), i = Math.floor(x), q = x - i, n = c.n, i0 = (i % N) * n, i1 = ((i + 1) % N) * n; c.hasta(i); rootT(c, c.pts[0][0], c.pts[0][1], P); c.J[0] = out[0]; c.J[1] = out[1]; for (let j = 0; j < n; j++) { const a = (c.a[j] = lerp(c.A[i0 + j], c.A[i1 + j], q)), dx = c.pts[j + 1][0] - c.pts[j][0], dy = c.pts[j + 1][1] - c.pts[j][1], cs = Math.cos(a), s = Math.sin(a); c.J[j * 2 + 2] = c.J[j * 2] + dx * cs - dy * s; c.J[j * 2 + 3] = c.J[j * 2 + 1] + dx * s + dy * cs; } };
  /** A qué tramo del mechón pertenece un punto: [tramo, mezcla con el siguiente, distancia, avance] */
  const bindTo = (c, x, y) => { let best = 1e9, S = 0; for (let j = 0; j < c.n; j++) { const [ax, ay] = c.pts[j], dx = c.pts[j + 1][0] - ax, dy = c.pts[j + 1][1] - ay, q = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)), d = Math.hypot(x - ax - dx * q, y - ay - dy * q); if (d < best) { best = d; S = j + q; } } const s = Math.max(0, Math.min(c.n - 1, S - 0.5)), i = Math.min(c.n - 1, Math.floor(s)); return [i, i < c.n - 1 ? smooth(s - i) : 0, best, S / c.n]; };

  // ---------------------------------------------------------------- piezas
  const E = o.eyes, eyeU = { uEC: { value: (E?.c || [[0, 0], [0, 0]]).map((p) => new THREE.Vector2(...p)) }, uEX: { value: [0, 1].map((i) => new THREE.Vector2(...(E?.x?.[i] || [E?.r?.[0] || 1, E?.r?.[0] || 1]))) }, uER: { value: new THREE.Vector2((E?.r?.[1] || 1) * (E?.low || 0.92), E?.r?.[1] || 1) }, uTh: { value: new THREE.Vector3(...(E?.lash || [5, 3, 6])) }, uEA: { value: E?.a || 0 }, uIC: { value: (E?.i || E?.c || [[0, 0], [0, 0]]).map((p) => new THREE.Vector2(...p)) }, uIR: { value: E?.ir || 1 }, uLid: { value: new THREE.Vector2() }, uGz: { value: new THREE.Vector2() }, uPu: { value: 0 }, uMC: { value: new THREE.Vector2(...(o.mouth?.c || [0, 0])) }, uMR: { value: new THREE.Vector2(...(o.mouth?.r || [1, 1])) }, uMo: { value: 1 } };
  const EYE = `uniform vec2 uEC[2],uIC[2],uEX[2],uER,uLid,uGz,uMC,uMR;uniform vec3 uTh;uniform float uEA,uIR,uPu,uMo;
    vec2 ojo(vec2 p,vec2 c,vec2 ic,vec2 rx,float lid){vec2 d=p-c;float cs=cos(uEA),sn=sin(uEA);vec2 q=vec2(cs*d.x+sn*d.y,cs*d.y-sn*d.x);float nx=q.x/(q.x<0.?rx.x:rx.y),ar=1.-nx*nx;
      if(ar>0.&&abs(lid)>.001){ar=sqrt(ar);float yT=-uER.y*ar,yB=uER.x*ar,tU=uTh.x*sqrt(ar),tL=uTh.y*ar,g=uTh.z,mv=lid*(yB-yT-tL),y=q.y,up=yT-tU-g; // la banda de pestañas baja entera; debajo se comprime el ojo, encima se estira solo una tira de piel
        if(y<yB&&y>up){float yN=yT+mv;
if(y>yN+tL)y=yB-(yB-y)*(yB-yT-tL)/max(yB-yN-tL,.05);
        else if(y>yN-tU)y-=mv;else y=up+(y-up)*g/max(g+mv,.5);}
        q.y=y;p=c+vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);}
      vec2 e=p-ic;float r=length(e)/uIR;p-=uGz*smoothstep(1.75,.7,r);p=mix(p,ic+(p-ic)*(1.-uPu),smoothstep(1.02,.1,r));return p;}
    #ifdef PIEL
    uniform vec4 uSO[2],uSA[2];uniform float uSS; // al cerrar el ojo se cambia de dibujo (casi abierto, a medias, cerrado). Cada uno trae su piel y, por delante, los mechones enteros
    void parpado(inout vec4 c,vec2 p,float lid,vec4 so,vec4 sa){if(lid<.14)return;vec2 d=p-so.xy;if(d.x<0.||d.y<0.||d.x>so.z||d.y>so.w)return;vec2 u=sa.xy+d*sa.zw+vec2(0.,uSS*(lid<.46?2.:lid<.82?1.:0.));vec4 b=textureGrad(uMap,vec2(u.x,1.-u.y),dFdx(p)*vec2(1.,-1.)*sa.zw,dFdy(p)*vec2(1.,-1.)*sa.zw);c=b+c*(1.-b.a);}
    #define LID(x) min(x,0.)
    #else
    #define LID(x) x
    #endif
    vec2 cara(vec2 p){p=ojo(p,uEC[0],uIC[0],uEX[0],LID(uLid.x));p=ojo(p,uEC[1],uIC[1],uEX[1],LID(uLid.y));vec2 m=p-uMC;float k=smoothstep(1.35,.55,length(m/uMR));p.y=uMC.y+m.y/mix(1.,uMo,k);return p;}`;
  const layers = o.layers.map((l, li) => {
    const AT = l.atlas || o.atlas, c = AT.p[l.cell || l.id], [ax, ay, aw, ah, X, Y, w, h] = c, step = l.step || 24, nx = Math.max(1, Math.round(w / step)), ny = Math.max(1, Math.round(h / step)), g = new THREE.PlaneGeometry(1, 1, nx, ny), n = g.attributes.position.count, rest = new Float32Array(n * 2), ch = [].concat(l.chain || []).map((id) => chains[id]), bind = [], bones = Object.entries(o.bones || {}).filter(([, b]) => !b.on || b.on.includes(l.id)).map(([id, b]) => ({ id, ...b, k: new Float32Array(n) }));
    for (let i = 0; i < n; i++) { const x = (rest[i * 2] = X + (g.attributes.position.getX(i) + 0.5) * w), y = (rest[i * 2 + 1] = Y + (0.5 - g.attributes.position.getY(i)) * h); bones.forEach((b) => { b.k[i] = b.w(x, y); }); if (ch.length) { let b = null; ch.forEach((cc, q) => { const e = bindTo(cc, x, y), k = cc.R ? smooth(1.15 - e[2] / cc.R) * smooth(e[3] * 5 + (cc.hold ?? 0)) * (l.pin ? smooth(Math.min(x - X, X + w - x, y - Y + 60, Y + h - y + 60) / l.pin) : 1) : 1; if (cc.R) { if (k > 0.001 && (!b || k > b[1])) b = [q, k, ...e]; } else if (!b || e[2] < b[4]) b = [q, 1, ...e]; }); bind.push(b); } }
    g.setAttribute('aP', new THREE.BufferAttribute(rest, 2)); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const u = { uMap: { value: l.map ? crudo(l.map) : map }, uO: { value: new THREE.Vector4(X, Y, aw / w / AT.w, ah / h / AT.h) }, uA: { value: new THREE.Vector2(ax / AT.w, ay / AT.h) }, uK: { value: 1 }, ...(l.face ? eyeU : {}), ...(l.face && AT.p.ojoA ? { uSS: { value: AT.ss / AT.h }, uSO: { value: ['ojoA', 'ojoB'].map((q) => new THREE.Vector4(...AT.p[q].slice(4))) }, uSA: { value: ['ojoA', 'ojoB'].map((q) => { const [x, y, cw, ch, , , pw, ph] = AT.p[q]; return new THREE.Vector4(x / AT.w, y / AT.h, cw / pw / AT.w, ch / ph / AT.h); }) } } : {}), ...(l.half ? { uHf: { value: new THREE.Vector3(...l.half) }, uUp: { value: 0 }, uLow: { value: 0 } } : {}), ...(l.uniforms || {}) };
    const m = l.material ? l.material(u) : new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D uMap;uniform vec4 uO;uniform vec2 uA;uniform float uK;varying vec2 vP;${l.face ? (AT.p.ojoA ? '\n#define PIEL\n' : '') + EYE : ''}${l.half ? 'uniform vec3 uHf;uniform float uUp,uLow;' : ''}void main(){vec2 p=vP;${l.face ? 'p=cara(p);' : ''}vec2 u=uA+(p-uO.xy)*uO.zw;vec4 c=textureGrad(uMap,vec2(u.x,1.-u.y),dFdx(vP)*vec2(1.,-1.)*uO.zw,dFdy(vP)*vec2(1.,-1.)*uO.zw)*uK;${l.face && AT.p.ojoA ? 'parpado(c,vP,uLid.x,uSO[0],uSA[0]);parpado(c,vP,uLid.y,uSO[1],uSA[1]);' : ''}${l.half ? 'c*=mix(uUp,uLow,smoothstep(-5.,5.,(vP.y-uHf.y)-(vP.x-uHf.x)*uHf.z));' : ''}gl_FragColor=c;}` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = li; scene.add(mesh); return { ...l, mesh, u, n, rest, ch, bind, bones, pos: g.attributes.position };
  });
  const byId = Object.fromEntries(layers.map((l) => [l.id, l]));

  // ---------------------------------------------------------------- pasada final: el dibujo recibe la luz de la escena
  const rt = o.target, cu = { uMap: { value: rt.texture }, uTime: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTop: { value: new THREE.Color(1, 1, 1) }, uLow: { value: new THREE.Color(1, 1, 1) }, uL: { value: new THREE.Vector2(0.7, 0.6) }, uRC: { value: new THREE.Color(0xffffff) }, uRK: { value: 0 }, uRW: { value: 0.012 }, uHC: { value: new THREE.Color(0xff5fb0) }, uHK: { value: 0 }, uSil: { value: 0 }, uSC: { value: new THREE.Color(0x1a0630) }, uBl: { value: new THREE.Vector2() }, uAl: { value: 1 }, uPi: { value: 0 }, uR: { value: aW / aH }, uZo: { value: new THREE.Vector3(0.5, 0.5, 0) }, uHo: { value: new THREE.Vector3() } };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(aW, aH), new THREE.ShaderMaterial({ uniforms: cu, transparent: true, depthWrite: false, depthTest: o.depth ?? true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D uMap;uniform vec3 uHo,uTint,uTop,uLow,uRC,uHC,uSC,uZo;uniform vec2 uL,uBl;uniform float uRK,uRW,uHK,uSil,uAl,uPi,uR;varying vec2 vUv;
      vec3 lin(vec3 c){return mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,step(c,vec3(.04045)));}
      void main(){vec4 c;float bl=dot(uBl,uBl);if(bl>1e-7||uZo.z>.001){c=vec4(0.);vec2 d=uBl+(uZo.xy-vUv)*uZo.z;float jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);for(int i=0;i<13;i++)c+=texture2D(uMap,vUv+d*((float(i)+jt)/13.-.5));c/=13.;}else c=texture2D(uMap,vUv);
      float a=c.a;vec3 k=lin(c.rgb/max(a,.001));k*=uTint*mix(uLow,uTop,smoothstep(.1,.85,vUv.y));k=mix(k,uSC,uSil);
      if(uRK>0.){vec2 w=uL*uRW*vec2(1.,uR);float e=1.-textureLod(uMap,vUv+w,2.5).a,s=1.-textureLod(uMap,vUv+w*2.2,5.).a;k+=uRC*uRK*(smoothstep(.45,.75,e)*.85+s*s*.35);}
      vec3 o=k*a;float al=a;if(uHK>0.){float h=textureLod(uMap,vUv,5.5).a*.6+textureLod(uMap,vUv,4.).a*.4;h*=(1.-a)*uHK;o+=uHC*h;}float ho=1.;if(uHo.z>0.){float h=length((vUv-uHo.xy)*vec2(uR,1.))/uHo.z;ho=smoothstep(1.,1.12,h);o=mix(o,vec3(1.5,.55,1.1),smoothstep(1.35,1.08,h)*.8*a);}if(uPi>0.)ho*=smoothstep(.03,uPi,vUv.y);gl_FragColor=vec4(o,al)*uAl*ho;}` }));
  plane.frustumCulled = false; plane.renderOrder = o.order ?? 0; const root = new THREE.Group(); plane.position.set(aX + aW / 2, -(aY + aH / 2), 0); root.add(plane);

  /** Dibuja el instante t. Devuelve la pose usada. Punto del dibujo → mundo con `at(x, y)`. */
  const saved = new THREE.Color(); let last = null;
  const draw = (t, f = {}) => {
    const P = (last = o.pose(t)); Object.values(chains).forEach((c) => solve(c, t, P)); if (f.lids) eyeU.uLid.value.set(...f.lids); if (f.gaze) eyeU.uGz.value.set(...f.gaze); if (f.pupil !== undefined) eyeU.uPu.value = f.pupil; if (f.mouth !== undefined) eyeU.uMo.value = f.mouth;
    for (const l of layers) {
      if (!l.mesh.visible) continue; const { rest, pos, n } = l, A = pos.array;
      for (let i = 0; i < n; i++) {
        let x = rest[i * 2], y = rest[i * 2 + 1]; const b = l.bind[i];
        for (const bn of l.bones) { const k = bn.k[i], a = P.bones[bn.id]; if (k && a) { turn(x, y, bn.p[0], bn.p[1], a * k); x = out[0]; y = out[1]; } }
        if (b) {
          const c = l.ch[b[0]], q = b[3], i0 = b[2], put = (j) => { const px = c.pts[j][0], py = c.pts[j][1], cs = Math.cos(c.a[j]), s = Math.sin(c.a[j]); return [c.J[j * 2] + (x - px) * cs - (y - py) * s, c.J[j * 2 + 1] + (x - px) * s + (y - py) * cs]; }, p0 = put(i0), p1 = q ? put(i0 + 1) : p0, X = lerp(p0[0], p1[0], q), Y = lerp(p0[1], p1[1], q);
          if (b[1] >= 0.999) { x = X; y = Y; } else { (l.bind0 === 'fix' ? ((out[0] = x), (out[1] = y)) : l.bind0 === 'body' ? bodyT(x, y, P) : headT(x, y, P)); x = lerp(out[0], X, b[1]); y = lerp(out[1], Y, b[1]); }
        } else if (l.to === 'head') { headT(x, y, P); x = out[0]; y = out[1]; } else if (l.to !== 'fix') { bodyT(x, y, P); x = out[0]; y = out[1]; }
        if (l.warp) { l.warp(x, y, P, out, rest[i * 2], rest[i * 2 + 1]); x = out[0]; y = out[1]; }
        A[i * 3] = x; A[i * 3 + 1] = y;
      }
      pos.needsUpdate = true;
    }
    const old = renderer.getRenderTarget(), al = renderer.getClearAlpha(); renderer.getClearColor(saved); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.setClearColor(saved, al); return P;
  };
  const V = new THREE.Vector3();
  return { root, plane, u: cu, eye: eyeU, layers: byId, draw, chains, get pose() { return last; }, at: (x, y, v = V) => { root.updateWorldMatrix(true, false); return root.localToWorld(v.set(x, -y, 0)); }, head: (x, y) => { headT(x, y, last); return [out[0], out[1]]; }, body: (x, y) => { bodyT(x, y, last); return [out[0], out[1]]; }, dispose() { layers.forEach((l) => { l.mesh.geometry.dispose(); l.mesh.material.dispose(); }); } };
}

/** Lienzo donde se fotografían los acetatos (uno para todas las tomas: nunca se ven dos a la vez) */
export const lienzo = (w = 1536, h = 2048) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });

/** Parpadeo natural: 2 fotogramas de bajada, 2 cerrado, 4 de subida. Devuelve 0 (abierto) … 1 (cerrado) */
export const parpadeo = (t, a) => { const f = (t - a) * 24; return f < 0 || f > 8 ? 0 : f < 2 ? smooth(f / 2) : f < 4 ? 1 : 1 - smooth((f - 4) / 4); };
