// Caja de herramientas de las Escenas MVP: curvas de movimiento, partículas en GPU, letras 3D, foto, gemas, luces.
// Todo se calcula a partir del tiempo t de la escena (sin estado acumulado), así se puede pausar, saltar o repetir.
import * as THREE from '/vendor/three/build/three.module.js';
import { TextGeometry } from '/vendor/three/examples/jsm/geometries/TextGeometry.js';

export { THREE };

// Letras con trazos solapados (la X de Baloo 2): three descarta el contorno que cree contenido en otro y la letra sale coja. Aquí se le devuelve.
if (!THREE.ShapePath.prototype.sinPerdidas) {
  const base = THREE.ShapePath.prototype.toShapes, dentro = (p, g) => { let k = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) if ((g[i].y > p.y) !== (g[j].y > p.y) && p.x < ((g[j].x - g[i].x) * (p.y - g[i].y)) / (g[j].y - g[i].y) + g[i].x) k = !k; return k; };
  THREE.ShapePath.prototype.sinPerdidas = true;
  THREE.ShapePath.prototype.toShapes = function toShapes(...a) {
    const out = base.apply(this, a), used = out.reduce((n, s) => n + 1 + s.holes.length, 0);
    if (used >= this.subPaths.length) return out;
    const key = (c) => c.map((q) => `${q.type}${q.getPoint(0).x.toFixed(4)},${q.getPoint(0).y.toFixed(4)}`).sort().join(), have = new Set(); out.forEach((s) => [s, ...s.holes].forEach((c) => have.add(key(c.curves))));
    for (const sub of this.subPaths) {
      const pts = sub.getPoints(); if (pts.length < 3 || have.has(key(sub.curves))) continue;
      if (out.some((s) => { const g = s.getPoints(); return pts.every((p) => dentro(p, g)); })) continue; // de verdad está dentro: sobra
      const s = new THREE.Shape(); s.curves = sub.curves; s.autoClose = sub.autoClose; s.currentPoint = sub.currentPoint; out.push(s);
    }
    return out;
  };
}

// ---------------------------------------------------------------- movimiento
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const E = {
  lin: (x) => x,
  in2: (x) => x * x,
  out2: (x) => 1 - (1 - x) * (1 - x),
  in3: (x) => x * x * x,
  out3: (x) => 1 - Math.pow(1 - x, 3),
  io: (x) => x * x * (3 - 2 * x),
  io3: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  inExpo: (x) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10)),
  outBack: (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2),
  elastic: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3.2)) + 1),
  bounce: (x) => {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  }
};
// Avance 0→1 entre los segundos a y b
export const seg = (t, a, b, ease = E.io) => ease(clamp01((t - a) / (b - a)));
// Golpe que aparece de golpe en t0 y se apaga con decaimiento k
export const hit = (t, t0, k = 5) => (t < t0 ? 0 : Math.exp(-(t - t0) * k));

// Peso: sigue a fn como un objeto con masa unido por un resorte. Llega tarde, se pasa un poco y se asienta. f: rapidez (Hz) · z: freno (0.3 rebota, 1 no)
const SPRINGS = new Map();
export function springy(fn, t, f = 2, z = 0.45) {
  const key = f + '|' + z; let s = SPRINGS.get(key);
  if (!s) {
    const w = Math.PI * 2 * f, wd = w * Math.sqrt(Math.max(1e-3, 1 - z * z)), T = 3.4 / (z * w), n = 22; s = []; let sum = 0;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * T, h = Math.exp(-z * w * a) * Math.sin(wd * a); s.push([a, h]); sum += h; }
    for (const q of s) q[1] /= sum; SPRINGS.set(key, s);
  }
  let v = 0; for (const [a, h] of s) v += fn(t - a) * h; return v;
}
// Vaivén que no se repite y respiración (entra más rápido de lo que sale), para que nada parezca un péndulo
export const drift = (t, s = 0) => Math.sin(t * 1.13 + s * 5.1) * 0.5 + Math.sin(t * 0.71 + s * 2.3) * 0.35 + Math.sin(t * 1.97 + s * 9.7) * 0.15;
export const breathe = (t, T = 3.4) => { const p = (((t / T) % 1) + 1) % 1, u = p < 0.4 ? p / 0.4 : 1 - (p - 0.4) / 0.6; return u * u * (3 - 2 * u); };
// Mirada de animal: gira rápido, se queda quieto un momento y vuelve a girar
export const glance = (t, s = 0, T = 1.9) => { const at = (u) => { const i = Math.floor(u / T), h = Math.sin(i * 91.7 + s * 47.3) * 43758.5; return (h - Math.floor(h)) * 2 - 1; }; return springy(at, t, 1.5, 0.62); };

export function seeded(seed = 7) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const GLSL_NOISE = /* glsl */ `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
`;

// ---------------------------------------------------------------- partículas flotantes (brasas, nieve, burbujas, polvo)
const SHAPES = { dot: 0, spark: 1, snow: 2, bubble: 3, star: 4, streak: 5, ink: 6, rock: 7 };

const POINT_FRAG = /* glsl */ `
uniform float uAlpha,uTime; varying vec3 vC; varying float vA; varying vec2 vDir; varying float vS;
void main(){
  vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float a=0.; vec3 c=vC; float r=length(p);
  #if SHAPE==0
    a=smoothstep(1.,0.,r); a*=a;
  #elif SHAPE==1
    float core=smoothstep(.35,0.,r); a=core+pow(max(0.,1.-r),3.)*.55; c=mix(c,vec3(1.,.96,.86),core*.8);
  #elif SHAPE==2
    float an=atan(p.y,p.x)+vS*6.; float br=.62+.38*abs(cos(an*3.)); a=smoothstep(br,br-.35,r)*(.55+.45*smoothstep(.0,.5,r));
  #elif SHAPE==3
    float ring=smoothstep(1.,.93,r)*smoothstep(.68,.92,r); float hl=smoothstep(.24,.0,length(p-vec2(-.4,.42)));
    a=ring*.8+hl*.95+smoothstep(1.,.96,r)*.07; c=mix(c,vec3(1.),hl);
  #elif SHAPE==4
    float g=max(0.,1.-r); float cr=max(0.,1.-abs(p.x)*9.)*g+max(0.,1.-abs(p.y)*9.)*g; a=pow(g,4.)*1.3+cr*.7; c=mix(c,vec3(1.),pow(g,6.));
  #elif SHAPE==5
    vec2 d=normalize(vDir+1e-5); vec2 q=vec2(dot(p,d),dot(p,vec2(-d.y,d.x))); a=smoothstep(1.,.0,length(q*vec2(1.,7.))); a*=a*1.4; c=mix(c,vec3(1.,.97,.9),a*.5);
  #elif SHAPE==7
    float g=vS*40.+uTime*(vS-.5)*16.; p=mat2(cos(g),sin(g),-sin(g),cos(g))*p; float m=-9.,k=0.;
    for(int i=0;i<6;i++){float f=float(i),an=f*1.047+sin(f*7.+vS*60.)*.45,h=.55+.3*fract(sin(f*3.7+vS*91.)*43.);float d=dot(p,vec2(cos(an),sin(an)))/h;if(d>m){m=d;k=an-g;}}
    a=smoothstep(1.,.93,m); c*=(.75+.6*sin(k+.6))*(m<.42?1.45:1.);
  #else
    float w=.72+.2*sin(atan(p.y,p.x)*3.+vS*40.)+.08*sin(atan(p.y,p.x)*7.+vS*90.); a=smoothstep(w,w-.12,r);
  #endif
  a*=vA*uAlpha; if(a<.004)discard;
  gl_FragColor=vec4(c,a);
}`;

function pointMaterial(vert, uniforms, shape, additive) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uPx: { value: 1 }, ...uniforms },
    defines: { SHAPE: SHAPES[shape] ?? 0 },
    vertexShader: vert,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
}

