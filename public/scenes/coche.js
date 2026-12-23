// Cupé de los 80 hecho por código: faros que se levantan, ruedas que giran y doblan, carrocería con suspensión. Frente en +X, suelo en y = 0, mide ~4.2 de largo.
import { THREE, chain, addSelf } from './kit.js';
import { toonMat, inkOutline } from './fx2d.js';
import { roundBox } from './forms.js';

const hex = (c) => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
/**
 * style 'toon' = dibujo con contorno de tinta; 'gloss' = pintura de coche con reflejos.
 * userData: { body, wheels: [{ steer, spin }], pops, U: { uHead, uTail, uRef }, set(o) } con set({ pop, steer, spin, roll, pitch, bounce, head, tail }).
 */
export function createCar({ style = 'toon', paint = '#fff3dc', low = '#1c1140', stripes = ['#ff7a1a', '#ff2e7e', '#12a7a0'], glass = '#1a1446', ink = 0x160a2c, outline = 0.02, light = [-0.45, 0.8, 0.5], shade = [0.62, 0.42, 0.78], glow = '#fff2b0', under = null } = {}) {
  const U = { uHead: { value: 0 }, uTail: { value: 0.4 }, uRef: { value: 0 } }, g = new THREE.Group(), body = new THREE.Group(), toon = style === 'toon', mats = [];
  g.add(body);
  const mat = (key, pat, o = {}) => {
    if (toon) { const m = toonMat({ light, shade, steps: [0.0, 0.03], rim: 0.22, spec: o.matte ? 0 : 0.4, uniforms: U, frag: `vec3 vP=vO,K=c;float Em=0.,Gl=0.;{${pat}}c=K;emi=Em;`, side: o.side || THREE.FrontSide }); mats.push(m); return m; }
    const m = addSelf(new THREE.MeshPhysicalMaterial({ metalness: o.matte ? 0.1 : 0.45, roughness: o.matte ? 0.7 : 0.24, clearcoat: o.matte ? 0 : 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3, side: o.side || THREE.FrontSide }), 0.05);
    chain(m, (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;uniform float uHead,uTail,uRef;').replace('#include <color_fragment>', `#include <color_fragment>\nfloat Em=0.,Gl=0.;vec3 K=diffuseColor.rgb;{${pat}}diffuseColor.rgb=K;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.05,Gl);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=K*Em*3.;'); }, `coche-${key}`);
    mats.push(m); return m;
  };
  const put = (geo, m, parent = body, w = outline) => { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; if (toon && w) mats.push(inkOutline(q, { width: w, color: ink }).material); parent.add(q); return q; };
  const WX = [1.27, -1.27], WR = 0.36, extr = (pts, w, bev) => { const s = new THREE.Shape(); pts(s); const e = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 4, curveSegments: 20 }); e.translate(0, 0, -(w - bev * 2) / 2); return e; };

  // Carrocería: perfil con los pasos de rueda recortados
  const low1 = extr((s) => { s.moveTo(-1.98, 0.3); s.lineTo(-2.04, 0.5); s.lineTo(-2.0, 0.8); s.lineTo(-1.3, 0.87); s.lineTo(-0.2, 0.86); s.lineTo(0.95, 0.82); s.quadraticCurveTo(1.6, 0.76, 1.94, 0.62); s.lineTo(2.02, 0.48); s.lineTo(1.96, 0.24); s.lineTo(WX[0] + 0.42, 0.24); s.absarc(WX[0], 0.34, 0.42, -0.24, Math.PI + 0.24, false); s.lineTo(WX[1] + 0.42, 0.24); s.absarc(WX[1], 0.34, 0.42, -0.24, Math.PI + 0.24, false); s.lineTo(-1.98, 0.3); }, 1.66, 0.07), p = low1.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) * (1 - 0.09 * THREE.MathUtils.smoothstep(x, 1.3, 2.1) - 0.05 * THREE.MathUtils.smoothstep(-x, 1.5, 2.1) - 0.05 * THREE.MathUtils.smoothstep(y, 0.62, 0.9))); } low1.computeVertexNormals();
  const line = (e, w = '.010') => `K=mix(K,K*.42,smoothstep(${w},${w}*.5,abs(${e})));`;
  put(low1, mat('chapa', `float az=abs(vP.z);K=${hex(paint)};float side=step(.735,az)*step(abs(vP.x),1.97);float q=vP.y-.02*vP.x;
    if(side>.5){float s=(q-.575)/.045;float on=step(-1.95,vP.x-(q-.6)*1.2)*step(vP.x+(q-.6)*1.2,1.86);if(s>0.&&s<3.&&on>.5){K=s<1.?${hex(stripes[2])}:s<2.?${hex(stripes[1])}:${hex(stripes[0])};if(fract(s)<.12)K=${hex(paint)};}if(q<.47)K=${hex(low)};if(vP.y>.3){${line('vP.x-.66+.05*(vP.y-.5)')}${line('vP.x+.46')}}if(abs(vP.x+.30)<.09&&abs(vP.y-.765)<.018)K=${hex(low)};}
    else{if(vP.y<.45)K=${hex(low)};if(vP.y>.6&&vP.x>0.){${line('vP.x-.96')}${line('az-.66', '.008')}}if(vP.y>.6&&vP.x<-1.2){${line('vP.x+1.46')}}}
    if(vP.x>1.93&&vP.y>.40&&vP.y<.60&&az<.70){K=${hex(low)}*.7;if(az>.46&&vP.y<.555){K=${hex('#ffb02e')};Em=.35;}else if(fract(vP.y*26.)<.35)K*=2.2;}
    if(vP.x<-1.98&&vP.y>.53&&vP.y<.735&&az<.74){float cell=step(.06,abs(fract(vP.z*4.6)-.5));K=az<.25?${hex('#fff1cf')}:mix(${hex(low)},vec3(.95,.05,.08),cell);Em=az<.25?0.:cell*uTail;}`));
  // Habitáculo: cristales, pilares, persiana trasera
  const top = extr((s) => { s.moveTo(-1.42, 0.84); s.lineTo(-0.74, 1.22); s.quadraticCurveTo(-0.3, 1.25, 0.14, 1.22); s.lineTo(0.84, 0.82); s.lineTo(-1.42, 0.84); }, 1.44, 0.055), tp = top.attributes.position; for (let i = 0; i < tp.count; i++) tp.setZ(i, tp.getZ(i) * (1 - 0.2 * THREE.MathUtils.clamp((tp.getY(i) - 0.86) / 0.4, 0, 1))); top.computeVertexNormals();
  put(top, mat('cabina', `float az=abs(vP.z),hw=.72*(1.-.2*clamp((vP.y-.86)/.4,0.,1.)),sd=step(hw-.045,az);float df=((vP.x-.14)*.40+(vP.y-1.22)*.70)/.806,dr=((vP.x+.74)*-.38+(vP.y-1.22)*.68)/.779;K=${hex(glass)};Gl=1.;float r=fract(vP.x*.75+vP.y*1.15+vP.z*.35+uRef);K=mix(K,K*1.6+vec3(.16,.13,.24),step(.62,r)*step(r,.86));K=mix(K,vec3(.90,.72,.80),step(.68,r)*step(r,.735)*.75);
    float pil=0.;if(sd>.5)pil=max(max(step(-.045,df),step(-.045,dr)),max(step(abs(vP.x+.42),.045),step(1.165,vP.y)));else{pil=max(step(1.235,vP.y),step(hw-.10,az));if(vP.y>1.19&&vP.x>-.72&&vP.x<.12)pil=1.;if(vP.x<-.76&&pil<.5&&fract(vP.y*17.)<.5){K=${hex(low)};Gl=0.;}}if(pil>.5){K=${hex(paint)};Gl=0.;}if(vP.y<.895&&sd>.5){K=${hex(low)};Gl=0.;}`));
  const dark = mat('negro', `K=${hex(low)};`, { matte: true }), white = mat('claro', `K=${hex(paint)};`);
  for (const s of [-1, 1]) { const f = roundBox(0.16, 0.17, 1.56, 0.05, 0.03); f.translate(s * 2.03, s > 0 ? 0.36 : 0.42, 0); put(f, dark); const m = roundBox(0.16, 0.12, 0.2, 0.04, 0.02); m.translate(0.5, 0.95, s * 0.84); put(m, white); const c = roundBox(0.07, 0.17, 0.05, 0.02, 0.01); c.translate(-1.86, 0.93, s * 0.55); put(c, dark, body, 0); for (const x of WX) { const t = new THREE.TorusGeometry(0.435, 0.045, 8, 26, Math.PI + 0.3); t.rotateZ(-0.15); t.scale(1, 1, 1.5); t.translate(x, 0.34, s * 0.79); put(t, white, body, outline * 0.8); } }
  { const a = roundBox(0.34, 0.05, 1.42, 0.02, 0.018); a.rotateZ(-0.12); a.translate(-1.9, 1.03, 0); put(a, white); const e = new THREE.CylinderGeometry(0.055, 0.055, 0.3, 14); e.rotateZ(Math.PI / 2); e.translate(-2.08, 0.27, -0.46); put(e, mat('tubo', 'K=vec3(.75,.72,.85);')); const l = roundBox(0.3, 0.05, 1.5, 0.02, 0.018); l.translate(2.0, 0.21, 0); put(l, dark); }
  // Faros escamoteables
  const pops = [-1, 1].map((s) => { const h = new THREE.Group(), b = roundBox(0.36, 0.15, 0.36, 0.04, 0.02); h.position.set(1.3, 0.775, s * 0.5); b.translate(0.18, -0.075, 0); put(b, mat('faro', `K=${hex(paint)};if(vP.x>.345&&abs(vP.y+.075)<.056&&abs(vP.z)<.155){K=mix(vec3(.45,.42,.5),${hex(glow)},uHead);Em=uHead;}`), h); body.add(h); return h; });
  // Ruedas
  const prof = [[0.05, 0.13], [0.24, 0.125], [0.25, 0.15], [0.335, 0.14], [0.36, 0.1], [0.36, -0.1], [0.335, -0.14], [0.25, -0.15], [0.24, -0.125], [0.05, -0.13]].map(([r, y]) => new THREE.Vector2(r, y)), wg = new THREE.LatheGeometry(prof, 36); wg.rotateX(Math.PI / 2);
  const wm = mat('rueda', `float r=length(vP.xy),a=atan(vP.y,vP.x);K=vec3(.045,.03,.075);if(r<.245){float s=abs(fract(a*8./6.2832)-.5);K=r<.075?${hex(stripes[0])}:mix(vec3(.10,.06,.16),${hex(paint)},max(step(s,.2+.03/r),step(.205,r)));}else if(abs(r-.262)<.008)K=${hex(paint)};else if(r>.285&&r<.325&&fract(a*4.775)<.62&&abs(fract(a/3.1416)-.5)<.17)K=${hex(paint)};if(abs(vP.z)<.10&&r>.34&&fract(a*19.)<.3)K*=.3;`, { matte: true, side: THREE.DoubleSide });
  const wheels = WX.flatMap((x) => [-1, 1].map((s) => { const steer = new THREE.Group(), spin = new THREE.Group(); steer.position.set(x, WR, s * 0.7); steer.add(spin); g.add(steer); put(wg, wm, spin); return { steer, spin, front: x > 0 }; }));
  if (under) { const u = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(under) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 uC;varying vec2 vUv;void main(){vec2 q=abs(vUv-.5)*2.;q=max(vec2(0.),q-vec2(.55,.35))/vec2(.45,.65);gl_FragColor=vec4(uC*exp(-dot(q,q)*3.5),1.);}' })); u.rotation.x = -Math.PI / 2; u.position.y = 0.03; g.add(u); }
  g.userData = { body, wheels, pops, U, mats, set({ pop = 0, steer = 0, spin = 0, spinR = spin, roll = 0, pitch = 0, bounce = 0, head = pop, tail = 0.4 }) { pops.forEach((h) => { h.rotation.z = pop * 0.72; }); wheels.forEach((w) => { w.steer.rotation.y = w.front ? steer : 0; w.spin.rotation.z = -(w.front ? spin : spinR); }); body.rotation.set(roll, 0, pitch); body.position.y = bounce; U.uHead.value = head; U.uTail.value = tail; } };
  return g;
}
