// 5 · BALLENA DE LA LUNA — una ballena hecha de cielo salta sobre el mar de nubes, enciende la luna con su estela y tu retrato queda dentro de ella.
import { THREE, E, seg, hit, lerp, clamp01, on, cel, backdrop, letters, label, sparkles, bits } from '../kit2d.js';

const JUMP = 0.22, SPLASH = 1.86, MOON = 0.92, FACE = 1.34, NAME = 1.98, LEVEL = 2.72;
const SWIM = `void warp(inout vec3 p,vec2 q){float tail=1.-q.x;float w=sin(uTime*uSpd-tail*3.4);p.y+=w*uAmp*(.12+tail*tail*1.5);p.x+=cos(uTime*uSpd-tail*3.4)*uAmp*.16*tail;
  float fin=smoothstep(.42,.75,1.-q.y)*smoothstep(.12,.0,abs(q.x-.30)-.12);p.y+=fin*sin(uTime*uSpd-1.1)*uAmp*1.1;p.y-=uBend*pow(q.x-.5,2.)*4.;}`;

export default {
  id: 'ballena', name: 'Ballena de la Luna', len: 8.8, out: 0.7, fonts: ['PlayfairDisplay', 'Montserrat'],
  assets: { sky: 'cosmos_limpio.webp', moon: 'luna.webp', whale: 'ballena.webp' }, background: [0.02, 0.04, 0.12],
  post: { vig: 0.32, grain: 0.03 },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, top = person.top, W = view.safeW, k = Math.min(1.1, W / 7.2);
    const sky = backdrop(ctx, A.sky, { z: -9, order: -60, mirror: true, margin: 1.22, uniforms: { uOn: { value: 0 } },
      frag: 'float st=smoothstep(.55,.8,max(c.r,max(c.g,c.b)))*smoothstep(.44,.62,uv.y);c.rgb*=mix(.35,1.,uOn);c.rgb+=c.rgb*st*.55*sin(uTime*2.4+dot(uv,vec2(47.,31.)))*uOn;' }); root.add(sky);
    // Mar de nubes: el mismo cuadro recortado en olas a dos distancias
    const sea = (z, y, order, sp, sc) => { const m = backdrop(ctx, A.sky, { z, order, mirror: true, margin: 1.25 * sc, uniforms: { uSp: { value: sp }, uSeed: { value: order * 1.7 }, uCrash: { value: 0 }, uTop: { value: 0 } },
      frag: 'vec2 q=vec2(uv.x+uTime*uSp,uv.y);float lump=fbm(vec2(q.x*5.+uSeed,uTime*.12))*.13+.03*sin(q.x*22.+uTime*.9+uSeed)+uCrash*exp(-pow((vUv.x-.5)*5.,2.))*.12;float vy=uv.y*.92,ov=max(0.,vy-.3);vy=vy>.3?.16+abs(mod(ov,.28)-.14):vy;vec4 s=texture2D(uMap,vec2(q.x+ov*.7,vy));float top=.24+lump+uTop;c=s;c.rgb*=1.06;c.rgb=mix(c.rgb,vec3(1.,.93,.78),smoothstep(top-.035,top,uv.y)*.5);c.a=smoothstep(top+.006,top-.012,uv.y);' }); m.position.y = y; root.add(m); return m; };
    const far = sea(-5, 0.2, -20, 0.006, 1), near = sea(0.6, -1.35, 30, -0.012, 1.02);
    // Luna con el retrato dentro del creciente
    const RM = 2.5 * k, RF = RM * 0.81, moon = new THREE.Group(); moon.position.set(0, 1.55, 0); root.add(moon);
    const glow = cel({ w: RM * 6, h: RM * 6, order: -12, blend: 'add', frag: 'float r=length(uv-.5)*2.;c=vec4(vec3(1.,.86,.55)*(pow(max(0.,1.-r),3.)*.75+exp(-pow((r-.27)*16.,2.))*.35),1.);' }); moon.add(glow);
    const face = cel({ map: ctx.photoTex, geo: new THREE.CircleGeometry(RF, 80), order: 2, uniforms: { uRv: { value: 0 }, uSh: { value: -2 } },
      frag: 'vec2 q=uv*2.-1.;float r=length(q),n=fbm(q*3.+2.)*.6+.4*r;float d=uRv*1.25-.12-n;vec3 star=vec3(.75,.88,1.);float ed=smoothstep(.0,.03,d)*smoothstep(.16,.03,d)*step(uRv,.999);c.rgb=mix(c.rgb,vec3(.1,.16,.42),smoothstep(.62,1.02,r)*.75);c.rgb+=star*ed*1.4+vec3(1.,.95,.8)*smoothstep(.12,0.,abs(q.x*.75+q.y*.6-uSh))*.35;c.rgb+=vec3(1.,.9,.62)*smoothstep(.9,1.,r)*.55;c.a*=smoothstep(0.,.02,d)*smoothstep(1.,.985,r);' }); moon.add(face);
    const cres = cel({ map: A.moon, w: RM * 2 * (272 / 253), h: RM * 2 * (272 / 253), order: 6, uniforms: { uP: { value: 0 } },
      frag: 'vec2 q=uv-.5;float an=fract(atan(q.y,q.x)/6.28318+.92);float brush=vn(vec2(length(q)*60.,an*9.))*.06;float d=uP*1.1-(1.-an)-brush;c.a*=smoothstep(0.,.05,d);c.rgb+=vec3(1.,.8,.45)*smoothstep(.14,0.,d)*step(uP,.99)*.7+vec3(.1,.07,.02)*sin(uTime*1.3);' });
    cres.position.set(-RM * 0.193, -RM * 0.123, 0); moon.add(cres);
    // La ballena protagonista y su estela
    const wu = (amp, spd) => ({ uAmp: { value: amp }, uSpd: { value: spd }, uBend: { value: 0 } });
    const whale = cel({ map: A.whale, w: 7.4 * k, h: 7.4 * k * (896 / 1152), seg: 26, order: 14, warp: SWIM, uniforms: { ...wu(0.32, 7), uLit: { value: 0 } }, frag: 'c.rgb+=c.rgb*uLit*(.25+.4*step(.6,c.b)*(.5+.5*sin(uTime*5.+dot(uv,vec2(29.,17.)))));' }); root.add(whale);
    const calm = cel({ map: A.whale, w: 5.4 * k, h: 5.4 * k * (896 / 1152), seg: 22, order: -16, z: -3.4, warp: SWIM, uniforms: wu(0.2, 1.7), frag: 'c.rgb=mix(c.rgb,vec3(.3,.4,.85),.16);' }); root.add(calm);
    const trail = Array.from({ length: 6 }, (_, i) => { const b = bits({ n: 16, color: [0xffffff, 0xffe7a6, 0x9fd4ff, 0xf5b6ff], shape: 4, size: [0.1, 0.46], speed: [0.4, 2.6], grav: -1.6, drag: 1, life: 1.5, spin: 1.4, from: 0.7, order: 13, seed: 40 + i }); root.add(b); return b; });
    const spray = bits({ n: 60, color: [0xffffff, 0xfff0c4, 0xd9c9ff, 0xaed4ff], shape: 3, size: [0.12, 0.62], speed: [3, 13], grav: -13, drag: 0.7, life: 1.35, dir: Math.PI / 2, spread: 2.1, order: 31, seed: 9, from: 0.8 }); root.add(spray);
    const twinkle = sparkles({ n: 20, w: view.w, h: 6.4, size: 0.3, color: 0xdfeaff, order: -10, center: [0, 1.9], hole: 0 }); root.add(twinkle);
    const comet = cel({ w: 3.6, h: 0.16, order: -30, z: -6, blend: 'add', frag: 'float x=uv.x;c=vec4(vec3(.85,.93,1.)*pow(x,3.)*smoothstep(.5,.0,abs(uv.y-.5))*1.4,1.);' }); root.add(comet);
    // Nombre
    const LY = -2.35, name = letters(person.name, { font: fonts.PlayfairDisplay, upper: false, size: 1.25 * k, maxW: W * 0.86, maxH: 1.95 * k, gap: 1.06, order: 40, track: 0.015,
      paint: (c, p, o) => { c.shadowColor = 'rgba(20,30,100,.95)'; c.shadowBlur = o.size * 0.22; p.stroke('#14205c', 0.13); c.shadowBlur = 0; const g = c.createLinearGradient(0, -o.cap * 1.05, 0, o.size * 0.1); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#fff3cf'); g.addColorStop(1, '#ffc97a'); p.fill(g); } });
    name.position.set(0, LY, 0.3); root.add(name);
    const lv = new THREE.Group(), txt = top ? top.points : `NIVEL ${person.level}`, lt = label(txt, { font: fonts.Montserrat, size: (top ? 0.66 : 0.46) * k, maxW: W * (top ? 0.8 : 0.5), track: top ? 0.05 : 0.16, order: 42, paint: (c, p) => { p.stroke('#14205c', 0.16); p.fill('#fff6da'); } });
    const line = (s) => { const m = cel({ w: 1.3 * k, h: 0.05, order: 42, flip: s < 0, frag: 'c=vec4(1.,.9,.65,uv.x*smoothstep(.5,.2,abs(uv.y-.5)));' }); m.position.x = s * -(lt.w / 2 + 0.95 * k); return m; };
    lv.add(lt, line(1), line(-1)); lv.position.set(0, LY - name.h / 2 - (top ? 0.76 : 0.62) * k, 0.3); root.add(lv);
    // En un top, el puesto va en una luna pequeña junto al retrato
    const mini = top ? new THREE.Group() : null, gold = (c, p, o) => { p.stroke('#14205c', 0.12); const g = c.createLinearGradient(0, -o.cap * 1.05, 0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#fff3cf'); g.addColorStop(1, '#ffc97a'); p.fill(g); };
    if (top) {
      const tw = label(person.word, { font: fonts.Montserrat, size: 0.36 * k, maxW: 1.2 * k, track: 0.12, order: 18, paint: gold }), tn = label(person.num, { font: fonts.PlayfairDisplay, size: 1.45 * k, maxW: 1.3 * k, order: 18, paint: gold });
      tw.position.y = 0.58 * k; tn.position.y = -0.2 * k;
      mini.add(cel({ w: 3.1 * k, h: 3.1 * k, order: 16, frag: 'vec2 q=(uv-.5)*3.1;float r=length(q);float rim=smoothstep(.05,.02,abs(r-.98));vec3 in_=mix(vec3(.13,.2,.56),vec3(.05,.08,.3),r)+vec3(.75,.88,1.)*step(.985,h21(floor(q*26.)))*(.5+.5*sin(uTime*3.+q.x*20.));float d=smoothstep(1.,.98,r);c=vec4(mix(vec3(1.,.88,.6),in_,d*(1.-rim)),max(max(d,rim),exp(-max(0.,r-.98)*6.)*.55*smoothstep(1.55,1.1,r)));' }), tw, tn);
      mini.position.set(RM * 0.86, -RM * 0.66, 0.3); moon.add(mini);
    }

    const path = (u) => { const a = clamp01(u); return [lerp(-W * 0.62, W * 0.66, a), -4.4 + Math.sin(a * Math.PI) * 6.1]; };
    return {
      update(t, rig, out) {
        const t2 = on(t, 24), open = seg(t, 0, 0.5, E.out2);
        sky.u.uOn.value = open; sky.position.x = -0.25 * Math.sin(t * 0.18); rig.y = lerp(-1.1, 0, seg(t, 0.1, 1.5, E.io)); rig.x = Math.sin(t * 0.35) * 0.16;
        rig.shake = hit(t, SPLASH, 4) * 0.9 + hit(t, JUMP + 0.12, 6) * 0.5; rig.zoom = 1 + 0.035 * seg(t, NAME, 8.8, E.io);
        const u = seg(t, JUMP, SPLASH, (x) => x * (0.75 + 0.25 * x)), [x, y] = path(u), [x2, y2] = path(u + 0.02);
        whale.visible = t > JUMP && t < SPLASH + 0.1; whale.position.set(x, y, lerp(1.6, 2.6, Math.sin(u * Math.PI))); whale.rotation.z = Math.atan2(y2 - y, x2 - x) * 0.86; whale.u.uBend.value = 0.5 * Math.sin(u * Math.PI); whale.u.uLit.value = 0.5;
        trail.forEach((b, i) => { const f = 0.12 + i * 0.13, a = JUMP + (SPLASH - JUMP) * f, [px, py] = path(f); b.position.set(px * 1.1, py * 1.05, 1.4); b.u.uT.value = t - a; });
        const c1 = hit(t, JUMP + 0.12, 3) + hit(t, SPLASH, 2.2) * 1.3; near.u.uCrash.value = c1; near.position.y = -1.35 + 0.08 * Math.sin(t * 0.9) - (1 - open) * 0.8; far.position.y = 0.2 + 0.05 * Math.sin(t * 0.7 + 1); far.u.uCrash.value = c1 * 0.4;
        const s1 = t < SPLASH ? t - JUMP - 0.1 : t - SPLASH; spray.position.set(t < SPLASH ? -W * 0.5 : W * 0.42, -3.7, 1); spray.u.uT.value = s1;
        cres.u.uP.value = seg(t2, MOON, MOON + 0.62, E.io); face.u.uRv.value = seg(t, FACE, FACE + 0.66, E.out2); face.u.uSh.value = lerp(-1.7, 1.7, ((t - 3.3) % 3.4) / 0.85);
        glow.u.uAlpha.value = seg(t, MOON + 0.2, FACE + 0.5) * (0.85 + 0.15 * Math.sin(t * 1.6)); moon.scale.setScalar(1 + 0.12 * hit(t, FACE + 0.05, 5) + 0.008 * Math.sin(t * 1.2)); moon.rotation.z = 0.015 * Math.sin(t * 0.8);
        const s = clamp01((t - 2.4) / 6.4); calm.visible = t > 2.3; calm.position.set(lerp(-view.w * 0.78, view.w * 0.9, s), lerp(-1.4, -1.9, s) + 5.4 * Math.sin(s * Math.PI), -3.4); calm.rotation.z = 0.75 * Math.cos(s * Math.PI); calm.u.uAlpha.value = seg(t, 2.3, 3);
        const ct = ((t + 1.4) % 3.1) / 0.7; comet.visible = ct < 1; comet.position.set(lerp(-6, 5, ct), lerp(6.6, 3.2, ct), -6); comet.rotation.z = -0.3; comet.u.uAlpha.value = Math.sin(clamp01(ct) * Math.PI);
        for (const l of name.letters) { const a = NAME + l.i * 0.04, q = seg(t, a, a + 0.5, E.outBack); l.holder.visible = t > a; l.holder.position.y = l.y - (1 - q) * 1.5 + 0.045 * Math.sin(t * 1.7 - l.x * 0.9); l.u.uAlpha.value = clamp01((t - a) / 0.2); l.holder.rotation.z = (1 - q) * -0.4 + 0.012 * Math.sin(t * 1.5 + l.i); }
        const q = seg(t, LEVEL, LEVEL + 0.45, E.out3); lv.scale.set(lerp(0.2, 1, q), 1, 1); lt.u.uAlpha.value = q; lv.children.forEach((m) => { m.u.uAlpha.value = q; });
        if (mini) { const w = seg(t, LEVEL - 0.3, LEVEL + 0.1, E.outBack); mini.visible = w > 0; mini.scale.setScalar(Math.max(0.01, w)); mini.rotation.z = (1 - w) * -1.4 + 0.05 * Math.sin(t * 1.4); }
        twinkle.u.uAlpha.value = open; // El propio mar de nubes sube y tapa la pantalla para dar paso a la siguiente placa
        const cover = out > 0 ? E.io(out) : 1 - seg(t, 0, 0.45, E.io); near.u.uTop.value = cover * 0.98; near.renderOrder = out > 0 || t < 0.45 ? 80 : 30;
      }
    };
  }
};
