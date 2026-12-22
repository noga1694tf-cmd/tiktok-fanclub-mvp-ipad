// 4 · TIGRE DE TINTA — una gota cae en el papel, nace un tigre pintado con pincel, corre, ruge y de un zarpazo rasga la hoja: detrás apareces tú.
import { THREE, E, seg, hit, lerp, clamp01, on, rand, canvas, tex, cel, backdrop, screen, letters, label, StrokeMap, bits, impact, TAU } from '../kit2d.js';

const DROP = 0.12, RUN = 0.16, LEAP = 1.04, ROAR = 1.3, SLASH = 1.92, RING = 2.06, NAME = 2.24, SEAL = 2.86;
// Hoja de tiempos de la carrera: [segundo, dibujo] · 0 acecha, 1 recogido, 2 estirado
const RUNX = [[RUN, 0], [0.33, 1], [0.42, 2], [0.58, 1], [0.67, 2], [0.83, 1], [0.92, 2]];

export default {
  id: 'tigre', name: 'Tigre de Tinta', len: 8.4, out: 0.62, fonts: ['Knewave', 'Montserrat'],
  assets: { paper: 'tinta_bg.webp', red: 'rojo_bg.webp', t0: 'tigre_acecha.webp', t1: 'tigre_encoge.webp', t2: 'tigre_salto.webp', open: 'tigre_rugido.webp', shut: 'tigre_cerrado.webp', guard: 'tigre_guardian.webp', guard2: 'tigre_guardian_ojos.webp' },
  background: [0.04, 0.02, 0.02],
  post: { vig: 0.3, grain: 0.035, uniforms: () => ({ uNeg: { value: 0 }, uRing: { value: 0 } }), frag: `uniform float uNeg,uRing;vec4 post(vec2 uv){vec2 d=uv-.5;float r=length(d*vec2(uRes.x/uRes.y,1.));if(uRing>0.){float w=uRing*1.1;uv-=normalize(d+1e-4)*exp(-pow((r-w)*9.,2.))*.035*(1.-uRing);}vec4 c=texture2D(tMap,uv);float g=dot(c.rgb,vec3(.3,.59,.11));if(uNeg>0.)c.rgb=mix(vec3(.72,.03,.05),vec3(.03,.01,.01),step(.5,g));if(uNeg<0.)c.rgb=mix(vec3(.02),vec3(.98,.94,.86),step(.5,g));return c;}` },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, top = person.top, W = view.safeW, k = Math.min(1.12, W / 7);
    const back = new THREE.Group(), front = new THREE.Group(); root.add(back, front);

    // ---- Detrás de la hoja: el mundo rojo y la placa
    const red = backdrop(ctx, A.red, { z: -5, order: -50 }); back.add(red);
    const PY = 0.75, R = 1.72 * k, plate = new THREE.Group(); plate.position.y = PY; back.add(plate);
    const halo = cel({ w: R * 5, h: R * 5, order: -20, blend: 'add', frag: 'float r=length(uv-.5)*2.;c=vec4(vec3(1.,.62,.2)*pow(max(0.,1.-r),2.)*.55,1.);' }); plate.add(halo);
    const photo = cel({ map: ctx.photoTex, geo: new THREE.CircleGeometry(R, 72), order: 4, uniforms: { uRv: { value: 0 }, uSheen: { value: -1 } },
      frag: 'vec2 q=uv*2.-1.;float r=length(q);float m=fbm(q*2.4+4.)*.7+r*.32;float d=uRv*1.3-.1-m;if(d<0.)discard;c.rgb=mix(c.rgb,vec3(.04,.01,.01),smoothstep(.1,0.,d)*step(uRv,.999));c.rgb*=1.-.4*smoothstep(.72,1.,r);c.rgb+=vec3(1.,.8,.45)*smoothstep(.16,0.,abs(q.x*.8+q.y*.5-uSheen))*.35;' });
    plate.add(photo);
    // Círculo zen: se pinta de una sola pasada de pincel
    const ringTex = (col, r0, wide, seed) => {
      const S = 1024, sm = new StrokeMap(S, S), pts = [], cv = canvas(S, S), c = cv.getContext('2d');
      for (let i = 0; i <= 60; i++) { const a = -1.9 + (i / 60) * TAU * 1.03, rr = r0 * (1 + Math.sin(a * 2 + seed) * 0.012); pts.push([S / 2 + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr]); }
      sm.stroke(pts, { r: wide * 0.75, r1: wide * 0.5, jitter: 0.1, seed });
      // Cerdas del pincel: muchas hebras paralelas, con tramos secos hacia el final
      const H = 46;
      for (let b = 0; b < H; b++) {
        const o = (b / (H - 1) - 0.5) * wide * 1.15, th = (wide / H) * (1.1 + rand(b, seed) * 1.6), end = 1 - 0.32 * rand(b, seed + 3), dry = 0.45 + 0.5 * rand(b, seed + 5);
        c.strokeStyle = col[Math.floor(rand(b, seed + 9) * col.length)]; c.lineWidth = th; c.lineCap = 'round'; c.globalAlpha = 0.92;
        let open = false;
        for (let i = 0; i <= 240; i++) {
          const u = i / 240, a = -1.9 + u * TAU * 1.03, taper = Math.min(1, u * 14 + 0.35) * (1 - 0.35 * u), rr = r0 * (1 + Math.sin(a * 2 + seed) * 0.012) + o * taper, gone = u > end || (u > dry && rand(Math.floor(u * 90) + b * 31, seed) < (u - dry) * 1.5);
          const x = S / 2 + Math.cos(a) * rr, y = S / 2 + Math.sin(a) * rr;
          if (gone) { if (open) c.stroke(); open = false; } else if (!open) { c.beginPath(); c.moveTo(x, y); open = true; } else c.lineTo(x, y);
        }
        if (open) c.stroke();
      }
      return [tex(cv, { mip: true }), sm.tex()];
    };
    const [inkMap, inkRev] = ringTex(['#0b0504', '#120908', '#1d0d0a'], 412, 92, 1), [auMap, auRev] = ringTex(['#ffd36b', '#f2b43a', '#ffe9a8'], 372, 15, 2);
    const s0 = (R * 2 * 512) / 380, ink = cel({ map: inkMap, reveal: inkRev, w: s0, h: s0, order: 6 }), au = cel({ map: auMap, reveal: auRev, w: s0, h: s0, order: 7 }); plate.add(ink, au);
    // El tigre guardián se asoma por encima del retrato y lo sujeta
    const gw = 5.1 * k, guard = cel({ map: A.guard, w: gw, h: gw * 0.7, seg: 14, order: 9, uniforms: { uMap2: { value: A.guard2 }, uBlink: { value: 0 }, uBreath: { value: 0 } }, warp: 'void warp(inout vec3 p,vec2 q){float m=smoothstep(.25,.8,q.y);p.y+=uBreath*m;p.x*=1.+uBreath*.12*m;p.x+=sin(uTime*2.+q.y*5.)*.012*m;}', frag: 'if(uBlink>.5)c=texture2D(uMap2,uv);' });
    guard.position.set(0, R * 0.98, 0.1); plate.add(guard);

    // Nombre: pinceladas marfil sobre un brochazo negro
    const LY = top ? -2.42 : -2.55, stroke = (() => {
      const S = [1400, 420], cv = canvas(...S), c = cv.getContext('2d'), sm = new StrokeMap(...S), mid = S[1] / 2;
      for (let b = 0; b < 90; b++) { const y = mid + (b / 89 - 0.5) * 300, x0 = 40 + rand(b, 2) * 70, x1 = 1360 - rand(b, 3) ** 2 * 330; c.strokeStyle = rand(b, 4) > 0.8 ? '#2a0f0c' : '#0a0403'; c.lineWidth = 3 + rand(b, 5) * 5; c.beginPath(); c.moveTo(x0, y + 12); c.bezierCurveTo(450, y - 26, 950, y + 24, x1, y - 10); c.stroke(); }
      sm.stroke([[30, mid + 12], [450, mid - 14], [950, mid + 14], [1390, mid - 10]], { r: 200, step: 0.08 });
      return cel({ map: tex(cv, { mip: true }), reveal: sm.tex(), w: 1, h: 1, order: 12 });
    })();
    const name = letters(person.name, { font: fonts.Knewave, size: 1.35 * k, maxW: W * 0.82, maxH: (top ? 1.5 : 1.75) * k, gap: 1.0, order: 20, track: 0.01,
      paint: (c, p, o) => { p.stroke('#0a0403', 0.2); const g = c.createLinearGradient(0, -o.cap, 0, 0); g.addColorStop(0, '#fffaf0'); g.addColorStop(0.55, '#ffe7b0'); g.addColorStop(1, '#f0a93c'); p.fill(g); p.clip(() => { c.strokeStyle = 'rgba(150,60,10,.28)'; c.lineWidth = o.size * 0.012; for (let i = 0; i < 9; i++) { const y = -o.cap * (i / 9) - rand(i, o.i) * 8; c.beginPath(); c.moveTo(-10, y); c.lineTo(o.w + 10, y - 9); c.stroke(); } }); } });
    name.position.set(0, LY, 0.2); stroke.scale.set(Math.min(W * 1.02, name.w + 1.7 * k), name.h + 0.95 * k, 1); stroke.position.set(0, LY, 0.1); back.add(stroke, name);
    // Sello rojo con el nivel
    const sealC = canvas(420, 420), sc = sealC.getContext('2d');
    { const r = 40; sc.fillStyle = '#ffd36b'; sc.beginPath(); sc.moveTo(30 + r, 30); sc.arcTo(390, 30, 390, 390, r); sc.arcTo(390, 390, 30, 390, r); sc.arcTo(30, 390, 30, 30, r); sc.arcTo(30, 30, 390, 30, r); sc.fill(); sc.lineWidth = 12; sc.strokeStyle = '#4a0709'; sc.strokeRect(52, 52, 316, 316); }
    const seal = new THREE.Group(), sealBg = cel({ map: tex(sealC, { mip: true }), w: 1.5 * k, h: 1.5 * k, order: 24, frag: 'float n=fbm(uv*26.);c.a*=smoothstep(.2,.32,n+.12);c.rgb*=.9+.2*vn(uv*60.);' });
    const lvT = label(person.word, { font: fonts.Montserrat, size: 0.3 * k, maxW: 1.1 * k, order: 25, paint: (c, p) => p.fill('#4a0709') }), lvN = label(person.num, { font: fonts.Knewave, size: (top ? 1.12 : 0.95) * k, maxW: 1.08 * k, order: 25, track: 0, paint: (c, p) => p.fill('#4a0709') });
    const pts = top ? label(top.points, { font: fonts.Knewave, size: 0.8 * k, maxW: W * 0.82, order: 23, paint: (c, p) => { p.stroke('#0a0403', 0.36); p.stroke('#8c0f12', 0.17); p.fill('#ffe7b0'); } }) : null; if (pts) { pts.position.set(0, LY - name.h / 2 - 0.82 * k, 0.25); back.add(pts); }
    lvT.position.y = 0.4 * k; lvN.position.y = -0.16 * k; seal.add(sealBg, lvT, lvN); seal.position.set(R * 0.98, PY - R * 0.82, 0.3); back.add(seal);
    const flakes = bits({ n: 26, color: [0xffd36b, 0xffe9a8, 0xe39a22], shape: 1, size: [0.04, 0.12], speed: [0.6, 3.4], grav: -0.5, drag: 0.6, life: 4.5, from: 1.2, order: 30 }); flakes.position.set(0, PY, 0.3); back.add(flakes);

    // ---- La hoja de papel, partida en tiras por las garras. Todo lo que pasa en el papel se dibuja en cada tira.
    const paper = new THREE.Group(); front.add(paper);
    const sheet = backdrop(ctx, A.paper, { z: -4, order: 40, margin: 1.16 }); paper.add(sheet);
    const blot = cel({ w: 7, h: 7, order: 42, uniforms: { uGrow: { value: 0 } }, frag: 'vec2 q=(uv-.5)*2.;float r=length(q),an=atan(q.y,q.x);vec2 w=vec2(fbm(q*3.+uGrow*2.),fbm(q*3.+7.))-.5;r=length(q+w*.42);an=atan(q.y,q.x);float edge=uGrow*(.72+.3*(vn(vec2(cos(an),sin(an))*2.3+5.)-.5)+.12*(vn(vec2(cos(an),sin(an))*9.)-.5));float a=smoothstep(edge,edge-.05,r+.09*fbm(q*7.));a+=.35*smoothstep(edge+.12,edge-.02,r+.16*fbm(q*4.));for(int i=0;i<9;i++){float f=float(i);float aa=f*.7+h11(f)*2.;vec2 p=vec2(cos(aa),sin(aa))*uGrow*(.75+.4*h11(f+3.));a=max(a,smoothstep(.05*h11(f+5.)+.012,.0,length(q-p)-.012));}c=vec4(vec3(.05,.035,.03),clamp(a,0.,1.)*.94);' });
    paper.add(blot);
    const tiger = new THREE.Group(), run = [A.t0, A.t1, A.t2].map((m) => { const c = cel({ map: m, w: 4.6, h: 4.6 * 0.78, order: 46 }); tiger.add(c); return c; }); paper.add(tiger);
    // Brochazos de velocidad detrás del tigre
    const dash = cel({ w: 7, h: 2.6, order: 44, uniforms: { uV: { value: 0 } }, frag: 'float k=floor(uTime*12.);float bend=.05*sin(uv.x*3.+k);float y=(uv.y+bend)*4.;float id=floor(y);float hh=h21(vec2(id,floor(k*.5)));float br=vn(vec2(uv.x*2.2-k*.9,(uv.y+bend)*95.))*.7+vn(vec2(uv.x*6.-k*2.,(uv.y+bend)*210.))*.3;float env=smoothstep(.0,.55,uv.x)*smoothstep(1.,.8,uv.x);float a=step(.3,hh)*smoothstep(.62-.3*env,.7-.3*env,br)*smoothstep(.5,.12,abs(fract(y)-.5)+(1.-uv.x)*.2)*env;c=vec4(vec3(.06,.04,.035),a*uV*.85);' }); paper.add(dash);
    const HS = Math.max(view.w, 7.4) * 1.06, headO = cel({ map: A.open, w: HS, h: HS, order: 50, z: 0.3 }), headC = cel({ map: A.shut, w: HS, h: HS, order: 50, z: 0.3 });
    const wash = screen(ctx, { order: 48, uniforms: { uRad: { value: 0 } }, frag: 'vec2 q=(uv-.5)*vec2(uAsp,1.);float an=atan(q.y,q.x),r=length(q),k=floor(uTime*12.);float n=vn(vec2(an*9.,k*3.))*.6+vn(vec2(an*31.,k*5.))*.4;float a=smoothstep(uRad+.05,uRad-.02,1.-r-.35*n)*1.;c=vec4(mix(vec3(.07,.045,.04),vec3(.72,.05,.06),step(.62,vn(vec2(an*17.,k)))),a);' });
    paper.add(wash, headC, headO);
    const splash = [[0.42, -1.3, -1.6], [0.67, 0.6, -1.9], [0.92, 1.9, -1.4]].map(([t0, x, y], i) => { const b = bits({ n: 22, color: [0x0d0705, 0x1b0e0a], shape: 1, size: [0.05, 0.3], speed: [2, 8], grav: -9, life: 0.7, dir: 2.0, spread: 1.7, order: 45, seed: 20 + i, fps: 12 }); b.position.set(x, y, 0); paper.add(b); return { b, t0 }; });
    const drops = bits({ n: 46, color: [0x0d0705, 0xb3121d, 0x0d0705], shape: 1, size: [0.08, 0.5], speed: [6, 22], grav: -4, life: 0.8, order: 54, seed: 31, fps: 18 }); paper.add(drops);

    // Zarpazo: tres cortes que abren la hoja; cada tira se separa y cae
    const SL = 3, AN = -1.02;
    const cuts = Array.from({ length: SL }, (_, i) => cel({ w: 16, h: 1.5, order: 70, uniforms: { uP: { value: 0 }, uF: { value: 0 } }, frag: 'float x=uv.x,y=(uv.y-.5)*2.;float w=.42*sin(clamp(x,0.,1.)*3.1416)*(1.-uF);float n=(vn(vec2(x*26.,3.))-.5)*.16;float a=smoothstep(w,w-.06,abs(y+n))*step(x,uP)*step(uP-1.3,x);c=vec4(mix(vec3(1.,.93,.8),vec3(.85,.05,.07),step(w*.45,abs(y+n))),a);' }));
    cuts.forEach((c, i) => { c.rotation.z = AN; c.position.set((i - 1) * 1.7 * k, 0, 0.5); front.add(c); });
    // La abertura: una máscara que se come la hoja siguiendo los cortes
    const maskU = { uOpen: { value: 0 }, uAn: { value: AN }, uGap: { value: 1.7 * k } };
    paper.traverse((o) => {
      if (!o.isMesh) return;
      Object.assign(o.material.uniforms, maskU);
      o.material.vertexShader = o.material.vertexShader.replace('void main(){', 'varying vec3 vW;void main(){').replace(/\}\s*$/, 'vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=gl_Position;}');
      o.material.fragmentShader = o.material.fragmentShader.replace('void main(){', `varying vec3 vW;uniform float uOpen,uAn,uGap;
        float hw(float x){return fract(sin(x*91.7)*4375.5);}
        void main(){if(uOpen>0.){vec2 p=vW.xy*${(view.dist).toFixed(3)}/(${(view.dist).toFixed(3)}-vW.z);vec2 d=vec2(cos(uAn),sin(uAn)),n=vec2(-d.y,d.x);float s=dot(p,n)/(-sin(uAn));float al=dot(p,d);float j=al*3.;float w=mix(hw(floor(j)),hw(floor(j)+1.),fract(j))-.5;float m=9.;for(int i=0;i<3;i++)m=min(m,abs(s-(float(i)-1.)*uGap+w*.14));if(m<uOpen*(.86+.14*cos(al*.3))+w*.05*uOpen)discard;}`);
    });
    const smoke = screen(ctx, { order: 90, uniforms: { uK: { value: 0 } }, frag: 'vec2 q=uv*vec2(uAsp,1.)*3.;float n=fbm(q+vec2(0.,uTime*.15))*.7+fbm(q*3.)*.3;float y=uv.y;float d=uK*1.9-.35-(y*.7+n*.6);c=vec4(vec3(.03,.015,.012),smoothstep(0.,.09,d));' }); root.add(smoke);

    return {
      update(t, rig, out) {
        const t2 = on(t, 12), u = ctx.fx, showBack = t > SLASH - 0.05, showPaper = t < SLASH + 0.75;
        back.visible = showBack; front.visible = showPaper;
        const imp = impact(t, ROAR, 3) || impact(t, SLASH, 4); u.uNeg.value = imp; u.uRing.value = t > ROAR + 0.12 && t < ROAR + 0.75 ? seg(t, ROAR + 0.12, ROAR + 0.72, E.out2) : 0;
        rig.shake = hit(t, ROAR, 3.2) * 1.5 + (t > ROAR && t < SLASH ? 0.5 : 0) + hit(t, SLASH, 5) * 1.6 + hit(t, SEAL, 9) * 0.7 + hit(t, 0.42, 12) * 0.25 + hit(t, 0.67, 12) * 0.3;
        rig.zoom = 1 + 0.05 * E.io(clamp01(t / RUN)) + hit(t, SLASH, 3) * 0.12 + 0.03 * seg(t, SEAL, 8.6, E.io);
        if (showPaper) {
          blot.u.uGrow.value = t < DROP ? 0 : 0.1 + 0.5 * seg(t2, DROP, 0.44, E.out3); blot.position.set(-W * 0.24, -0.4, 0); blot.visible = t >= DROP - 0.05 && t < LEAP + 0.4; blot.u.uAlpha.value = 1 - 0.55 * seg(t, 0.45, 1.0);
          let pose = -1; for (const [a, p] of RUNX) if (t >= a) pose = p;
          run.forEach((m, i) => { m.visible = pose === i && t < ROAR; });
          const go = seg(t2, RUN + 0.1, LEAP, E.lin), leap = seg(on(t, 24), LEAP, ROAR, E.in3), arc = Math.sin(clamp01((t - 0.42) / 0.25) * Math.PI) * (t < 0.67 ? 0.5 : 0) + Math.sin(clamp01((t - 0.67) / 0.25) * Math.PI) * 0.7 * (t < 0.92 ? 1 : 0);
          tiger.position.set(lerp(lerp(-W * 0.3, W * 0.1, go), 0, leap), lerp(-1.0 + arc, 0.2, leap), 0); tiger.scale.setScalar(lerp(0.62, 0.98, go) * k * (1 + leap * 3.2)); tiger.rotation.z = lerp(0.1 * Math.cos(go * 9), 0.12, leap);
          // Estirado del dibujo cuando va más rápido (smear)
          const sm = pose === 2 ? 1.12 : 1; run.forEach((m) => m.scale.set(sm, 1 / sm, 1)); if (t < 0.36) run[0].u.uAlpha.value = seg(t2, RUN, 0.3); 
          dash.u.uV.value = seg(t, 0.36, 0.55) * (1 - leap); dash.position.set(tiger.position.x - 2.4, tiger.position.y + 0.1, 0);
          for (const s of splash) s.b.u.uT.value = t - s.t0;
          const roar = t >= ROAR - 0.09, open = t >= ROAR + 0.1; headC.visible = roar && !open; headO.visible = open; wash.visible = roar; wash.u.uRad.value = roar ? 0.42 + 0.12 * Math.sin(t2 * 40) : 0;
          const hs = open ? lerp(0.86, 1.1, E.outBack(clamp01((t - ROAR - 0.1) / 0.16))) + 0.05 * (t - ROAR) + 0.012 * Math.sin(on(t, 24) * 90) : lerp(0.5, 0.86, seg(t, ROAR - 0.09, ROAR + 0.08, E.out3));
          for (const h of [headC, headO]) { h.scale.set(hs, hs * (open ? 1.03 : 0.95), 1); h.position.y = 0.15; }
          drops.u.uT.value = t - ROAR - 0.1;
          cuts.forEach((c, i) => { const a = SLASH - 0.12 + i * 0.045; c.u.uP.value = seg(t, a, a + 0.1, E.lin) * 2.3; c.u.uF.value = seg(t, SLASH + 0.06, SLASH + 0.3); c.visible = t > a && t < SLASH + 0.32; });
          maskU.uOpen.value = t < SLASH ? 0 : 0.02 + seg(t, SLASH + 0.02, SLASH + 0.62, E.in2) * 0.98 * k; paper.position.y = -seg(t, SLASH + 0.1, SLASH + 0.8, E.in3) * 1.5;
        }
        if (showBack) {
          red.rotation.z = Math.sin(t * 0.2) * 0.02; red.scale.setScalar(1 + 0.02 * Math.sin(t * 0.4));
          photo.u.uRv.value = seg(t, SLASH + 0.06, SLASH + 0.62, E.out2); photo.u.uSheen.value = lerp(-1.6, 1.6, ((t - 3.9) % 3.6) / 0.9);
          ink.u.uT.value = seg(on(t, 24), RING, RING + 0.5, E.io) * 1.05; au.u.uT.value = seg(on(t, 24), RING + 0.22, RING + 0.75, E.io) * 1.05;
          plate.scale.setScalar(1 + hit(t, SLASH + 0.1, 5) * 0.16 + 0.01 * Math.sin(t * 1.7)); halo.u.uAlpha.value = 0.7 + 0.3 * Math.sin(t * 2.2);
          const gin = seg(t, RING + 0.32, RING + 0.72, E.outBack); guard.visible = gin > 0; guard.position.y = R * (0.98 + 0.42 * 0) - (1 - gin) * 1.5; guard.scale.set(1, Math.max(0.01, gin), 1); guard.u.uBreath.value = 0.05 * Math.sin(t2 * 2.1) * k;
          const bl = (t - 4.2) % 2.7; guard.u.uBlink.value = t > 4.2 && bl < 0.15 ? 1 : 0;
          stroke.u.uT.value = seg(on(t, 24), NAME, NAME + 0.26, E.io) * 1.05;
          for (const l of name.letters) { const a = NAME + 0.14 + l.i * 0.045, q = seg(t, a, a + 0.24, E.outBack); l.holder.visible = t >= a; l.holder.scale.setScalar(lerp(1.9, 1, q)); l.u.uAlpha.value = clamp01((t - a) / 0.08); l.holder.rotation.z = (1 - q) * 0.35 * (l.i % 2 ? 1 : -1) + Math.sin(t2 * 1.6 + l.i) * 0.008; l.holder.position.y = l.y + Math.sin(t2 * 1.8 + l.i * 0.7) * 0.018; }
          const q = seg(t, SEAL - 0.13, SEAL, E.in3); seal.visible = t > SEAL - 0.13; seal.scale.setScalar(lerp(3, 1.28, q) * (1 - 0.08 * hit(t, SEAL, 14))); seal.rotation.z = lerp(0.5, -0.1, q);
          if (pts) { const w = seg(t, SEAL + 0.12, SEAL + 0.3, E.in2); pts.visible = t > SEAL + 0.12; pts.scale.setScalar(lerp(1.6, 1, w)); pts.u.uAlpha.value = w; }
          flakes.u.uT.value = ((t - RING) % 4.5);
        }
        if (t < 0.1) u.uFlash.value.set(0.95, 0.91, 0.82, 1 - t / 0.1);
        smoke.visible = out > 0; smoke.u.uK.value = E.io(out);
      }
    };
  }
};