export function motes(o = {}) {
  const { count = 200, box = [12, 12, 6], center = [0, 0, 0], vel = [0, 0.6, 0], size = [0.05, 0.16], colors = [0xffffff], gain = 1,
    shape = 'dot', additive = true, sway = 0.3, twinkle = 0.5, seed = 3 } = o;
  const rnd = seeded(seed);
  const pos = new Float32Array(count * 3), sd = new Float32Array(count * 4), col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    pos.set([rnd() * box[0], rnd() * box[1], rnd() * box[2]], i * 3);
    sd.set([rnd(), rnd(), rnd(), lerp(size[0], size[1], Math.pow(rnd(), 2))], i * 4);
    c.set(colors[Math.floor(rnd() * colors.length)]);
    col.set([c.r * gain, c.g * gain, c.b * gain], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(sd, 4));
  g.setAttribute('aC', new THREE.BufferAttribute(col, 3));
  const m = pointMaterial(/* glsl */ `
    attribute vec4 aS; attribute vec3 aC; uniform float uTime,uPx,uSway,uTw; uniform vec3 uBox,uVel; varying vec3 vC; varying float vA; varying vec2 vDir; varying float vS;
    void main(){
      vec3 v=uVel*(.55+aS.y*.9); vec3 p=mod(position+v*uTime,uBox);
      vec3 e=smoothstep(vec3(0.),uBox*.12,p)*smoothstep(uBox,uBox*.88,p); vA=e.x*e.y*e.z;
      p-=uBox*.5; p.x+=sin(uTime*(.6+aS.x)+aS.z*40.)*uSway; p.z+=cos(uTime*(.5+aS.y)+aS.x*40.)*uSway;
      vA*=1.-uTw+uTw*(.5+.5*sin(uTime*(2.+aS.x*5.)+aS.y*50.));
      vC=aC; vS=aS.x; vDir=uVel.xy; vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=max(1.,aS.w*uPx/-mv.z); gl_Position=projectionMatrix*mv;
    }`, { uBox: { value: new THREE.Vector3(...box) }, uVel: { value: new THREE.Vector3(...vel) }, uSway: { value: sway }, uTw: { value: twinkle } }, shape, additive);
  const mesh = new THREE.Points(g, m);
  mesh.position.set(...center);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.order ?? 20;
  return mesh;
}

// Explosiones: cada emisor {t, p:[x,y,z], n} suelta n partículas en el segundo t
export function burst(o = {}) {
  const { emitters = [{ t: 0, p: [0, 0, 0], n: 80 }], speed = [2, 8], dir = null, spread = 1, gravity = -4, drag = 1.6, life = [0.6, 1.6], size = [0.06, 0.2],
    colors = [0xffffff], gain = 1, shape = 'spark', additive = true, flat = 0, seed = 9, stagger = 0.08 } = o;
  const count = emitters.reduce((s, e) => s + e.n, 0);
  const rnd = seeded(seed);
  const pos = new Float32Array(count * 3), vel = new Float32Array(count * 3), inf = new Float32Array(count * 4), col = new Float32Array(count * 3);
  const c = new THREE.Color(), v = new THREE.Vector3(), d = dir ? new THREE.Vector3(...dir).normalize() : null;
  let i = 0;
  for (const e of emitters) {
    for (let k = 0; k < e.n; k++, i++) {
      v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      if (d) v.multiplyScalar(spread).add(d).normalize();
      v.z *= 1 - flat;
      v.multiplyScalar(lerp(speed[0], speed[1], Math.pow(rnd(), 1.4)) * (e.k || 1));
      const sx = e.w || 0;
      pos.set([e.p[0] + (rnd() - 0.5) * sx, e.p[1] + (rnd() - 0.5) * (e.h || 0), e.p[2]], i * 3);
      vel.set([v.x, v.y, v.z], i * 3);
      inf.set([e.t + rnd() * (e.st ?? stagger), lerp(life[0], life[1], rnd()), lerp(size[0], size[1], Math.pow(rnd(), 2)), rnd()], i * 4);
      c.set(colors[Math.floor(rnd() * colors.length)]);
      col.set([c.r * gain, c.g * gain, c.b * gain], i * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aV', new THREE.BufferAttribute(vel, 3));
  g.setAttribute('aI', new THREE.BufferAttribute(inf, 4));
  g.setAttribute('aC', new THREE.BufferAttribute(col, 3));
  const m = pointMaterial(/* glsl */ `
    attribute vec3 aV,aC; attribute vec4 aI; uniform float uTime,uPx,uG,uDrag; varying vec3 vC; varying float vA; varying vec2 vDir; varying float vS;
    void main(){
      float a=uTime-aI.x, k=a/aI.y; vC=aC; vS=aI.w; vA=0.; gl_PointSize=0.; gl_Position=vec4(2.,2.,2.,1.); vDir=aV.xy;
      if(a>0.&&k<1.){
        float f=(1.-exp(-uDrag*a))/uDrag; vec3 p=position+aV*f; p.y+=.5*uG*a*a;
        vec3 vv=aV*exp(-uDrag*a); vv.y+=uG*a; vDir=vv.xy; vA=smoothstep(0.,.06,k)*pow(max(0.,1.-k),1.3);
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=max(1.,aI.z*uPx/-mv.z*(1.-.35*k)); gl_Position=projectionMatrix*mv;
      }
    }`, { uG: { value: gravity }, uDrag: { value: drag } }, shape, additive);
  const mesh = new THREE.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.order ?? 24;
  return mesh;
}

// Láminas que giran en 3D: pétalos, confeti, hojas, trocitos de piedra
export function flakes(o = {}) {
  const { count = 90, box = [10, 13, 7], center = [0, 0, 0], vel = [0.35, -0.9, 0], size = [0.12, 0.3], colors = [0xffb3cf, 0xff7aa8], shape = 'petal', spin = 1.6, glow = 0, seed = 5, sway = 0.5 } = o;
  const rnd = seeded(seed);
  const base = new THREE.PlaneGeometry(1, 1, 3, 3);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.setAttribute('uv', base.attributes.uv);
  const off = new Float32Array(count * 3), sd = new Float32Array(count * 4), col = new Float32Array(count * 3), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    off.set([rnd() * box[0], rnd() * box[1], rnd() * box[2]], i * 3);
    sd.set([rnd(), rnd(), rnd(), lerp(size[0], size[1], rnd())], i * 4);
    c.set(colors[Math.floor(rnd() * colors.length)]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 3));
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4));
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(col, 3));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uBox: { value: new THREE.Vector3(...box) }, uVel: { value: new THREE.Vector3(...vel) }, uSpin: { value: spin }, uGlow: { value: glow }, uSway: { value: sway } },
    defines: { SHAPE: { petal: 0, rect: 1, leaf: 2, shard: 3 }[shape] ?? 0 },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aO,aC; attribute vec4 aS; uniform float uTime,uSpin,uSway; uniform vec3 uBox,uVel; varying vec2 vUv; varying vec3 vC; varying float vL,vA;
      mat3 rot(vec3 a,float g){a=normalize(a);float s=sin(g),c=cos(g),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s,o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s,o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
      void main(){
        vUv=uv; vC=aC; vec3 q=position*aS.w; 
        #if SHAPE==0||SHAPE==2
        q.z+=(q.x*q.x+q.y*q.y)/aS.w*.7;
        #endif
        mat3 R=rot(vec3(aS.x-.5,aS.y-.5,aS.z-.4),uTime*uSpin*(.5+aS.x)+aS.y*30.);
        vec3 n=R*vec3(0.,0.,1.); vL=.58+.42*abs(n.z)+.12*n.y;
        vec3 p=mod(aO+uVel*(.6+aS.z*.8)*uTime,uBox); vec3 e=smoothstep(vec3(0.),uBox*.1,p)*smoothstep(uBox,uBox*.9,p); vA=e.x*e.y*e.z;
        p-=uBox*.5; p.x+=sin(uTime*(.7+aS.y)+aS.x*30.)*uSway; p.z+=cos(uTime*(.5+aS.x)+aS.y*30.)*uSway*.6;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+R*q,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha,uGlow; varying vec2 vUv; varying vec3 vC; varying float vL,vA;
      void main(){ vec2 p=vUv*2.-1.; float a=1.; vec3 c=vC;
        #if SHAPE==0
          float w=.62*sqrt(max(0.,1.-p.y*p.y))*(.75+.25*p.y); float notch=smoothstep(.0,.12,length(p-vec2(0.,1.02))-.16); a=smoothstep(w,w-.08,abs(p.x))*notch; c=mix(c,vec3(1.),.35*smoothstep(-.4,1.,p.y)); c*=.9+.1*smoothstep(0.,.05,abs(p.x));
        #elif SHAPE==2
          float w=.42*(1.-p.y*p.y); a=smoothstep(w,w-.06,abs(p.x)); c*=.8+.2*smoothstep(0.,.05,abs(p.x));
        #elif SHAPE==3
          a=step(abs(p.x)*.9+abs(p.y+.2*p.x)*.8,.8);
        #endif
        a*=vA*uAlpha; if(a<.02)discard; gl_FragColor=vec4(c*vL*(1.+uGlow),a); }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(...center);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.order ?? 18;
  return mesh;
}

// ---------------------------------------------------------------- luces y ondas
export function glow({ color = 0xffffff, size = 4, gain = 1, power = 2.2, order = 2 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(gain) }, uAlpha: { value: 1 }, uP: { value: power } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 uC;uniform float uAlpha,uP;varying vec2 vUv;void main(){float a=pow(max(0.,1.-length(vUv)),uP)*uAlpha;gl_FragColor=vec4(uC*a,a);}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  mesh.renderOrder = order;
  return mesh;
}

export function shockRing({ color = 0xffffff, size = 12, gain = 1.4, width = 0.09, order = 22 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(gain) }, uP: { value: 0 }, uW: { value: width } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${GLSL_NOISE} uniform vec3 uC;uniform float uP,uW;varying vec2 vUv;void main(){float r=length(vUv);float an=atan(vUv.y,vUv.x);float d=r-uP*.95+.02*vn(vec2(an*4.,uP*5.));
      float a=smoothstep(uW,0.,abs(d))+.35*smoothstep(uW*4.,0.,-d)*step(d,0.);a*=(1.-uP)*step(.001,uP)*smoothstep(1.,.9,r);gl_FragColor=vec4(uC*a,a);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
  mesh.renderOrder = order;
  mesh.userData.at = (t, t0, dur = 0.9) => { m.uniforms.uP.value = t < t0 || t > t0 + dur ? 0 : E.out3((t - t0) / dur); mesh.visible = m.uniforms.uP.value > 0; };
  return mesh;
}

// Abanico de rayos de luz desde arriba (haz volumétrico)
export function lightShafts({ color = 0xffe7a8, w = 12, h = 14, gain = 0.8, spread = 0.75, beams = 9, order = 4, speed = 0.12 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(gain) }, uTime: { value: 0 }, uAlpha: { value: 1 }, uS: { value: spread }, uB: { value: beams }, uV: { value: speed } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${GLSL_NOISE} uniform vec3 uC;uniform float uTime,uAlpha,uS,uB,uV;varying vec2 vUv;void main(){
      float y=1.-vUv.y; float x=(vUv.x-.5)/(.08+y*uS); float b=vn(vec2(x*uB+3.,uTime*uV))*.65+vn(vec2(x*uB*2.3-uTime*uV*1.7,9.))*.35;
      b=smoothstep(.42,.95,b); float a=b*smoothstep(.5,.2,abs(x))*smoothstep(1.,.25,y)*smoothstep(0.,.06,y)*uAlpha; gl_FragColor=vec4(uC*a,a);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.renderOrder = order;
  return mesh;
}

// ---------------------------------------------------------------- formas
export function heartPoints(n = 48, w = 2) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    pts.push(new THREE.Vector2((x / 32) * w, ((y + 2.4) / 32) * w));
  }
  return pts;
}
export const circlePoints = (n = 64, w = 2, h = w) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return new THREE.Vector2(Math.sin(a) * w * 0.5, Math.cos(a) * h * 0.5);
});

