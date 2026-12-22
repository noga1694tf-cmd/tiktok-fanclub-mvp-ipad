// 7 · DRIFT CLANDESTINO — garaje subterráneo. Faros al fondo, el coche se te viene encima, derrapa y del humo salen el tacómetro, tu foto y tu nombre en neón.
import { THREE, E, seg, hit, lerp, clamp01, on, rand, canvas, tex, cel, backdrop, screen, letters, label, bits, impact } from '../kit2d.js';

const LIGHTS = 0.2, RUSH = 0.42, PASS = 1.02, SLIDE = 1.04, STOPS = 1.6, GAUGE = 1.5, FACE = 1.62, NAME = 1.95, REV = 2.3;

export default {
  id: 'drift', name: 'Drift Clandestino', len: 8.8, out: 0.7, fonts: ['BebasNeue', 'Montserrat', 'Orbitron'],
  assets: { garage: 'garaje_bg.webp', side: 'auto.webp', front: 'auto_b.webp' }, background: [0.01, 0.01, 0.015],
  post: { vig: 0.5, grain: 0.06, uniforms: () => ({ uCA: { value: 0 }, uRad: { value: 0 }, uImp: { value: 0 } }), frag: `uniform float uCA,uRad,uImp;vec4 post(vec2 uv){vec2 d=uv-vec2(.5,.52);vec3 s=vec3(0.);if(uRad>.001){for(int i=0;i<8;i++)s+=texture2D(tMap,uv-d*uRad*float(i)/8.).rgb;s/=8.;}else s=texture2D(tMap,uv).rgb;s.r=mix(s.r,texture2D(tMap,uv+d*uCA).r,step(.0001,uCA));s.b=mix(s.b,texture2D(tMap,uv-d*uCA).b,step(.0001,uCA));if(uImp>.5){float g=step(.32,dot(s,vec3(.3,.59,.11)));s=mix(vec3(.02,.0,.03),vec3(1.,.95,1.),g);}else if(uImp<-.5){float g=step(.32,dot(s,vec3(.3,.59,.11)));s=mix(vec3(1.,.17,.69),vec3(.02,0.,.03),g);}return vec4(s,1.);}` },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, W = view.safeW, k = Math.min(1.1, W / 7.2);
    const bg = backdrop(ctx, A.garage, { z: -7, order: -60, mirror: true, margin: 1.16, uniforms: { uOn: { value: 0 }, uF1: { value: 1 }, uF2: { value: 1 }, uSmoke: { value: 0 } },
      frag: 'float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));float m=smoothstep(-.02,.12,min(c.r,c.b)-c.g),g=smoothstep(-.02,.12,c.g-max(c.r,c.b));float lit=mix(1.,uF1,m)*mix(1.,uF2,g);c.rgb*=mix(.16,1.25,uOn*lit);c.rgb+=c.rgb*smoothstep(.55,.95,max(c.r,c.g))*sat*.8*lit*uOn;c.rgb=mix(c.rgb,vec3(.2,.17,.24),uSmoke*.35*smoothstep(.75,.35,uv.y));' }); root.add(bg);
    // Faros a lo lejos y destello de lente
    const flare = (col, w, h, order) => cel({ w, h, order, blend: 'add', uniforms: { uC: { value: new THREE.Vector3(...col) }, uP: { value: 1 } }, frag: 'vec2 q=(uv-.5)*2.;float r=length(q);float a=pow(max(0.,1.-r),3.5)*1.4+smoothstep(.12,.02,r)*1.5+pow(max(0.,1.-abs(q.y)*24.),2.)*pow(max(0.,1.-abs(q.x)),2.)*.9;c=vec4(uC*a*uP,1.);' });
    const lampA = flare([1, 0.93, 0.78], 5, 5, 36), lampB = flare([1, 0.93, 0.78], 5, 5, 36); root.add(lampA, lampB);
    const RIM = 'vec2 px=vec2(.007,.009);float ea=c.a-texture2D(uMap,uv+vec2(-px.x,px.y)).a,eb=c.a-texture2D(uMap,uv+vec2(px.x,px.y)).a;c.rgb*=1.1;c.rgb+=vec3(1.,.17,.69)*clamp(ea,0.,1.)*1.1*uF1+vec3(.45,1.,.22)*clamp(eb,0.,1.)*1.0*uF2;float sh=smoothstep(.06,.0,abs(uv.x*.6+uv.y*.8-fract(uTime*.35)*1.8));c.rgb+=c.rgb*sh*.9;';
    const front = cel({ map: A.front, w: 5, h: 3, order: 34, uniforms: { uF1: bg.u.uF1, uF2: bg.u.uF2 }, frag: RIM }); root.add(front);
    const CW = 6.0 * k, CH = CW * 0.6, CY = -3.35, car = new THREE.Group(), blurU = { uB: { value: 0 } };
    const side = cel({ map: A.side, w: CW * 1.5, h: CH, order: 34, uniforms: { uF1: bg.u.uF1, uF2: bg.u.uF2, ...blurU }, frag: `vec2 h=vec2((uv.x-.5)*1.5+.5,uv.y);vec4 s=vec4(0.);for(int i=0;i<9;i++){vec2 g=vec2(h.x+(float(i)/8.-.5)*uB,h.y);vec4 q=texture2D(uMap,g)*step(0.,g.x)*step(g.x,1.);s+=vec4(q.rgb*q.a,q.a);}s/=9.;c=vec4(s.rgb/max(s.a,.001),s.a);if(uB<.02){vec2 px=vec2(.006,.01);float ea=c.a-texture2D(uMap,h+vec2(-px.x,px.y)).a,eb=c.a-texture2D(uMap,h+vec2(px.x,px.y)).a;c.rgb+=vec3(1.,.17,.69)*clamp(ea,0.,1.)*1.2*uF1+vec3(.45,1.,.22)*clamp(eb,0.,1.)*uF2;}c.rgb*=1.15;` });
    const mirror = cel({ map: A.side, w: CW, h: CH, order: 20, y: -CH * 0.74, frag: 'vec2 h=vec2(uv.x+(fbm(vec2(uv.x*4.,uv.y*20.+uTime*.4))-.5)*.05,1.-uv.y);c=texture2D(uMap,h);c.rgb*=vec3(.7,.55,.8);c.a*=.34*smoothstep(.2,.9,uv.y);' });
    const under = cel({ w: CW * 1.05, h: 1.0 * k, order: 21, y: -CH * 0.36, frag: 'float r=length((uv-.5)*2.);c=vec4(0.,0.,0.,smoothstep(1.,.2,r)*.8);' }), hl = flare([1, 0.9, 0.7], 3.8 * k, 3.8 * k, 45), hr = flare([1, 0.9, 0.7], 2.8 * k, 2.8 * k, 45);
    hl.position.set((0.417 - 0.5) * CW, (0.5 - 0.533) * CH, 0.02); hr.position.set((0.13 - 0.5) * CW, (0.5 - 0.57) * CH, 0.02); car.add(under, mirror, side, hl, hr); root.add(car);
    // Humo de neumáticos: volumen dibujado en tres tonos, iluminado por el neón
    const smokeFrag = `vec2 q=vec2(uv.x*uAsp,uv.y);float t=uTime*uV;vec2 w=vec2(fbm(q*2.+vec2(t*.22,-t*.12)),fbm(q*2.+vec2(-t*.16,t*.1)+9.))*1.5;vec2 p1=q*2.6+w,p2=p1+vec2(.05,.075);
      #define PF(p) (fbm(p)*.62+(1.-abs(fbm(p*2.7+3.)*2.-1.))*.3+vn(p*11.)*.08)
      float n=PF(p1),m=PF(p2),d=n*1.2+uK-uv.y*uH;float a=smoothstep(.5,.86,d);float li=smoothstep(-.09,.13,n-m);vec3 b=mix(vec3(.05,.035,.075),vec3(.5,.46,.55),li*.75+smoothstep(.5,1.1,d)*.25);b+=vec3(.62,.05,.36)*li*smoothstep(.75,.0,uv.x)*.75+vec3(.2,.5,.08)*li*smoothstep(.25,1.,uv.x)*.7;c=vec4(b,a*uM);`;
    const smoke = (order, z, h, v) => { const m = screen(ctx, { order, z, uniforms: { uK: { value: -1 }, uM: { value: 1 }, uH: { value: h }, uV: { value: v } }, frag: smokeFrag }); root.add(m); return m; };
    const sBack = smoke(-10, -1, 0.9, 1), sWall = smoke(12, 0.3, 0.25, 1.6), sFront = smoke(44, 0.5, 2.2, 0.7);
    // Tacómetro: el aro del retrato es el cuentarrevoluciones y la aguja llega hasta el nivel
    const R = 1.62 * k, PY = 2.05, dial = new THREE.Group(); dial.position.y = PY; root.add(dial);
    const track = cel({ w: R * 4.2, h: R * 4.2, order: 2, blend: 'add', uniforms: { uP: { value: 0 }, uF2: bg.u.uF2 }, frag: 'vec2 q=(uv-.5)*4.2;float r=length(q),an=fract(atan(q.y,q.x)/6.28318+1.-uTime*.02);float seg_=smoothstep(.0,.012,fract(an*3.)-.1)*step(fract(an*3.),.94);float d=abs(r-1.58);float tube=smoothstep(.028,.014,d),gl=exp(-d*9.)*.55;c=vec4((vec3(.42,1.,.2)*gl+vec3(.82,1.,.75)*tube)*seg_*uF2*step(an,uP),1.);' });
    const disc = cel({ geo: new THREE.CircleGeometry(R * 1.36, 80), order: 5, frag: 'c=vec4(.02,.018,.03,.93);' });
    const face = cel({ map: ctx.photoTex, geo: new THREE.CircleGeometry(R, 72), order: 6, uniforms: { uOn: { value: 0 } }, frag: 'vec2 q=uv*2.-1.;float r=length(q);float k=floor(uTime*24.);float sc=.92+.08*sin(uv.y*420.);c.rgb*=sc;c.rgb*=1.-.45*smoothstep(.7,1.,r);float gl=step(.9,h21(vec2(floor(uv.y*30.),k)))*(1.-uOn);c.rgb=mix(vec3(.02),c.rgb+vec3(1.,.17,.69)*gl,step(h21(vec2(k,3.)),uOn*1.05));c.rgb+=vec3(1.)*smoothstep(.1,0.,abs(q.x*.8-q.y*.6-(fract(uTime*.16)*8.-4.)))*.22;' });
    const MAX = Math.max(60, Math.ceil(person.level / 10) * 10 + 10), A0 = 3.93, A1 = -0.79, ang = (v) => A0 + (A1 - A0) * (v / MAX);
    const gc = canvas(1024, 1024), g = gc.getContext('2d'); { const c0 = 512, pr = 512 / (R * 1.4) * R, big = MAX > 200 ? 50 : MAX > 100 ? 20 : 10; for (let v = 0; v <= MAX; v += big / 5) { const a = -ang(v), maj = v % big === 0, r1 = pr * 1.33, r0 = pr * (maj ? 1.2 : 1.26), red = v > MAX * 0.84; g.strokeStyle = red ? '#ff2b3c' : '#f4eefc'; g.lineWidth = maj ? 9 : 4; g.beginPath(); g.moveTo(c0 + Math.cos(a) * r0, c0 + Math.sin(a) * r0); g.lineTo(c0 + Math.cos(a) * r1, c0 + Math.sin(a) * r1); g.stroke(); if (maj) { g.fillStyle = red ? '#ff5a66' : '#f4eefc'; g.font = '900 38px Montserrat, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), c0 + Math.cos(a) * pr * 1.115, c0 + Math.sin(a) * pr * 1.115); } } }
    const ticks = cel({ map: tex(gc, { mip: true }), w: R * 2.8, h: R * 2.8, order: 9, uniforms: { uN: { value: 0 } }, frag: 'c.rgb*=.95+.25*uN;' });
    const arc = cel({ w: R * 2.9, h: R * 2.9, order: 8, blend: 'add', uniforms: { uV: { value: 0 }, uA0: { value: A0 }, uA1: { value: A1 }, uF1: bg.u.uF1 }, frag: 'vec2 q=(uv-.5)*2.9;float r=length(q),an=atan(q.y,q.x);if(an<-1.5708)an+=6.28318;float f=(uA0-an)/(uA0-uA1);float in_=step(0.,f)*step(f,uV);vec3 col=mix(vec3(1.,.17,.69),vec3(1.,.2,.12),smoothstep(.6,.95,f));float b=smoothstep(.05,.02,abs(r-1.385))+exp(-abs(r-1.385)*11.)*.6;float tip=smoothstep(.011,.004,abs(f-uV)*r)*step(.97,r)*step(r,1.42);c=vec4(col*b*in_*uF1+vec3(1.,.9,.8)*tip*step(.001,uV),1.);' });
    dial.add(track, disc, face, ticks, arc);
    // Cifra del nivel en placa metálica
    const plate = new THREE.Group(), pc = canvas(560, 300), p2 = pc.getContext('2d'); { p2.beginPath(); p2.moveTo(50, 12); p2.lineTo(548, 12); p2.lineTo(510, 288); p2.lineTo(12, 288); p2.closePath(); const q = p2.createLinearGradient(0, 0, 0, 300); q.addColorStop(0, '#2b2732'); q.addColorStop(0.5, '#0e0c13'); q.addColorStop(1, '#1d1a24'); p2.fillStyle = q; p2.fill(); p2.lineWidth = 9; p2.strokeStyle = '#ff2bb0'; p2.stroke(); }
    const nums = Array.from({ length: 12 }, (_, i) => Math.round(person.level * E.out2(i / 11))).map((v) => label(String(v), { font: fonts.Orbitron, size: 0.92 * k, maxW: 1.45 * k, track: 0.02, order: 41, px: 90, paint: (c, p) => { c.shadowColor = '#ff2bb0'; c.shadowBlur = 16; p.fill('#ffffff'); c.shadowBlur = 0; } })), pl = cel({ map: tex(pc, { mip: true }), w: 2.35 * k, h: 1.26 * k, order: 40 }), nv = label('NIVEL', { font: fonts.BebasNeue, size: 0.42 * k, maxW: 1.6 * k, track: 0.12, order: 41, paint: (c, p) => p.fill('#ff9ad8') });
    nv.position.set(0.08 * k, 0.4 * k, 0); nums.forEach((n) => { n.position.y = -0.14 * k; }); plate.add(pl, nv, ...nums); plate.position.set(0, PY - R * 1.22, 0.2); root.add(plate);
    // Nombre: tubo de neón inclinado sobre letra negra
    const name = letters(person.name, { font: fonts.BebasNeue, size: 2.0 * k, maxW: W * 0.86, maxH: 2.0 * k, gap: 0.9, order: 48, pad: 0.42, track: 0.055, px: 170, uniforms: () => ({ uOn: { value: 0 } }), frag: 'float w=min(c.r,min(c.g,c.b));c.rgb=mix(c.rgb*vec3(.2,.16,.22),c.rgb*1.12,uOn);c.a*=mix(step(.6,c.a)*.9,1.,uOn);',
      paint: (c, p, o) => { const s = o.size; c.transform(1, 0, -0.16, 1, -s * 0.05, 0); c.shadowColor = '#ff2bb0'; c.shadowBlur = s * 0.3; p.stroke('#ff2bb0', 0.14); p.stroke('#ff2bb0', 0.14); c.shadowBlur = 0; p.stroke('#ff48bd', 0.12); p.stroke('#ffffff', 0.055); p.fill('#120815'); const g2 = c.createLinearGradient(0, -o.cap, 0, 0); g2.addColorStop(0, '#ffffff'); g2.addColorStop(0.55, '#ffd3ef'); g2.addColorStop(1, '#ff7ccb'); p.fill(g2); } });
    const NY = PY - R * 1.22 - 0.72 * k - name.h / 2; name.position.set(0, NY, 0.4); root.add(name);
    const hdl = person.handle ? label(person.handle, { font: fonts.Montserrat, upper: false, size: 0.36 * k, maxW: W * 0.6, order: 50, paint: (c, p) => { c.shadowColor = '#7dff3a'; c.shadowBlur = 14; p.stroke('#0c1408', 0.2); p.fill('#d8ffc4'); } }) : null; if (hdl) { hdl.position.set(0, NY - name.h / 2 - 0.42 * k, 0.4); root.add(hdl); }
    const embers = [PASS, STOPS - 0.1].map((t0, i) => { const b = bits({ n: 44, color: [0xffd9a0, 0xff7a2e, 0xff2bb0], shape: 3, size: [0.03, 0.14], speed: [4, 15], grav: -8, drag: 1.2, life: 1.1, dir: i ? 2.5 : 0.9, spread: 1.7, spin: 1, order: 47, seed: 80 + i }); b.position.set(i ? CW * 0.3 : -W * 0.3, CY - 0.5, 0.5); root.add(b); return { b, t0 }; });

    return {
      update(t, rig, out) {
        const n24 = Math.floor(t * 24), on1 = t < LIGHTS ? 0 : t < LIGHTS + 0.4 ? (rand(n24, 3) > 0.45 ? 1 : 0.15) : 1, bz = (s) => (rand(n24, s) > 0.965 ? 0.45 : 1), rev = Math.max(0, ...[3.9, 4.25, 6.3].map((a) => hit(t, a, 3.4) * (t > a ? 1 : 0)));
        bg.u.uOn.value = on1; bg.u.uF1.value = bz(5) * (1 + rev * 0.35); bg.u.uF2.value = bz(9) * (Math.sin(t * 1.3) > 0.93 ? 0.5 : 1); bg.u.uSmoke.value = seg(t, SLIDE, STOPS); bg.position.x = -rig.x;
        // Aproximación en perspectiva real: tamaño = 1 / distancia
        const a = clamp01((t - RUSH + 0.3) / (PASS - RUSH + 0.3)), dist = lerp(60, 1.1, 1 - Math.pow(1 - a, 1.35)), sc = 2.4 / dist, fy = lerp(0.12, -1.3, clamp01(sc)), rush = t < PASS + 0.02;
        front.visible = rush && t > 0.12; front.scale.setScalar(sc * k); front.position.set(Math.sin(t * 9) * 0.1 * sc, fy, 0.3); front.rotation.z = Math.sin(on(t, 24) * 60) * 0.006;
        for (const [m, s] of [[lampA, -1], [lampB, 1]]) { m.visible = front.visible; m.position.set(front.position.x + s * 1.36 * sc * k, fy + 0.02 * sc, 0.35); m.scale.setScalar(0.12 + sc * 0.75); m.u.uP.value = 0.9 + 0.3 * rand(n24, 6); }
        // Entrada de costado y frenada con contravolante
        const s = clamp01((t - SLIDE) / (STOPS - SLIDE)), e = 1 - Math.pow(1 - s, 2.6), over = Math.exp(-Math.max(0, t - STOPS + 0.1) * 5) * Math.sin(Math.max(0, t - STOPS + 0.1) * 17), leave = E.in3(out);
        car.visible = t > SLIDE; car.position.set(lerp(W * 1.15, 0, e) - over * 0.22 * (t > STOPS - 0.1 ? 1 : 0), CY - leave * 1.2 + (rand(n24, 21) - 0.5) * (0.018 + rev * 0.05), 0.3); car.rotation.z = lerp(0.1, 0, e) + over * 0.02 + (rand(n24, 22) - 0.5) * 0.004 * (1 + rev * 4); car.scale.setScalar(lerp(1.35, 1, e) * (1 + leave * 1.6)); blurU.uB.value = Math.max(0, (1 - s) * 0.42 * (t < STOPS ? 1 : 0));
        const beam = (0.75 + 0.12 * Math.sin(t * 3) + rev * 1.4 + leave * 5) * (t > SLIDE + 0.2 ? 1 : 0); hl.u.uP.value = hr.u.uP.value = beam; hl.scale.setScalar(1 + rev * 0.5 + leave * 5); hr.scale.setScalar(1 + rev * 0.5 + leave * 5);
        // Humo
        const wall = seg(t, SLIDE + 0.05, SLIDE + 0.42, E.out2) * (1 - seg(t, FACE + 0.12, FACE + 0.85, E.io)); sWall.visible = wall > 0; sWall.u.uK.value = -0.5 + wall * 0.95; sWall.u.uM.value = 0.97; sBack.u.uK.value = lerp(-0.6, 0.34, seg(t, SLIDE, STOPS + 0.4)); sBack.u.uM.value = 0.75; sFront.u.uK.value = lerp(-0.6, 0.2, seg(t, SLIDE, STOPS)) + rev * 0.1; sFront.u.uM.value = 0.6;
        track.u.uP.value = seg(t, FACE + 0.2, FACE + 0.7, E.lin) * 1.02;
        dial.visible = t > GAUGE - 0.3; const di = seg(t, GAUGE, GAUGE + 0.35, E.outBack); [disc, ticks, arc].forEach((m) => m.scale.setScalar(Math.max(0.001, di))); face.scale.setScalar(Math.max(0.001, di)); face.u.uOn.value = seg(t, FACE, FACE + 0.35);
        const sweep = seg(t, FACE, FACE + 0.32, E.io) * (1 - seg(t, FACE + 0.36, REV - 0.02, E.io)), val = lerp(0, person.level / MAX, seg(t, REV, REV + 0.55, E.out3)), jit = (rand(n24, 31) - 0.5) * 0.006; arc.u.uV.value = clamp01(sweep + val + (t > REV ? jit + rev * 0.1 : 0)); ticks.u.uN.value = rev + sweep;
        const ni = Math.min(11, Math.floor(seg(t, REV, REV + 0.55, E.lin) * 11.99)), pq = seg(t, REV - 0.2, REV, E.outBack); plate.visible = t > REV - 0.2; plate.scale.set(Math.max(0.01, pq), 1, 1); nums.forEach((m, i) => { m.visible = i === ni; });
        for (const l of name.letters) { const a0 = NAME + l.i * 0.035, q = seg(t, a0, a0 + 0.16, E.out3); l.holder.visible = t > a0; l.holder.position.x = l.x + (1 - q) * 3.5; l.u.uAlpha.value = q; const fl = t < a0 + 0.55 ? (rand(n24 + l.i * 5, 8) > 0.5 ? 1 : 0.1) : (rand(Math.floor(t * 18) + l.i * 13, 2) > 0.988 ? 0.25 : 1); l.u.uOn.value = fl; }
        if (hdl) hdl.u.uAlpha.value = seg(t, NAME + 0.5, NAME + 0.75);
        for (const m of embers) m.b.u.uT.value = t - m.t0;
        const fx = ctx.fx; fx.uImp.value = impact(t, PASS - 0.04, 3); fx.uRad.value = t < PASS ? 0.16 * a * a : hit(t, PASS, 6) * 0.12 + leave * 0.2; fx.uCA.value = 0.004 + hit(t, PASS, 6) * 0.03 + rev * 0.012;
        rig.shake = a * a * (t < PASS ? 0.9 : 0) + hit(t, PASS, 5) * 1.3 + hit(t, STOPS, 7) * 0.7 + rev * 0.5; rig.roll = lerp(0, -0.05, seg(t, SLIDE - 0.05, SLIDE + 0.12)) * (1 - seg(t, STOPS - 0.1, STOPS + 0.5, E.io)); rig.x = 0.12 * Math.sin(t * 0.5); rig.zoom = 1 + 0.03 * seg(t, NAME, 8.8, E.io);
        if (out > 0) fx.uFlash.value.set(1, 0.94, 0.86, seg(out, 0.45, 0.8, E.in2)); if (out > 0.8) fx.uCover.value.set(0.01, 0.005, 0.015, seg(out, 0.8, 1));
      }
    };
  }
};
