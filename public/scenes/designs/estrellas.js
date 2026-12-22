// 10 · CONSTELACIÓN — miles de estrellas forman la foto punto por punto; el nivel dibuja un mandala único: una estrella por cada nivel.
import { THREE, E, seg, hit, lerp, clamp01, motes, burst, glow, shockRing, photoMesh, letters3D, splitName } from '../kit.js';
import { worldPlate } from '../stage.js';

const FORM = 1.6, SHARP = 4.9, MANDALA = 5.0, NAME = 6.2, R = 1.92;

export default {
  id: 'estrellas', name: 'Constelación', tag: 'Tu foto nace de miles de estrellas', emoji: '✨', colors: ['#7fd6ff', '#ff8bd1', '#0a0a2a'],
  fonts: ['Montserrat', 'Cinzel'],
  assets: { bg: 'estrellas_bg.webp' },
  top: { x: 2.35, y: -1.35, z: 2.2, s: 0.86, at: NAME + 0.4, accent: 0x3a1a8a },
  background: 0x01010a, bloom: { strength: 0.5, radius: 0.7, threshold: 0.75 }, look: { shadow: 0x02000c, vig: 0.4, ca: 0.002 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.12, W / 6.6), CY = 0.95;
    const plate = worldPlate(ctx, A.bg, null, {
      z: -13, margin: 1.5, uniforms: { uA: { value: 0 } },
      fx: `vec2 q=uv-.5;float r=length(q);float an=uTime*.018+uA*(.5-r)*1.6;q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;uv=q+.5;SAMPLE vec2 gq=vUv*70.;vec2 gi=floor(gq);vec2 gh=h22(gi);float tw=smoothstep(.09*gh.x*gh.x+.02,0.,length(fract(gq)-.2-.6*gh))*step(.72,gh.y);c*=.85;c+=vec3(.8,.9,1.)*tw*(.4+.6*sin(uTime*(1.+gh.x*4.)+gh.y*50.))*.9;`
    });
    ctx.env({ base: 0x0a0a24, lights: [{ p: [0, 10, 7], w: 12, h: 4, color: 0xbfe4ff, gain: 9 }, { p: [-11, 0, 6], w: 3, h: 10, color: 0xff8bd1, gain: 7 }, { p: [11, 0, 6], w: 3, h: 10, color: 0x7fd6ff, gain: 7 }] });
    root.add(new THREE.DirectionalLight(0xffffff, 1.4));

    // Retrato de estrellas: cada punto toma el color de un pixel de la foto
    const S = 176, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(photo.canvas, 0, 0, S, S);
    const px = x.getImageData(0, 0, S, S).data, pos = [], col = [], sd = [], r = ctx.rnd, c = new THREE.Color();
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = (i + 0.5) / S * 2 - 1, v = 1 - (j + 0.5) / S * 2, d = Math.hypot(u, v); if (d > 0.985) continue;
      const o = (j * S + i) * 4; c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace);
      pos.push(u * R * k, v * R * k, 0); col.push(c.r, c.g, c.b); sd.push(r(), r(), r(), d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 4));
    const cell = (2 * R * k) / S;
    const pm = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uForm: { value: 0 }, uSpin: { value: 0 }, uAlpha: { value: 1 }, uCell: { value: cell }, uPop: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec3 aC;attribute vec4 aS;uniform float uTime,uPx,uForm,uSpin,uCell,uPop;varying vec3 vC;varying float vA;
        void main(){
          float arm=floor(aS.x*3.)*2.094; float rr=.35+pow(aS.y,.75)*6.2; float an=arm+rr*.95-uSpin*(1.9/(.55+rr*.42))+(aS.z-.5)*.7;
          vec3 gal=vec3(cos(an)*rr,sin(an)*rr*.42+(aS.x-.5)*.5*exp(-rr*.4),sin(an)*rr*.85); gal.xy=mat2(.93,.36,-.36,.93)*gal.xy;
          float d=clamp(uForm*1.75-aS.w*.42-aS.x*.33,0.,1.); float e=d*d*(3.-2.*d); vec3 p=mix(gal,position,e);
          float sw=(1.-e)*e*4.; p.xy+=vec2(-p.y,p.x)*sw*.42; p.z+=sw*(aS.z-.3)*4.6; p+=normalize(vec3(position.xy,.9)+.001)*uPop*(.5+aS.y*2.6);
          vec3 star=mix(vec3(.55,.8,1.),vec3(1.,.72,.92),aS.z); vC=mix(star*(.7+aS.y),aC*1.12+.015,smoothstep(.72,1.,e));
          vA=mix(.5+.5*sin(uTime*(2.+aS.x*4.)+aS.y*40.),1.,e)*(1.-uPop);
          vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=max(1.,mix(.028+aS.x*aS.x*.075,uCell*1.95,e)*uPx/-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: 'uniform float uAlpha;varying vec3 vC;varying float vA;void main(){float r=length(gl_PointCoord*2.-1.);float a=smoothstep(1.,.15,r)*vA*uAlpha;if(a<.01)discard;gl_FragColor=vec4(vC*a,a);}'
    });
    const cloud = new THREE.Points(g, pm); cloud.frustumCulled = false; cloud.position.set(0, CY, 0.2); cloud.renderOrder = 6; root.add(cloud);
    const ph = photoMesh(photo, { w: R * 2 * k, reveal: 'radial', edge: 0xbfe8ff, edgeGain: 3 }); ph.position.set(0, CY, 0.12); root.add(ph);
    const core = glow({ color: 0xbfd8ff, size: 6, gain: 1.4, power: 3 }); core.position.set(0, CY, -0.4); root.add(core);

    // Mandala del nivel: N estrellas en círculo unidas saltando de k en k (cada nivel dibuja una figura distinta)
    const N = Math.max(3, Math.min(120, person.level)), rr = 2.86 * k, V = Array.from({ length: N }, (_, i) => { const a = Math.PI / 2 - (i / N) * Math.PI * 2; return [Math.cos(a) * rr, Math.sin(a) * rr]; });
    const jumps = N < 7 ? [1, 2] : [1, Math.max(2, Math.round(N * 0.29)), Math.max(3, Math.round(N * 0.4))], lp = [], lt = [], la = [];
    const inner = R * k * 1.045;
    jumps.forEach((jump, ji) => { for (let i = 0; i < N; i++) { const a = V[i], b = V[(i + jump) % N], q = 14; for (let s = 0; s < q; s++) { const p = s / q, p2 = (s + 1) / q; lp.push(lerp(a[0], b[0], p), lerp(a[1], b[1], p), 0, lerp(a[0], b[0], p2), lerp(a[1], b[1], p2), 0); lt.push((i + p) / N, (i + p2) / N); const w = [1, 0.5, 0.38][ji]; la.push(w, w); } } });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('aT', new THREE.Float32BufferAttribute(lt, 1)); lg.setAttribute('aW', new THREE.Float32BufferAttribute(la, 1));
    const lm = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uP: { value: 0 }, uIn: { value: inner } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aT,aW;varying float vT,vW,vR;varying vec2 vP;void main(){vT=aT;vW=aW;vR=length(position.xy);vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float uTime,uP,uIn;varying float vT,vW,vR;varying vec2 vP;void main(){if(vT>uP||vR<uIn)discard;float h=smoothstep(.06,0.,uP-vT)*step(uP,.999);vec3 c=mix(vec3(.45,.78,1.),vec3(1.,.6,.88),.5+.5*sin(vP.x*1.1+vP.y*.8+uTime*.6));float pu=pow(max(0.,sin(vT*6.283*2.-uTime*1.6)),12.);gl_FragColor=vec4(c*(vW*(1.15+pu*1.6)+h*3.),1.);}' });
    const lines = new THREE.LineSegments(lg, lm); lines.position.set(0, CY, -0.05); lines.renderOrder = 4;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(V.flatMap((p) => [p[0], p[1], 0]), 3)); sg.setAttribute('aT', new THREE.Float32BufferAttribute(V.map((_, i) => i / N), 1));
    const sm = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uP: { value: 0 }, uSz: { value: lerp(0.62, 0.3, clamp01(N / 70)) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aT;uniform float uTime,uPx,uP,uSz;varying float vA;void main(){float d=uP-aT;vA=step(0.,d)*(1.+2.5*exp(-max(0.,d)*30.));vec4 mv=modelViewMatrix*vec4(position,1.);float big=mod(floor(aT*float(' + N + ')+.5),5.)<.5?1.5:1.;gl_PointSize=uSz*big*(.9+.25*sin(uTime*3.+aT*60.))*uPx/-mv.z*vA;gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'varying float vA;void main(){vec2 p=gl_PointCoord*2.-1.;float g=max(0.,1.-length(p));float c=(max(0.,1.-abs(p.x)*10.)+max(0.,1.-abs(p.y)*10.))*g;float a=pow(g,4.)*1.6+c*.8;gl_FragColor=vec4(mix(vec3(.6,.85,1.),vec3(1.),pow(g,3.))*a*1.5,a);}' });
    const dots = new THREE.Points(sg, sm); dots.position.copy(lines.position); dots.renderOrder = 12;
    const mand = new THREE.Group(); mand.add(lines, dots); root.add(mand);

    // Nombre: primero se dibuja como constelación (puntos y líneas) y después se llena de luz
    const wide = { material: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.14, envMapIntensity: 1.5, clearcoat: 1, vertexColors: true, emissive: 0x5a7bff, emissiveIntensity: 0.22, transparent: true, opacity: 0 }) };
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Montserrat, material: wide.material, gradient: ['#ff8bd1', '#b79bff', '#8fe0ff', '#ffffff'], size: 1.3, depth: 0.2, bevel: 0.04, maxW: W * 0.79, maxH: 1.2 });
    const NY = -2.85; name.position.set(0, NY, 1.4); root.add(name);
    const np = [], nt = [], dp = [], dt = [], L = name.userData.letters, soft = Math.max(0.18, Math.min(1, L.reduce((q, l) => q + l.w, 0) / L.length / 0.55)); // letras chicas: menos luz por trazo, o se funden en una mancha
    for (const l of L) {
      const mesh = l.holder.children[0]; if (!mesh?.isMesh) continue;
      const pa = mesh.geometry.parameters?.shapes || [], sc = mesh.scale.x;
      [].concat(pa).forEach((sh) => {
        [sh, ...(sh.holes || [])].forEach((path) => {
          const P2 = path.getSpacedPoints(Math.max(8, Math.min(20, Math.round(path.getLength() / 0.16)))), bb = l;
          const gl = fonts.Montserrat.data.glyphs, ch = L.length;
          P2.forEach((p, i) => { const q = P2[(i + 1) % P2.length]; const w = l.w; const ox = l.x, oy = l.y; const adv = l.adv || w / sc; const cx = (p.x - adv / 2) * sc + ox, cy = (p.y - 1.3 * 0.36) * sc + oy, cx2 = (q.x - adv / 2) * sc + ox, cy2 = (q.y - 1.3 * 0.36) * sc + oy; const a = (l.i + i / P2.length) / ch, b = (l.i + (i + 1) / P2.length) / ch; np.push(cx, cy, 0, cx2, cy2, 0); nt.push(a, b); if (i % 2 === 0) { dp.push(cx, cy, 0); dt.push(a); } });
        });
      });
    }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); ng.setAttribute('aT', new THREE.Float32BufferAttribute(nt, 1)); ng.setAttribute('aW', new THREE.Float32BufferAttribute(nt.map(() => 1.3 * soft), 1));
    const nm = lm.clone(); nm.uniforms.uIn.value = -1; const nl = new THREE.LineSegments(ng, nm); nl.position.set(0, NY, 1.56); nl.renderOrder = 14; nl.visible = np.length > 0;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('aT', new THREE.Float32BufferAttribute(dt, 1));
    const dm = sm.clone(); dm.uniforms.uSz.value = 0.2 * soft; const nd = new THREE.Points(dg, dm); nd.position.copy(nl.position); nd.renderOrder = 15; nd.visible = dp.length > 0;
    root.add(nl, nd);

    const lvl = letters3D(person.top ? person.top.points : `Nivel ${person.level}`, { font: fonts.Montserrat, material: wide.material.clone(), gradient: ['#8fe0ff', '#ffffff'], size: 0.8, depth: 0.12, bevel: 0.025, maxW: person.top ? 5 * Math.min(1, W / 7) : 3.6, maxH: 0.5, upper: true });
    lvl.position.set(0, -4.02, 1.4); root.add(lvl);
    const lvM = lvl.userData.material; lvM.opacity = 1;

    const dust = motes({ count: 190, box: [15, 14, 10], center: [0, 0, 1], vel: [0.06, 0.05, 0.05], size: [0.02, 0.1], colors: [0xffffff, 0x9fd8ff, 0xffb8e6], gain: 1.4, shape: 'star', sway: 0.2, twinkle: 0.8 });
    const nova = burst({ emitters: [{ t: SHARP, p: [0, CY, 0.4], n: 240 }], speed: [3, 13], gravity: 0, drag: 1.5, life: [0.7, 2.2], size: [0.05, 0.22], colors: [0xffffff, 0x8fe0ff, 0xff9ad8], gain: 2, shape: 'star' });
    const ring = shockRing({ color: 0x9fdcff, size: 16, gain: 1.6 }), ring2 = shockRing({ color: 0xff9ad8, size: 13, gain: 1.1 }); ring.position.set(0, CY, 0.5); ring2.position.set(0, CY, 0.5);
    root.add(dust, nova, ring, ring2);
    // Estrellas fugaces
    const sGeo = new THREE.PlaneGeometry(3.2, 0.05), shoot = [0.9, 2.3, 7.4, 9.1, 11.6].map((t0, i) => { const m = new THREE.Mesh(sGeo, new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uAlpha;varying vec2 vUv;void main(){float a=pow(vUv.x,3.)*(1.-abs(vUv.y*2.-1.))*uAlpha;gl_FragColor=vec4(vec3(.85,.95,1.)*a*2.4,a);}' })); m.rotation.z = -0.55 - i * 0.05; m.userData = { t0, x: -5 + i * 1.6, y: 4.6 - (i % 3) * 0.7 }; root.add(m); return m; });

    return {
      update(t, rig) {
        const hold = Math.max(0, t - 8.5), form = seg(t, FORM, SHARP - 0.1, E.lin);
        rig.x = lerp(-3.2, 0, seg(t, 0, 4.2, E.io3)) + Math.sin(Math.max(0, t - 4) * 0.4) * 0.7; rig.y = lerp(3.4, 0, seg(t, 0, 4.4, E.io3)); rig.z = lerp(-3, 0, seg(t, 0, 4.4)) - Math.sin(hold * 0.35) * 0.35; rig.roll = lerp(-0.22, 0, seg(t, 0, 4.4)); rig.shake = hit(t, SHARP, 4) * 0.5;
        ctx.fx.uFlash.value = hit(t, SHARP, 7) * 0.5; ctx.fx.uFlashC.value.set(0xcfe8ff);
        plate.userData.u.uA.value = lerp(1, 0, seg(t, 0, 5)); plate.userData.u.uBright.value = lerp(0.5, 1, seg(t, 0, 2)) + hit(t, SHARP, 1.5) * 0.5;
        pm.uniforms.uForm.value = form; pm.uniforms.uSpin.value = 1.5 + t * 0.9; const pop = seg(t, SHARP, SHARP + 1.1, E.out3); pm.uniforms.uPop.value = pop; pm.uniforms.uAlpha.value = seg(t, 0.1, 1.1); cloud.visible = pop < 1;
        ph.userData.u.uReveal.value = seg(t, SHARP - 0.12, SHARP + 0.35); ph.visible = t > SHARP - 0.12; ph.userData.u.uLight.value = 1 + hit(t, SHARP, 3) * 1.4; ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 7) % 4.4) / 1.1); ph.scale.setScalar(1 + hit(t, SHARP, 4) * 0.07);
        core.material.uniforms.uAlpha.value = lerp(1, 0.25, seg(t, FORM, 3)) * seg(t, 0, 1) + hit(t, SHARP, 2); core.scale.setScalar(1 + hit(t, SHARP, 2.4));
        const mp = seg(t, MANDALA, MANDALA + 1.9, E.io); lm.uniforms.uP.value = sm.uniforms.uP.value = mp; mand.visible = mp > 0; mand.rotation.z = -Math.max(0, t - MANDALA) * 0.045; mand.scale.setScalar(1 + 0.012 * Math.sin(t * 1.4));
        ring.userData.at(t, SHARP, 1.1); ring2.userData.at(t, SHARP + 0.15, 1.1);
        const w = seg(t, NAME, NAME + 1.2, E.lin); nm.uniforms.uP.value = dm.uniforms.uP.value = w; const fill = seg(t, NAME + 1, NAME + 1.7); wide.material.opacity = fill; name.visible = fill > 0;
        nm.uniforms.uTime.value = t; for (const l of L) { const b = Math.max(0, Math.sin(t * 1.8 - l.i * 0.45)); l.holder.position.y = l.y + b * 0.03 * fill; l.holder.rotation.y = (1 - fill) * 0.9; } wide.material.emissiveIntensity = 0.12 + hit(t, NAME + 1.2, 1.6) * 1.4;
        nd.scale.setScalar(1); const lv = seg(t, NAME + 1.5, NAME + 2, E.outBack); lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv));
        for (const s of shoot) { const d = s.userData, q = (t - d.t0) / 0.75; s.visible = q > 0 && q < 1; s.position.set(d.x + q * 9, d.y - q * 5.4, -3); s.material.uniforms.uAlpha.value = Math.sin(Math.PI * clamp01(q)); }
      }
    };
  }
};