// Corona de facetas de gema entre dos contornos (tallado tipo joya). rings: [{k: escala, z}], de fuera hacia dentro
export function gemRing(points, rings) {
  const n = points.length, v = [];
  const at = (r, i) => {
    const p = points[((i % n) + n) % n], q = points[(((i + 1) % n) + n) % n];
    const odd = r.half ? 0.5 : 0;
    return [lerp(p.x, q.x, odd) * r.k, (lerp(p.y, q.y, odd) + (r.dy || 0)) * r.k, r.z];
  };
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r], b = rings[r + 1];
    for (let i = 0; i < n; i++) {
      const s = (a.half ? 1 : 0) - (b.half ? 1 : 0);
      if (s === 0) v.push(...at(a, i), ...at(b, i), ...at(a, i + 1), ...at(a, i + 1), ...at(b, i), ...at(b, i + 1));
      else if (s < 0) v.push(...at(a, i), ...at(b, i), ...at(a, i + 1), ...at(a, i + 1), ...at(b, i), ...at(b, i + 1));
      else v.push(...at(a, i), ...at(b, i + 1), ...at(a, i + 1), ...at(a, i), ...at(b, i), ...at(b, i + 1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  // Orientar todas las caras hacia fuera/cámara
  const nr = g.attributes.normal, ps = g.attributes.position;
  for (let i = 0; i < nr.count; i += 3) {
    const cz = nr.getZ(i), back = (ps.getZ(i) + ps.getZ(i + 1) + ps.getZ(i + 2)) / 3 < 0;
    if ((cz < 0 && !back) || (cz > 0 && back)) {
      for (let k = 0; k < 3; k++) nr.setXYZ(i + k, -nr.getX(i + k), -nr.getY(i + k), -nr.getZ(i + k));
      const x = ps.getX(i + 1), y = ps.getY(i + 1), z = ps.getZ(i + 1); // y también el sentido del triángulo, o el oro no se vería
      ps.setXYZ(i + 1, ps.getX(i + 2), ps.getY(i + 2), ps.getZ(i + 2)); ps.setXYZ(i + 2, x, y, z);
    }
  }
  return g;
}

// Figura pintada con volumen real: malla densa levantada con su mapa de profundidad (para plumas y detalles finísimos)
export function reliefCutout(tex, depth, { size = 1, relief = 0.3, seg = 110, metalness = 0.4, roughness = 0.42, normal = 1.1, ...o } = {}) {
  const img = tex.image, w = img.width, h = img.height, k = size / Math.max(w, h), cv = document.createElement('canvas'), N = 256;
  cv.width = cv.height = N;
  const x = cv.getContext('2d', { willReadFrequently: true });
  x.drawImage(depth.image, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data, g = new THREE.PlaneGeometry(w * k, h * k, seg, seg), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) p.setZ(i, (d[(Math.min(N - 1, Math.round((1 - uv.getY(i)) * (N - 1))) * N + Math.min(N - 1, Math.round(uv.getX(i) * (N - 1)))) * 4] / 255 - 0.5) * relief * size);
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, metalness, roughness, clearcoat: 0.35, clearcoatRoughness: 0.25, ...o });
  if (normal) {
    const c2 = document.createElement('canvas'); c2.width = c2.height = 768;
    const y = c2.getContext('2d', { willReadFrequently: true }); y.fillStyle = '#555'; y.fillRect(0, 0, 768, 768); y.drawImage(img, 0, 0, 768, 768);
    m.normalMap = normalFromHeight(c2, 0.85); m.normalScale.setScalar(normal);
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------- foto
export const REVEAL = { burn: 0, radial: 1, up: 2, diag: 3, shards: 4 };

export function photoMesh(photo, { shape = 'circle', w = 2, h = w, reveal = 'burn', edge = 0xffaa44, edgeGain = 2.4, bulge = 0, zoom = 1, offY = 0, points = null } = {}) {
  let geo;
  if (shape === 'circle' || shape === 'oval') {
    geo = new THREE.CircleGeometry(0.5, 72);
    if (bulge) {
      geo = new THREE.SphereGeometry(0.5, 48, 32, 0, Math.PI * 2, 0, Math.PI / 2);
      geo.rotateX(Math.PI / 2);
      geo.scale(1, 1, bulge);
    }
    geo.scale(w, h, bulge ? w : 1);
  } else {
    const pts = points || (shape === 'heart' ? heartPoints(72, w) : [new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2), new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(-w / 2, h / 2)]);
    geo = new THREE.ShapeGeometry(new THREE.Shape(pts), 12);
  }
  geo.computeBoundingBox();
  const bb = geo.boundingBox, bw = bb.max.x - bb.min.x, bh = bb.max.y - bb.min.y, p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const ia = photo.aspect || 1, ga = bw / bh;
  const kx = ga > ia ? 1 : ga / ia, ky = ga > ia ? ia / ga : 1;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) - bb.min.x) / bw - 0.5, v = (p.getY(i) - bb.min.y) / bh - 0.5;
    uv[i * 2] = 0.5 + (u * kx) / zoom;
    uv[i * 2 + 1] = 0.5 + (v * ky) / zoom + offY;
  }
  const local = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { local[i * 2] = ((p.getX(i) - bb.min.x) / bw) * 2 - 1; local[i * 2 + 1] = ((p.getY(i) - bb.min.y) / bh) * 2 - 1; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aL', new THREE.BufferAttribute(local, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: photo.texture }, uReveal: { value: 1 }, uTime: { value: 0 }, uEdge: { value: new THREE.Color(edge).multiplyScalar(edgeGain) },
      uSheen: { value: -2 }, uSheenC: { value: new THREE.Color(1, 1, 1) }, uLight: { value: 1 }, uTone: { value: 0 }, uToneA: { value: new THREE.Color(0x120804) }, uToneB: { value: new THREE.Color(0xffd27a) },
      uFrost: { value: 0 }, uAdd: { value: new THREE.Color(0, 0, 0) }, uRim: { value: 0.35 }
    },
    defines: { MODE: REVEAL[reveal] ?? 0 },
    transparent: true, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aL;varying vec2 vUv,vL;void main(){vUv=uv;vL=aL;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${GLSL_NOISE}
      uniform sampler2D uMap;uniform float uReveal,uTime,uSheen,uLight,uTone,uFrost,uRim;uniform vec3 uEdge,uSheenC,uToneA,uToneB,uAdd;varying vec2 vUv,vL;
      void main(){
        vec2 uv=vUv; float fr=0.;
        if(uFrost>.001){ float n=fbm(vL*5.+3.); fr=smoothstep(1.-uFrost*1.25,1.15-uFrost*.9,n*.55+length(vL)*.6); uv+=(vec2(vn(vL*22.),vn(vL*22.+9.))-.5)*.05*fr; }
        vec3 c=texture2D(uMap,uv).rgb; float g=dot(c,vec3(.3,.59,.11));
        c=mix(c,mix(uToneA,uToneB,smoothstep(0.,.75,g)),uTone);
        c=mix(c,vec3(.72,.9,1.)*(.55+.6*g)+.12,fr*.86);
        c*=uLight*(1.-uRim*smoothstep(.72,1.05,length(vL)));
        float s=vL.x*.8+vL.y*.45-uSheen; c+=uSheenC*(smoothstep(.22,0.,abs(s))*.34+smoothstep(.05,0.,abs(s+.34))*.18);
        c+=uAdd;
        float m; float r=length(vL);
        #if MODE==0
          m=fbm(vL*2.6+7.)*.75+r*.3;
        #elif MODE==1
          m=r*.92+.06*vn(vL*8.);
        #elif MODE==2
          m=(vL.y*.5+.5)*.85+.12*fbm(vL*4.);
        #elif MODE==3
          m=(vL.x+vL.y)*.25+.5+.05*fbm(vL*5.);
        #else
          vec2 q=vL*3.5; vec2 id=floor(q+vec2(vn(q*1.3)*1.2,vn(q*1.3+5.)*1.2)); m=h21(id)*.6+r*.3;
        #endif
        float k=uReveal*1.25-.08; float d=k-m; if(d<0.)discard;
        float e=smoothstep(.09,0.,d)*step(uReveal,.999); c=mix(c,uEdge,e);
        gl_FragColor=vec4(c,1.);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 8;
  mesh.userData.u = mat.uniforms;
  return mesh;
}

// ---------------------------------------------------------------- letras 3D
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
export const graphemes = (s) => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s));
export const isEmoji = (g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g);

