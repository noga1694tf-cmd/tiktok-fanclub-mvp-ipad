// 3 · DRAGÓN Y LA PERLA — un dragón de jade cruza las nubes desde la luna, da una vuelta frente a la cámara y se enrosca alrededor de la perla con la foto.
import { THREE, E, seg, hit, lerp, clamp01, motes, burst, glow, shockRing, photoMesh, letters3D, counter3D, splitName, canvasTexture, normalFromHeight, addRim, GLSL_NOISE, M, footShade, addSelf, addFace, addClaw, chain, springy } from '../kit.js';
import { worldPlate } from '../stage.js';

const PEARL = 1.0, COIL = 4.75, PHOTO = 4.85, NAME = 5.95, ROAR = 5.5;
// Medidas de la cara en el modelo (tamaño 1, mirando a +Z), distancia de las patas a la cabeza y tamaño de la garra
const HEAD_AT = [0.026, 0.02, 0.12], SNOUT = [0, -0.05, 0.5];
const FACE = {
  cx: -0.026, mouth: { y: -0.135, z: 0.24, slope: -0.325 }, hinge: [-0.13, 0.18], brow: [0.02, 0.31], beard: { y0: -0.3, y1: -0.48, z: 0.1 }, mane: { z0: 0.15, z1: -0.02, amp: 0.026 }, tint: [1.12, 0.96, 0.62],
  eyes: { at: [[-0.107, -0.031], [0.054, -0.029]], r: [0.036, 0.028], z: 0.2 },
  rigid: [[[-0.16, 0.1, 0.1], [-0.24, 0.3, -0.08], 0.09], [[-0.24, 0.3, -0.08], [-0.25, 0.46, -0.16], 0.13], [[0.11, 0.1, 0.1], [0.2, 0.3, -0.08], 0.09], [[0.2, 0.3, -0.08], [0.22, 0.48, -0.16], 0.13]]
};
const RINGS = 300, SIDES = 18, SAMPLES = 2400, UP = new THREE.Vector3(0, 1, 0);
const CLAWS = [{ at: 4.75, side: 1 }, { at: 10.1, side: 1 }, { at: 5.2, side: -1 }, { at: 10.6, side: -1 }], CLAW = 1.62;

// Piel: escamas de jade con filo dorado y vientre de placas (U = alrededor del cuerpo, V = a lo largo)
function skin(belly = true) {
  const W = 512, H = 256, C = document.createElement('canvas'), K = document.createElement('canvas');
  C.width = K.width = W; C.height = K.height = H;
  const c = C.getContext('2d'), h = K.getContext('2d');
  c.fillStyle = '#0c4a38'; c.fillRect(0, 0, W, H); h.fillStyle = '#000'; h.fillRect(0, 0, W, H);
  const nx = 16, ny = 8, sx = W / nx, sy = H / ny;
  for (let j = ny + 1; j >= -2; j--) {
    for (let i = -1; i <= nx; i++) {
      const x = (i + (Math.abs(j) % 2 ? 0.5 : 0)) * sx + sx / 2, y = j * sy;
      const path = (q, r) => { q.beginPath(); q.moveTo(x - sx * 0.54 * r, y - sy * 0.2); q.quadraticCurveTo(x - sx * 0.56 * r, y + sy * 0.95 * r, x, y + sy * 1.32 * r); q.quadraticCurveTo(x + sx * 0.56 * r, y + sy * 0.95 * r, x + sx * 0.54 * r, y - sy * 0.2); q.closePath(); };
      path(c, 1); c.fillStyle = '#c9983a'; c.fill();
      path(c, 0.88); const g = c.createLinearGradient(0, y - sy * 0.2, 0, y + sy * 1.2); g.addColorStop(0, '#0a4d3b'); g.addColorStop(0.55, '#1f9270'); g.addColorStop(1, '#6fe0b4'); c.fillStyle = g; c.fill();
      path(h, 1); const hg = h.createLinearGradient(0, y - sy * 0.2, 0, y + sy * 1.3); hg.addColorStop(0, '#202020'); hg.addColorStop(0.85, '#f0f0f0'); hg.addColorStop(1, '#9a9a9a'); h.fillStyle = hg; h.fill();
    }
  }
  // Vientre en el centro de la U
  const bx = W * 0.375, bw = W * 0.25, nb = 5;
  for (let j = 0; belly && j < nb; j++) {
    const y = (j * H) / nb, bh = H / nb;
    const g = c.createLinearGradient(0, y, 0, y + bh); g.addColorStop(0, '#8d5f16'); g.addColorStop(0.35, '#e9bd58'); g.addColorStop(0.85, '#fff0b4'); g.addColorStop(1, '#a3701c'); c.fillStyle = g; c.fillRect(bx, y, bw, bh);
    const hg = h.createLinearGradient(0, y, 0, y + bh); hg.addColorStop(0, '#303030'); hg.addColorStop(0.8, '#ffffff'); hg.addColorStop(1, '#303030'); h.fillStyle = hg; h.fillRect(bx, y, bw, bh);
  }
  const map = new THREE.CanvasTexture(C); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return { map, normalMap: normalFromHeight(K, 1.5, true) };
}

// Eje de la pata en su modelo [x, y, z, grosor]: hombro, codo, muñeca y mano
const LIMB = [[-0.15, 0.4, -0.06, 0.185], [-0.16, 0.18, -0.04, 0.18], [-0.19, -0.02, 0, 0.17], [-0.2, -0.17, 0.05, 0.16], [-0.09, -0.235, 0.09, 0.14], [0.04, -0.17, 0.12, 0.115], [0.16, -0.08, 0.11, 0.1], [0.3, 0, 0.06, 0.1], [0.46, 0.04, 0.02, 0.1]];

// Mide cada punto de la pata alrededor y a lo largo de su eje, para enrollarle las escamas como en el cuerpo
function limbUV(geo) {
  if (geo.attributes.aSk) return;
  const cv = new THREE.CatmullRomCurve3(LIMB.map((q) => new THREE.Vector3(q[0], q[1], q[2]))), n = 220, C = [], X = [], Y = [], L = [0], tg = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n, f = u * (LIMB.length - 1), a = Math.min(LIMB.length - 2, Math.floor(f)), r = lerp(LIMB[a][3], LIMB[a + 1][3], f - a);
    C.push(cv.getPoint(u)); cv.getTangent(u, tg); X.push(new THREE.Vector3().crossVectors(tg, z).normalize()); Y.push(new THREE.Vector3().crossVectors(X[i], tg).normalize());
    if (i) L.push(L[i - 1] + C[i].distanceTo(C[i - 1]) / (r * 2.6));
  }
  const pos = geo.attributes.position, out = new Float32Array(pos.count * 3);
  for (let v = 0; v < pos.count; v++) {
    p.fromBufferAttribute(pos, v);
    // Promedio de los puntos del eje más cercanos: en el hueco del codo evita saltos
    let sw = 0, c1 = 0, c2 = 0, l = 0, best = 1e9;
    for (let i = 0; i <= n; i++) best = Math.min(best, p.distanceToSquared(C[i]));
    for (let i = 0; i <= n; i++) { d.copy(p).sub(C[i]); const w = Math.exp(-(d.lengthSq() - best) * 260); if (w < 1e-3) continue; sw += w; c1 += w * d.dot(X[i]); c2 += w * d.dot(Y[i]); l += w * L[i]; }
    out[v * 3] = c1 / sw; out[v * 3 + 1] = c2 / sw; out[v * 3 + 2] = -l / sw;
  }
  geo.setAttribute('aSk', new THREE.BufferAttribute(out, 3));
}

