// Animación dibujada fotograma a fotograma: una hoja con todos los dibujos y un plano que enseña el que toca.
import { THREE, clamp01, GLSL_NOISE } from './kit.js';

/**
 * tex: hoja de fotogramas · m: { cols, rows, n, w, h } · h: alto en unidades de la escena · fps: ritmo por defecto.
 * userData: { u, w, h, at(i) muestra el fotograma i, play(t, desde, { fps, loop, from, to }) devuelve el fotograma puesto }
 * uniformes: uTint (tono), uRim (luz de contorno, color), uRimD (de qué lado viene), uSil/uSilC (silueta), uAlpha, uGain, uSat (0 = gris).
 * solid: el dibujo ocupa su sitio en profundidad, para que otras cosas puedan pasar por delante y por detrás.
 * decal: { tex, track } estampa una imagen sobre la tela roja del dibujo siguiendo el cuerpo: track[i] = [cx, cy, medio ancho, medio alto, giro] en 0…1 del fotograma.
 */
export function frames(tex, m, { h = 4, fps = 12, order = 10, depthTest = true, z = 0, add = false, decal = null, solid = false } = {}) {
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  const u = { uMap: { value: tex }, uF: { value: new THREE.Vector4(0, 0, 1 / m.cols, 1 / m.rows) }, uTexel: { value: new THREE.Vector2(1 / (m.w * m.cols), 1 / (m.h * m.rows)) }, uTint: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color(0, 0, 0) }, uRimD: { value: new THREE.Vector2(0.5, 0.8) }, uRimW: { value: 3 }, uSil: { value: 0 }, uSilC: { value: new THREE.Color(0, 0, 0) }, uAlpha: { value: 1 }, uGain: { value: 1 }, uSat: { value: 1 }, uCut: { value: 0 } };
  if (decal) { u.uDc = { value: decal.tex }; u.uDp = { value: new THREE.Vector4(0.5, 0.5, 0.1, 0.1) }; u.uDr = { value: 0 }; u.uAsp = { value: m.w / m.h }; }
  const w = (h * m.w) / m.h, mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: solid, depthTest, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `${decal ? 'uniform sampler2D uDc;uniform vec4 uDp;uniform float uDr,uAsp;' : ''}uniform sampler2D uMap;uniform vec4 uF;uniform vec2 uTexel,uRimD;uniform vec3 uTint,uRim,uSilC;uniform float uRimW,uSil,uAlpha,uGain,uSat,uCut;varying vec2 vUv;
      vec4 S(vec2 q){return texture2D(uMap,uF.xy+clamp(q,vec2(.004),vec2(.996))*uF.zw);}
      void main(){vec4 c=S(vUv);if(c.a<.01||vUv.y<uCut)discard;${decal ? `{vec2 q=vUv-uDp.xy;q.x*=uAsp;float cs=cos(uDr),sn=sin(uDr);q=mat2(cs,-sn,sn,cs)*q;q/=vec2(uDp.z*uAsp,uDp.w);if(max(abs(q.x),abs(q.y))<1.){q.x=asin(clamp(q.x*.94,-1.,1.))/asin(.94);vec4 k=texture2D(uDc,q*.5+.5);float red=smoothstep(.06,.16,c.r-max(c.g,c.b)),sh=clamp(c.r*1.9,.25,1.25);c.rgb=mix(c.rgb,k.rgb*sh,k.a*red);}}` : ''}vec2 d=uRimD*uRimW*uTexel/uF.zw;float e=clamp(c.a-S(vUv+d).a,0.,1.)*.65+clamp(c.a-S(vUv+d*2.2).a,0.,1.)*.35;vec3 k=mix(vec3(dot(c.rgb,vec3(.34,.42,.24))),c.rgb,uSat)*uTint*uGain+uRim*e;k=mix(k,uSilC,uSil);gl_FragColor=vec4(k,c.a*uAlpha);}` }));
  mesh.position.z = z; mesh.renderOrder = order; let last = -1;
  const at = (i) => { i = Math.max(0, Math.min(m.n - 1, Math.floor(i))); if (m.hoja) i = m.hoja[i]; mesh.userData.dib = i; if (i !== last) { last = i; const x = i % m.cols, y = Math.floor(i / m.cols); u.uF.value.set(x / m.cols, 1 - (y + 1) / m.rows, 1 / m.cols, 1 / m.rows); const d = decal?.track[i]; if (d) { u.uDp.value.set(d[0], d[1], d[2], d[3]); u.uDr.value = d[4]; } } return i; };
  mesh.userData = { u, w, h, m, at, play(t, t0 = 0, { fps: f = fps, loop = false, from = 0, to = m.n } = {}) { const n = to - from, i = Math.floor((t - t0) * f + 1e-4); return at(from + (loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)))); } };
  at(0); return mesh;
}