const CODES = { smile: '😊', happy: '😄', angry: '😠', cry: '😭', embarrassed: '😳', surprised: '😲', wronged: '🥺', shout: '😱', flushed: '😳', yummy: '😋', complacent: '😌', drool: '🤤', scream: '😱', weep: '😭', speechless: '😶', funnyface: '🤪', laughwithtears: '😂', wicked: '😈', facewithrollingeyes: '🙄', sulk: '😒', thinking: '🤔', lovely: '🥰', greedy: '🤑', wow: '🤩', joyful: '😆', hehe: '😏', slap: '👋', tears: '😢', stun: '😵', cute: '🥰', blink: '😉', disdain: '😒', astonish: '😲', rage: '😡', cool: '😎', excited: '🤩', proud: '😤', smileface: '😊', evil: '😈', angel: '😇', laugh: '😂', pride: '😌', nap: '😴', loveface: '😍', awkward: '😅', shock: '😨', heart: '❤️', rose: '🌹', fire: '🔥' };
// Letras de adorno de los nombres («ᴍᴀʀɪᴀ», «𝓥𝓪𝓵»): las fuentes no las traen; pasadas a su letra normal llevan el mismo dibujo que el resto
const VERSAL = Object.fromEntries([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ'].map((c, i) => [c, 'ABCDEFGHIJKLMNOPQRSTUVWYZ'[i]]));
const llanas = (s) => s.replace(/[\u{1D400}-\u{1D7FF}\uFF01-\uFF5E\u24B6-\u24E9]/gu, (c) => c.normalize('NFKC')).replace(/[\u1D00-\u1D22\uA730\uA731\u0262\u026A\u0274\u0280\u028F\u0299\u029C\u029F]/g, (c) => VERSAL[c] || c);

/** Deja un texto que se pueda dibujar: sin invisibles ni controles, con los códigos de TikTok hechos emoji y nunca vacío. */
export function cleanName(raw, fallback = 'MVP') {
  const s = llanas(String(raw ?? '')).normalize('NFC').replace(/\[([a-z]+)\]/gi, (m, c) => CODES[c.toLowerCase()] || m).replace(/&(amp|lt|gt|quot|#39);/g, (m, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[c])
    .replace(/[\u2800\u3000\u00a0\t\r\n]/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff0-\uffff]/g, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim();
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(s)) return fallback;
  const g = graphemes(s);
  return g.length > 40 ? g.slice(0, 39).join('').trim() + '…' : s;
}

/** Reparte un nombre en una o dos líneas parejas sin perder ninguna letra. Corta donde menos se nota: espacio, signo, emoji, mayúscula. */
export function splitName(name, max = 12) {
  const clean = cleanName(name), g = graphemes(clean), n = g.length;
  if (n <= max) return [clean];
  let best = 0, cost = Infinity;
  for (let i = 1; i < n; i++) {
    const a = g[i - 1], b = g[i];
    const ugly = a === ' ' || b === ' ' ? 0 : /[_.\-•·|~]/.test(a) || isEmoji(a) || isEmoji(b) ? 1.5 : /\p{Ll}\p{Lu}|\p{L}\p{N}|\p{N}\p{L}/u.test(a + b) ? 3 : 9;
    if (ugly === 9 && n <= max * 1.7) continue; // una sola palabra se lee mejor entera y un poco más chica
    const c = Math.abs(i - n / 2) + ugly;
    if (c < cost) { cost = c; best = i; }
  }
  // Un trocito suelto en su propia línea se ve peor que todo junto
  if (!best || (Math.min(best, n - best) < 3 && n <= max * 1.7)) return [clean];
  return [g.slice(0, best).join('').trim(), g.slice(best).join('').trim()];
}

function paintGradient(geo, stops, y0, y1) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = clamp01((p.getY(i) - y0) / (y1 - y0)) * (stops.length - 1), j = Math.min(stops.length - 2, Math.floor(k));
    a.set(stops[j]); b.set(stops[j + 1]); a.lerp(b, k - j);
    c.set([a.r, a.g, a.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

/**
 * Letras 3D sueltas (una malla por letra) para poder animarlas una a una.
 * Acepta emojis y alfabetos que la fuente no tiene: esas letras se dibujan en capas con la fuente del sistema.
 * Devuelve un grupo centrado con group.userData.letters = [{ holder, x, y, i, n, w }].
 */
export function letters3D(lines, { font, material, sideMaterial = null, size = 1, depth = 0.22, bevel = 0.035, bevelSeg = 3, maxW = 5.4, maxH = 1.5, tracking = 0.03, lineGap = 1.22, gradient = null, upper = true, colorFor = null, perLetter = false, paint = null, fat = 0, edge = null } = {}) {
  const group = new THREE.Group(), list = [];
  const res = font.data.resolution, k = size / res;
  const cache = new Map();
  const rows = (Array.isArray(lines) ? lines : [lines]).map((raw) => {
    let s = String(raw);
    const has = (str) => graphemes(str).every((g) => g === ' ' || font.data.glyphs[g]);
    if (!has(s)) { const n = s.normalize('NFKC'); if (n) s = n; }
    if (upper) s = graphemes(s).map((g) => (isEmoji(g) ? g : g.toLocaleUpperCase('es'))).join('');
    let x = 0;
    const cells = graphemes(s).map((g) => {
      const gl = font.data.glyphs[g];
      const adv = g === ' ' ? size * 0.34 : gl ? gl.ha * k + fat * size * 1.4 : size * 0.98; // fat: engorda el trazo de las fuentes finas
      const cell = { g, ok: Boolean(gl), x: x + adv / 2, adv };
      x += adv + tracking * size;
      return cell;
    });
    return { cells, w: Math.max(0.01, x - tracking * size) };
  });
  const cap = size * 0.72;
  const total = rows.reduce((s, r) => s + r.cells.filter((c) => c.g !== ' ').length, 0);
  const widest = Math.max(...rows.map((r) => r.w));
  const hTot = cap + (rows.length - 1) * size * lineGap;
  const fit = Math.min(maxW / widest, maxH / hTot);
  let i = 0;
  rows.forEach((row, ri) => {
    const y = (hTot / 2 - cap) - ri * size * lineGap;
    for (const c of row.cells) {
      if (c.g === ' ') continue;
      const holder = new THREE.Group();
      const bx = (c.x - row.w / 2) * fit, by = (y + cap / 2) * fit;
      holder.position.set(bx, by, 0);
      const color = colorFor ? colorFor(i, total) : null;
      if (c.ok) {
        const key = c.g + (color ?? '') + (paint ? `·${i}` : '');
        let geo = cache.get(key);
        if (!geo) {
          geo = new TextGeometry(c.g, { font, size, depth, curveSegments: 7, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelOffset: fat * size - bevel * 0.35, bevelSegments: bevelSeg });
          geo.translate(-(font.data.glyphs[c.g].ha * k) / 2, -cap / 2, -depth / 2);
          // Con piel propia (letras.js) el color lo pone el dibujo; el degradado queda para emojis y otros alfabetos
          if (paint) { paintGradient(geo, ['#ffffff', '#ffffff'], -cap / 2, cap / 2); paint(geo, c.g, { font, size, fat, real: size * fit, i, n: total, x: bx / fit, y: by / fit, w: widest, h: hTot }); }
          else if (gradient) paintGradient(geo, gradient, -cap / 2, cap / 2);
          cache.set(key, geo);
        }
        const m = color ? Object.assign(cloneMat(material), { color: new THREE.Color(color) }) : perLetter ? cloneMat(material) : material;
        holder.userData.mat = m;
        const mesh = new THREE.Mesh(geo, sideMaterial ? [m, sideMaterial] : m);
        mesh.scale.setScalar(fit);
        mesh.castShadow = true;
        holder.add(mesh);
      } else {
        holder.add(glyphStack(c.g, size * fit, depth * fit, gradient || ['#ffffff', '#ffffff'], edge));
      }
      group.add(holder);
      list.push({ holder, x: bx, y: by, i, n: total, w: c.adv * fit, g: c.ok ? c.g : '' });
      i++;
    }
  });
  group.userData.letters = list;
  group.userData.w = widest * fit;
  group.userData.h = hTot * fit;
  group.userData.em = size * fit; group.userData.font = font;
  group.userData.material = material;
  return group;
}

/** edge: colores del borde, de fuera adentro; sin él lleva uno oscuro fino para que se lea sobre cualquier fondo. */
function glyphStack(g, size, depth, stops, edge = null) {
  const S = 192, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const x = cv.getContext('2d');
  x.font = `900 ${S * 0.7}px Montserrat, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const gr = x.createLinearGradient(0, S * 0.85, 0, S * 0.15);
  stops.forEach((s, i) => gr.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, `#${new THREE.Color(s).getHexString()}`));
  if (!isEmoji(g)) { x.lineJoin = 'round'; (edge || ['#160820']).forEach((c, i, a) => { x.lineWidth = S * (edge ? 0.085 * (a.length - i) : 0.06); x.strokeStyle = c; x.strokeText(g, S / 2, S * 0.53); }); }
  x.fillStyle = gr;
  x.fillText(g, S / 2, S * 0.53);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group(), geo = new THREE.PlaneGeometry(size * 1.08, size * 1.08), n = isEmoji(g) ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, color: new THREE.Color().setScalar(i === n - 1 ? 1 : 0.36) });
    const p = new THREE.Mesh(geo, m);
    p.position.z = (-0.5 + i / (n - 1)) * depth;
    grp.add(p);
  }
  return grp;
}

export function fontForText(fonts, wanted, text) {
  return fonts[wanted] || fonts.Montserrat;
}

// ---------------------------------------------------------------- materiales
export const M = {
  gold: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xffc34a, metalness: 1, roughness: 0.2, envMapIntensity: 1.35, clearcoat: 0.4, clearcoatRoughness: 0.12, ...o }),
  // Oro para letras: igual que el oro, pero con luz propia para que el frente plano nunca se vea oscuro
  goldText: (o = {}) => addSelf(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.72, roughness: 0.2, envMapIntensity: 1.2, clearcoat: 0.6, clearcoatRoughness: 0.1, ...o })),
  metal: (o = {}) => new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 1, roughness: 0.22, envMapIntensity: 1.25, ...o }),
  gem: (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xff1238, metalness: 0.05, roughness: 0.03, envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: 0.02, ior: 2.1, specularIntensity: 1, flatShading: true, emissive: 0x7a0014, emissiveIntensity: 0.55, side: THREE.DoubleSide, ...o }),
  paper: (o = {}) => new THREE.MeshStandardMaterial({ color: 0xfff4e2, roughness: 0.94, metalness: 0, envMapIntensity: 0.35, ...o })
};

