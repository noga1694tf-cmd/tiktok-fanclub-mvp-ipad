// 8 · LA INVOCACIÓN — en una cisterna bajo la ciudad, la Maga (la streamer en 3D) despierta los sellos, gira y te invoca dentro del círculo.
import { THREE, E, seg, hit, lerp, clamp01, on, canvas, tex, cel, backdrop, screen, letters, label, bits, sparkles, impact, fitY, rand, TAU } from '../kit2d.js';
import { createMaga, vec } from '../maga.js';

const EYES = 0.52, CUT = 0.98, SPIN = 1.72, BURST = 2.36, FACE = 2.5, NAME = 3.02, SEAL = 3.66, LEN = 9.6;

// Círculo mágico inventado: anillos, estrella de dos cuadrados y signos propios
function sigil(S = 1024) {
  const c = canvas(S, S), x = c.getContext('2d'), r0 = S * 0.47;
  x.translate(S / 2, S / 2); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round'; x.shadowColor = '#fff'; x.shadowBlur = S * 0.012;
  const ring = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); };
  ring(r0, 9); ring(r0 * 0.955, 3); ring(r0 * 0.79, 5); ring(r0 * 0.76, 2); ring(r0 * 0.36, 5); ring(r0 * 0.33, 2);
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, k = i % 6 ? 0.93 : 0.905; x.lineWidth = i % 6 ? 2 : 5; x.beginPath(); x.moveTo(Math.cos(a) * r0 * 0.955, Math.sin(a) * r0 * 0.955); x.lineTo(Math.cos(a) * r0 * k, Math.sin(a) * r0 * k); x.stroke(); }
  for (let q = 0; q < 2; q++) { x.lineWidth = q ? 3 : 6; x.beginPath(); for (let i = 0; i <= 4; i++) { const a = (i / 4 + q / 8) * TAU; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r0 * 0.76, Math.sin(a) * r0 * 0.76); } x.stroke(); }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; x.save(); x.translate(Math.cos(a) * r0 * 0.56, Math.sin(a) * r0 * 0.56); x.lineWidth = 3; x.beginPath(); x.arc(0, 0, r0 * 0.075, 0, TAU); x.stroke(); x.beginPath(); x.arc(0, 0, r0 * 0.018, 0, TAU); x.fill(); x.restore(); }
  for (let i = 0; i < 26; i++) { // signos: tres trazos al azar dentro de una cuadrícula, siempre los mismos
    const a = (i / 26) * TAU, g = r0 * 0.034; x.save(); x.rotate(a); x.translate(0, -r0 * 0.853); x.lineWidth = 5; x.beginPath();
    for (let j = 0; j < 4; j++) { const p = (s) => (Math.floor(rand(i * 9 + j, s) * 3) - 1) * g; x.moveTo(p(1), p(2) * 1.15); x.lineTo(p(3), p(4) * 1.15); }
    x.stroke(); x.restore();
  }
  return tex(c, { mip: true });
}

