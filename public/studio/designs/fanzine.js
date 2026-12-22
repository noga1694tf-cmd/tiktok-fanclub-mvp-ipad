// 6 · FANZINE — collage punk de fotocopiadora: recortes, cinta, grapas y marcador, montado a mano a 8 dibujos por segundo.
import { THREE, E, seg, hit, lerp, on, rand, canvas, tex, cel, backdrop, screen, letters, label, StrokeMap, TAU } from '../kit2d.js';

const CUT = 0.42, TEAR = [0.42, 0.56, 0.7], SNAP = 0.96, COLOR = 1.24, NAME = 1.5, LEVEL = 2.36, SCRIB = 1.12;
const RED = '#c60f1a', INK = '#0b0a0a', PAPER = '#e9e4d8';

export default {
  id: 'fanzine', name: 'Fanzine', len: 8.4, out: 0.6, fonts: ['BebasNeue', 'Montserrat', 'Cinzel', 'PlayfairDisplay', 'Knewave'],
  assets: { page: 'zine_bg.webp' }, background: [0.04, 0.035, 0.035],
  post: { vig: 0.35, grain: 0.11, uniforms: () => ({ uTear: { value: 0 }, uJit: { value: 0 }, uInv: { value: 0 } }), frag: `uniform float uTear,uJit,uInv;float hh(float n){return fract(sin(n*91.3)*4375.5);}float nn(float x){float i=floor(x);return mix(hh(i),hh(i+1.),fract(x));}
    vec4 post(vec2 uv){float k=floor(uTime*12.);if(uJit>0.){float b=step(.72,hh(floor(uv.y*26.)+k*3.))*uJit;uv.x+=(hh(floor(uv.y*26.)+k)-.5)*.16*b;}
      if(uTear>0.){float ed=uv.x*.34+.33+(nn(uv.x*17.)-.5)*.05+(nn(uv.x*70.)-.5)*.014;float o=uTear*uTear*uTear*.85;vec2 up=uv-vec2(o*.22,o),dn=uv+vec2(o*.22,o);float eu=up.x*.34+.33+(nn(up.x*17.)-.5)*.05+(nn(up.x*70.)-.5)*.014,ew=dn.x*.34+.33+(nn(dn.x*17.)-.5)*.05+(nn(dn.x*70.)-.5)*.014;
        if(up.y>eu&&up.y<1.&&up.x<1.)return mix(vec4(.93,.91,.86,1.),texture2D(tMap,up),smoothstep(.0,.018,up.y-eu));if(dn.y<ew&&dn.y>0.&&dn.x>0.)return texture2D(tMap,dn)*smoothstep(-.03,.03,ew-dn.y+.02);return vec4(.03,.028,.028,1.);}
      vec4 c=texture2D(tMap,uv);if(uInv>.5)c.rgb=1.-c.rgb;return c;}` },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, top = person.top, W = view.safeW, k = Math.min(1.12, W / 7.2);
    const page = backdrop(ctx, A.page, { z: -0.4, order: -50, margin: 1.06, uniforms: { uScan: { value: -1 } }, frag: 'float n=vn(uv*320.);c.rgb*=.93+.1*n;c.rgb+=vec3(.75,1.,.9)*smoothstep(.05,.0,abs(uv.y-uScan))*.35;' }); root.add(page);
    const S = 4.5 * k, PY = 1.55, collage = new THREE.Group(); collage.position.y = PY; collage.rotation.z = -0.035; root.add(collage);
    // Tres tiras rasgadas de la misma foto: fotocopia de punto grueso → color
    const shade = `float dotp(vec2 p,float l){float a=.62;p=mat2(cos(a),-sin(a),sin(a),cos(a))*p*62.;vec2 g=fract(p)-.5;return smoothstep(.06,-.06,length(g)-sqrt(max(0.,1.-l))*.7);}`;
    const strips = [0, 1, 2].map((i) => { const h = S / 3, m = cel({ map: ctx.photoTex, w: S * 1.08, h: h * 1.42, order: 10 + i, y: 0, uniforms: { uMode: { value: 0 }, uI: { value: i }, uRed: { value: 0 }, uScan: { value: 9 }, uCrop: { value: ctx.crop }, uLv: { value: ctx.levels } }, head: shade,
      frag: `vec2 q=vec2((uv.x-.5)*1.08+.5,(uI+.5)/3.+(uv.y-.5)*1.42/3.);vec2 qp=(q-.5)*uCrop+.5;float n1=(vn(vec2(uv.x*9.,uI*3.))-.5)*.16+(vn(vec2(uv.x*46.,uI))-.5)*.05,n2=(vn(vec2(uv.x*8.,uI*5.+2.))-.5)*.16+(vn(vec2(uv.x*51.,uI+7.))-.5)*.05,s1=(vn(vec2(uv.y*9.,uI+1.))-.5)*.03;
        float e=min(min(uv.y-.12-n1,.9-uv.y+n2),min(uv.x-.035-s1,.965-uv.x+s1)*3.);float rim=smoothstep(.05,.035,e+(vn(uv*vec2(120.,40.))-.5)*.03);vec3 ph=texture2D(uMap,clamp(qp,0.,1.)).rgb;float l=smoothstep(uLv.x-.05,uLv.y,dot(ph,vec3(.3,.59,.11)));l=l*.9+.06;
        float d=dotp(q*vec2(1.,1.),l);vec3 bw=mix(vec3(.92,.9,.85),vec3(.05,.045,.045),d);vec3 rd=mix(vec3(.9,.86,.8),vec3(.78,.06,.1),dotp(q+vec2(.012,.006),l*.9+.1));bw=mix(bw,min(rd,bw+.12),uRed);
        float md=step(.5,uMode+step(uScan,q.y)*uMode);vec3 cl=mix(ph*1.08,ph*(.72+.5*(1.-dotp(q,l))),.55);c.rgb=mix(bw,cl,smoothstep(-.01,.01,q.y-uScan)*uMode);c.rgb+=vec3(.8,1.,.92)*smoothstep(.035,0.,abs(q.y-uScan))*uMode;c.rgb=mix(c.rgb,vec3(.95,.94,.9)*(.86+.14*vn(uv*200.)),rim);c.a=smoothstep(0.,.006,e);` });
      const sh = cel({ w: S * 1.1, h: h * 1.46, order: 9.5 + i, uniforms: {}, frag: 'vec2 e=smoothstep(vec2(0.),vec2(.09,.24),min(uv,1.-uv));c=vec4(0.,0.,0.,.5*e.x*e.y);' }); const g = new THREE.Group(); sh.position.set(0.09, -0.1, 0); g.add(sh, m); g.position.y = (i - 1) * h; collage.add(g); return { g, m, h, y: (i - 1) * h }; });
    // Cinta de enmascarar y grapas
    const tapeC = canvas(420, 130), tc = tapeC.getContext('2d'); { tc.fillStyle = 'rgba(214,204,176,.9)'; tc.beginPath(); tc.moveTo(8, 8); for (let i = 0; i <= 20; i++) tc.lineTo(8 + i * 20, 6 + rand(i, 2) * 5); for (let i = 0; i <= 10; i++) tc.lineTo(412 - (i % 2) * 12, 10 + i * 11); for (let i = 20; i >= 0; i--) tc.lineTo(8 + i * 20, 122 - rand(i, 5) * 5); for (let i = 10; i >= 0; i--) tc.lineTo(6 + (i % 2) * 12, 10 + i * 11); tc.fill(); for (let i = 0; i < 60; i++) { tc.fillStyle = `rgba(90,80,60,${rand(i, 3) * 0.16})`; tc.fillRect(rand(i, 1) * 410, 8, 1 + rand(i, 6) * 9, 114); } }
    const tapeT = tex(tapeC, { mip: true }), tapes = [[-0.42, 0.52, 0.72, 1], [0.44, 0.5, -0.66, 1], [0.47, -0.5, 0.7, 0.86]].map(([x, y, a, s]) => { const m = cel({ map: tapeT, w: 1.55 * k * s, h: 0.48 * k * s, order: 16 }); m.position.set(x * S, y * S, 0); m.rotation.z = a; collage.add(m); return m; });
    // Marcador: círculo apurado, rayos, X y flecha, trazados en el orden de la mano
    const MS = 1024, mk = canvas(MS, MS), m = mk.getContext('2d'), sm = new StrokeMap(MS, MS); m.lineCap = m.lineJoin = 'round';
    const draw = (pts, col, w, t0, t1) => { m.strokeStyle = col; for (let q = 0; q < 3; q++) { m.lineWidth = w * (1 - q * 0.22); m.globalAlpha = 0.8; m.beginPath(); pts.forEach((p, i) => { const x = p[0] + (rand(i, q + w) - 0.5) * 5, y = p[1] + (rand(i, q + w + 4) - 0.5) * 5; i ? m.lineTo(x, y) : m.moveTo(x, y); }); m.stroke(); } sm.stroke(pts, { t0, t1, r: w * 1.1, step: 0.4 }); };
    draw(Array.from({ length: 74 }, (_, i) => { const a = -2.2 + (i / 73) * TAU * 2.08, r = 392 + 26 * Math.sin(a * 1.5) + i * 0.35; return [512 + Math.cos(a) * r * 1.04, 520 + Math.sin(a) * r * 0.97]; }), RED, 15, 0, 0.5);
    draw([[70, 70], [170, 172]], INK, 18, 0.5, 0.55); draw([[172, 66], [64, 176]], INK, 18, 0.55, 0.6);
    [[905, 60, 865, 130], [965, 105, 900, 160], [990, 190, 912, 208]].forEach(([a, b, c2, d], i) => draw([[a, b], [c2, d]], INK, 15, 0.6 + i * 0.05, 0.65 + i * 0.05));
    draw([[20, 760], [66, 850], [40, 900], [110, 960]], RED, 16, 0.76, 0.84); draw([[70, 968], [112, 962], [104, 916]], RED, 16, 0.84, 0.92);
    const marker = cel({ map: tex(mk, { mip: true }), reveal: sm.tex(), w: S * 1.42, h: S * 1.42, order: 18, soft: 0.02 }); collage.add(marker);
    // Nombre como nota de rescate: cada letra es un recorte distinto
    const NY = -2.05, name = letters(person.name, { font: fonts.BebasNeue, mix: [fonts.BebasNeue, fonts.Montserrat, fonts.Cinzel, fonts.PlayfairDisplay, fonts.Knewave, fonts.BebasNeue], size: 1.75 * k, maxW: W * 0.88, maxH: 2.35 * k, gap: 1.12, order: 30, pad: 0.34, track: 0.2, px: 160,
      paint: (c, p, o) => { const s = o.size, st = [[INK, PAPER], [PAPER, INK], [RED, '#fff8ee'], ['#d8cfb8', INK], ['#f6f3ea', RED], ['#1d1b1b', '#f1c9a0']][Math.floor(rand(o.i, 12.7) * 6)], x0 = -s * 0.1, x1 = o.w + s * 0.1, y0 = -o.cap - s * 0.14, y1 = s * 0.14, j = (n) => (rand(o.i * 7 + n, 3.3) - 0.5) * s * 0.13;
        const P = [[x0 + j(1), y0 + j(2)], [(x0 + x1) / 2, y0 + j(3) * 0.5], [x1 + j(4), y0 + j(5)], [x1 + j(6) * 0.6, (y0 + y1) / 2], [x1 + j(7), y1 + j(8)], [x0 + j(9), y1 + j(10)]], path = (d) => { c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(q[0] + d, q[1] + d) : c.moveTo(q[0] + d, q[1] + d))); c.closePath(); };
        c.fillStyle = 'rgba(0,0,0,.45)'; path(s * 0.045); c.fill(); c.fillStyle = st[0]; path(0); c.fill(); c.save(); path(0); c.clip(); if (rand(o.i, 8.1) > 0.62) { c.fillStyle = 'rgba(120,110,100,.35)'; for (let a = 0; a < 9; a++) c.fillRect(x0 - s, y0 + a * s * 0.13, s * 4, s * 0.028); } for (let a = 0; a < 26; a++) { c.fillStyle = `rgba(${a % 2 ? '255,255,255' : '0,0,0'},.1)`; c.fillRect(x0 + rand(a, o.i) * (x1 - x0), y0 + rand(a, o.i + 3) * (y1 - y0), s * 0.05 * rand(a, 4), s * 0.012); } c.restore(); p.fill(st[1]); } });
    name.position.set(0, NY, 0.05); root.add(name);
    // Nivel: plantilla de aerosol con chorreo
    const lvl = new THREE.Group(), num = label(person.num, { font: fonts.BebasNeue, size: (top ? 3 : 2.7) * k, maxW: 2.9 * k, track: 0.02, order: 40, paint: (c, p, o) => { p.stroke('#efe9dc', 0.085); p.fill(RED); c.save(); c.globalCompositeOperation = 'destination-out'; if (top) c.fillRect(-o.size, -o.cap * 0.47, o.size * 3, o.size * 0.035); else c.fillRect(o.w * 0.44, -o.cap * 1.1, o.size * 0.045, o.cap * 1.3); c.restore(); } });
    num.material.fragmentShader = num.material.fragmentShader.replace('c.rgb=mix(c.rgb,vec3(dot', 'float sp=h21(floor(vUv*vec2(170.,110.)));c.a*=.82+.18*step(.2,sp);c.rgb*=.86+.22*vn(vUv*40.);c.rgb=mix(c.rgb,vec3(dot');
    const over = cel({ w: 3.5 * k, h: 3 * k, order: 39, frag: 'vec2 q=(uv-.5)*2.;float r=length(q*vec2(.9,1.));float a=smoothstep(1.,.25,r)*step(.5+.45*r,h21(floor(uv*130.)));c=vec4(.74,.05,.09,a*.85);' });
    const chip = new THREE.Group(), chT = label(person.word, { font: fonts.Montserrat, size: 0.42 * k, maxW: 1.7 * k, track: 0.12, order: 42, pad: 0.28, before: (c, w, h) => { c.fillStyle = INK; c.fillRect(0, h * 0.14, w, h * 0.72); }, paint: (c, p) => p.fill('#f6f3ea') }); chip.add(chT); chip.position.set(-0.1 * k, 1.2 * k, 0); chip.rotation.z = 0.06;
    lvl.add(over, num, chip); lvl.position.set(Math.min(W / 2 - 1.15 * k, S * 0.47), PY - S * 0.27, 0.1); lvl.rotation.z = 0.1; root.add(lvl);
    const strip = (txt, x, y, a, size, wide = 0.62) => { const g = label(txt, { font: fonts.Montserrat, size: size * k, maxW: W * wide, track: 0.08, order: 44, pad: 0.4, before: (c, w, h) => { c.fillStyle = INK; c.beginPath(); c.moveTo(0, h * 0.2); c.lineTo(w, h * 0.12); c.lineTo(w * 0.99, h * 0.84); c.lineTo(w * 0.01, h * 0.9); c.fill(); }, paint: (c, p) => p.fill('#f6f3ea'), upper: txt[0] !== '@' }); g.position.set(x, y, 0.1); g.rotation.z = a; root.add(g); return g; };
    const sUp = strip(ctx.club, -W * 0.2, PY + S * 0.6, 0.05, 0.36), sLo = top ? strip(top.points, W * 0.03, NY - name.h / 2 - 0.84 * k, -0.03, 0.68, 0.82) : person.handle ? strip(person.handle, W * 0.1, NY - name.h / 2 - 0.66 * k, -0.03, 0.38) : null;
    // Destellos de portada: imágenes a página completa durante los primeros fotogramas
    const flash = screen(ctx, { map: ctx.photoTex, order: 60, uniforms: { uK: { value: 0 }, uLv: { value: ctx.levels } }, head: shade, frag: `float s=uK;vec2 q=(uv-.5)*vec2(uAsp,1.);float z=s<1.?.3:s<2.?.62:s<3.?.2:.95;vec2 o=s<1.?vec2(.5,.55):s<2.?vec2(.45,.5):s<3.?vec2(.62,.6):vec2(.5);vec3 ph=texture2D(uMap,clamp(q*z+o,0.,1.)).rgb;float l=smoothstep(uLv.x-.05,uLv.y,dot(ph,vec3(.3,.59,.11)));float d=dotp(q*.42*(1.+s*.3),l);vec3 a=s<1.?vec3(.05):s<2.?vec3(.77,.06,.1):s<3.?vec3(.93,.91,.86):vec3(.05),b=s<1.?vec3(.93,.91,.86):s<2.?vec3(.05):s<3.?vec3(.05):vec3(.77,.06,.1);c=vec4(mix(b,a,d),1.);` }); root.add(flash);
    const big = label(person.num, { font: fonts.BebasNeue, size: 9, maxW: view.w * 1.1, order: 61, paint: (c, p) => { p.stroke(INK, 0.08); p.fill('#f3efe5'); } }); root.add(big);

    return {
      update(t, rig, out) {
        const b = Math.floor(t * 8), j = (n, a) => (rand(b, n) - 0.5) * a, fx = ctx.fx, f = Math.floor(t / 0.084);
        flash.visible = t < CUT; flash.u.uK.value = Math.min(3, f % 4); big.visible = t < CUT && f % 2 === 1; big.rotation.z = j(9, 0.3); big.position.set(j(4, 1), j(5, 1), 0.2);
        const steps = [...TEAR, SNAP, LEVEL]; let h = 0; for (const s of steps) h += hit(t, s, 11); rig.shake = h * 0.8; rig.x = j(1, 0.05); rig.y = j(2, 0.05); rig.roll = j(3, 0.008); rig.zoom = 1 + 0.03 * seg(t, NAME, 8.4, E.io);
        fx.uJit.value = (t < CUT ? 0.6 : 0) + hit(t, SNAP, 9) * 0.8 + (t > 5.2 && t < 5.45 ? 0.7 : 0); fx.uInv.value = (t >= SNAP && t < SNAP + 0.07) || (t > 5.2 && t < 5.26) ? 1 : 0; fx.uTear.value = out;
        strips.forEach((s, i) => { const a = TEAR[2 - i], q = seg(on(t, 24), a - 0.1, a, E.in2), sn = seg(on(t, 24), SNAP - 0.06, SNAP, E.in2), dir = i % 2 ? 1 : -1; s.g.visible = t > a - 0.1; s.g.position.set(lerp(dir * 7, lerp(dir * 0.5, (i - 1) * 0.07, sn), q) + j(20 + i, 0.025), s.y + lerp(0.24 * (i - 1), 0, sn) + j(30 + i, 0.025), 0); s.g.rotation.z = lerp(dir * 0.5, lerp(dir * 0.09, (i - 1) * 0.012, sn), q) + j(40 + i, 0.008);
          const u = s.m.u, sc = seg(t, COLOR, COLOR + 0.55, E.io), again = t > 5.2 ? seg(t, 5.35, 5.95, E.io) : sc; u.uMode.value = t > COLOR && !(t > 5.2 && t < 5.35) ? 1 : 0; u.uScan.value = lerp(1.06, -0.06, again); u.uRed.value = t < COLOR || t > 5.2 ? 1 : 0; });
        page.u.uScan.value = t > COLOR && t < COLOR + 0.6 ? lerp(0.9, 0.35, seg(t, COLOR, COLOR + 0.55, E.io)) : -1;
        tapes.forEach((m2, i) => { const a = SNAP + 0.06 + i * 0.09; m2.visible = t > a; m2.scale.setScalar(lerp(1.5, 1, seg(t, a, a + 0.08))); });
        marker.u.uT.value = seg(on(t, 24), SCRIB, SCRIB + 0.95, E.lin) * 1.03; marker.position.set(j(6, 0.03), j(7, 0.03), 0); marker.rotation.z = (b % 3) * 0.006;
        const N = name.letters.length, st = Math.min(0.07, 0.72 / N); for (const l of name.letters) { const a = NAME + l.i * st, q = seg(on(t, 24), a, a + 0.09, E.in2); l.holder.visible = t > a; l.holder.scale.setScalar(lerp(2.2, 1, q)); l.holder.rotation.z = (rand(l.i, 17) - 0.5) * 0.24 + (rand(b + l.i * 3, 5) - 0.5) * 0.035 + (1 - q) * 0.5; l.holder.position.set(l.x + (rand(b, l.i + 50) - 0.5) * 0.02, l.y + (rand(l.i, 23) - 0.5) * 0.16 * k + (rand(b, l.i + 60) - 0.5) * 0.02, 0); }
        const q = seg(t, LEVEL - 0.1, LEVEL, E.in2); lvl.visible = t > LEVEL - 0.1; lvl.scale.setScalar(lerp(2.2, 1, q)); over.u.uAlpha.value = q; chip.visible = t > LEVEL + 0.14; chip.rotation.z = 0.06 + j(12, 0.03);
        sUp.visible = t > SCRIB; sUp.rotation.z = 0.05 + j(14, 0.02); if (sLo) { sLo.visible = t > LEVEL + 0.25; sLo.rotation.z = -0.03 + j(15, 0.02); }
      }
    };
  }
};