// Hielo de fachada: brillo en los bordes sin usar transmisión real (muy cara en el iPad)
export function iceMaterial(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, metalness: 0.1, roughness: 0.08, envMapIntensity: 1.9, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.86, ...o });
  addRim(m, { color: 0xc8f4ff, power: 2.1, gain: 0.95 });
  return m;
}

// Luz propia proporcional al color de la pieza
export function addSelf(m, k = 0.42) {
  const u = { uSelfK: { value: k } };
  m.userData.self = u;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSelfK;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uSelfK*clamp(.35+.65*normal.z,0.,1.);');
  }, 'self');
  return m;
}

// Brillo de contorno (fresnel) para cualquier material estándar
export function addRim(m, { color = 0xffffff, power = 2.5, gain = 1 } = {}) {
  const u = { uRimC: { value: new THREE.Color(color) }, uRimP: { value: power }, uRimG: { value: gain } };
  m.userData.rim = u;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimC;uniform float uRimP,uRimG;')
      .replace('#include <opaque_fragment>', 'outgoingLight+=uRimC*pow(max(0.,1.-clamp(dot(normalize(vViewPosition),normal),0.,1.)),uRimP)*uRimG;\n#include <opaque_fragment>');
  }, 'rim');
  return m;
}

// Encadena varios retoques de shader en un mismo material
// ---- Gestos para figuras 3D: mandíbula con bisagra, parpadeo, mirada, ceño, morro, barba y melena. Todo en el sombreador, sin huesos.
// Las medidas van en unidades del modelo (tamaño máximo 1, mirando a +Z).
export function addFace(m, { cx = 0, mouth, hinge, brow = null, eyes = null, lid = [0.02, 0.12, 0.07], iris = [[1, 0.72, 0.1], [0.85, 0.12, 0]], mane = null, beard = null, rigid = [], tint = null, low = null, turn = null } = {}) {
  const u = { uJaw: { value: 0 }, uSnarl: { value: 0 }, uBlink: { value: 0 }, uFrown: { value: 0 }, uGaze: { value: new THREE.Vector2() }, uEye: { value: 0.3 }, uWind: { value: 0 }, uThroat: { value: 0 }, uFaceT: { value: 0 }, uTurn: { value: new THREE.Vector2() } };
  m.userData.face = u;
  const f = (n) => Number(n).toFixed(4), v2 = (a) => `vec2(${a.map(f).join(',')})`, v3 = (a) => `vec3(${a.map(f).join(',')})`;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest;uniform float uJaw,uSnarl,uFrown,uWind,uFaceT;uniform vec2 uTurn;
        ${turn ? `float turnW(vec3 p){return smoothstep(${f(turn.y0)},${f(turn.y1)},p.y)*smoothstep(${f(turn.x + 0.02)},${f(turn.x - 0.01)},abs(p.x));}` : ''}
        float jawW(vec3 p){float b=smoothstep(${f(hinge[1] - 0.08)},${f(hinge[1] + 0.08)},p.z);float e=mix(.07,.008,smoothstep(${f(mouth.z - 0.04)},${f(mouth.z + 0.04)},p.z));return b*smoothstep(e,-e,p.y-(${f(mouth.y)}+${f(mouth.slope)}*(p.z-${f(mouth.z)})))${low ? `*smoothstep(${f(low.y0)},${f(low.y1)},p.y)*smoothstep(${f(low.x + 0.03)},${f(low.x)},abs(p.x-(${f(cx)})))` : ''};}
        float segD(vec3 p,vec3 a,vec3 b){vec3 q=b-a;return length(p-a-q*clamp(dot(p-a,q)/dot(q,q),0.,1.));}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        {float a=uJaw*jawW(position),c=cos(a),q=sin(a);objectNormal.yz=vec2(objectNormal.y*c+objectNormal.z*q,objectNormal.z*c-objectNormal.y*q);}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRest=position;{vec3 p=position;float w=jawW(p),a=uJaw*w,c=cos(a),q=sin(a);vec2 H=${v2(hinge)},d=transformed.yz-H;transformed.yz=H+vec2(d.x*c+d.y*q,d.y*c-d.x*q);
        float hi=${low ? `smoothstep(${f(low.y0)},${f(low.y1)},p.y)` : '1.'};transformed.y+=uSnarl*.034*(1.-w)*hi*smoothstep(${f(mouth.z)},${f(mouth.z + 0.24)},p.z);transformed.x+=(p.x-(${f(cx)}))*uSnarl*.1*(1.-w)*hi*smoothstep(${f(mouth.z + 0.1)},${f(mouth.z + 0.24)},p.z);
        ${brow ? `transformed.y-=uFrown*.024*smoothstep(.1,.0,distance(p.yz,${v2(brow)}))*smoothstep(.2,.03,abs(p.x-(${f(cx)})));` : ''}
        ${beard ? `{float b=smoothstep(${f(beard.y0)},${f(beard.y1)},p.y)*step(${f(beard.z)},p.z);transformed.x+=b*sin(uFaceT*3.1+p.y*11.)*.04;transformed.z+=b*(cos(uFaceT*2.4+p.y*9.)*.03-uWind*.1);}` : ''}
        ${mane && mane.ring ? `{vec2 q=p.xy-${v2(mane.c)};float R=length(q);float k=smoothstep(${f(mane.ring[0])},${f(mane.ring[1])},R)*smoothstep(${f(mane.ring[3])},${f(mane.ring[2])},R)*smoothstep(${f(mane.y0)},${f(mane.y0 + 0.06)},p.y);float ph=R*42.-uFaceT*(3.4+2.*uWind);vec2 dr=q/max(R,.001);transformed.xy+=(vec2(-dr.y,dr.x)*sin(ph+atan(q.y,q.x)*5.)+dr*cos(ph*.7+p.z*20.)*.6)*k*${f(mane.amp)}*(1.+uWind);}` : ''}
        ${turn ? `{float w=turnW(p),a=uTurn.x*w,b=uTurn.y*w;vec2 V=${v2(turn.pivot)};float c=cos(b),q=sin(b);vec2 d=transformed.yz-V;transformed.yz=V+vec2(d.x*c-d.y*q,d.y*c+d.x*q);c=cos(a);q=sin(a);float zz=transformed.z-V.y,xx=transformed.x;transformed.x=xx*c+zz*q;transformed.z=V.y+zz*c-xx*q;}` : ''}
        ${mane && !mane.ring ? `{float rg=1.;${rigid.map(([a1, b1, r]) => `rg*=smoothstep(${f(r * 0.65)},${f(r)},segD(p,${v3(a1)},${v3(b1)}));`).join('')}float R=length(p.xy);float k=smoothstep(${f(mane.z0)},${f(mane.z1)},p.z)*rg*(.3+.7*max(smoothstep(${f(mane.z1)},${f(mane.z1 - 0.32)},p.z),R*R*5.));
          float ph=p.z*13.-R*7.+uFaceT*(3.6+2.4*uWind);vec2 dr=normalize(p.xy+vec2(1e-4));transformed.xy+=(dr*sin(ph+p.x*9.)+vec2(-dr.y,dr.x)*cos(ph*.8+p.y*8.)*.8)*k*${f(mane.amp ?? 0.024)}*(1.+uWind*.8);transformed.z-=k*uWind*.05;}` : ''}}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;uniform float uBlink,uEye,uThroat;uniform vec2 uGaze;float gEyeK=0.;vec3 gEyeC=vec3(0.);float gThr=0.;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {vec3 b=diffuseColor.rgb;gThr=smoothstep(1.4,2.,b.r/max(.004,b.g))*smoothstep(.45,.8,b.b/max(.004,b.g))*smoothstep(${f(mouth.z - 0.03)},${f(mouth.z + 0.02)},vRest.z)*smoothstep(${f(mouth.y + 0.05)},${f(mouth.y)},vRest.y);
        ${tint ? `{float gd=smoothstep(.0,.12,b.r-b.b)*step(b.g,b.r);diffuseColor.rgb=mix(b,b*${v3(tint)},gd*(1.-gThr));}` : ''}
        ${(eyes ? eyes.at : []).map((e) => `{vec2 q=(vRest.xy-${v2(e)})/${v2(eyes.r)};float l=length(q);if(l<1.45&&vRest.z>${f(eyes.z)}){
          float e=smoothstep(1.08,.92,l)*step(b.g,b.r*1.02+.012);vec2 g=q-uGaze*.42;float r=length(g);vec3 ir=mix(${v3(iris[0])},${v3(iris[1])},smoothstep(.12,.95,r))*(.75+.4*sin(atan(g.y,g.x)*17.)*smoothstep(.1,.5,r));
          ir*=smoothstep(.07,.17,abs(g.x)+.16*g.y*g.y);ir=mix(ir,vec3(.02,0.,0.),smoothstep(.78,1.05,l));ir+=vec3(1.)*smoothstep(.2,.1,length(q-vec2(-.3,.34)));
          float top=1.12-uBlink*2.3,cl=smoothstep(top-.05,top+.03,q.y)*smoothstep(1.4,1.2,l)*step(.01,uBlink);diffuseColor.rgb=mix(diffuseColor.rgb,ir,e);diffuseColor.rgb=mix(diffuseColor.rgb,${v3(lid)}*(.75+.5*smoothstep(-1.,1.,q.y))*smoothstep(-.02,.14,q.y-top+.05),cl);gEyeK=max(gEyeK,e*(1.-cl));gEyeC=ir;}}`).join('\n')}}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEyeC*gEyeK*uEye+vec3(1.,.3,.04)*gThr*uThroat;');
  }, 'face' + JSON.stringify([mouth, hinge, eyes, mane, beard, low, turn]));
  return u;
}

