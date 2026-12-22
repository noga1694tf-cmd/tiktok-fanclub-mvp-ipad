// 6 · RONIN — tinta sobre papel: una máscara samurái aparece, un corte de katana la parte en dos y detrás está la foto. El nivel es un sello rojo.
import { THREE, E, seg, hit, lerp, clamp01, burst, flakes, photoMesh, splitName, canvasTexture, addMagic, GLSL_NOISE, reliefCutout, graphemes, addPose, springy, drift } from '../kit.js';
import { worldPlate } from '../stage.js';

const MASK = 0.9, CUT = 3.0, NAME = 4.9, SEAL = 6.7, CY = 0.95, ANG = 0.62;

// La máscara vive: frunce el ceño, enciende los ojos y grita justo antes del corte
const KABUTO = { uniforms: { uJaw: 0, uFrown: 0, uEye: 0 },
  vertex: `float ax=abs(P.x-.505),jw=smoothstep(.243,.23,P.y)*smoothstep(.16,.1,ax);transformed.y-=jw*uJaw*.07;transformed.z+=jw*uJaw*.02;
    float ms=smoothstep(.245,.262,P.y)*smoothstep(.36,.33,P.y)*smoothstep(.17,.14,ax);transformed.y+=ms*(ax*uJaw*.26+sin(uPoseT*5.+P.x*20.)*.003);
    float br=smoothstep(.445,.462,P.y)*smoothstep(.53,.5,P.y)*smoothstep(.17,.14,ax);transformed.y-=br*uFrown*(.022-.06*ax);
    float cd=smoothstep(.4,.1,P.y)*smoothstep(.14,.22,ax);transformed.z+=cd*sin(uPoseT*3.6+P.x*14.+P.y*8.)*.035;transformed.x+=cd*sin(uPoseT*2.7+P.y*9.)*.012;`,
  glow: 'float e=smoothstep(.034,.018,min(length(P-vec2(.425,.427)),length(P-vec2(.582,.427))))*smoothstep(1.3,2.4,C.r/max(.004,C.g));totalEmissiveRadiance+=vec3(1.,.07,.03)*e*uEye;float mo=smoothstep(.0095,.0055,abs(P.y-.2365))*smoothstep(.082,.066,abs(P.x-.505))*uJaw,mg=smoothstep(.243,.23,P.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.002,.002),mo);totalEmissiveRadiance+=mix(vec3(.02,.0,.0),vec3(.75,.05,.015),mg*mg)*mo*smoothstep(.08,.01,abs(P.x-.505));' };

