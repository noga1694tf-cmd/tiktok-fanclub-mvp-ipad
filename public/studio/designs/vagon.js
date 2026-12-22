// 2 · ÚLTIMO VAGÓN — estación abandonada, de madrugada. Entra el metro a toda velocidad, frena, y una mano deja tu pieza pintada en el acero.
import { THREE, E, seg, hit, lerp, clamp01, on, rand, canvas, tex, cel, backdrop, screen, letters, label, bits } from '../kit2d.js';

const IN = 0.12, STOP = 1.26, FACE = 1.34, NAME = 1.52, FILL = 1.86, TAG = 2.62, LW = 15.84, LH = 6.6, LY0 = 0.42;
const RED = '#c4101c', INK = '#07070a';

export default {
  id: 'vagon', name: 'Último Vagón', len: 8.6, out: 0.95, fonts: ['Knewave', 'Montserrat', 'BebasNeue'],
  assets: { station: 'metro_bg.webp', car: ['vagon.webp', { repeat: true }], hand: 'mano_spray.webp' }, background: [0.01, 0.015, 0.02],
  post: { vig: 0.55, grain: 0.075, uniforms: () => ({ uDim: { value: 1 }, uCA: { value: 0 } }), frag: 'uniform float uDim,uCA;vec4 post(vec2 uv){vec2 d=(uv-.5)*uCA;vec4 c=vec4(texture2D(tMap,uv+d).r,texture2D(tMap,uv).g,texture2D(tMap,uv-d).b,1.);c.rgb*=uDim;c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.-2.*c.rgb),.35);return c;}' },
  build(ctx) {
    const { root, view, assets: A, fonts, person } = ctx, top = person.top, W = view.safeW, k = Math.min(1.1, W / 7.2);
    const bg = backdrop(ctx, A.station, { z: -5, order: -50, mirror: true, margin: 1.14, frag: 'c.rgb*=1.15;' }); root.add(bg);
    const head = screen(ctx, { order: -40, blend: 'add', uniforms: { uL: { value: 0 } }, frag: 'vec2 q=(uv-vec2(1.02,.55))*vec2(uAsp,1.);float r=length(q);float ray=pow(max(0.,1.-r*.7),2.)*(.65+.35*vn(vec2(atan(q.y,q.x)*14.,uTime*2.)));c=vec4(vec3(1.,.93,.74)*ray*uL,1.);' }); root.add(head);
    // El tren: una sola textura que corre con desenfoque de movimiento real
    const tr = { uX: { value: 60 }, uB: { value: 0 }, uLight: { value: 1 } }, CAR = `vec3 car(float x,float v){vec3 s=vec3(0.);for(int i=0;i<9;i++){float u=(x+(float(i)/8.-.5)*uB)/${LW}+.5;float f=fract(u);vec3 q=texture2D(uMap,vec2(u,v)).rgb;float win=step(abs(v-.68),.17)*smoothstep(.2,.08,max(q.r,max(q.g,q.b)))*step(.5,abs(floor(u)));q+=vec3(1.,.72,.36)*win*.75;q*=smoothstep(0.,.008,f)*smoothstep(1.,.992,f);s+=q;}return s/9.;}`;
    const TW = view.w * 1.35, train = cel({ map: A.car, w: TW, h: LH, y: LY0, order: 0, uniforms: tr, head: CAR,
      frag: 'c.rgb=car(vP.x-uX,uv.y);float d=length(vP*vec2(.17,.24));c.rgb*=vec3(.74,.86,1.)*(.5+.95*exp(-d*d*1.4))*(uLight+min(1.,uB*.22));c.rgb+=vec3(.5,.04,.03)*smoothstep(.0,1.,uv.x)*.12;c.a=smoothstep(1.,.985,uv.y);' }); root.add(train);
    const floor = cel({ map: A.car, w: TW, h: 4.6, y: LY0 - LH / 2 - 2.3 + 0.12, order: 1, uniforms: { ...tr, uSt: { value: A.station } }, head: CAR,
      frag: 'float dp=1.-uv.y;vec2 rip=vec2(fbm(vec2(vP.x*2.,uv.y*18.))-.5,0.);vec3 g=texture2D(uSt,vec2(.1+uv.x*.8,.01+uv.y*.25)).rgb;vec3 rf=car(vP.x-uX+rip.x*1.2,clamp(dp*.95+rip.x*.05,0.,.98));float wet=smoothstep(.35,.7,fbm(vec2(vP.x*.9,uv.y*4.)));c.rgb=g*1.05+rf*(.12+.5*wet)*uLight*(1.-dp*.55);c.rgb*=smoothstep(0.,.05,dp)*.95+.05;c.rgb+=vec3(.95,.75,.2)*smoothstep(.012,.006,abs(dp-.075))*.32*step(.3,vn(vP.xx*3.));' }); root.add(floor);

    const piece = new THREE.Group(); root.add(piece);
    // Retrato: primero plantilla de dos tintas, luego color
    const R = 1.66 * k, PY = 1.62, photo = cel({ map: ctx.photoTex, w: R * 2.9, h: R * 2.9, x: 0, y: PY, order: 10, uniforms: { uA: { value: 0 }, uB2: { value: 0 }, uLv: { value: ctx.levels } },
      frag: `vec2 q=(uv*2.-1.)*1.45;float r=length(q),an=atan(q.y,q.x);vec2 pu=q*.5+.5;c=texture2D(uMap,clamp(pu,0.,1.));float l=smoothstep(uLv.x,uLv.y,dot(c.rgb,vec3(.3,.59,.11)));vec3 st=mix(vec3(.03,.03,.04),vec3(.77,.06,.1),step(.3,l+.05*vn(q*40.)));st=mix(st,vec3(.93,.92,.88),step(.62,l+.05*vn(q*36.+9.)));
        float n=fbm(q*4.5),w=uB2*2.6-1.3-q.y*.55-n*.7;c.rgb=mix(st,c.rgb*1.05,smoothstep(0.,.16,w));float rag=.012*vn(vec2(an*22.,1.))+.02*vn(vec2(an*7.,4.));float inn=smoothstep(1.,.985,r+rag);
        float ring=smoothstep(.0,.02,r+rag-.985)*smoothstep(1.165,1.14,r+rag*1.6);vec3 rc=mix(vec3(.94,.94,.92),vec3(.77,.06,.1),smoothstep(1.06,1.075,r+rag));float edge=smoothstep(.03,.0,abs(r+rag-.995))+smoothstep(.022,.0,abs(r+rag-1.07));
        float mist=exp(-pow(max(0.,r-1.12)*6.5,2.))*.45*step(.45,h21(floor(q*170.)))+exp(-pow(max(0.,r-1.1)*10.,2.))*.25;vec3 col=mix(c.rgb,rc,ring);col=mix(col,vec3(.03),clamp(edge,0.,1.)*.95);col=mix(vec3(.5,.03,.06),col,step(r,1.165));
        float a=max(max(inn,ring),mist*step(1.1,r));float sp=uA*1.5-.12-fbm(q*3.+4.)*.75-r*.25;a*=smoothstep(0.,.14,sp+(h21(floor(uv*230.))-.5)*.16);c=vec4(col*(.93+.12*vn(uv*160.)),a);` }); piece.add(photo);
    // Pieza "chrome": acero cromado, bloque rojo sangre y contorno negro
    const NY = -1.42, name = letters(person.name, { font: fonts.Knewave, size: 2.05 * k, maxW: W * 0.9, maxH: 2.25 * k, gap: 0.98, order: 20, pad: 0.45, track: 0.035, px: 170,
      uniforms: (i, w) => ({ uP: { value: 0 }, uQ: { value: 0 }, uW: { value: Math.max(0.2, w) }, uI: { value: i * 3.1 } }),
      frag: 'float n=fbm(vP*4.+uI),x=vP.x/uW+.5;float d=uP*1.9-.25-x*.55-n*.75;float gr=(h21(floor(vP*85.))-.5);vec3 flat_=mix(vec3(.03,.03,.04),vec3(.62,.05,.08),smoothstep(.2,.35,n));float q=uQ*1.9-.25-(1.-x)*.5-fbm(vP*3.+uI+7.)*.8;c.rgb=mix(flat_,c.rgb,smoothstep(0.,.1,q+gr*.12));c.a*=smoothstep(0.,.13,d+gr*.2);',
      paint: (c, p, o) => {
        const s = o.size; c.translate(o.w / 2, -o.cap / 2); c.rotate((rand(o.i, 3) - 0.5) * 0.16); c.scale(1, 1 + (rand(o.i, 5) - 0.3) * 0.16); c.translate(-o.w / 2, o.cap / 2);
        c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = s * 0.12; p.stroke(INK, 0.3); c.shadowBlur = 0;
        for (let d = 13; d >= 0; d--) { c.save(); c.translate(d * s * 0.0125, d * s * 0.016); p.stroke(d > 10 ? '#3c0509' : d % 3 ? '#a30d17' : '#d6202c', 0.17); c.restore(); }
        p.stroke('#f3f3f0', 0.17); p.stroke(INK, 0.105);
        const g = c.createLinearGradient(0, -o.cap * 1.05, 0, s * 0.08); [[0, '#ffffff'], [0.2, '#c9d2da'], [0.44, '#5b6670'], [0.5, '#15181d'], [0.54, '#8d979f'], [0.74, '#f4f7f9'], [0.9, '#9aa3ab'], [1, '#ffffff']].forEach(([a, b]) => g.addColorStop(a, b)); p.fill(g);
        p.clip(() => { c.lineCap = 'round'; c.strokeStyle = 'rgba(8,8,12,.75)'; c.lineWidth = s * 0.012; for (let i = 0; i < 4; i++) { let x = rand(i, o.i + 2) * o.w, y = -rand(i, o.i + 5) * o.cap; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (rand(j + i * 9, o.i) - 0.5) * s * 0.17; y += rand(j + i * 5, o.i + 1) * s * 0.08; c.lineTo(x, y); } c.stroke(); } const m = c.createLinearGradient(0, -o.cap * 0.3, 0, 0); m.addColorStop(0, 'rgba(196,16,28,0)'); m.addColorStop(1, 'rgba(196,16,28,.75)'); c.fillStyle = m; c.fillRect(-s, -o.cap * 0.3, s * 4, s); });
        c.save(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = s * 0.028; c.beginPath(); c.arc(o.w * 0.3, -o.cap * 0.76, s * 0.09, 2.8, 4.5); c.stroke(); c.restore();
      } });
    name.position.set(0, NY, 0.02); piece.add(name);
    const cloud = cel({ w: name.w + 2.2 * k, h: name.h + 1.5 * k, y: NY, order: 18, uniforms: { uP: { value: 0 }, uS: { value: new THREE.Vector2(name.w + 2.2 * k, name.h + 1.5 * k) } }, frag: 'vec2 q=(uv-.5)*uS;vec2 e=abs(q)-uS*.5+.62;float d=length(max(e,0.))+min(max(e.x,e.y),0.);d+=(.5-abs(sin(q.x*2.1+1.)*cos(q.y*1.7)))*.24;float a=smoothstep(.34,-.05,d+(h21(floor(vP*60.))-.5)*.5);float g=uP*1.6-.2-uv.x*.7-fbm(q*2.)*.6;c=vec4(vec3(.035,.035,.05),a*.86*smoothstep(0.,.25,g));' }); piece.add(cloud);
    // Chorreos que siguen bajando mientras la placa está en pantalla
    const drips = cel({ w: name.w + 0.4, h: 3.4, y: NY - name.h * 0.42 - 1.7, order: 19, uniforms: { uG: { value: 0 }, uW: { value: name.w + 0.4 } }, frag: 'float n=uW*5.5,id=floor(uv.x*n),f=fract(uv.x*n)-.5,h=h11(id+3.),g=uG*(.2+.8*h)*step(.55,h11(id*2.7+1.));float y=1.-uv.y,w=.07+.13*h11(id+9.);float px=n/uW;float tip=length(vec2(f/px,(y-g)*3.))-w*.24;float a=max(step(abs(f),w)*step(y,g),step(tip,0.));c=vec4(mix(vec3(.66,.05,.09),vec3(.04),step(.62,h11(id+5.))),a*step(.001,g));' }); piece.add(drips);
    // Marcador: corona, flecha y nivel
    const tagC = canvas(900, 520), t = tagC.getContext('2d'); t.lineCap = t.lineJoin = 'round'; t.strokeStyle = '#f4f4ee'; t.lineWidth = 20;
    [[[90, 330], [60, 130], [190, 240], [280, 70], [370, 235], [510, 110], [470, 325]], [[80, 372], [290, 352], [490, 366]]].forEach((l) => { t.beginPath(); l.forEach((p, i) => (i ? t.lineTo(...p) : t.moveTo(...p))); t.stroke(); });
    const crown = cel({ map: tex(tagC, { mip: true }), w: 2.0 * k, h: 2.0 * k * (520 / 900), order: 24, uniforms: { uP: { value: 0 } }, frag: 'c.a*=step(uv.x+.06*vn(uv*30.),uP);' }); crown.position.set(0.42 * k, PY + R * 1.32, 0.05); crown.rotation.z = 0.06; piece.add(crown);
    const lvl = new THREE.Group(), ln = label(person.num, { font: fonts.Knewave, size: (top ? 1.8 : 1.5) * k, maxW: 1.9 * k, track: -0.02, order: 26, paint: (c, p) => { p.stroke(INK, 0.34); p.stroke('#f3f3f0', 0.18); p.fill(RED); } }), lt = label(person.word, { font: fonts.Knewave, size: 0.52 * k, maxW: 1.5 * k, order: 26, paint: (c, p) => { p.stroke(INK, 0.36); p.fill('#f3f3f0'); } });
    lt.position.y = (top ? 0.86 : 0.72) * k; lvl.add(ln, lt); lvl.position.set(Math.min(W / 2 - 1.2 * k, R * 1.36), PY - R * 0.4, 0.1); lvl.rotation.z = 0.12; piece.add(lvl);
    const hdl = top ? label(top.points, { font: fonts.Knewave, size: 0.92 * k, maxW: W * 0.86, order: 24, paint: (c, p) => { p.stroke(INK, 0.36); p.stroke('#f3f3f0', 0.17); p.fill(RED); } }) : person.handle ? label(person.handle, { font: fonts.Knewave, upper: false, size: 0.46 * k, maxW: W * 0.62, order: 24, paint: (c, p) => { p.stroke('rgba(5,5,8,.85)', 0.22); p.fill('#f4f4ee'); } }) : null; if (hdl) { hdl.position.set(-0.1, NY - name.h / 2 - (top ? 0.88 : 0.62) * k, 0.05); hdl.rotation.z = 0.035; piece.add(hdl); }
    // Mano y nube de spray
    const hs = 4.1 * k, hg = new THREE.PlaneGeometry(hs * 2.6, hs * 2.4), hu = hg.attributes.uv; for (let i = 0; i < 4; i++) hu.setXY(i, hu.getX(i) * 2.6, hu.getY(i) * 2.4 - 1.4);
    hg.translate(hs * (1.3 - 0.3), -hs * (0.2 - 0.2 + 1.0), 0);
    // La manga continúa fuera del dibujo y se vuelve negra: nadie ve quién pinta
    const hand = cel({ map: A.hand, geo: hg, order: 60, tint: [0.66, 0.72, 0.84], frag: 'vec2 h=uv;if(h.x>.985){h.y+=(h.x-.985)*.8;h.x=.985;}c=texture2D(uMap,h);if(h.y<.006||h.y>1.||uv.x<0.)c.a=0.;float ye=smoothstep(.22,.42,min(c.r,c.g)-c.b);c.rgb=mix(c.rgb,vec3(.15,.155,.18)*(.25+c.r*1.1),ye);' }); root.add(hand);
    const puff = cel({ w: 1.7 * k, h: 1.7 * k, order: 59, uniforms: { uC: { value: new THREE.Vector3(0.75, 0.06, 0.1) } }, frag: 'vec2 q=uv*2.-1.;float r=length(q);float k=floor(uTime*24.);float a=pow(max(0.,1.-r),1.6)*(.35+.65*step(.5,h21(floor(uv*60.)+k)))*.75;c=vec4(uC,a);' }); root.add(puff);
    const sparks = [IN + 0.5, STOP - 0.26, 5.3].map((t0, i) => { const b = bits({ n: 34, color: [0xfff2c9, 0xffb347, 0xff6a1f], shape: 3, size: [0.03, 0.12], speed: [3, 12], grav: -15, drag: 0.5, life: 0.9, dir: 2.4 - i * 0.7, spread: 1.5, spin: 1, order: 40, seed: 70 + i }); b.position.set((i - 1) * W * 0.3, LY0 - LH / 2 + 0.35, 0.3); root.add(b); return { b, t0 }; });
    const steam = screen(ctx, { order: 50, z: 0.8, uniforms: { uS: { value: 0 } }, frag: 'vec2 q=vec2(uv.x*uAsp,uv.y);float n=fbm(q*2.4+vec2(uTime*.12,-uTime*.22))*fbm(q*5.+vec2(-uTime*.1,-uTime*.4));float a=smoothstep(.12,.55,n)*smoothstep(.62,.05,uv.y)*uS;c=vec4(vec3(.55,.62,.7)+vec3(.35,-.1,-.15)*smoothstep(.4,1.,uv.x),a*.62);' }); root.add(steam);

    const flick = (t) => { const f = Math.floor(t * 14), r = rand(f, 11), slow = Math.sin(t * 0.9 + 1) > 0.86; return r > 0.94 || (slow && r > 0.45) ? 0.55 : 1; };
    return {
      update(t, rig, out) {
        const u = clamp01((t - IN) / (STOP - IN)), go = E.in3(out), X = t < STOP ? 62 * Math.pow(1 - u, 2.1) : -go * 34 + 0.16 * Math.exp(-(t - STOP) * 5) * Math.sin((t - STOP) * 26), v = t < STOP ? 62 * 2.1 * Math.pow(1 - u, 1.1) / (STOP - IN) : out > 0 ? 102 * out * out / 0.95 : 0;
        tr.uX.value = X; tr.uB.value = Math.min(9, v * 0.034); train.visible = t > IN; piece.position.x = X; piece.visible = t > STOP - 0.05;
        const L = flick(t); tr.uLight.value = lerp(0.55, 1, seg(t, STOP - 0.3, STOP + 0.1)) * lerp(0.55, 1, L); ctx.fx.uDim.value = lerp(0.72, 1, L); ctx.fx.uCA.value = Math.min(0.012, v * 0.00016) + hit(t, STOP, 7) * 0.012 + hit(t, TAG, 12) * 0.008;
        head.u.uL.value = seg(t, 0, IN + 0.05, E.in2) * (1 - seg(t, IN + 0.1, IN + 0.45)) * 1.5; bg.position.x = -0.1 * Math.sin(t * 0.3);
        rig.shake = (t < STOP && t > 0.02 ? 0.32 + 0.4 * u : 0) + hit(t, STOP, 5) * 1.3 + hit(t, TAG, 10) * 0.6 + out * 0.6; rig.zoom = lerp(0.95, 1, seg(t, STOP, STOP + 0.7, E.out3)) + 0.035 * seg(t, FILL, 8.6, E.io); rig.roll = 0.012 * Math.sin(t * 0.4); rig.y = lerp(-0.5, 0, seg(t, STOP - 0.2, FACE + 0.4, E.io));
        photo.u.uA.value = seg(on(t, 24), FACE, FACE + 0.5, E.out2); photo.u.uB2.value = seg(t, FACE + 0.5, FACE + 1.05, E.io);
        const N = name.letters.length, step = Math.min(0.075, 0.5 / N); cloud.u.uP.value = seg(t, NAME - 0.05, NAME + 0.4);
        for (const l of name.letters) { l.u.uP.value = seg(on(t, 24), NAME + l.i * step, NAME + l.i * step + 0.26, E.lin); l.u.uQ.value = seg(on(t, 24), FILL + 0.1 + l.i * step, FILL + l.i * step + 0.42, E.lin); }
        drips.u.uG.value = seg(t, FILL + 0.3, 8.2, E.out2) * 0.72;
        // La mano pinta: primero el retrato en zigzag, luego recorre el nombre
        const p1 = clamp01((t - FACE + 0.08) / 0.5), p2 = clamp01((t - NAME - 0.18) / (0.5 + N * step + 0.1)), t2 = on(t, 24), off = seg(t, NAME + 0.95, NAME + 1.25, E.in2);
        let hx = Math.sin(p1 * 9) * R * 0.75, hy = PY + R * (0.8 - 1.7 * p1); const mv = E.io(clamp01((t - NAME - 0.05) / 0.2)); hx = lerp(hx, lerp(-name.w * 0.48, name.w * 0.5, p2), mv); hy = lerp(hy, NY + Math.sin(t2 * 34) * name.h * 0.34, mv);
        const enter = seg(t, FACE - 0.22, FACE, E.out3); hand.visible = puff.visible = t > FACE - 0.22 && off < 1; hand.position.set(hx + (1 - enter) * 6 + off * 7, hy - (1 - enter) * 4 - off * 5, 0.5); hand.rotation.z = 0.12 * Math.sin(t2 * 21) - off * 0.5; puff.position.set(hx, hy, 0.4); puff.u.uAlpha.value = enter * (1 - off); puff.scale.setScalar(1 + 0.3 * rand(Math.floor(t * 24), 4));
        crown.u.uP.value = seg(on(t, 24), TAG - 0.12, TAG + 0.2, E.lin) * 1.1; const q = seg(t, TAG, TAG + 0.14, E.in2); lvl.visible = t > TAG; lvl.scale.setScalar(lerp(2.4, 1, q) * (1 - 0.1 * hit(t, TAG + 0.14, 13)));
        if (hdl) hdl.u.uAlpha.value = seg(t, TAG + 0.25, TAG + 0.5); if (top) hdl.scale.setScalar(lerp(1.5, 1, seg(t, TAG + 0.25, TAG + 0.43, E.in2)));
        for (const s of sparks) s.b.u.uT.value = t - s.t0; steam.u.uS.value = 0.55 + 0.7 * hit(t, STOP, 0.9) + 0.5 * out;
        if (out > 0.86) ctx.fx.uCover.value.set(0.01, 0.01, 0.015, seg(out, 0.86, 1, E.lin));
      }
    };
  }
};
