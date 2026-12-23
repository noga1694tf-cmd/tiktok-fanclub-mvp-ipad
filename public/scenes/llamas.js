// Cintas de fuego en 3D con acabado de grabado: lenguas recortadas, contorno de tinta y núcleo blanco. Siempre muestran la cara ancha a la cámara, como un trazo de pincel.
import { THREE, GLSL_NOISE } from './kit.js';

/** pts: puntos del recorrido. loop: circuito cerrado. userData.u: uHead y uTail (0..1, tramo visible), uCols… Se dibuja dos veces para pasar por detrás y por delante del dibujo. */
export function fireRibbon(ctx, pts, { w = 0.8, seg = 150, loop = false, cols = [0x5a0616, 0xd3141f, 0xff7416, 0xffd24a, 0xfff6da], order = 18, front = 22, speed = 3.2, lick = 1.5, wob = 0.12, seed = 0 } = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), loop, 'centripetal'), L = cv.getLength(), P = cv.getSpacedPoints(seg), pos = [], tan = [], su = [], idx = [], T = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { const a = P[loop ? (i - 1 + seg) % seg : Math.max(0, i - 1)], b = P[loop ? (i + 1) % seg : Math.min(seg, i + 1)]; T.subVectors(b, a).normalize(); for (const s of [-1, 1]) { pos.push(P[i].x, P[i].y, P[i].z); tan.push(T.x, T.y, T.z); su.push(s, i / seg); } if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(tan, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(su, 2)); g.setIndex(idx);
  const u = { uTime: { value: 0 }, uHead: { value: 1 }, uTail: { value: 0 }, uW: { value: w }, uK: { value: 1 }, uDim: { value: 1 }, uC0: { value: new THREE.Color(cols[0]) }, uC1: { value: new THREE.Color(cols[1]) }, uC2: { value: new THREE.Color(cols[2]) }, uC3: { value: new THREE.Color(cols[3]) }, uC4: { value: new THREE.Color(cols[4]) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: loop ? { LOOP: 1 } : {},
    vertexShader: `${GLSL_NOISE} attribute vec3 aT;attribute vec2 aS;uniform float uTime,uHead,uTail,uW;varying vec3 vS;void main(){float t=floor(uTime*24.)/24.,l=aS.y-uTail;
      #ifdef LOOP
      l=fract(l);
      #endif
      l/=max(uHead-uTail,.001);float k=clamp(l,0.,1.),pf=smoothstep(0.,.72,k)*sqrt(max(0.,1.-pow(max(0.,(k-.70)/.30),2.2)));vec4 q=modelMatrix*vec4(position,1.);vec3 T=normalize(mat3(modelMatrix)*aT),V=normalize(cameraPosition-q.xyz),S=normalize(cross(T,V)+vec3(1e-5));
      float s=aS.y*${L.toFixed(3)},wb=(vn(vec2(s*.55-t*2.2,${(seed * 3.7 + 1).toFixed(2)}))-.5)*2.;q.xyz+=S*(aS.x*uW*pf*(1.35)+wb*${wob.toFixed(3)}*${w.toFixed(3)}*3.);vS=vec3(l,aS.x,s);gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `${GLSL_NOISE} uniform float uTime,uK,uDim;uniform vec3 uC0,uC1,uC2,uC3,uC4;varying vec3 vS;void main(){if(vS.x<0.||vS.x>1.)discard;float t=floor(uTime*24.)/24.,v=vS.y,av=abs(v),s=vS.z/${w.toFixed(3)};
      float sd=v>0.?0.:7.3,q=s*${(0.62).toFixed(2)}+av*${lick.toFixed(2)}-t*${speed.toFixed(2)}+sd,id=floor(q),f=fract(q),h=h21(vec2(id,sd+${seed.toFixed(1)})),tg=pow(f,1.7)*(.45+.55*h);
      float q2=s*1.55+av*${(lick * 1.6).toFixed(2)}-t*${(speed * 1.7).toFixed(2)}+sd*2.,f2=fract(q2),tg2=pow(f2,2.)*h21(vec2(floor(q2),3.+sd));float e=.44+.50*tg+.20*tg2-.10*vn(vec2(s*2.5-t*6.,v*3.)),d=e-av;if(d<0.)discard;
      float fl=vn(vec2(s*.9-t*4.2,v*3.4)),b=d/e+.22*(fl-.5)+.10*(vn(vec2(s*3.-t*9.,v*8.))-.5);vec3 c=uC1;c=mix(c,uC2*1.05,smoothstep(.30,.34,b));c=mix(c,uC3*1.12,smoothstep(.52,.56,b));c=mix(c,uC4*1.35,smoothstep(.74,.79,b));
      float ln=abs(fract(v*3.2+1.5*vn(vec2(s*.8-t*3.6,v*1.4)))-.5);c=mix(c,uC0,smoothstep(.055,.025,ln)*smoothstep(.10,.2,b)*smoothstep(.62,.5,b)*.85);c=mix(uC0,c,smoothstep(.035,.055,d));gl_FragColor=vec4(c*uDim,uK*smoothstep(0.,.018,d));}` });
  const G = new THREE.Group(); for (const [o, dt] of [[order, false], [front, true]]) { const m = new THREE.Mesh(g, dt ? mat : Object.assign(mat.clone(), { uniforms: u })); m.renderOrder = o; m.frustumCulled = false; G.add(m); }
  G.userData = { u, cols: (c) => c.forEach((x, i) => u[`uC${i}`].value.set(x)) }; (ctx.root || ctx).add(G); return G;
}