export default {
  id: 'ronin', name: 'Corte de Katana', tag: 'Tinta japonesa: el corte revela tu foto', emoji: '⚔️', colors: ['#c8102e', '#111111', '#f3e7cf'],
  fonts: ['Knewave', 'BebasNeue'],
  assets: { bg: 'ronin_bg.webp', branch: 'ronin_branch.webp', mask: 'ronin_kabuto.webp', maskD: ['ronin_kabuto_d.webp', { data: true }] },
  background: 0xe9dcc2, bloom: { strength: 0.12, radius: 0.4, threshold: 1.2 }, look: { vig: 0.3, grain: 0.055, ca: 0.0006, sat: 1.05, con: 1.06 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person, renderer } = ctx, W = view.safeW, k = Math.min(1.1, W / 7);
    const plate = worldPlate(ctx, A.bg, null, {
      z: -13, margin: 1.16, uniforms: { uInk: { value: 0 } },
      fx: `SAMPLE vec3 paper=vec3(.80,.70,.53)*(.94+.1*fbm(uv*vec2(60.,60.)));float n=fbm(uv*5.)*.55+.45*distance(uv,vec2(.5,.62));float m=smoothstep(uInk*1.15-.02,uInk*1.15-.16,n);c=mix(paper,c,m);float ed=smoothstep(.05,0.,abs(n-uInk*1.15+.07))*step(uInk,.99);c=mix(c,vec3(.03),ed*.55);`
    });
    ctx.env({ base: 0x9a9088, lights: [{ p: [0, 11, 6], w: 10, h: 5, color: 0xffffff, gain: 7 }, { p: [-11, 1, 6], w: 3, h: 10, color: 0xffffff, gain: 6 }, { p: [11, 1, 5], w: 3, h: 10, color: 0xff5050, gain: 5 }] });
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 6, 7); const red = new THREE.DirectionalLight(0xff3040, 2.2); red.position.set(6, 1, -1); root.add(key, red);

    // Trazos de tinta: enso (círculo de un solo trazo), salpicaduras y pincelada bajo el nombre
    const inkM = (body, extra = {}) => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uP: { value: 0 }, uC: { value: new THREE.Color(0x0b0a0c) }, uAlpha: { value: 1 }, ...extra }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_NOISE} uniform float uTime,uP,uAlpha;uniform vec3 uC;varying vec2 vUv;void main(){vec2 p=vUv;float a=0.;${body} a*=uAlpha;if(a<.01)discard;gl_FragColor=vec4(uC,a);}` });
    const enso = new THREE.Mesh(new THREE.PlaneGeometry(6.4 * k, 6.4 * k), inkM(`float r=length(p);float an=atan(p.x,-p.y)/6.2832+.5;float t=an;float wob=.018*sin(an*17.)+.02*(vn(vec2(an*9.,1.))-.5);float w=mix(.115,.045,t)*(.85+.3*vn(vec2(an*14.,4.)));float d=abs(r-.735-wob);
        float br=vn(vec2(r*95.,an*5.+3.))*.6+vn(vec2(r*190.,an*11.))*.4;float dry=smoothstep(.15,1.,t)*.85;a=smoothstep(w,w-.022,d+(br-.5)*.03);a*=smoothstep(dry-.15,dry+.18,br+.34*(1.-d/w));a*=step(t,uP)*smoothstep(0.,.012,t);`));
    enso.position.set(0, CY, -0.6); enso.renderOrder = 2; root.add(enso);
    const splat = new THREE.Mesh(new THREE.PlaneGeometry(9 * k, 9 * k), inkM(`float r=length(p);float an=atan(p.y,p.x);float sp=.26+.16*vn(vec2(an*3.,2.))+.34*pow(vn(vec2(an*9.,8.)),5.);a=smoothstep(sp*uP,sp*uP-.03,r);for(int i=0;i<26;i++){vec2 h=h22(vec2(float(i),3.));float A=h.x*6.283,R=.34+h.y*.62;vec2 q=p-vec2(cos(A),sin(A))*R*uP;a=max(a,smoothstep(.034*h.y*h.y+.006,.0,length(q)-.012*h.x));}`));
    splat.position.set(0, CY, -1.1); splat.renderOrder = 1; root.add(splat);

    // Máscara partida en dos por el plano del corte
    renderer.localClippingEnabled = true;
    const kabuto = reliefCutout(A.mask, A.maskD, { size: 1, relief: 0.34, metalness: 0.45, roughness: 0.34, normal: 1.2 });
    const nx = -Math.sin(ANG), ny = Math.cos(ANG), halves = [];
    for (const s of [1, -1]) {
      const g = new THREE.Group(), m = kabuto.clone(true), clip = new THREE.Plane(new THREE.Vector3(), 0), mats = [];
      m.traverse((o) => { if (o.isMesh) { const c = o.material.clone(); c.side = THREE.DoubleSide; c.envMapIntensity = 1.15; c.clippingPlanes = [clip]; const mg = addMagic(c, { axis: [0, 1, 0], edge: 0x0a0a0c, edgeGain: 0.02, heat: 0xff2030 }); mats.push(mg); mg.pose = addPose(c, KABUTO, 'kabuto'); o.material = c; } });
      m.scale.setScalar(5.3 * k); g.add(m); root.add(g); halves.push({ g, clip, s, mats });
    }

    // Foto dentro del trazo
    const pr = 2.02 * k, ph = photoMesh(photo, { w: pr * 2, reveal: 'diag', edge: 0x050505, edgeGain: 1 }); ph.position.set(0, CY, -0.3); ph.userData.u.uRim.value = 0.15; root.add(ph);
    const back = new THREE.Mesh(new THREE.CircleGeometry(pr * 1.02, 64), new THREE.MeshBasicMaterial({ color: 0x0c0a0d })); back.position.set(0, CY, -0.35); root.add(back);

    // Ramas de cerezo
    const bt = A.branch, bm = () => new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, alphaTest: 0.02 });
    const b1 = new THREE.Mesh(new THREE.PlaneGeometry(5.6 * k, 3.14 * k), bm()); b1.renderOrder = 14; root.add(b1);

    const petals = flakes({ count: 110, box: [13, 14, 8], center: [0, 0, 1.6], vel: [1.1, -0.8, 0], size: [0.12, 0.3], colors: [0xffc2d6, 0xff9dbd, 0xffe6ee], shape: 'petal', sway: 0.6 });
    const ink = burst({ emitters: [{ t: CUT + 0.03, p: [0, CY, 1.4], n: 190, w: 4, h: 3, st: 0.06 }, { t: 0.45, p: [0, CY, 0.6], n: 50 }], speed: [3, 13], gravity: -9, drag: 1, life: [0.5, 1.3], size: [0.06, 0.34], colors: [0x0b0a0c, 0x0b0a0c, 0xa00c22], shape: 'ink', additive: false });
    const sparks = burst({ emitters: Array.from({ length: 9 }, (_, i) => ({ t: CUT + i * 0.012, p: [(i - 4) * 0.8 * Math.cos(ANG), CY + (i - 4) * 0.8 * Math.sin(ANG), 2], n: 14 })), speed: [2, 9], gravity: -6, life: [0.25, 0.8], size: [0.06, 0.2], colors: [0xffffff, 0xffd27a], gain: 2, shape: 'streak' });
    root.add(petals, ink, sparks);

    // Nombre pintado a pincel
    const lines = splitName(person.name, Math.round(12 * Math.min(1, W / 7.2))), CW = 2048, CH = lines.length > 1 ? 900 : 560;
    const nameT = canvasTexture(CW, CH, (x, w, h) => {
      const glyphs = fonts.Knewave.data, res = glyphs.resolution; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff';
      lines.forEach((raw, li) => {
        const line = graphemes(raw.toLocaleUpperCase('es')), has = (c) => c === ' ' || glyphs.glyphs[c], ok = line.filter(has).length >= line.length / 2, tall = line.some((c) => /[ÁÉÍÓÚÑÜ]/.test(c)), wide = (c) => (c === ' ' ? 260 : glyphs.glyphs[c]?.ha ?? 780) + 14, y = (h / lines.length) * (li + 0.5);
        if (ok) {
          const adv = line.reduce((s, c) => s + wide(c), 0), sc = Math.min((w * 0.95) / adv, (h / lines.length) * 0.94 / (tall ? 1080 : 780)); let px = (w - adv * sc) / 2;
          for (const c of line) {
            if (!has(c)) { x.font = `900 ${620 * sc}px "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(c, px + 390 * sc, y + (tall ? 160 : 0) * sc); }
            else if (c !== ' ') { const a = glyphs.glyphs[c].o.split(' '); x.beginPath(); for (let i = 0; i < a.length;) { const op = a[i++], X = () => px + Number(a[i++]) * sc, Y = () => y + (tall ? 525 : 365) * sc - Number(a[i++]) * sc; if (op === 'm') { const u = X(), v = Y(); x.moveTo(u, v); } else if (op === 'l') { const u = X(), v = Y(); x.lineTo(u, v); } else if (op === 'q') { const u = X(), v = Y(), u1 = X(), v1 = Y(); x.quadraticCurveTo(u1, v1, u, v); } else if (op === 'b') { const u = X(), v = Y(), u1 = X(), v1 = Y(), u2 = X(), v2 = Y(); x.bezierCurveTo(u1, v1, u2, v2, u, v); } } x.fill(); }
            px += wide(c) * sc;
          }
        } else { let fs = (h / lines.length) * 0.78; const f = (s) => `900 ${s}px Montserrat, "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`; x.font = f(fs); const mw = x.measureText(raw).width; if (mw > w * 0.95) { fs *= (w * 0.95) / mw; x.font = f(fs); } x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(raw, w / 2, y); }
      });
    }, { data: true });
    const nw = W * 0.88, nh = (nw * CH) / CW, nameM = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: nameT }, uP: { value: 0 }, uTime: { value: 0 }, uAsp: { value: CW / CH } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uP,uAsp;varying vec2 vUv;void main(){vec2 q=vUv*vec2(uAsp,1.);vec2 j=(vec2(vn(q*22.),vn(q*22.+7.))-.5)*.012;float s=texture2D(uMap,vUv+j/vec2(uAsp,1.)).r;
        float br=vn(vec2(q.x*3.+q.y*1.5,q.y*64.-q.x*9.))*.6+vn(vec2(q.x*7.,q.y*130.-q.x*18.))*.4;float dry=smoothstep(.62,.86,br)*smoothstep(.25,.75,vn(q*2.3+4.));float x=vUv.x+vUv.y*.10+(br-.5)*.07;float w=smoothstep(uP*1.25,uP*1.25-.05,x);
        float halo=texture2D(uMap,vUv+vec2(.004,-.008)).r;float a=smoothstep(.35,.62,s)*w*(1.-dry*.78);float sh=smoothstep(.3,.7,halo)*w*(1.-dry*.6);vec3 c=mix(vec3(.62,.02,.07),vec3(.018,.015,.02),a);gl_FragColor=vec4(c,max(a,sh*.95));if(gl_FragColor.a<.01)discard;}`
    }), name = new THREE.Mesh(new THREE.PlaneGeometry(nw, nh), nameM); name.position.set(0, -2.55, 1.2); name.renderOrder = 15; root.add(name);

    // Sello rojo con el nivel (en un top: el puesto, más grande, y el tipo de top)
    const top = person.top;
    const sealT = canvasTexture(512, 512, (x, w, h) => {
      x.fillStyle = '#c3122b'; x.beginPath(); const r = 60, a = 18, b = w - 18; x.moveTo(a + r, a); x.arcTo(b, a, b, b, r); x.arcTo(b, b, a, b, r); x.arcTo(a, b, a, a, r); x.arcTo(a, a, b, a, r); x.fill();
      x.strokeStyle = '#f7ecd6'; x.lineWidth = 11; x.strokeRect(50, 50, w - 100, h - 100); x.fillStyle = '#f7ecd6'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 82px "Bebas Neue", Montserrat, sans-serif'; x.fillText(top ? 'T O P' : 'N I V E L', w / 2, 122); x.font = `900 ${!top && person.level > 99 ? 210 : 280}px "Bebas Neue", Montserrat, sans-serif`; x.fillText(String(top ? top.rank : person.level), w / 2, top ? 284 : 318);
      if (top) { x.font = '900 60px "Bebas Neue", Montserrat, sans-serif'; x.fillText(top.short, w / 2, 418, w - 130); }
      x.globalCompositeOperation = 'destination-out'; const q = ctx.rnd; for (let i = 0; i < 900; i++) { x.globalAlpha = 0.25 + q() * 0.6; x.beginPath(); x.arc(q() * w, q() * h, q() * q() * 5, 0, 7); x.fill(); }
    });
    const SZ = top ? 1.7 : 1.5, seal = new THREE.Mesh(new THREE.PlaneGeometry(SZ * k, SZ * k), new THREE.MeshBasicMaterial({ map: sealT, transparent: true, depthWrite: false })); seal.renderOrder = 17; root.add(seal);
    const SX = W * 0.5 - 1.1 * k, SY = top ? -3.62 : -3.72;
    const stroke = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, 0.62), inkM('float x=p.x*.5+.5;float br=vn(vec2(x*7.,p.y*22.))*.6+vn(vec2(x*15.,p.y*46.))*.4;float e=.62*(1.-.35*x)+.12*sin(x*5.);a=smoothstep(e,e-.2,abs(p.y+.12*sin(x*3.)))*smoothstep(.1+x*.45,.5+x*.45,br+.42);a*=step(x,uP)*smoothstep(0.,.02,x);')); stroke.position.set(-0.35, -3.82, 1.1); stroke.renderOrder = 13; root.add(stroke);
    const mvp = canvasTexture(1024, 128, (x, w, h) => { x.fillStyle = '#f7ecd6'; x.font = '900 100px "Bebas Neue", Montserrat, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(top ? top.points : person.level >= 30 ? 'MVP · LEYENDA' : 'GUERRERO', 20, h / 2 + 6, w - 40); });
    const SW = top ? 4 : 3.3, sub = new THREE.Mesh(new THREE.PlaneGeometry(SW * k, SW * 0.125 * k), new THREE.MeshBasicMaterial({ map: mvp, transparent: true, depthWrite: false })); sub.position.set(-W * 0.5 + (0.7 + SW / 2) * k, -3.82, 1.25); sub.renderOrder = 16; root.add(sub);

    return {
      update(t, rig) {
        const hold = Math.max(0, t - 8), cut = t >= CUT, slide = seg(t, CUT + 0.3, CUT + 1.35, E.in2);
        rig.x = Math.sin(t * 0.36) * lerp(0.25, 0.7, seg(t, 4, 7)); rig.y = Math.sin(hold * 0.4) * 0.18; rig.z = lerp(-1.2, 0, seg(t, 0, 2)) - seg(t, 1.9, CUT - 0.05, E.in2) * 3.4 * (1 - seg(t, CUT, CUT + 0.35, E.out3)) - Math.sin(hold * 0.33) * 0.3;
        rig.shake = hit(t, CUT, 5) * 0.8 + hit(t, SEAL + 0.12, 8) * 0.55 + hit(t, 0.45, 7) * 0.2;
        const u = ctx.fx; u.uCutA.value = ANG; const c1 = seg(t, CUT, CUT + 0.1, E.out3) * (1 - seg(t, CUT + 0.24, CUT + 0.62, E.io3)); u.uCut.value = c1; u.uCutL.value = hit(t, CUT - 0.03, 6.5) * 1.6; u.uFlash.value = hit(t, CUT, 16) * 0.9; u.uFlashC.value.set(0xffffff);
        plate.userData.u.uInk.value = seg(t, 0.25, 1.7) * 0.42 + seg(t, CUT + 0.02, CUT + 0.8, E.out3) * 0.75;
        splat.material.uniforms.uP.value = seg(t, 0.42, 0.85, E.out3); splat.material.uniforms.uAlpha.value = 1 - seg(t, CUT + 0.1, CUT + 0.9); splat.visible = t > 0.42 && t < CUT + 0.95;
        enso.material.uniforms.uP.value = seg(t, CUT + 0.5, CUT + 1.5, E.io3); enso.rotation.z = -0.35;
        // Las dos mitades resbalan por el filo y caen
        // Toma aire hacia atrás antes de gritar y se lanza hacia delante
        const nodX = springy((u) => -0.16 * seg(u, CUT - 1.0, CUT - 0.66) + 0.34 * seg(u, CUT - 0.6, CUT - 0.46), t, 2.2, 0.42);
        for (const h of halves) {
          const d = h.s, along = slide * 2.2 + c1 * 0.25, ox = Math.cos(ANG) * along * d + nx * d * (slide * 2.6 + c1 * 0.12), oy = Math.sin(ANG) * along * d + ny * d * (slide * 2.0 + c1 * 0.12) - slide * slide * 5.2;
          h.g.position.set(ox, CY + 0.05 + oy, 0.9 + slide * 1.6); h.g.rotation.set(nodX * (cut ? 0 : 1), drift(t, 1) * 0.12 * (1 - seg(t, CUT - 0.5, CUT)) + slide * 0.7 * d, slide * -1.0 * d); h.g.visible = t > MASK && slide < 1;
          const a = h.g.rotation.z, n2x = nx * Math.cos(a) - ny * Math.sin(a), n2y = nx * Math.sin(a) + ny * Math.cos(a); h.clip.normal.set(n2x * d, n2y * d, 0); h.clip.constant = cut ? -(h.clip.normal.x * h.g.position.x + h.clip.normal.y * h.g.position.y) : -(nx * d * h.g.position.x + ny * d * h.g.position.y) + 0.002;
          const yell = clamp01(springy((u) => seg(u, CUT - 0.64, CUT - 0.52), t, 3.4, 0.42)); for (const m of h.mats) { const q = m.pose; q.uPoseT.value = t; q.uJaw.value = yell * (0.9 + 0.1 * Math.sin(t * 52)); q.uFrown.value = Math.max(yell, seg(t, MASK + 0.7, MASK + 1.1) * 0.6); q.uEye.value = seg(t, MASK + 0.75, MASK + 1.05) * (1.4 + 0.5 * Math.sin(t * 9)) + yell * 2.2; m.uDis.value = seg(t, MASK, MASK + 1.1, E.lin); m.uHeat.value = hit(t, CUT - 0.35, 3) * 0.6; }
        }
        ph.visible = back.visible = cut; ph.userData.u.uReveal.value = 1; ph.scale.setScalar(lerp(1.12, 1, seg(t, CUT, CUT + 1.3, E.out3))); ph.userData.u.uTone.value = 1 - seg(t, CUT + 0.7, CUT + 1.6); ph.userData.u.uToneA.value.set(0x0c0a0d); ph.userData.u.uToneB.value.set(0xf0e2c6);
        const br = seg(t, CUT + 0.5, CUT + 1.9, E.out3); b1.position.set(-W * 0.5 + 1.7 * k - (1 - br) * 7, 4.0 + Math.sin(t * 0.9) * 0.05, 1); b1.rotation.z = 0.2 + Math.sin(t * 0.8) * 0.018;
        petals.material.uniforms.uAlpha.value = seg(t, CUT + 0.2, CUT + 1.2);
        nameM.uniforms.uP.value = seg(t, NAME, NAME + 1.25, E.io); name.visible = t > NAME; name.scale.setScalar(1 + 0.03 * (1 - seg(t, NAME, NAME + 1.4)));
        stroke.material.uniforms.uP.value = seg(t, SEAL - 0.75, SEAL - 0.15, E.out3); sub.material.opacity = seg(t, SEAL - 0.25, SEAL + 0.1);
        const s = seg(t, SEAL, SEAL + 0.14, E.in2); seal.visible = s > 0; seal.position.set(SX, SY, lerp(7, 1.5, s)); seal.scale.setScalar(lerp(1.5, 1, s) * (1 + hit(t, SEAL + 0.14, 10) * 0.12)); seal.rotation.z = lerp(0.5, 0.1, s); seal.material.opacity = clamp01(s * 2);
      },
      dispose() { renderer.localClippingEnabled = false; ctx.fx.uCut.value = ctx.fx.uCutL.value = 0; }
    };
  }
};