// Patas con la misma piel del cuerpo. La textura propia de la pata solo decide qué es oro (garras y crestas) y qué es piel.
function addScales(m, { map, normalMap }) {
  chain(m, (s) => {
    Object.assign(s.uniforms, { uSkin: { value: map }, uSkinN: { value: normalMap } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSk;varying vec3 vSk,vSkP,vSkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk=aSk;vSkP=position;vSkN=normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uSkin,uSkinN;varying vec3 vSk,vSkP,vSkN;float skGold,skHand;vec2 skU,skX,skY,skV,skVx,skVy;
        void skSet(){
          // Vuelta al brazo; la derivada se toma del lado sin costura para que no se vea la unión
          float a=atan(vSk.y,vSk.x)/6.28318,b=atan(-vSk.y,-vSk.x)/6.28318;vec2 da=vec2(dFdx(a),dFdy(a)),db=vec2(dFdx(b),dFdy(b)),d=dot(da,da)<dot(db,db)?da:db;
          skU=vec2(a,vSk.z);skX=vec2(d.x,dFdx(vSk.z));skY=vec2(d.y,dFdy(vSk.z));
          // Dedos: escamas pequeñas a lo largo de cada uno
          skHand=smoothstep(.17,.25,vSkP.x);vec3 n=abs(normalize(vSkN));skV=vec2(n.z>n.y?vSkP.y:vSkP.z,-vSkP.x)*vec2(1.9,2.3);skVx=vec2(n.z>n.y?dFdx(vSkP.y):dFdx(vSkP.z),-dFdx(vSkP.x))*vec2(1.9,2.3);skVy=vec2(n.z>n.y?dFdy(vSkP.y):dFdy(vSkP.z),-dFdy(vSkP.x))*vec2(1.9,2.3);}
        vec3 skTan(vec3 N,vec3 q,vec2 gx,vec2 gy){vec3 p0=dFdx(-vViewPosition),p1=dFdy(-vViewPosition),u=cross(p1,N),v=cross(N,p0),T=u*gx.x+v*gy.x,B=u*gx.y+v*gy.y;float d=max(dot(T,T),dot(B,B));d=d==0.?0.:inversesqrt(d);return normalize(T*d*q.x+B*d*q.y+N*q.z);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        skSet();skGold=smoothstep(-.12,.14,(diffuseColor.r-diffuseColor.g)/(diffuseColor.r+diffuseColor.g+.001));
        diffuseColor.rgb=mix(mix(textureGrad(uSkin,skU,skX,skY).rgb,textureGrad(uSkin,skV,skVx,skVy).rgb,skHand),diffuseColor.rgb,skGold);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(.35,.6,skGold);')
      // Las crestas son láminas finas: su otra cara también debe mirar a la cámara, o el borde de luz la pinta de azul
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 vv=normalize(vViewPosition);normal=normalize(normal-2.*min(0.,dot(normal,vv))*vv);nonPerturbedNormal=normalize(nonPerturbedNormal-2.*min(0.,dot(nonPerturbedNormal,vv))*vv);}
        {vec3 na=textureGrad(uSkinN,skU,skX,skY).xyz*2.-1.,nb=textureGrad(uSkinN,skV,skVx,skVy).xyz*2.-1.;na.xy*=.9;nb.xy*=.6;
          normal=normalize(mix(mix(skTan(normal,na,skX,skY),skTan(normal,nb,skVx,skVy),skHand),normal,skGold));}`);
  }, 'scales');
}

// Sombra de contacto de las patas sobre el cuerpo: las separa del fondo de escamas
const PAW_PTS = [[-0.15, 0.3, -0.05], [-0.2, -0.17, 0.05], [0.12, -0.12, 0.11], [0.32, 0, 0.05]];
function addPawShade(m, k) {
  const u = { uPaw: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 99)) } };
  chain(m, (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPaw[8];varying vec3 vPw;float pwD(vec3 p,vec3 a,vec3 b){vec3 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/max(dot(d,d),1e-5),0.,1.));}')
      .replace('#include <opaque_fragment>', `{vec3 p=vPw+vec3(-.04,.13,0.)*${k.toFixed(3)};float d=9.;for(int c=0;c<2;c++){d=min(d,pwD(p,uPaw[c*4],uPaw[c*4+1])-${(0.2 * k).toFixed(3)});d=min(d,pwD(p,uPaw[c*4+1],uPaw[c*4+2])-${(0.13 * k).toFixed(3)});d=min(d,pwD(p,uPaw[c*4+2],uPaw[c*4+3])-${(0.12 * k).toFixed(3)});}
        outgoingLight*=mix(.2,1.,smoothstep(-.02,${(0.4 * k).toFixed(3)},d));}
#include <opaque_fragment>`);
  }, 'pawshade');
  return u;
}

export default {
  id: 'dragon', name: 'Dragón y la Perla', tag: 'Vuela desde la luna y se enrosca en tu foto', emoji: '🐉', colors: ['#1fa37c', '#d9a441', '#0b1f4d'],
  fonts: ['PlayfairDisplay'],
  assets: { bg: 'dragon_bg.webp', bgD: ['dragon_bg_d.webp', { data: true }], head: 'dragon_head.glb', claw: 'dragon_claw.glb' },
  background: 0x02061a, bloom: { strength: 0.22, radius: 0.55, threshold: 1.15 }, look: { shadow: 0x000412, vig: 0.4 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1, W / 7), CY = -0.12;
    const plate = worldPlate(ctx, A.bg, A.bgD, {
      z: -13, relief: 6, uniforms: { uA: { value: 0 } },
      fx: `vec3 b=texture2D(uMap,uv).rgb;float cl=smoothstep(.6,.25,vUv.y);uv.x+=(fbm(uv*vec2(5.,9.)+vec2(uTime*.05,0.))-.5)*.014*cl;SAMPLE c*=.74+uA*.4*smoothstep(.45,.0,distance(vUv,vec2(.5,.68)));c+=vec3(1.,.55,.2)*smoothstep(.55,.95,b.r-b.b*.6)*.5*(.5+.5*sin(uTime*3.+uv.x*40.));`
    });
    ctx.env({ texture: A.bg, gain: 0.8, lights: [{ p: [0, 10, 7], w: 9, h: 6, color: 0xdfeaff, gain: 4.5 }, { p: [-11, 0, 6], w: 4, h: 10, color: 0xffd58a, gain: 4 }, { p: [11, 0, 5], w: 4, h: 10, color: 0x6fd8ff, gain: 3 }, { p: [0, -10, 4], w: 10, h: 4, color: 0x3f7dff, gain: 1.6 }] });
    const moonL = new THREE.DirectionalLight(0xcfe0ff, 1.5); moonL.position.set(-2, 7, 6);
    const warm = new THREE.DirectionalLight(0xffca7a, 1.1), fireL = new THREE.PointLight(0xff7a22, 0, 12, 1.4); warm.position.set(6, -1, 6);
    const pl = new THREE.PointLight(0xfff0c8, 0, 12, 1.5);
    fireL.position.set(2.2, 3.6, 3.4); root.add(moonL, warm, pl, fireL);

    // Camino del dragón: una sola espiral continua en sentido horario. Nace en la luna, pasa rozando la cámara y se cierra
    // sobre la perla. Cada nodo: [vueltas que faltan, z, radio, centro y]; al ser una espiral, nunca hay un quiebre.
    const R0 = 2.1 * k, BR = 0.5 * k, HEAD = 3.1 * k, A_END = Math.PI * 1.06;
    const keys = [[3.55, -38, 1.0, 8.2], [3.2, -31, 3.6, 6.2], [2.8, -20, 5.2, 3.0], [2.45, -8, 4.5, 0.9], [2.12, 3.0, 3.0, 0.1], [1.82, 1.8, 3.2, 0.1], [1.5, -1.6, 3.1, CY], [1.2, -1.75, 2.62, CY], [0.95, -1.35, 2.16, CY], [0.6, -0.55, 2.1, CY], [0.25, 0.05, 2.1, CY], [0, 0.42, 2.12, CY]];
    const slope = (i, c) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i + 1)]; return (b[c] - a[c]) / (b[0] - a[0] || 1); };
    const key = (tau, c) => { let i = 0; while (i < keys.length - 2 && tau < keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = clamp01((tau - a[0]) / h), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * slope(i, c) + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * slope(i + 1, c); };
    const pts = [], T0 = keys[0][0], NP = 150;
    for (let i = 0; i <= NP; i++) { const tau = T0 * (1 - i / NP), a = A_END + tau * Math.PI * 2, rr = key(tau, 2) * k; pts.push(new THREE.Vector3(Math.cos(a) * rr, key(tau, 3) + Math.sin(a) * rr, key(tau, 1))); }
    // Cuello: el mismo cuerpo se separa del anillo, sube y gira hacia la cámara
    const e0 = pts[pts.length - 1]; for (const [x, y, z] of [[-0.2, 0.7, 0.36], [-0.28, 1.45, 0.7], [-0.12, 2.18, 1.04], [0.28, 2.74, 1.42], [0.78, 2.95, 1.9]]) pts.push(new THREE.Vector3(e0.x + x * k, e0.y + y * k, e0.z + z * k));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = 3000;
    const total = curve.getLength(), P = curve.getSpacedPoints(SAMPLES), T = [], N = [], B = [], out = new THREE.Vector3();
    for (let i = 0; i <= SAMPLES; i++) {
      const tg = P[Math.min(SAMPLES, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
      // El lomo siempre mira hacia afuera de la espiral
      out.set(P[i].x, P[i].y - lerp(CY, 6, clamp01((-P[i].z - 6) / 26)), 0).normalize(); const n = out.clone().addScaledVector(tg, -out.dot(tg)).normalize();
      if (N.length && n.dot(N[N.length - 1]) < 0.2) n.copy(N[N.length - 1]).addScaledVector(tg, -N[N.length - 1].dot(tg)).normalize();
      T.push(tg); N.push(n); B.push(new THREE.Vector3().crossVectors(tg, n));
    }
    // Suaviza el marco para que las escamas nunca se tuerzan de golpe
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < SAMPLES; i++) { N[i].add(N[i - 1]).add(N[i + 1]).addScaledVector(T[i], -N[i].dot(T[i])).normalize(); B[i].crossVectors(T[i], N[i]); }
    // Longitud recorrida en cada nodo, para marcar el ritmo del vuelo
    const cum = [0]; { const q = curve.getSpacedPoints(600), al = (tau) => { const a = A_END + tau * Math.PI * 2, rr = key(tau, 2) * k; out.set(Math.cos(a) * rr, key(tau, 3) + Math.sin(a) * rr, key(tau, 1)); let b = 0, d = 1e9; q.forEach((p, i) => { const e = p.distanceToSquared(out); if (e < d) { d = e; b = i; } }); return (b / 600) * total; }; cum[0] = al; }
    const alongs = [[0.5, 3.5], [1.3, 3.05], [2.1, 2.55], [2.75, 2.12], [3.3, 1.72], [3.8, 1.25], [4.25, 0.72], [4.7, 0.2]].map(([t, tau]) => [t, cum[0](tau)]); alongs.push([5.35, total]);
    const aSlope = (i) => { const a = alongs[Math.max(0, i - 1)], b = alongs[Math.min(alongs.length - 1, i + 1)]; return i === alongs.length - 1 ? 0 : (b[1] - a[1]) / (b[0] - a[0]); };
    const travel = (t) => { if (t <= alongs[0][0]) return alongs[0][1]; if (t >= 5.35) return total; let i = 0; while (t > alongs[i + 1][0]) i++; const a = alongs[i], b = alongs[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * aSlope(i) + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * aSlope(i + 1); };
    const LEN = total - cum[0](1.42), thick = (u) => BR * lerp(0.74, 1, E.io(clamp01(u / 0.2))) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.8)), 0.85) + 0.012;

    // Cuerpo
    const geo = new THREE.BufferGeometry(), vp = new Float32Array((RINGS + 1) * (SIDES + 1) * 3), vn = new Float32Array(vp.length), uv = new Float32Array((RINGS + 1) * (SIDES + 1) * 2), idx = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) { uv[(i * (SIDES + 1) + j) * 2] = j / SIDES; uv[(i * (SIDES + 1) + j) * 2 + 1] = (i / RINGS) * LEN / (BR * 2.6); }
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(vp, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(vn, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const sk = skin(), bodyM = new THREE.MeshPhysicalMaterial({ map: sk.map, normalMap: sk.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), metalness: 0.35, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.15, side: THREE.DoubleSide });
    addRim(bodyM, { color: 0x6fd8ff, power: 3, gain: 0.32 }); const paws = addPawShade(bodyM, k).uPaw.value;
    const body = new THREE.Mesh(geo, bodyM); body.frustumCulled = false; root.add(body);

    // Crines del lomo y borlas de la cola
    const finS = new THREE.Shape(); finS.moveTo(-0.16, 0); finS.quadraticCurveTo(-0.1, 0.5, -0.62, 1); finS.quadraticCurveTo(0.12, 0.72, 0.2, 0);
    const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 5 }); finG.translate(0, 0, -0.025);
    const FN = 150, fins = new THREE.InstancedMesh(finG, M.gold({ color: 0xffb02e, roughness: 0.26, side: THREE.DoubleSide, emissive: 0x7a2c00, emissiveIntensity: 0.4 }), FN); fins.frustumCulled = false; root.add(fins);

    // Cabeza en 3D: el eje +Z del grupo es hacia donde mira y el origen queda en la nuca
    let face = null; const head = new THREE.Group(), hm = A.head; hm.traverse((o) => { if (o.isMesh) { o.material.side = THREE.DoubleSide; o.material.envMapIntensity = 1.35; o.material.metalness = Math.min(0.62, o.material.metalness); o.material.color.set(0xfff0d4).multiplyScalar(1.12); addRim(o.material, { color: 0xa8e4ff, power: 3, gain: 0.35 }); addSelf(o.material, 0.36); face = addFace(o.material, FACE); } });
    hm.scale.setScalar(HEAD); hm.position.set(HEAD * HEAD_AT[0], HEAD * HEAD_AT[1], HEAD * HEAD_AT[2]); head.add(hm); root.add(head);
    const eyeG = FACE.eyes.at.map(([x, y]) => { const g = glow({ color: 0xff7a1a, size: 0.95 * k, gain: 0.9, power: 2.6, order: 12 }); g.position.set(x, y, 0.31).multiplyScalar(HEAD).add(hm.position); head.add(g); return g; });

    // Melena: mechones de oro en anillos sobre la nuca; tapan la unión y ondean con el vuelo
    const lockS = new THREE.Shape(); lockS.moveTo(-0.13, 0); lockS.bezierCurveTo(-0.2, 0.35, 0.1, 0.62, -0.08, 1); lockS.bezierCurveTo(0.2, 0.72, 0.16, 0.3, 0.13, 0);
    const lockG = new THREE.ExtrudeGeometry(lockS, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 7 }); lockG.translate(0, 0, -0.035);
    const MR = 3, MC = 15, mane = new THREE.InstancedMesh(lockG, M.gold({ color: 0xffb637, roughness: 0.3, side: THREE.DoubleSide, emissive: 0x6a2a00, emissiveIntensity: 0.35 }), MR * MC); mane.frustumCulled = false; root.add(mane);

    // Bigotes largos que se arrastran con el aire
    const WS = 26, wh = [-1, 1].map((sd) => { const g = new THREE.BufferGeometry(), p = new Float32Array((WS + 1) * 6 * 3), nn = new Float32Array(p.length), ix = []; for (let i = 0; i < WS; i++) for (let j = 0; j < 6; j++) { const a = i * 6 + j, b = i * 6 + ((j + 1) % 6); ix.push(a, a + 6, b, b, a + 6, b + 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, M.gold({ color: 0xffd27a, roughness: 0.25, emissive: 0x6a3a00, emissiveIntensity: 0.4 })); m.frustumCulled = false; root.add(m); return { sd, g, p, nn }; });

    // Garras: dos patas delanteras y dos traseras; al enroscarse sujetan la perla
    const pawSkin = skin(false), claws = CLAWS.map((c) => {
      const g = new THREE.Group(), m = A.claw.clone(true), sz = CLAW * k; let u = null;
      m.traverse((o) => {
        if (!o.isMesh) return; const q = o.material; o.frustumCulled = false; limbUV(o.geometry);
        // El mismo material del cuerpo, con su barniz y sus reflejos
        o.material = new THREE.MeshPhysicalMaterial({ map: q.map, normalMap: q.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), metalness: 0.35, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.15, side: THREE.DoubleSide });
        addScales(o.material, pawSkin); addRim(o.material, { color: 0x6fd8ff, power: 3, gain: 0.32 }); u = addClaw(o.material);
      });
      m.scale.set(sz, sz, sz * c.side); m.position.set(0.14 * sz, 0.12 * sz, 0); g.add(m); root.add(g); return { ...c, g, u };
    });

    // Perla
    const pearl = new THREE.Group(), pr = 1.5 * k;
    const ph = photoMesh(photo, { w: pr * 1.9, reveal: 'radial', bulge: 0.32, edge: 0xfff2c8, edgeGain: 3 }); ph.position.z = 0.1;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(pr, 48, 32), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uWhite: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vN,vV;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uWhite;varying vec3 vN,vV;void main(){float f=pow(max(0.,1.-max(0.,dot(vN,vV))),2.4);vec3 ir=.6+.4*cos(6.28*(f*1.2+vec3(0.,.33,.67)+vN.y*.35+uTime*.05));vec3 h=normalize(vec3(-.45,.7,.75));float s=pow(max(0.,dot(vN,h)),70.);float s2=pow(max(0.,dot(vN,normalize(vec3(.6,-.5,.7)))),24.)*.25;
        float ang=uTime*.55+(1.-length(vN.xy))*2.6;mat2 R=mat2(cos(ang),sin(ang),-sin(ang),cos(ang));vec2 q=R*vN.xy*(1.25+.5*f);float w=fbm(q*2.3+uTime*.1);float neb=fbm(q*3.1+w*2.2-uTime*.16);float fil=pow(max(0.,1.-abs(neb-.5)*3.4),7.);
        vec3 milk=mix(vec3(.015,.035,.2),vec3(.03,.36,.42),smoothstep(.34,.74,neb))+vec3(1.,.62,.2)*fil*.95+vec3(1.,.86,.6)*pow(max(0.,1.-length(vN.xy)),3.)*.75+mix(vec3(1.,.72,.34),ir,.35)*f*1.1+s*1.8+s2;vec3 c=mix(ir*1.15*f+s*2.2+s2,milk,uWhite);float a=clamp(f*.95+s+s2,0.,1.);gl_FragColor=vec4(c,mix(a,1.,uWhite));}`
    })); shell.renderOrder = 10;
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(pr * 3.3, pr * 3.3), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uAlpha;varying vec2 vUv;void main(){float r=length(vUv)*1.8;float an=atan(vUv.y,vUv.x);vec2 q=vec2(cos(an+r*1.1-uTime*.5),sin(an+r*1.1-uTime*.5));float n=fbm(q*2.2+r*2.-uTime*.7);float a=smoothstep(1.62,.95,r+(.5-n)*.95)*smoothstep(.8,1.,r);vec3 c=mix(vec3(1.,.32,.05),vec3(1.,.8,.36),smoothstep(.15,.75,a));gl_FragColor=vec4(c*a*.62*uAlpha,a);}`
    })); flame.position.z = -0.25;
    const pg = glow({ color: 0x7fb0ff, size: 8 * k, gain: 0.3, power: 2.4 }); pg.position.z = -0.6;
    const band = new THREE.Mesh(new THREE.TorusGeometry(pr * 0.985, 0.075 * k, 14, 90), M.gold({ roughness: 0.22 })); band.position.z = 0.12;
    pearl.add(pg, flame, band, ph, shell); root.add(pearl);

    // Farolillos
    const lanternTex = canvasTexture(256, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7e0d10'); g.addColorStop(0.5, '#ff5a1e'); g.addColorStop(0.8, '#ffb347'); g.addColorStop(1, '#8a1410'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(70,0,0,.55)'; x.lineWidth = 3; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.stroke(); } });
    const prof = [[0.16, -0.5], [0.34, -0.42], [0.47, -0.2], [0.5, 0], [0.47, 0.2], [0.34, 0.42], [0.16, 0.5]].map((p) => new THREE.Vector2(p[0], p[1]));
    const lg = new THREE.LatheGeometry(prof, 20), lmat = new THREE.MeshBasicMaterial({ map: lanternTex, color: new THREE.Color(1.5, 1.5, 1.5) }), capG = new THREE.CylinderGeometry(0.17, 0.17, 0.07, 14), tg = new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), gm = M.gold(), lans = [];
    [[-3.1, -2, -1.5, 0.8], [3.2, -1.2, -2, 0.7], [-3.6, 2.6, -4, 0.75], [3.8, 3.2, -5, 0.8], [-1.9, 4.4, -6, 0.7], [2.2, -3.2, -3, 0.55], [-4.4, 0.4, -6, 0.7], [4.7, 0.6, -7, 0.7]].forEach(([x, y, z, s], i) => {
      const g = new THREE.Group(); const a = new THREE.Mesh(lg, lmat), t1 = new THREE.Mesh(capG, gm), t2 = new THREE.Mesh(capG, gm), ts = new THREE.Mesh(tg, gm); t1.position.y = 0.52; t2.position.y = -0.52; ts.position.y = -0.8; const gl = glow({ color: 0xff7a2a, size: 2.6, gain: 0.7 }); g.add(gl, a, t1, t2, ts); g.scale.setScalar(s); g.userData = { x: x * (W / 7.5), y, z, i }; root.add(g); lans.push(g);
    });

    // Nubes que cruzan por delante
    const cloudTex = canvasTexture(256, 128, (x, w, h) => { const im = x.createImageData(w, h); const r = ctx.rnd; const blobs = Array.from({ length: 26 }, () => [w * (0.18 + 0.64 * r()), h * (0.42 + 0.26 * r()), 14 + 24 * r()]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let v = 0; for (const b of blobs) { const d = Math.hypot(i - b[0], j - b[1]) / b[2]; if (d < 1) v += (1 - d) * (1 - d); } const o = (j * w + i) * 4; im.data[o] = 205; im.data[o + 1] = 222; im.data[o + 2] = 255; im.data[o + 3] = Math.min(255, v * 150); } x.putImageData(im, 0, 0); });
    const clouds = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.8), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0.4, color: 0x9db8ee })); m.userData = { x: (i / 9) * 18 - 9, y: i % 3 === 0 ? 3.6 + (i % 2) : -3.4 - (i % 3) * 0.6, z: i % 2 ? 2.6 : -2.4, s: 0.16 + (i % 4) * 0.07 }; m.renderOrder = i % 2 ? 26 : 0; root.add(m); return m; });

    const stars = motes({ count: 120, box: [14, 13, 6], vel: [0.12, 0.12, 0], size: [0.03, 0.11], colors: [0xffffff, 0xbfe0ff, 0xffe2a0], gain: 1.6, shape: 'star' });
    const pop = burst({ emitters: [{ t: COIL, p: [0, CY, 1], n: 200 }, { t: PEARL, p: [0, 3, -6], n: 90 }], speed: [2, 9], gravity: -0.6, drag: 1.8, life: [0.8, 2.4], size: [0.05, 0.2], colors: [0xffe2a0, 0x8fe8ff, 0xffffff], gain: 2, shape: 'star' });
    const ring = shockRing({ color: 0xa8dcff, size: 15, gain: 1.4 }); ring.position.set(0, CY, 0.4);
    // Estela de chispas por donde pasa y aliento de fuego que enciende el nombre
    const wake = []; for (let q = 1.5; q < 5.2; q += 0.05) { const p = P[Math.round((travel(q) / total) * SAMPLES)]; wake.push({ t: q, p: [p.x, p.y, p.z], n: 5, w: 0.7 * k, h: 0.7 * k }); }
    const trail = burst({ emitters: wake, speed: [0.2, 1.5], gravity: -0.5, drag: 1.2, life: [0.7, 1.9], size: [0.05, 0.2], colors: [0xffd27a, 0xff9a3a, 0xa8ffe0], gain: 1.5, shape: 'star', seed: 21 });
    const makeBreath = (mouth, blow) => burst({ emitters: [{ t: ROAR, p: [mouth.x, mouth.y, mouth.z], n: 200, w: 0.25 * k, h: 0.2 * k, st: 0.95 }], dir: [blow.x, blow.y, blow.z], spread: 0.17, speed: [4, 13], gravity: 2.2, drag: 1.3, life: [0.45, 1.05], size: [0.05, 0.22], colors: [0xffb03a, 0xff6a14, 0xffe08a], gain: 1.6, shape: 'spark', order: 27, seed: 5 });
    const sparks = burst({ emitters: [{ t: ROAR + 0.25, p: [0, -2.5, 2.2], n: 170, w: W * 0.7, h: 0.8, st: 0.8 }], speed: [1, 4.5], gravity: 1.6, drag: 1.3, life: [0.6, 1.8], size: [0.05, 0.18], colors: [0xffc04a, 0xff7a1e, 0xfff0c0], gain: 1.7, shape: 'spark', order: 28, seed: 8 });
    root.add(stars, pop, ring, trail, sparks);

    const nm = M.goldText({ emissive: 0xff5a10, emissiveIntensity: 0 });
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.PlayfairDisplay, material: nm, gradient: ['#0f8a63', '#58d8a5', '#fff0b0', '#ffd36e'], size: 1.4, depth: 0.32, bevel: 0.06, maxW: W * 0.79, maxH: 1.35 });
    name.position.set(0, -2.8, 2); const shade = footShade({ y: -3.5, color: 0x020818, alpha: 0.78 }); root.add(name, shade);
    const lvl = new THREE.Group(), g3 = M.goldText();
    const word = letters3D('Nivel', { font: fonts.PlayfairDisplay, material: g3, gradient: ['#e09422', '#fff0b8'], size: 0.5, depth: 0.12, bevel: 0.02, maxW: 1.9, maxH: 0.4, upper: false });
    const num = counter3D({ font: fonts.PlayfairDisplay, material: g3, gradient: ['#d98b1c', '#ffe39a', '#ffffff'], size: 0.92, depth: 0.22, bevel: 0.04 });
    word.position.x = -0.72; num.position.x = 0.86; lvl.add(word, num); lvl.position.set(0, -3.8, 2); root.add(lvl);

    const v = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), Z = new THREE.Vector3(), scl = new THREE.Vector3(), tt = new THREE.Vector3();
    const at = (arr, f, out) => { const i = Math.max(0, Math.min(SAMPLES - 1, Math.floor(f))), r = f - i; return out.copy(arr[i]).lerp(arr[i + 1], Math.max(0, Math.min(1, r))); };
    const wob = (s, t, on) => Math.sin(s * 0.75 - t * 1.7) * 0.09 * on;

    const tmp = new THREE.Vector3(), rad3 = new THREE.Vector3(), tip = new THREE.Vector3(), sideV = new THREE.Vector3(), nrm = new THREE.Vector3(), pose = new THREE.Vector3(), CAM = new THREE.Vector3(0, 0, 1), XX = new THREE.Vector3(1, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), fx = new THREE.Vector3(), fy = new THREE.Vector3(), fz = new THREE.Vector3(), m4 = new THREE.Matrix4();
    const frame = (fwd, up, o) => { fz.copy(fwd).normalize(); fx.crossVectors(up, fz).normalize(); fy.crossVectors(fz, fx); return o.setFromRotationMatrix(m4.makeBasis(fx, fy, fz)); };

    const poseHead = (t, headS, done, brt) => {
        const hf = (headS / total) * SAMPLES; at(P, hf, head.position); at(T, Math.max(0, hf - 6), tt).normalize(); at(N, hf, n).normalize();
        // La coronilla apunta arriba en los tramos horizontales y hacia la cámara en los verticales: nunca vuela de cabeza
        const steep = tt.y * tt.y, look = Math.exp(-Math.pow((t - 2.78) / 0.42, 2)); frame(tmp.copy(tt).addScaledVector(CAM, 0.75 * look), tip.copy(UP).multiplyScalar(1.02 - steep).addScaledVector(CAM, steep), qa);
         pose.set(0.62 + 0.3 * brt + Math.sin(t * 0.8) * 0.16, -0.16 + Math.sin(t * 1.1) * 0.05 + 0.3 * seg(t, ROAR - 0.5, ROAR - 0.05) * (1 - seg(t, ROAR - 0.05, ROAR + 0.15)) + 0.2 * brt, lerp(0.8, 0.3, brt)).normalize(); frame(pose, UP, qb);
        head.quaternion.copy(qa).slerp(qb, done * 0.9); head.scale.setScalar(1 + hit(t, ROAR, 2.4) * 0.1);
    };
    // Fuego y vaho salen de la boca de verdad: se calcula su sitio en la postura del rugido
    poseHead(ROAR + 0.35, total, 1, 1); const mouth = new THREE.Vector3(-0.026, -0.17, 0.42).multiplyScalar(HEAD).add(hm.position).applyQuaternion(head.quaternion).add(head.position), blow = new THREE.Vector3(0, 0.06, 1).applyQuaternion(head.quaternion);
    root.add(makeBreath(mouth, blow));
    // Llamarada: tres láminas cruzadas que salen de la garganta, se ensanchan y se deshacen en humo
    const jetL = 5.6 * k, jetM = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHead: { value: 0 }, uTail: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;vec3 p=position;p.y+=uv.x*uv.x*.55;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uHead,uTail;varying vec2 vUv;void main(){float x=vUv.x,y=(vUv.y-.5)*2.;float w=mix(.1,.86,pow(x,.72));vec2 q=vec2(x*3.4-uTime*4.6,y*1.5/(.35+w));float n=fbm(q),n2=fbm(q*2.3+n*1.8-vec2(uTime*2.4,0.));
        float body=1.-abs(y)/w;float d=body*1.35+(n-.5)*1.5+(n2-.5)*.9-x*.55;d*=smoothstep(uHead,uHead-.24,x+(n-.5)*.22)*smoothstep(uTail-.2,uTail+.12,x+(n2-.5)*.2)*smoothstep(0.,.03,x);
        float a=smoothstep(.08,.5,d);vec3 c=mix(vec3(.32,.02,.0),vec3(.95,.2,.02),smoothstep(.12,.45,d));c=mix(c,vec3(1.,.56,.08),smoothstep(.4,.75,d));c=mix(c,vec3(1.,.93,.6),smoothstep(.75,1.2,d+(.25-x)*.8));gl_FragColor=vec4(c*a,a*.92);}`
    }), jet = new THREE.Group(); { const g = new THREE.PlaneGeometry(jetL, 2.5 * k, 24, 1); g.translate(jetL / 2, 0, 0); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(g, jetM); m.rotation.x = (i / 3) * Math.PI + 0.25; m.renderOrder = 26; m.frustumCulled = false; jet.add(m); } }
    root.add(jet);

    return {
      update(t, rig) {
        const brt = seg(t, ROAR - 0.1, ROAR + 0.15) * (1 - seg(t, ROAR + 0.9, ROAR + 1.7)), headS = travel(t), done = seg(t, 4.55, 5.5, E.io3), hold = Math.max(0, t - 8);
        rig.x = Math.sin(t * 0.4) * lerp(1.3, 0.8, done); rig.y = lerp(1.6, 0, seg(t, 0, 4.5)) + Math.sin(hold * 0.4) * 0.2; rig.z = lerp(2.2, 0, seg(t, 0, 5)) - Math.sin(hold * 0.33) * 0.35; rig.roll = Math.sin(seg(t, 2.6, 4.8, E.lin) * Math.PI) * 0.09;
        rig.shake = hit(t, 2.75, 3) * 0.4 + hit(t, COIL, 3.5) * 0.7;
        ctx.fx.uFlash.value = hit(t, COIL, 7) * 0.14; ctx.fx.uFlashC.value.set(0xcfe6ff);
        plate.userData.u.uA.value = hit(t, PEARL - 0.4, 0.9) * 2;
        // Cuerpo a lo largo del camino
        for (let i = 0; i <= RINGS; i++) {
          const u = i / RINGS, s = Math.max(0, headS - u * LEN), f = (s / total) * SAMPLES;
          at(P, f, v); at(N, f, n).normalize(); at(B, f, b).normalize();
          const on = 0.4 + 0.9 * (1 - done), w1 = wob(s, t, on) * Math.min(1, u * 6), w2 = wob(s + 3, t * 0.9, on) * 0.6 * Math.min(1, u * 6); v.addScaledVector(b, w1).addScaledVector(n, w2);
          const rad = thick(u) * (headS - u * LEN < 0 ? 0 : 1);
          for (let j = 0; j <= SIDES; j++) {
            const a = (j / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), o = (i * (SIDES + 1) + j) * 3;
            const nx = n.x * ca + b.x * sa, ny = n.y * ca + b.y * sa, nz = n.z * ca + b.z * sa;
            vp[o] = v.x + nx * rad; vp[o + 1] = v.y + ny * rad; vp[o + 2] = v.z + nz * rad; vn[o] = nx; vn[o + 1] = ny; vn[o + 2] = nz;
          }
        }
        geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
        for (let i = 0; i < FN; i++) {
          const u = 0.045 + (0.955 * (i + 0.6)) / FN, s = headS - u * LEN, f = (Math.max(0, s) / total) * SAMPLES;
          at(P, f, v); at(N, f, n).normalize(); at(T, f, tt).normalize(); Z.crossVectors(tt, n);
          const on = 0.4 + 0.9 * (1 - done); v.addScaledVector(Z, wob(s, t, on) * Math.min(1, u * 6)); v.addScaledVector(n, wob(s + 3, t * 0.9, on) * 0.6 * Math.min(1, u * 6) + thick(u) * 0.9);
          M4.makeBasis(tt, n, Z); q.setFromRotationMatrix(M4);
          const sz = s < 0 ? 0 : (0.42 + 0.14 * Math.sin(i * 1.7)) * k * lerp(1, 0.75, u) * (u > 0.94 ? 1.9 : 1); fins.setMatrixAt(i, M4.compose(v, q, scl.set(sz, sz * (1 + 0.12 * Math.sin(t * 4 + i * 0.6)), sz)));
        }
        fins.instanceMatrix.needsUpdate = true;
        // Cabeza: sigue la dirección del vuelo; al final gira hacia la cámara y respira
        poseHead(t, headS, done, brt);
        // Gestos: gruñe al pasar junto a la cámara, toma aire, ruge con la boca abierta de par en par y luego respira, parpadea y mira
        const growl = Math.exp(-Math.pow((t - 2.72) / 0.3, 2)), inhale = seg(t, ROAR - 0.6, ROAR - 0.12) * (1 - seg(t, ROAR - 0.12, ROAR + 0.02)), idle = t > ROAR + 1.9 ? Math.pow(Math.max(0, Math.sin((t - ROAR - 1.9) * 1.15 - 0.6)), 6) : 0, bt = (t + 0.9) % 2.7, bt2 = (t + 0.52) % 5.4;
        face.uFaceT.value = t; face.uWind.value = lerp(1, 0.15, done) + brt * 0.5;
        face.uJaw.value = lerp(0.36 + 0.05 * Math.sin(t * 2.6), -0.08, growl) + 0.06 * inhale - (0.68 + 0.035 * Math.sin(t * 47)) * brt - 0.2 * idle;
        face.uSnarl.value = Math.max(growl, brt, 0.7 * inhale, 0.6 * idle) + 0.12 * Math.sin(t * 3.1); face.uFrown.value = 0.25 + 0.75 * Math.max(growl, brt, inhale, idle);
        face.uBlink.value = brt > 0.05 || growl > 0.3 ? 0 : Math.max(bt < 0.2 ? Math.sin((bt / 0.2) * Math.PI) : 0, bt2 < 0.18 ? Math.sin((bt2 / 0.18) * Math.PI) : 0, 0.32 * inhale);
        face.uGaze.value.set(Math.sin(t * 0.9) * 0.55 * (1 - brt) - 0.35 * done, Math.sin(t * 0.63 + 1) * 0.25 - 0.2 * done); face.uEye.value = 0.4 + 0.12 * Math.sin(t * 2) + 1.3 * Math.max(brt, growl * 0.7, inhale); face.uThroat.value = 1.6 * brt + 0.5 * inhale + 0.25 * growl;
        for (const g of eyeG) g.material.uniforms.uAlpha.value = (1 - face.uBlink.value) * (0.1 + 0.85 * Math.max(brt, growl * 0.7, inhale));
        jet.visible = t > ROAR - 0.05 && t < ROAR + 1.7; if (jet.visible) { jet.position.set(-0.026, -0.17, 0.36).multiplyScalar(HEAD).add(hm.position).applyQuaternion(head.quaternion).add(head.position); tip.set(0, 0.03, 1).applyQuaternion(head.quaternion); jet.quaternion.setFromUnitVectors(XX, tip); jetM.uniforms.uHead.value = seg(t, ROAR, ROAR + 0.42, E.out2) * 1.3; jetM.uniforms.uTail.value = seg(t, ROAR + 0.8, ROAR + 1.45, E.lin) * 1.5 - 0.25; }
        // Melena: anillos que nacen en la nuca y se abren hacia atrás
        for (let i = 0; i < MR; i++) for (let j = 0; j < MC; j++) {
          const id = i * MC + j, s = headS - (0.42 + i * 0.2) * k, f = clamp01(s / total) * SAMPLES, a = ((j + (i % 2) * 0.5) / MC) * Math.PI * 2;
          at(P, f, v); at(N, f, n).normalize(); at(T, f, tt).normalize(); Z.crossVectors(tt, n);
          const ca = Math.cos(a), sa = Math.sin(a); rad3.copy(n).multiplyScalar(ca).addScaledVector(Z, sa); v.addScaledVector(rad3, thick(0) * 0.8);
          const lift = lerp(0.7, 0.34, i / (MR - 1)) + Math.sin(t * 5 + id * 1.3) * 0.09 - 0.25 * (1 - done); tip.copy(tt).multiplyScalar(-1).addScaledVector(rad3, lift).normalize();
          sideV.crossVectors(tip, rad3).normalize(); nrm.crossVectors(sideV, tip).normalize(); M4.makeBasis(sideV, tip, nrm); q.setFromRotationMatrix(M4);
          const sz = (0.72 + 0.2 * Math.sin(id * 2.7)) * k * (ca < -0.4 ? 0.72 : 1); mane.setMatrixAt(id, M4.compose(v, q, scl.set(sz * 1.1, sz, sz)));
        }
        mane.instanceMatrix.needsUpdate = true;
        // Bigotes
        for (const w of wh) {
          v.set(w.sd * 0.13, SNOUT[1], SNOUT[2]).multiplyScalar(HEAD).applyQuaternion(head.quaternion).add(head.position); const back = tmp.set(0, 0, -1).applyQuaternion(head.quaternion), sd = rad3.set(w.sd, 0, 0).applyQuaternion(head.quaternion), up2 = tip.set(0, 1, 0).applyQuaternion(head.quaternion);
          for (let i = 0; i <= WS; i++) {
            const u = i / WS, l = 2.3 * k, wv = Math.sin(u * 6 - t * 4.2 + w.sd) * 0.22 * u * k, rr = 0.045 * k * (1 - u * 0.85); nrm.copy(v).addScaledVector(sd, (1.15 * Math.sin(u * 1.5) + 0.25 * Math.sin(u * 5 - t * 2.6) * u) * k).addScaledVector(up2, (0.22 * Math.sin(u * 4.4 - t * 3.1 + w.sd) * u - 0.5 * u - 0.7 * u * u) * k + wv * 0.4).addScaledVector(back, (u * u * 0.62 - Math.sin(u * 3.14) * 0.12) * l);
            for (let j = 0; j < 6; j++) { const a = (j / 6) * 6.283, o = (i * 6 + j) * 3, x = Math.cos(a), y = Math.sin(a); w.p[o] = nrm.x + up2.x * x * rr + sd.x * y * rr; w.p[o + 1] = nrm.y + up2.y * x * rr + sd.y * y * rr; w.p[o + 2] = nrm.z + up2.z * x * rr + sd.z * y * rr; w.nn[o] = up2.x * x + sd.x * y; w.nn[o + 1] = up2.y * x + sd.y * y; w.nn[o + 2] = up2.z * x + sd.z * y; }
          }
          w.g.attributes.position.needsUpdate = w.g.attributes.normal.needsUpdate = true;
        }
        // Patas: en vuelo reman por turnos; al llegar, las del lado de la cámara se agarran al borde de la perla
        let np = 0; for (const q of paws) q.set(0, 0, 99);
        for (const c of claws) {
          const s = headS - c.at * k, f = (Math.max(0, s) / total) * SAMPLES, u = (c.at * k) / LEN, near = c.side > 0; c.g.visible = s > 0; at(P, f, v); at(N, f, n).normalize(); at(T, f, tt).normalize(); Z.crossVectors(tt, n);
          const grip = near ? Math.min(1.06, springy((q) => seg(q, 4.5 + c.at * 0.05, 4.95 + c.at * 0.05, E.io), t, 2, 0.55)) : 0;
          // Brazada: tira fuerte y recoge suave; codo y garra llegan después que el hombro
          const ph0 = t * 5.4 + c.at * 1.7 + (near ? 0 : Math.PI) + 0.5 * Math.sin(t * 0.9 + c.at), row = (d) => Math.sin(ph0 - d + 0.45 * Math.sin(ph0 - d)), beat = row(0), sw = 0.42 * beat * (1 - done * 0.75);
          // Vuelo: el brazo cuelga hacia atrás y se balancea. Agarre: el antebrazo apunta al centro de la perla
          tip.copy(n).multiplyScalar(-0.62 - sw * 0.5).addScaledVector(tt, -0.7 + sw).normalize(); nrm.copy(n).multiplyScalar(-1); tip.lerp(nrm, grip).normalize();
          sideV.copy(n).multiplyScalar(0.75).addScaledVector(tt, 0.4 + sw * 0.6).normalize().lerp(tt, grip); sideV.addScaledVector(tip, -sideV.dot(tip)).normalize(); nrm.crossVectors(tip, sideV);
          M4.makeBasis(tip, sideV, nrm); c.g.quaternion.setFromRotationMatrix(M4);
          c.g.position.copy(v).addScaledVector(Z, c.side * thick(u) * lerp(0.72, 0.98, grip)).addScaledVector(n, -thick(u) * 0.25 * (1 - grip));
          c.u.uCurl.value = lerp(0.3 + 0.38 * row(1.25), 0.62 + 0.07 * Math.sin(t * 2.2 + c.at), grip) - 0.5 * hit(t, 4.95, 3) * grip + 0.2 * brt; c.u.uElbow.value = lerp(0.4 * row(0.65), 0.05 * Math.sin(t * 1.6 + c.at), grip);
          if (near) { if (s > 0) PAW_PTS.forEach((q, i) => paws[np * 4 + i].set(q[0] + 0.14, q[1] + 0.12, q[2] * c.side).multiplyScalar(CLAW * k).applyQuaternion(c.g.quaternion).add(c.g.position)); np++; }
        }
        // Perla: baja de la luna
        const pd = seg(t, PEARL, 4.3, E.io3); pearl.visible = t > PEARL - 0.5;
        pearl.position.set(lerp(0, 0, pd), lerp(3.9, CY, pd) + Math.sin(t * 1.5) * 0.05, lerp(-11, 0.25, pd)); pearl.scale.setScalar(Math.max(0.001, seg(t, PEARL - 0.5, PEARL + 0.6, E.outBack)) * lerp(0.75, 1, pd));
        const p = seg(t, PHOTO, PHOTO + 0.9); ph.userData.u.uReveal.value = p; ph.visible = p > 0.01; band.visible = p > 0.01; band.scale.setScalar(lerp(1.5, 1, E.out3(p))); shell.material.uniforms.uWhite.value = 1 - seg(t, PHOTO - 0.1, PHOTO + 0.7); ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6.4) % 4.4) / 1.1);
        flame.material.uniforms.uAlpha.value = lerp(0.85, 0.25, p) + hit(t, COIL, 1.6); pl.position.copy(pearl.position).setZ(pearl.position.z + 2); pl.intensity = 3.5 + hit(t, COIL, 2) * 9;
        ring.userData.at(t, COIL, 1); fireL.intensity = 9 * brt * (0.85 + 0.15 * Math.sin(t * 38));
        for (const g of lans) { const d = g.userData, a = seg(t, 0.2 + d.i * 0.25, 2.4 + d.i * 0.25, E.out2); g.position.set(d.x + Math.sin(t * 0.5 + d.i) * 0.22, lerp(d.y - 9, d.y, a) + Math.sin(t * 0.7 + d.i * 2) * 0.16, d.z); g.rotation.z = Math.sin(t * 0.8 + d.i) * 0.08; }
        for (const c of clouds) { const d = c.userData; c.position.set(((((d.x + t * d.s * 3.2) + 10) % 20) + 20) % 20 - 10, d.y, d.z); }
        shade.material.uniforms.uAlpha.value = 0.78 * seg(t, NAME - 0.3, NAME + 0.6);
        for (const l of name.userData.letters) { const a0 = NAME + l.i * 0.05, a = seg(t, a0, a0 + 0.55, E.outBack); l.holder.visible = a > 0; l.holder.position.set(l.x, l.y - (1 - a) * 0.7 + Math.sin(t * 1.4 + l.i * 0.6) * 0.02, (1 - a) * 0.8); l.holder.rotation.set((1 - a) * -1.2, 0, 0); l.holder.scale.setScalar(Math.max(0.001, 0.4 + 0.6 * a)); }
        nm.emissiveIntensity = hit(t, NAME + 0.35, 1.3) * 1.5;
        const lv = seg(t, NAME + 1.1, NAME + 1.7, E.outBack); lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv)); num.userData.set(Math.max(1, Math.round(person.level * seg(t, NAME + 1.15, NAME + 2.1, E.out3))));
      },
      dispose() { num.userData.dispose(); }
    };
  }
};