// Posturas de la Maga: muñeca, codo hacia dónde apunta, dirección de la mano
const arm = (x, y, z, px, py, pz, hx, hy, hz, roll = 0, curl = 0.15) => ({ at: vec(x, y, z), pole: vec(px, py, pz), hand: vec(hx, hy, hz), roll, curl });
const PRAY = { nod: 0.12, lean: 0.04, R: arm(-0.028, 0.058, 0.165, -1, -0.7, 0.1, 0.32, 1, 0.12, 1.2), L: arm(0.03, 0.05, 0.165, 1, -0.7, 0.1, -0.32, 1, 0.12, -1.2) };
const low = (p, dy, nod) => ({ ...p, nod, R: { ...p.R, at: p.R.at.clone().add(vec(0, -dy, 0)) }, L: { ...p.L, at: p.L.at.clone().add(vec(0, -dy, 0)) } });
const ASLEEP = low(PRAY, 0.035, 0.42), AWAKE = low(PRAY, 0.035, 0.12);
// Cada gesto grande va precedido por el contrario: se encoge antes de abrirse y baja antes de subir. Los dos brazos nunca hacen lo mismo.
const COIL = { nod: 0.2, lean: 0.12, twist: -0.24, hipTwist: -0.12, side: 0.04, sq: -0.022, R: arm(-0.05, 0.03, 0.175, -1, -0.5, -0.2, 0.5, 0.75, 0.3, 0.8, 0.7), L: arm(0.1, 0.005, 0.175, 1, -0.6, -0.1, -0.6, 0.4, 0.5, -0.8, 0.8) };
const WIDE = { nod: -0.04, lean: -0.05, twist: 0.16, hipTwist: 0.08, side: -0.05, sq: 0.012, R: arm(-0.232, 0.15, 0.03, 0, -1, -0.5, -1, 0.35, 0.1, 0, 0.1), L: arm(0.236, 0.085, 0.07, 0, -1, -0.5, 1, 0.05, 0.2, 0, 0.2) };
const DIP = { nod: 0.16, lean: 0.12, sq: -0.03, R: arm(-0.13, 0.0, 0.15, -1, -0.4, -0.4, -0.3, -0.5, 0.6, 0.2, 0.6), L: arm(0.12, -0.02, 0.15, 1, -0.4, -0.4, 0.3, -0.5, 0.6, -0.2, 0.7) };
const RISE = { nod: -0.15, lean: -0.09, side: 0.03, sway: 0.012, sq: 0.022, R: arm(-0.15, 0.292, 0.08, -1, 0.1, -0.4, -0.3, 1, 0.1, 0.4, -0.12), L: arm(0.178, 0.262, 0.1, 1, 0.1, -0.4, 0.45, 1, 0.15, -0.4, -0.05) };
const DRAW = { nod: 0.06, lean: 0.03, twist: 0.12, side: 0.03, look: 0.06, R: arm(-0.165, 0.25, 0.1, -1, -0.1, -0.3, -0.25, 1, 0.15, 0.5, 0.2), L: arm(0.1, 0.09, 0.13, 1, -0.8, -0.3, 0.1, 0.9, 0.4, -0.4, 0.75) };
const OFFER = { nod: 0.01, lean: -0.02, twist: -0.1, hipTwist: -0.05, side: -0.03, sway: -0.018, look: 0.04, tilt: 0.06, R: arm(-0.172, 0.256, 0.1, -1, -0.15, -0.3, -0.25, 1, 0.15, 0.5, 0.18), L: arm(0.19, 0.07, 0.15, 0.8, -1, -0.2, 0.9, 0.35, 0.5, -0.8, 0.3) };
const REST = { ...OFFER, twist: -0.02, side: 0.02, sway: 0.016, look: -0.06, tilt: -0.04, R: arm(-0.182, 0.236, 0.11, -1, -0.3, -0.3, -0.35, 1, 0.2, 0.4, 0.3), L: arm(0.184, 0.084, 0.155, 0.8, -1, -0.2, 0.85, 0.42, 0.5, -0.8, 0.22) };
const KEYS = [{ t: -9, pose: ASLEEP, calm: 0.3 }, { t: 0.1, d: 0.42, pose: AWAKE, calm: 0.3 }, { t: 0.74, d: 0.3, k: 1.3, pose: PRAY, calm: 0.3 }, { t: SPIN - 0.34, d: 0.2, k: 1.5, pose: COIL }, { t: SPIN - 0.06, d: 0.16, k: 1.7, pose: WIDE },
  { t: BURST - 0.34, d: 0.16, k: 1.7, pose: DIP }, { t: BURST - 0.1, d: 0.1, k: 1.9, pose: RISE }, { t: 3.42, d: 0.35, pose: DRAW, l: 0 }, { t: 3.78, d: 0.4, pose: OFFER, l: 0.08 }, { t: 6.1, d: 1.1, k: 0.7, pose: REST, l: 0.25 }, { t: 7.7, d: 1.0, k: 0.7, pose: OFFER, l: -0.1 }];