// Movimiento propio para figuras de relieve: `vertex` mueve `transformed` según la zona `P` (uv de la pintura) y `glow` enciende detalles
export function addPose(m, { uniforms = {}, vertex = '', glow: gl = '' }, key) {
  const u = { uPoseT: { value: 0 }, ...Object.fromEntries(Object.entries(uniforms).map(([n, v]) => [n, { value: v }])) }, decl = Object.keys(u).map((n) => `uniform float ${n};`).join('');
  m.userData.pose = u;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vPose;${decl}vec2 rotP(vec2 p,vec2 c,float a){float k=cos(a),q=sin(a);p-=c;return c+vec2(p.x*k-p.y*q,p.x*q+p.y*k);}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvPose=uv;{vec2 P=uv;${vertex}}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPose;${decl}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{vec2 P=vPose;vec3 C=diffuseColor.rgb;${gl}}`);
  }, 'pose' + key);
  return u;
}

// Garra: el codo se dobla y los dedos se cierran hacia la palma (-Z)
export function addClaw(m) {
  const u = { uCurl: { value: 0 }, uElbow: { value: 0 } };
  m.userData.claw = u;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uCurl,uElbow;void clawD(inout vec3 p,inout vec3 n,vec3 o){
        float a=uCurl*1.25*smoothstep(.2,.5,o.x);float d=max(0.,o.x-.22);if(d>0.){float c=cos(a),q=sin(a);float z=p.z;p.x=.22+d*c+z*q;p.z=z*c-d*q;p.y=mix(p.y,-.02,.18*uCurl*smoothstep(.22,.5,o.x));n.xz=vec2(n.x*c+n.z*q,n.z*c-n.x*q);}
        float w=smoothstep(-.2,.1,o.x-max(0.,o.y+.05)*1.6),b=uElbow*w,c2=cos(b),q2=sin(b);vec2 E=vec2(-.2,-.2);p.xy=E+mat2(c2,q2,-q2,c2)*(p.xy-E);n.xy=mat2(c2,q2,-q2,c2)*n.xy;}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{vec3 pp=position;clawD(pp,objectNormal,position);}')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{vec3 nn=vec3(0.,0.,1.);clawD(transformed,nn,position);}');
  }, 'claw');
  return u;
}

export function chain(m, fn, key) {
  const prev = m.onBeforeCompile, pk = m.userData.chainKey || '';
  m.onBeforeCompile = (s, r) => { if (pk) prev.call(m, s, r); fn(s, r); };
  m.userData.chainKey = `${pk}|${key}`;
  const full = m.userData.chainKey;
  m.customProgramCacheKey = () => full;
  m.needsUpdate = true;
  return m;
}

// Alas que se pliegan y aletean doblando la malla desde una bisagra (el modelo es una sola pieza)
export function addWingBend(m, { hinge = 0.12, half = 0.5, dir = -1, yMin = -9, yMax = 9 } = {}) {
  const u = { uFold: { value: 0 }, uFlap: { value: 0 }, uHinge: { value: hinge }, uHalf: { value: half }, uDirZ: { value: dir }, uYr: { value: new THREE.Vector2(yMin, yMax) } };
  m.userData.wing = u;
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uFold,uFlap,uHinge,uHalf,uDirZ; uniform vec2 uYr;
        float wingK(vec3 p){return max(0.,abs(p.x)-uHinge)/(uHalf-uHinge);}
        float wingA(vec3 p){float k=wingK(p);float yy=smoothstep(uYr.x-.06,uYr.x+.02,p.y)*smoothstep(uYr.y+.06,uYr.y-.02,p.y);return (uFold*1.45+uFlap*(.45+.75*k))*smoothstep(0.,.22,k)*yy;}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        {float a=wingA(position)*uDirZ*sign(position.x);float c=cos(a),s2=sin(a);objectNormal.xz=vec2(objectNormal.x*c-objectNormal.z*s2,objectNormal.x*s2+objectNormal.z*c);}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {float a=wingA(position);float d=max(0.,abs(position.x)-uHinge);float sx=sign(position.x);float zz=position.z;
         float c=cos(a),s2=sin(a)*uDirZ;if(d>0.){transformed.x=sx*(uHinge+d*c-zz*s2*step(.0001,a));transformed.z=d*s2+zz*c;transformed.y+=d*a*.10;}}`);
  }, 'wing');
  return u;
}

