// Aves con plumas sueltas: alas con hombro, codo y muñeca. Cada pluma es una pieza que sigue a los huesos,
// se abre en abanico, se solapa con la vecina y se curva con el aire. Nada se estira ni se dobla como una lámina.
import { THREE, chain, seeded, lerp, clamp01, GLSL_NOISE } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;

// Un tipo de pluma (misma pintura y forma) repetido muchas veces
export class FeatherSet {
  constructor(count, { map, cols = 4, rows = 9, camber = 0.16, freq = 7, wave = 3, self = 0.2, deep = 0.74, rich = [1.22, 1.38, 1.5], tipFrom = 0.8, ...mat } = {}) {
    const g = new THREE.PlaneGeometry(1, 1, cols, rows), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.5; p.setXYZ(i, x, y, -camber * Math.pow(Math.abs(x) * 2, 1.6) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, y * 1.05)))); }
    g.computeVertexNormals();
    this.bend = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); // curva, lado, giro, temblor
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);                                      // oro, fuego, fase, luz
    g.setAttribute('iB', this.bend); g.setAttribute('iL', this.look);
    this.u = { uT: { value: 0 }, uFire: { value: 1 }, uHot: { value: 0 }, uSelf: { value: self }, uFreq: { value: freq }, uWave: { value: wave }, uTip: { value: tipFrom }, uDeep: { value: deep }, uRich: { value: V(...rich) } };
    const m = new THREE.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: 1.6, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, metalness: 0.35, roughness: 0.42, envMapIntensity: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.35, ...mat });
    chain(m, (s) => {
      Object.assign(s.uniforms, this.u);
      const wv = 'float v=position.y,ph=uT*uFreq-v*uWave+iL.z*6.283;float b=iB.x*v*v+iB.w*sin(ph)*v*v,db=2.*iB.x*v+iB.w*(2.*v*sin(ph)-v*v*uWave*cos(ph));float tw=iB.z*v;';
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 iB,iL;uniform float uT,uFreq,uWave;varying vec4 vL;varying vec2 vF;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{${wv}objectNormal.y-=db*objectNormal.z;float c=cos(tw),q=sin(tw);objectNormal.xz=vec2(objectNormal.x*c+objectNormal.z*q,objectNormal.z*c-objectNormal.x*q);}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvL=iL;vF=position.xy;{${wv}float c=cos(tw),q=sin(tw);transformed.xz=vec2(transformed.x*c+transformed.z*q,transformed.z*c-transformed.x*q);transformed.z+=b;transformed.x+=iB.y*v*v+iB.w*.5*sin(ph*.7+1.)*v*v;}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\nuniform float uT,uFire,uHot,uSelf,uTip,uDeep;uniform vec3 uRich;varying vec4 vL;varying vec2 vF;`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n{diffuseColor.rgb=pow(diffuseColor.rgb,uRich)*uDeep;float l=dot(diffuseColor.rgb,vec3(.42,.5,.08));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.5,.1)*(.08+l*1.5),vL.x)*vL.w*mix(.55,1.,smoothstep(.0,.4,vF.y));}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {float n=fbm(vec2(vF.x*3.+vL.z*31.,vF.y*5.-uT*1.6)),tip=smoothstep(uTip,1.02,vF.y+(n-.5)*.22),l=dot(diffuseColor.rgb,vec3(.4,.5,.1));
           totalEmissiveRadiance+=diffuseColor.rgb*uSelf+mix(vec3(1.,.16,.01),vec3(1.,.72,.2),n*tip)*tip*(.2+n)*vL.y*uFire*(.15+l*1.5)+mix(vec3(1.,.2,.02),vec3(1.,.8,.4),l+n*.3)*uHot*(.2+l*1.5)*(.5+n);}`);
    }, 'pluma');
    this.mesh = new THREE.InstancedMesh(g, m, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.count = count; this.used = 0;
  }
  // Reserva una pluma: oro (0 a 1), fuego en la punta, brillo propio
  add(gold = 0, fire = 0, phase = 0, light = 1) { const i = this.used++; if (i >= this.count) throw new Error('faltan plumas'); this.look.setXYZW(i, gold, fire, phase, light); return i; }
  // Coloca una pluma: raíz, hacia dónde apunta, hacia dónde mira, largo y ancho
  put(i, p, d, n, len, wid, bend = 0, side = 0, twist = 0, flutter = 0) {
    const e = this.mesh.instanceMatrix.array, o = i * 16;
    let sx = d.y * n.z - d.z * n.y, sy = d.z * n.x - d.x * n.z, sz = d.x * n.y - d.y * n.x; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const nx = sy * d.z - sz * d.y, ny = sz * d.x - sx * d.z, nz = sx * d.y - sy * d.x;
    e[o] = sx * wid; e[o + 1] = sy * wid; e[o + 2] = sz * wid; e[o + 3] = 0;
    e[o + 4] = d.x * len; e[o + 5] = d.y * len; e[o + 6] = d.z * len; e[o + 7] = 0;
    e[o + 8] = nx * wid; e[o + 9] = ny * wid; e[o + 10] = nz * wid; e[o + 11] = 0;
    e[o + 12] = p.x; e[o + 13] = p.y; e[o + 14] = p.z; e[o + 15] = 1;
    const r = len / wid; this.bend.setXYZW(i, bend * r, side * r, twist, flutter * r);
  }
  flush(t) { this.u.uT.value = t; this.mesh.count = this.used; this.mesh.instanceMatrix.needsUpdate = true; this.bend.needsUpdate = true; }
}