export default {
  id: 'invocacion', name: 'La Invocación', len: LEN, out: 0.7, msaa: true, fonts: ['Cinzel', 'BebasNeue', 'Montserrat'],
  assets: { bg: 'cripta_bg.webp', paper: 'ofuda.webp', model: 'maga.bin', skin: 'maga_piel.webp', front: 'maga_frente.webp', faces: ['maga_caras.webp', { mip: false }] }, background: [0, 0.01, 0.015],
  post: { vig: 0.4, grain: 0.045, uniforms: () => ({ uImp: { value: 0 }, uCA: { value: 0 } }),
    frag: `uniform float uImp,uCA;vec4 post(vec2 uv){vec2 d=uv-.5;vec4 c=texture2D(tMap,uv);if(uCA>.0005){c.r=texture2D(tMap,uv-d*uCA).r;c.b=texture2D(tMap,uv+d*uCA).b;}
      if(abs(uImp)>.5){float k=smoothstep(.33,.37,dot(c.rgb,vec3(.3,.59,.11)));if(uImp<0.)k=1.-k;c.rgb=mix(vec3(.0,.03,.04),vec3(.78,1.,.96),k);}return c;}` },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, top = person.top, W = view.safeW, k = Math.min(1.08, W / 7.2);
    const bg = backdrop(ctx, A.bg, { z: -8, order: -60, mirror: true, margin: 1.24, uniforms: { uMagic: { value: 0 }, uDim: { value: 0.4 } },
      frag: 'float lo=smoothstep(.75,.0,uv.y);float cd=length((uv-vec2(.5,.30))*vec2(1.,1.25));c.rgb*=uDim*mix(vec3(1.),vec3(.86,.92,1.12),.7);c.rgb*=mix(.42,1.,smoothstep(.08,.5,cd));c.rgb+=c.rgb*vec3(.3,1.6,1.45)*uMagic*(.12+lo*1.3);c.rgb+=vec3(.01,.08,.075)*uMagic*lo;' }); root.add(bg);
    const shaft = cel({ w: 5.4, h: 11, z: -4, y: 1.5, order: -50, blend: 'add', frag: 'float x=(uv.x-.5)/(.34+.5*(1.-uv.y));float b=smoothstep(.5,.1,abs(x));c=vec4(vec3(.55,.78,.95)*b*pow(uv.y,1.4)*(.16+.10*fbm(vec2(uv.x*7.+uTime*.12,uv.y*1.5))),1.);' }); root.add(shaft);
    const mist = screen(ctx, { z: -2, order: -20, blend: 'add', uniforms: { uM: { value: 0 } }, frag: 'float y=uv.y,f=fbm(vec2(uv.x*uAsp*4.+uTime*.18,y*6.-uTime*.1));c=vec4(vec3(.08,.30,.30)*smoothstep(.46,.10,y)*f*f*(.5+uM*1.2),1.);' }); root.add(mist);

    // ---- círculo del suelo y del aire
    const mark = sigil(), RF = 3.5 * Math.min(1.25, view.w / 7.2), S = 6.75, FLOOR = -5.15;
    const glowFrag = 'vec2 q=uv-.5;float an=fract(atan(q.y,q.x)/6.28318+.75),r=length(q)*2.;float m=c.a;float on=smoothstep(0.,.05,uP*1.08-an);float head=exp(-pow((uP*1.08-an)*22.,2.))*step(uP,.999);c=vec4(vec3(.25,1.,.9)*m*on*(uPow+head*3.)+vec3(.7,1.,.97)*m*m*on*uPow*.55+vec3(.1,.5,.45)*on*uPow*.30*exp(-pow((r-.86)*5.,2.)),1.);';
    const floor = new THREE.Group(), fc = cel({ map: mark, w: RF * 2, h: RF * 2, order: 4, blend: 'add', uniforms: { uP: { value: 0 }, uPow: { value: 1 } }, frag: glowFrag }); floor.add(fc); floor.rotation.x = -1.31; floor.position.set(0, FLOOR + 0.75, 0); root.add(floor);
    const RM = 1.78 * k, MY = Math.min(view.h / 2 - RM * 1.2, 4.75 - RM * 1.13), air = new THREE.Group(); air.position.set(0, MY, -0.8); root.add(air);
    const ring1 = cel({ map: mark, w: RM * 3.5, h: RM * 3.5, order: 5, blend: 'add', uniforms: { uP: { value: 1 }, uPow: { value: 0 } }, frag: glowFrag }), ring2 = cel({ map: mark, w: RM * 2.52, h: RM * 2.52, order: 6, blend: 'add', uniforms: { uP: { value: 1 }, uPow: { value: 0 } }, frag: glowFrag });
    const halo = cel({ w: RM * 7, h: RM * 7, order: 3, blend: 'add', alpha: 0, frag: 'float r=length(uv-.5)*2.;c=vec4(vec3(.12,.62,.56)*pow(max(0.,1.-r),2.6)*uAlpha,1.);' }); air.add(halo, ring1, ring2);
    const beam = cel({ w: 4.6, h: 12, y: 0.6, z: -0.6, order: 7, blend: 'add', uniforms: { uB: { value: 0 } }, frag: 'float x=abs(uv.x-.5)*2.,s=fbm(vec2(uv.x*16.,uv.y*2.2-uTime*5.));float w=smoothstep(uB,.0,x);c=vec4((vec3(.25,1.,.9)*w*(.35+.9*s)+vec3(1.)*smoothstep(uB*.45,0.,x))*min(1.,uB*2.2)*smoothstep(1.,.72,uv.y),1.);' }); root.add(beam);

    // ---- la Maga
    // Giro: toma impulso hacia atrás, da la vuelta y frena pasándose un poco
    const yaw = (t) => (t < CUT ? { to: 0.04 * (1 - t), f: 2, z: 0.9 } : t < SPIN - 0.3 ? { to: lerp(-0.85, -0.6, seg(t, CUT, SPIN - 0.3, E.lin)) - TAU, f: 2, z: 0.9 } : t < SPIN - 0.04 ? { to: -0.95 - TAU, f: 2.4, z: 0.8 } : { to: lerp(-0.95 - TAU, 0, seg(t, SPIN - 0.04, BURST + 0.02, E.io)) + 0.16 * Math.sin(Math.max(0, t - 2.9) * 0.62), f: t < 3 ? 3.2 : 1.2, z: 0.62 });
    const her = createMaga({ model: A.model, skin: A.skin, front: A.front, faces: A.faces, order: 12, acting: { keys: KEYS, yaw, cuts: [CUT], spot: (t) => (t > SPIN - 0.1 ? 1 - 0.45 * seg(t, 3, 4) : 0) } }), hu = her.u; hu.uCamP.value = ctx.camera.position; root.add(her.group); her.act.need(LEN);

    // Un círculo pequeño flota sobre la mano que te ofrece
    const orb = new THREE.Group(), orbAt = vec(0.075, 0.075, 0.05), orbR = cel({ map: mark, w: 1.25 * k, h: 1.25 * k, order: 15, blend: 'add', uniforms: { uP: { value: 1 }, uPow: { value: 0.9 } }, frag: glowFrag });
    orb.add(orbR, cel({ w: 2.2 * k, h: 2.2 * k, order: 15, blend: 'add', frag: 'float r=length(uv-.5)*2.;c=vec4(vec3(.25,1.,.9)*(pow(max(0.,1.-r),4.)*1.1+.9*smoothstep(.13,.06,r)),1.);' })); orb.rotation.y = -0.35; root.add(orb);

    // ---- sellos de papel: giran a su alrededor y luego forman el marco
    const N = 14, PH = 0.98 * k, papers = Array.from({ length: N }, () => {
      const m = cel({ map: A.paper, w: PH * 0.262, h: PH, seg: 4, order: 14, uniforms: { uLit: { value: 0 }, uFl: { value: 0 } }, warp: 'void warp(inout vec3 p,vec2 q){p.z+=sin(q.y*5.+uTime*6.+uFl*7.)*.05*(1.2-q.y);}',
        frag: 'float ink=smoothstep(.12,.32,c.r-c.g);c.rgb*=.82;c.rgb+=vec3(1.,.28,.12)*ink*uLit+vec3(.06,.26,.24)*uLit*.5;' });
      m.material.depthTest = true; m.quaternion.identity(); root.add(m); return m;
    });
    const e1 = new THREE.Euler(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pa = vec(0, 0, 0), pb = vec(0, 0, 0);

    // ---- retrato
    const face = cel({ map: ctx.photoTex, geo: new THREE.CircleGeometry(RM, 80), order: 16, uniforms: { uRv: { value: 0 }, uSh: { value: -2 } },
      frag: 'vec2 q=uv*2.-1.;float r=length(q),n=fbm(q*3.4+5.)*.55+.45*r,d=uRv*1.3-.14-n;float ed=smoothstep(0.,.02,d)*smoothstep(.15,.02,d)*step(uRv,.999);c.rgb*=1.-.35*smoothstep(.7,1.,r);c.rgb+=vec3(.35,1.,.92)*(ed*1.5+smoothstep(.93,.985,r)*.9)+vec3(.9,1.,1.)*smoothstep(.10,0.,abs(q.x*.8+q.y*.55-uSh))*.32;c.a*=smoothstep(0.,.02,d)*smoothstep(1.,.985,r);' });
    face.position.set(0, MY, 0); root.add(face);

    // ---- nombre y nivel
    const name = letters(person.name, { font: fonts.Cinzel, size: 1.12 * k, maxW: W * 0.9, maxH: 1.9 * k, gap: 1.08, order: 40, track: 0.02, uniforms: () => ({ uHot: { value: 0 } }), frag: 'c.rgb=mix(c.rgb,vec3(.55,1.,.95),uHot);c.rgb+=vec3(.4,1.,.92)*uHot*.5;',
      paint: (c, p, o) => { c.shadowColor = 'rgba(20,220,195,.95)'; c.shadowBlur = o.size * 0.2; p.stroke('#021a1a', 0.13); c.shadowBlur = 0; p.stroke('#05302e', 0.1); const g = c.createLinearGradient(0, -o.cap, 0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e9fffb'); g.addColorStop(1, '#8ff0e0'); p.fill(g); } });
    const NY = fitY(-3.0, name, (top ? 1.05 : 0.55) * k); name.position.set(0, NY, 0.3); root.add(name);
    const shade = cel({ w: view.w * 1.5, h: name.h + 3.2 * k, z: 0.2, y: NY - 0.3, order: 38, alpha: 0, frag: 'c=vec4(0.,.03,.04,smoothstep(1.,.35,uv.y)*smoothstep(0.,.12,uv.y+.1)*.78);' }); root.add(shade);
    const tag = top ? label(top.points, { font: fonts.BebasNeue, size: 0.98 * k, maxW: W * 0.86, order: 41, paint: (c, p, o) => { c.shadowColor = 'rgba(20,220,195,.9)'; c.shadowBlur = o.size * 0.2; p.stroke('#021a1a', 0.2); c.shadowBlur = 0; p.fill('#fff4cf'); } }) : person.handle ? label(person.handle, { font: fonts.Montserrat, upper: false, size: 0.34 * k, maxW: W * 0.6, order: 41, paint: (c, p) => { p.stroke('#021a1a', 0.2); p.fill('#bff7ee'); } }) : null;
    if (tag) { tag.position.set(0, NY - name.h / 2 - (top ? 0.64 : 0.4) * k, 0.3); root.add(tag); }
    const seal = new THREE.Group(), SW = 1.12 * k, SH = 1.72 * k;
    seal.add(cel({ w: SW, h: SH, order: 44, frag: 'vec2 q=uv-.5;float e=.5-abs(q.x)-(vn(uv*vec2(3.,26.))-.5)*.035,h=.5-abs(q.y)-(vn(uv*vec2(26.,3.)+9.)-.5)*.022;float a=smoothstep(.02,.03,min(e,h*1.5));vec3 pc=vec3(.93,.89,.78)*(.86+.2*fbm(uv*9.));float bx=min(e,h*1.5);float fr=smoothstep(.085,.09,bx)*smoothstep(.115,.11,bx)+.7*smoothstep(.125,.13,bx)*smoothstep(.138,.133,bx);c=vec4(mix(pc,vec3(.76,.10,.07),fr*.92),a);' }));
    const red = (c, p) => p.fill('#b5170f'), s1 = label(person.word, { font: fonts.Montserrat, size: 0.27 * k, maxW: SW * 0.62, order: 45, track: 0.1, paint: red }), s2 = label(person.num, { font: fonts.BebasNeue, size: (top ? 1.25 : 1.0) * k, maxW: SW * 0.62, order: 45, paint: red });
    s1.position.y = 0.45 * k; s2.position.y = -0.16 * k; seal.add(s1, s2); const SX = Math.min(W * 0.36, RM * 1.32), SY = MY - RM * 0.72; seal.position.set(SX, SY, 0.4); root.add(seal); const SS = top ? 1.22 : 1;

    // ---- partículas
    const motes = screen(ctx, { z: 1, order: 30, blend: 'add', uniforms: { uM: { value: 0 } }, frag: 'vec3 o=vec3(0.);for(int i=0;i<3;i++){float f=float(i);vec2 g=vec2(uv.x*uAsp,uv.y)*(7.+f*4.)-vec2(sin(uTime*.3+f)*.3,uTime*(.55+f*.35)*(.6+uM));vec2 id=floor(g),q=fract(g)-.5;float h=fract(sin(dot(id,vec2(127.1,311.7))+f*17.)*43758.5);vec2 of=vec2(fract(h*37.)-.5,fract(h*91.)-.5)*.6;float d=length((q-of)*vec2(1.,.7));o+=vec3(.35,1.,.9)*step(.72,h)*smoothstep(.09*(1.-f*.2),.0,d)*(.5+.5*sin(uTime*5.+h*40.));}c=vec4(o*uM*smoothstep(1.,.3,uv.y),1.);' }); root.add(motes);
    const drops = bits({ n: 60, color: [0x9ffcee, 0xffffff, 0x3fd8c4], shape: 3, size: [0.08, 0.4], speed: [4, 13], grav: -12, drag: 0.8, life: 1.2, dir: Math.PI / 2, spread: 2.5, from: 0.9, order: 32, z: 2, seed: 8 }); drops.position.y = FLOOR; root.add(drops);
    const scraps = bits({ n: 26, asp: 0.28, map: A.paper, color: [0xffffff], size: [0.6, 1.7], speed: [5, 15], grav: -3, drag: 1.2, spin: 7, life: 1.5, from: 0.6, order: 33, z: 3, seed: 21 }); scraps.position.y = 0.2; root.add(scraps);
    const storm = bits({ n: 110, asp: 0.28, map: A.paper, color: [0xffffff, 0xd8cdb4, 0x9c927c], size: [3, 8.5], speed: [2, 20], grav: 5, drag: 1.4, spin: 5, life: 1.6, from: 1.2, order: 70, z: 5, seed: 31 }); storm.position.y = -1; root.add(storm);
    const twinkle = sparkles({ n: 12, w: RM * 3, h: RM * 3, size: 0.32, color: 0xc8fff6, order: 35, center: [0, MY], hole: RM }); root.add(twinkle);

    return {
      update(t, rig, out) {
        const t2 = on(t, 24), fxu = ctx.fx, up = seg(t, SPIN, SPIN + 0.35, E.out2) * (1 - 0.86 * seg(t, BURST + 0.3, 3.7, E.io)), power = seg(t, EYES, EYES + 0.1) * (1 - seg(t, 3.3, 3.9)), magic = 0.12 + 0.6 * seg(t, EYES, EYES + 0.3) + 0.9 * hit(t, BURST, 1.5) - 0.32 * seg(t, 3.2, 4.4);
        // Tomas: ojos → cuerpo en tres cuartos → giro y plano final
        const close = t < CUT, z = close ? lerp(33, 38, seg(t, 0, CUT, E.io)) * Math.min(1, view.w / 7.5 + 0.12) : lerp(9.4, S, seg(t, SPIN - 0.12, SPIN + 0.3, E.io)), g = her.group;
        g.scale.setScalar(z); if (close) g.position.set(0, 0.1 - 0.246 * z, -1); else { const f = seg(t, SPIN - 0.12, SPIN + 0.3, E.io); g.position.set(lerp(0.25, 0, f), lerp(-1.75 + 0.2 * (t - CUT), FLOOR + 0.4328 * S, f), 0); }
        const bones = her.update(t, { shake: 0.022 * seg(t, BURST - 0.4, BURST - 0.12) * (1 - seg(t, BURST, BURST + 0.12)) }); her.group.updateMatrixWorld(true);
        pa.copy(bones.wristL).add(orbAt).applyMatrix4(her.group.matrixWorld); orb.position.copy(pa); orb.visible = t > 4.1; orb.scale.setScalar(seg(t, 4.1, 4.7, E.outBack) * (1 + 0.05 * Math.sin(t * 3)) + 0.001); orbR.rotation.z = -t * 1.3; her.mirror.visible = t > SPIN; hu.uFloor.value = g.position.y - 0.4328 * z;
        // Parpadeo: el párpado baja, cierra y sube; al despertar se abre en dos tiempos
        const bl = (a) => { const k = Math.floor((t2 - a) * 24 + 0.01); return k < 0 || k > 3 ? 0 : [0.5, 1, 1, 0.4][k]; }, wake = Math.floor((t2 - EYES) * 24 + 1.01);
        hu.uBlink.value = t2 < EYES ? 1 : wake < 5 ? [1, 0.8, 0.55, 0.45, 0.2][wake] : Math.max(bl(4.6), bl(6.4), bl(6.62), bl(8.3)); hu.uMouth.value = t2 > SPIN + 0.36 && t2 < BURST + 0.5 ? 1 : 0;
        hu.uPower.value = power; hu.uMagic.value = magic * (close ? 0.75 : 1); hu.uUp.value = up + (close ? 0.12 + 0.35 * hit(t, EYES, 3) : 0.1); hu.uWind.value = 0.45 + 0.8 * up; hu.uDim.value = close ? lerp(0.32, 0.95, seg(t, 0.05, EYES + 0.05, E.io)) : 1; hu.uFlat.value = 0.8 * hit(t, BURST, 7); hu.uRim.value = close ? 0.35 : 1;
        // Ambiente
        bg.u.uDim.value = close ? 0.2 : lerp(0.5, 0.82, seg(t, CUT, BURST)); bg.u.uMagic.value = close ? 0 : magic * 0.6; bg.position.x = -0.25 * Math.sin(t * 0.4); shaft.u.uAlpha.value = close ? 0 : 1; mist.u.uM.value = magic;
        fc.u.uP.value = seg(t, CUT + 0.04, SPIN + 0.1, E.io); fc.u.uPow.value = 0.75 + 1.6 * hit(t, BURST, 2) + 0.12 * Math.sin(t * 3); fc.rotation.z = t * 0.22; floor.visible = !close; floor.scale.setScalar(1 + 0.12 * hit(t, BURST, 4));
        const ro = seg(t, BURST - 0.04, BURST + 0.5, E.outBack); air.visible = t > BURST - 0.05; ring1.scale.setScalar(Math.max(0.01, ro)); ring2.scale.setScalar(Math.max(0.01, seg(t, BURST + 0.06, BURST + 0.6, E.outBack))); ring1.rotation.z = -t * 0.28; ring2.rotation.z = t * 0.4; ring1.u.uPow.value = 0.5 + 1.8 * hit(t, BURST, 2.2); ring2.u.uPow.value = 0.35 + 1.2 * hit(t, BURST, 2.6); halo.u.uAlpha.value = ro * (0.9 + 0.1 * Math.sin(t * 2)) + hit(t, BURST, 2);
        beam.u.uB.value = seg(t, BURST - 0.1, BURST + 0.05) * (0.12 * (1 - seg(t, 3, 3.6)) + 0.85 * hit(t, BURST, 3.2)); beam.visible = beam.u.uB.value > 0.01;
        // Sellos
        for (let i = 0; i < N; i++) {
          const m = papers[i], a0 = CUT + 0.05 + i * 0.03, s = seg(t, a0, a0 + 0.4, E.out3), a = (i / N) * TAU + t * (1.1 + 2.6 * up), tilt = 0.32 + 0.1 * Math.sin(i * 2.1), rr = (2.35 + 0.35 * Math.sin(i * 1.7)) * Math.min(1, view.w / 6.6), yb = lerp(-0.6, -1.2, seg(t, SPIN, BURST));
          pa.set(Math.sin(a) * rr, yb + Math.sin(a + 0.6) * rr * tilt + (1 - s) * -4, Math.cos(a) * rr); qa.setFromEuler(e1.set(0.1 * Math.sin(t * 5 + i), a, 0.25 * Math.sin(i * 3.3)));
          const f = seg(t, BURST - 0.02 + i * 0.016, BURST + 0.5 + i * 0.016, E.io), b = (i / N) * TAU + t * 0.10, rb = RM + PH * 0.5 + 0.03; pb.set(Math.sin(b) * rb, MY + Math.cos(b) * rb, -0.25); qb.setFromEuler(e1.set(0.16 * Math.sin(t * 2.2 + i * 1.9), 0, -b));
          m.visible = !close && t > a0; m.position.lerpVectors(pa, pb, f); m.position.z += Math.sin(f * Math.PI) * 2.2; m.position.x += (pa.x < 0 ? -1 : 1) * Math.sin(f * Math.PI) * 1.7; m.quaternion.slerpQuaternions(qa, qb, f); m.material.depthTest = f < 1; m.renderOrder = f > 0.5 ? 9 : 14;
          m.u.uLit.value = 0.35 + up * 0.7 + 1.2 * hit(t, FACE + i * 0.03, 5); m.u.uFl.value = i;
        }
        // Retrato, nombre y nivel
        face.visible = t > FACE; face.u.uRv.value = seg(t, FACE, FACE + 0.6, E.out2); face.scale.setScalar(lerp(0.75, 1, seg(t, FACE, FACE + 0.5, E.outBack)) * (1 + 0.008 * Math.sin(t * 1.4))); face.u.uSh.value = lerp(-1.7, 1.7, ((t - 4.2) % 3.2) / 0.8);
        shade.u.uAlpha.value = seg(t, NAME - 0.2, NAME + 0.3);
        for (const l of name.letters) { const a = NAME + l.i * Math.min(0.045, 0.5 / l.n), q = seg(t2, a, a + 0.26, E.out3); l.holder.visible = t2 >= a; l.holder.scale.set(lerp(0.7, 1, q), lerp(2.6, 1, q), 1); l.holder.position.y = l.y + (1 - q) * 0.5; l.u.uAlpha.value = clamp01(q * 2); l.u.uHot.value = 1 - seg(t, a + 0.08, a + 0.5) + 0.35 * Math.max(0, Math.sin(t * 2.4 - l.x * 1.2) - 0.8) * 4 * (t > 4.2 ? 1 : 0); }
        if (tag) tag.u.uAlpha.value = seg(t, NAME + 0.55, NAME + 0.85); if (top) tag.scale.setScalar(lerp(1.4, 1, seg(t, NAME + 0.55, NAME + 0.85, E.out3)));
        const q = seg(t, SEAL, SEAL + 0.16, E.in2 || E.io); seal.visible = t > SEAL; seal.scale.setScalar(lerp(2.6, 1, q) * SS); seal.rotation.z = -0.1 + (1 - q) * 0.5 + 0.05 * Math.sin((t - SEAL) * 7) * Math.exp(-(t - SEAL) * 2.4) + 0.012 * Math.sin(t * 1.7);
        motes.u.uM.value = close ? 0.25 * power : 0.35 + 0.9 * up; drops.u.uT.value = t - BURST; scraps.u.uT.value = t - BURST; storm.u.uT.value = out > 0 ? out * 0.7 : -1; twinkle.u.uAlpha.value = seg(t, FACE + 0.4, FACE + 1);
        // Cámara e impactos
        fxu.uImp.value = impact(t, EYES, 2) || impact(t, BURST, 4); fxu.uCA.value = 0.05 * hit(t, BURST, 5) + 0.02 * hit(t, EYES, 7) + 0.012 * hit(t, SEAL + 0.14, 9);
        rig.shake = hit(t, BURST, 3.6) * 1.1 + hit(t, SEAL + 0.14, 8) * 0.35 + (t > SPIN && t < BURST ? 0.16 : 0); rig.roll = close ? 0 : lerp(0.075, 0, seg(t, CUT, SPIN + 0.2, E.io)); rig.zoom = 1 + 0.04 * seg(t, 3.4, LEN, E.io) + 0.05 * hit(t, BURST, 4); rig.x = close ? 0 : 0.22 * Math.sin(t * 0.42) * seg(t, 2.8, 4);
        const dark = Math.max(1 - seg(t, 0, 0.16), seg(out, 0.55, 1, E.io)); if (dark > 0) fxu.uCover.value.set(0.005, 0.02, 0.025, dark);
        if (t > CUT - 0.01 && t < CUT + 0.07) fxu.uFlash.value.set(0.75, 1, 0.96, 1 - seg(t, CUT, CUT + 0.07)); else if (t >= BURST + 0.16) fxu.uFlash.value.set(0.7, 1, 0.95, 0.75 * hit(t, BURST + 0.16, 6));
      }
    };
  }
};