// Número 3D que puede ir contando: counter.set(37)
export function counter3D({ font, material, size = 1, depth = 0.2, bevel = 0.03, gradient = null, prefix = '', align = 'center', paint = null, fat = 0 } = {}) {
  const group = new THREE.Group(), k = size / font.data.resolution, cap = size * 0.72, geos = new Map(), slots = [];
  const geoOf = (ch) => {
    if (!geos.has(ch)) {
      const g = new TextGeometry(ch, { font, size, depth, curveSegments: 7, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelOffset: fat * size - bevel * 0.35, bevelSegments: 3 });
      g.translate(-(font.data.glyphs[ch].ha * k) / 2, -cap / 2, -depth / 2);
      if (paint) { paintGradient(g, ['#ffffff', '#ffffff'], -cap / 2, cap / 2); paint(g, ch, { font, size, fat, i: geos.size, n: 10, w: size, h: cap }); }
      else if (gradient) paintGradient(g, gradient, -cap / 2, cap / 2);
      g.userData.shared = true;
      geos.set(ch, g);
    }
    return geos.get(ch);
  };
  const advances = (str) => Array.from(str).map((c) => (c === ' ' ? size * 0.32 : font.data.glyphs[c].ha * k + size * (0.03 + fat * 1.4)));
  let last = null;
  const set = (n) => {
    const str = prefix + String(n);
    if (str === last) return;
    last = str;
    const adv = advances(str), all = adv.reduce((a, b) => a + b, 0);
    let x = align === 'right' ? -all : -all / 2;
    Array.from(str).forEach((c, i) => {
      if (!slots[i]) { slots[i] = new THREE.Mesh(undefined, material); slots[i].castShadow = true; group.add(slots[i]); }
      slots[i].visible = c !== ' ';
      if (c !== ' ') slots[i].geometry = geoOf(c);
      slots[i].position.x = x + adv[i] / 2;
      x += adv[i];
    });
    for (let i = str.length; i < slots.length; i++) slots[i].visible = false;
  };
  if (paint) for (const c of '0123456789,.') if (font.data.glyphs[c]) geoOf(c); // todas pintadas de antemano: al contar no hay tirones
  set(0);
  group.userData.set = set;
  group.userData.width = (n) => advances(prefix + String(n)).reduce((a, b) => a + b, 0);
  group.userData.dispose = () => geos.forEach((g) => g.dispose());
  return group;
}