const mirror = (v, s) => { v.x *= s; return v; };
const curve = (P, u, out) => { // Catmull-Rom por las articulaciones: el borde del ala no hace esquinas
  const i = Math.min(2, Math.floor(u)), k = u - i, a = P[i], b = P[i + 1], c = P[i + 2], d = P[i + 3], k2 = k * k, k3 = k2 * k;
  for (const x of ['x', 'y', 'z']) out[x] = 0.5 * (2 * b[x] + (c[x] - a[x]) * k + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * k2 + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * k3);
  return out;
};

// Un ala. La postura se da por hueso: [subida, hacia delante, giro] en grados.
export class Wing {
  constructor(side, { flight, covert, sculpt, root = [0.46, 0.4, 0], bones = [0.72, 1.02, 0.74], seed = 5, size = 1 } = {}) {
    this.s = side; this.flight = flight; this.covert = covert; this.root = V(...root); this.bones = bones; this.size = size;
    const r = seeded(seed), L = this.list = [], add = (set, o, gold, fire, light = 1) => L.push({ set, i: set.add(gold, fire, r(), light), j: (r() - 0.5) * 2, j2: (r() - 0.5) * 2, ...o });
    const flightLen = (u) => (u < 1 ? lerp(1.02, 1.3, u) : u < 2 ? lerp(1.3, 1.62, u - 1) : lerp(1.62, 2.12, Math.sin(Math.min(1, (u - 2) * 1.25) * Math.PI / 2)) - 0.3 * Math.pow(clamp01((u - 2.72) / 0.28), 2));
    const us = [...Array.from({ length: 6 }, (_, i) => 0.1 + i * 0.16), ...Array.from({ length: 11 }, (_, i) => 1.02 + i * 0.09), ...Array.from({ length: 11 }, (_, i) => 2.0 + i * 0.1)];
    for (const u of us) add(flight, { u, len: flightLen(u), wid: lerp(0.33, 0.36, u / 3), lay: 0, lag: 1, flex: lerp(0.5, 1, u / 3) }, 0, lerp(1.1, 2.1, u / 3));
    // Coberteras por delante y por detrás, cada hilera más corta y más dorada
    for (const face of [1, -1]) for (const [n, k, w, lay, gold, back, fire, set] of [[30, 0.56, 0.32, 0.045, 0.02, 0, 0.16, flight], [32, 0.36, 0.3, 0.085, 0, 0.02, 0.06, covert], [30, 0.24, 0.3, 0.12, 0, 0.03, 0, sculpt]])
      for (let i = 0; i < n; i++) { const u = 0.04 + (i + 0.5 * (lay > 0.08 ? 1 : 0)) / n * 2.94; add(set, { u, len: flightLen(u) * k * lerp(1.08, 0.86, u / 3), wid: w * lerp(1.05, 0.8, u / 3), lay: lay * face, lag: 0.45, flex: 0.35, up: back }, gold, fire, face < 0 ? 0.8 : 1); }
    // Borde de ataque: plumitas de oro que envuelven el brazo
    for (const [psi, n] of [[-70, 18], [-30, 20], [8, 20], [46, 20], [84, 18], [125, 16]]) for (let i = 0; i < n; i++) { const u = 0.02 + (i + (psi % 20 ? 0.5 : 0)) / n * 2.96; add(sculpt, { u, len: lerp(0.5, 0.3, u / 3), wid: lerp(0.27, 0.16, u / 3), arm: psi * RAD, lag: 0.1, flex: 0.1 }, 0, 0); }
    this.J = Array.from({ length: 6 }, () => V()); this.R = [0, 1, 2].map(() => new THREE.Quaternion()); this.D = [0, 1, 2, 3].map(() => V()); this.N = [0, 1, 2, 3].map(() => V());
    this.tmp = { p: V(), d: V(), n: V(), a: V(), b: V(), up: V(), e: new THREE.Euler(), q: new THREE.Quaternion() };
    this.tip = V(); this.wrist = V();
  }
  update(P) {
    const { J, R, D, N, tmp, s, bones, size } = this, { p, d, n, a, b, up, e } = tmp;
    J[1].copy(this.root);
    for (let i = 0; i < 3; i++) {
      const [el, az, tw] = P.bones[i];
      e.set(tw * RAD, 0, 0); R[i].setFromEuler(e); tmp.q.setFromAxisAngle(a.set(0, 0, 1), el * RAD); R[i].premultiply(tmp.q); tmp.q.setFromAxisAngle(a.set(0, 1, 0), -az * RAD); R[i].premultiply(tmp.q);
      J[i + 2].copy(J[i + 1]).add(a.set(bones[i], 0, 0).applyQuaternion(R[i]));
    }
    J[0].copy(J[1]).multiplyScalar(2).sub(J[2]).lerp(J[1], 0.4); J[5].copy(J[4]).multiplyScalar(2).sub(J[3]);
    const fan = P.fan ?? 1, loc = (q, ang, out) => out.set(Math.sin(ang * RAD), -Math.cos(ang * RAD), 0).applyQuaternion(q);
    // Direcciones guía en cuerpo, codo, muñeca y punta: las plumas se reparten entre ellas como en un ala real
    loc(R[0], -14 * fan, D[0]).lerp(a.set(-0.12, -1, -0.06), P.body ?? 0.55).normalize();
    D[1].copy(loc(R[0], 2, a)).add(loc(R[1], 6, b)).normalize();
    D[2].copy(loc(R[1], 22 * fan, a)).add(loc(R[2], 12 * fan, b)).normalize();
    loc(R[2], lerp(56, 84, fan), D[3]);
    N[0].set(0, 0, 1).applyQuaternion(R[0]); N[1].copy(N[0]).add(a.set(0, 0, 1).applyQuaternion(R[1])).normalize(); N[3].set(0, 0, 1).applyQuaternion(R[2]); N[2].copy(N[3]).add(a.set(0, 0, 1).applyQuaternion(R[1])).normalize();
    for (const f of this.list) {
      const u = Math.min(2.999, f.u), i = Math.floor(u), k0 = u - i, k = i === 2 ? k0 * (0.72 + 0.28 * k0) : k0;
      curve(J, u, p); d.copy(D[i]).lerp(D[i + 1], k).normalize(); n.copy(N[i]).lerp(N[i + 1], k).normalize();
      n.addScaledVector(d, -n.dot(d)).normalize();
      const thin = lerp(1, 0.5, u / 3);
      if (f.arm !== undefined) {
        // Alrededor del brazo, casi a lo largo del hueso
        a.copy(J[i + 2]).sub(J[i + 1]).normalize(); b.crossVectors(n, a).normalize(); up.crossVectors(a, b).normalize(); if (up.dot(n) < 0) up.negate(); if (b.dot(d) > 0) b.negate();
        n.copy(up).multiplyScalar(Math.cos(f.arm)).addScaledVector(b, Math.sin(f.arm)); p.addScaledVector(n, lerp(0.15, 0.055, u / 3));
        d.lerp(a, 0.62).normalize(); d.addScaledVector(n, -n.dot(d) + 0.1).normalize();
      } else {
        p.addScaledVector(n, f.lay * thin); if (f.up) p.addScaledVector(d, -f.up);
        // Cada pluma se inclina un poco para montarse sobre la vecina
        a.crossVectors(d, n); n.addScaledVector(a, 0.16 + f.j * 0.03).normalize();
        d.addScaledVector(a, f.j2 * 0.014).normalize();
        if (f.lay) { d.addScaledVector(n, Math.sign(f.lay) * -0.02).normalize(); if (f.lay < 0) n.negate(); }
      }
      const back = f.lay < 0 ? -1 : 1, bend = (P.bend || 0) * f.flex + 0.05 * f.lag, side = (P.side || 0) * f.flex, ruff = (P.ruffle || 0) * (0.4 + 0.6 * f.lag);
      mirror(p, s); mirror(d, s); mirror(n, s);
      if (size !== 1) p.multiplyScalar(size);
      f.set.put(f.i, p, d, n, f.len * size * (1 + f.j * 0.03), f.wid * size, bend * back, side * s * back, 0, (0.006 + ruff * 0.03) * f.flex);
    }
    mirror(this.wrist.copy(J[3]), s).multiplyScalar(size); mirror(this.tip.copy(J[4]).addScaledVector(D[3], 1.7), s).multiplyScalar(size);
  }
}