/** Bandada: muchas copias de un mismo ciclo, cada una en su fotograma. place(i, t) → { x, y, z, s, rot, flip, f, a } */
export function flockOf(tex, m, count, { h = 1, order = 8, color = 0x05080c, shade = 1 } = {}) {
  const b = new THREE.PlaneGeometry((h * m.w) / m.h, h), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), R = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); A.setUsage(THREE.DynamicDrawUsage); R.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', A); g.setAttribute('aR', R); g.instanceCount = count;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uMap: { value: tex }, uG: { value: new THREE.Vector2(m.cols, m.rows) }, uC: { value: new THREE.Color(color) }, uS: { value: shade } },
    vertexShader: 'attribute vec4 aA,aR;uniform vec2 uG;varying vec2 vUv;varying vec2 vR;void main(){float c=cos(aR.x),s=sin(aR.x);vec2 p=position.xy*vec2(aR.y,1.)*aA.w;p=mat2(c,s,-s,c)*p;float i=floor(aR.z+.5),x=mod(i,uG.x),y=floor(i/uG.x);vUv=(vec2(x,uG.y-1.-y)+clamp(uv,.004,.996))/uG;vR=vec2(aR.w,uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(aA.xyz+vec3(p,0.),1.);}',
    fragmentShader: 'uniform sampler2D uMap;uniform vec3 uC;uniform float uS;varying vec2 vUv;varying vec2 vR;void main(){vec4 c=texture2D(uMap,vUv);if(c.a<.02)discard;c.rgb=mix(vec3(dot(c.rgb,vec3(.34,.42,.24)))*vec3(.86,.98,1.1),c.rgb,.18);gl_FragColor=vec4(mix(c.rgb,uC,uS),c.a*vR.x);}' }));
  mesh.frustumCulled = false; mesh.renderOrder = order;
  mesh.userData = { set(i, x, y, z, s, rot = 0, flip = 1, f = 0, a = 1) { A.setXYZW(i, x, y, z, s); R.setXYZW(i, rot, flip, ((Math.floor(f) % m.n) + m.n) % m.n, clamp01(a)); }, done() { A.needsUpdate = R.needsUpdate = true; } };
  return mesh;
}

/** Pone un personaje con los pies en (x, y): H es la altura del cuerpo de pie. */
export function plant(f, x, y, z, H, { yaw = 0, flip = 1 } = {}) {
  const m = f.userData.m, s = (H * m.H) / f.userData.h, ox = (0.5 - m.cx) * f.userData.w * s * flip; f.visible = true;
  f.scale.set(s * flip, s, 1); f.rotation.set(0, yaw, 0); f.position.set(x + ox * Math.cos(yaw), y + (0.5 - m.foot) * f.userData.h * s, z - ox * Math.sin(yaw)); return f;
}

/** Aura de energía dibujada a tintas planas: llamas que nacen de la silueta del fotograma que toca y suben. */
export function aura(f, { order = 9, pad = 1.7 } = {}) {
  const { w, h, u: fu } = f.userData, u = { uMap: fu.uMap, uF: fu.uF, uTime: { value: 0 }, uK: { value: 0 }, uC0: { value: new THREE.Color(0xb80f26) }, uC1: { value: new THREE.Color(0xff6a14) }, uC2: { value: new THREE.Color(0xffe9a0) }, uAs: { value: w / h } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * pad, h * pad), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: f.material.depthTest, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU;void main(){vU=(uv-.5)*${pad.toFixed(3)}+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform vec4 uF;uniform float uTime,uK,uAs;uniform vec3 uC0,uC1,uC2;varying vec2 vU;
      float al(vec2 q){return q.x<.0||q.x>1.||q.y<.0||q.y>1.?0.:texture2D(uMap,uF.xy+clamp(q,vec2(.004),vec2(.996))*uF.zw).a;}
      void main(){float T=floor(uTime*14.)/14.;vec2 q=vU,s=q*vec2(uAs,1.);float n=fbm(vec2(s.x*8.,s.y*4.5-T*3.2)),n2=vn(vec2(s.x*19.,s.y*9.-T*6.)),m=0.;
        for(int i=0;i<9;i++){float f=(float(i)+1.)/9.;vec2 o=vec2((vn(vec2(s.y*7.-T*4.,s.x*6.+f*2.))-.5)*.13*f/uAs,-f*.26*uK);m=max(m,al(q+o)*(1.-f*(.35+n*.75)-n2*.18*f));}
        for(int i=0;i<8;i++){float a=float(i)*.7854+T*3.;m=max(m,al(q+vec2(cos(a)/uAs,sin(a))*(.020+.030*n)*uK)*.62);}
        float a0=smoothstep(.16,.19,m),a1=smoothstep(.40,.43,m),a2=smoothstep(.62,.65,m);vec3 c=mix(uC0,uC1,a1);c=mix(c,uC2,a2);gl_FragColor=vec4(c*(1.+.35*a2),a0*min(1.,uK*3.));}` }));
  m.renderOrder = order; m.position.z = -0.05; f.add(m); f.userData.aura = { m, u, set(t, k, cols) { u.uTime.value = t; u.uK.value = k; m.visible = k > 0.01; if (cols) cols.forEach((c, i) => u[`uC${i}`].value.set(c)); } }; return f.userData.aura;
}