/**
 * Efectos sobre un modelo real: calor (al rojo vivo), disolverse con borde encendido, y piedra → material original.
 * Devuelve los controles: { uHeat, uDis, uStone, ... }
 */
export function addMagic(m, { heat = 0xff7a1c, edge = 0xffb347, edgeGain = 2, axis = [0, 1, 0], stoneAt = [0, 0, 0], stoneColor = 0x8d8a84, emissiveMap = 0, unit = 1 } = {}) {
  const u = { uHeat: { value: 0 }, uHeatC: { value: new THREE.Color(heat) }, uDis: { value: 1 }, uDisA: { value: new THREE.Vector3(...axis) }, uEdgeC: { value: new THREE.Color(edge).multiplyScalar(edgeGain) },
    uStone: { value: 9 }, uStoneO: { value: new THREE.Vector3(...stoneAt) }, uStoneC: { value: new THREE.Color(stoneColor) }, uSelf: { value: emissiveMap } };
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvObj=position/float(${unit});`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\nvarying vec3 vObj;uniform float uHeat,uDis,uStone,uSelf;uniform vec3 uHeatC,uDisA,uEdgeC,uStoneO,uStoneC;float gStone=0.,gEdge=0.;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float n=fbm(vObj.xy*11.+vObj.z*7.);
          if(uDis<.999){float dk=uDis*1.5-.2-(dot(vObj,uDisA)+.5)-(n-.45)*.4;if(dk<0.)discard;gEdge+=smoothstep(.09,0.,dk);}
          if(uStone<8.){float d=uStone-distance(vObj,uStoneO)-(n-.45)*.16;gStone=smoothstep(.02,-.01,d);gEdge+=smoothstep(.055,0.,abs(d))*1.1;
            float l=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,uStoneC*(.35+l*.9)*(.75+.5*n),gStone);} }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gStone;roughnessFactor=mix(roughnessFactor,.95,gStone);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {float l=dot(diffuseColor.rgb,vec3(.4,.5,.1));totalEmissiveRadiance+=uHeatC*uHeat*(.25+l*1.6)*(.75+.5*fbm(vObj.xy*9.-vec2(0.,uHeat)))+diffuseColor.rgb*uSelf+uEdgeC*gEdge;}`);
  }, 'magic');
  return u;
}

// Cortina de fuego
export function flameSheet({ w = 8, h = 8, inner = 0xffe08a, outer = 0xff3a08, gain = 1.6, scale = 3, speed = 1.1, power = 1.2, order = 1, shape = 'column' } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uA: { value: new THREE.Color(inner).multiplyScalar(gain) }, uB: { value: new THREE.Color(outer).multiplyScalar(gain) }, uS: { value: scale }, uV: { value: speed }, uP: { value: power } },
    defines: { RADIAL: shape === 'radial' ? 1 : 0 },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${GLSL_NOISE} uniform float uTime,uAlpha,uS,uV,uP;uniform vec3 uA,uB;varying vec2 vUv;void main(){
      vec2 p=vUv*2.-1.;
      #if RADIAL==1
        float r=length(p),an=atan(p.y,p.x);vec2 q=vec2(cos(an),sin(an))*uS*.6;float n=fbm(q*1.7+vec2(0.,0.)+r*uS-uTime*uV*vec2(.0,.9));n+=.5*fbm(q*3.+vec2(r*uS*2.-uTime*uV*1.6,4.));
        float k=n*1.25-abs(r-.62)*3.2-.12;
      #else
        float n=fbm(vec2(p.x*uS,vUv.y*uS*.8-uTime*uV))+.5*fbm(vec2(p.x*uS*2.2+5.,vUv.y*uS*1.6-uTime*uV*1.9));
        float k=n*1.3-abs(p.x)*1.15*(.6+vUv.y*.7)-vUv.y*1.05+.02;k*=smoothstep(0.,.08,vUv.y);
      #endif
      float a=pow(clamp(k,0.,1.),uP)*uAlpha;vec3 c=mix(uB*vec3(.85,.55+.45*k,.6),uA,smoothstep(.3,.95,k));gl_FragColor=vec4(c*a*(.55+k),a);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.renderOrder = order;
  return mesh;
}

export function canvasTexture(w, h, draw, { data = false, repeat = false } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Convierte un dibujo de alturas (blanco = alto) en un mapa de relieve
export function normalFromHeight(cv, strength = 2, wrap = false) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let i = 0; i < H.length; i++) H[i] = src[i * 4] / 255;
  const out = new Uint8Array(w * h * 4), ix = (x, y) => (wrap ? ((y + h) % h) * w + ((x + w) % w) : Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H[ix(x - 1, y)] - H[ix(x + 1, y)]) * strength * 4, dy = (H[ix(x, y + 1)] - H[ix(x, y - 1)]) * strength * 4;
      const l = 1 / Math.hypot(dx, dy, 1), i = ((h - 1 - y) * w + x) * 4;
      out[i] = (dx * l * 0.5 + 0.5) * 255; out[i + 1] = (dy * l * 0.5 + 0.5) * 255; out[i + 2] = (l * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, w, h);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// Copia un material conservando sus retoques de shader
export function cloneMat(m) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}

// Oro verdadero: conserva los relieves pintados del modelo pero lleva su color a la gama del oro
export function goldify(m, { lo = [0.42, 0.2, 0.035], hi = [1, 0.79, 0.4], at = 0.42 } = {}) {
  return chain(m, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{float gl=dot(diffuseColor.rgb,vec3(.35,.5,.15));diffuseColor.rgb=mix(vec3(${lo.map((v) => v.toFixed(3))}),vec3(${hi.map((v) => v.toFixed(3))}),smoothstep(.02,${at.toFixed(3)},gl));}`);
  }, `gold${lo}|${hi}|${at}`);
}

// Sombra suave detrás del nombre: hace que se lea sobre cualquier fondo
export function footShade({ y = -3.4, w = 44, h = 4.6, color = 0x000000, alpha = 0.62, z = 0.9 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color) }, uAlpha: { value: alpha } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 uC;uniform float uAlpha;varying vec2 vUv;void main(){float a=smoothstep(1.,.62,vUv.y)*smoothstep(-.4,.25,vUv.y);gl_FragColor=vec4(uC,a*uAlpha);}' }));
  m.position.set(0, y, z); m.renderOrder = 19; m.userData.max = alpha;
  return m;
}

export function disposeTree(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); if (!o.geometry.userData.shared) o.geometry.dispose(); }
    for (const m of [].concat(o.material || [])) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const v of Object.values(m)) if (v && v.isTexture && !v.userData.shared) v.dispose();
      if (m.uniforms) for (const x of Object.values(m.uniforms)) if (x.value && x.value.isTexture && !x.value.userData.shared) x.value.dispose();
      m.dispose();
    }
  });
}
