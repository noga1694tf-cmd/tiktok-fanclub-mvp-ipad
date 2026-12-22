// 4 · JARDÍN DE MARIPOSAS — un enjambre teje un capullo de luz; al abrirse despliega unas alas gigantes de vitral con la foto en un marco de rosas.
import { THREE, E, seg, hit, lerp, motes, burst, flakes, glow, shockRing, lightShafts, photoMesh, letters3D, splitName, canvasTexture, GLSL_NOISE, M, reliefCutout, footShade, springy, drift } from '../kit.js';
import { worldPlate } from '../stage.js';

const HATCH = 3.0, PHOTO = 4.3, NAME = 5.7, CY = 0.95;

export default {
  id: 'mariposa', name: 'Jardín de Mariposas', tag: 'Alas gigantes de vitral que nacen de un capullo', emoji: '🦋', colors: ['#ff7ac2', '#a06bff', '#ffd9a0'],
  fonts: ['Lobster', 'PlayfairDisplay'],
  assets: { bg: 'mariposa_bg.webp', bgD: ['mariposa_bg_d.webp', { data: true }], wings: 'mariposa_wings.webp', frame: 'mariposa_frame.webp', frameD: ['mariposa_frame_d.webp', { data: true }] },
  top: { x: 2.3, y: -1.35, z: 2.4, s: 0.86, at: NAME + 0.4, accent: 0x8a1258 },
  background: 0x1a0a1c, bloom: { strength: 0.2, radius: 0.55, threshold: 1.15 }, look: { shadow: 0x0c0210, vig: 0.28, sat: 1.1 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = W / 7.5;
    const plate = worldPlate(ctx, A.bg, A.bgD, { z: -13, relief: 7, fx: 'uv.x+=sin(uv.y*60.+uTime*1.4)*.0016*smoothstep(.34,.1,vUv.y);SAMPLE c*=1.+.22*smoothstep(.6,1.,vUv.y)*sin(uTime*.7);' });
    ctx.env({ texture: A.bg, gain: 0.9, lights: [{ p: [0, 11, 6], w: 11, h: 5, color: 0xfff0e2, gain: 6 }, { p: [-11, 1, 6], w: 4, h: 9, color: 0xff9ad8, gain: 3 }, { p: [11, 1, 6], w: 4, h: 9, color: 0xffd9a0, gain: 3 }] });
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.5); sun.position.set(2.5, 5, 8); root.add(sun, new THREE.AmbientLight(0xffd9f0, 0.25));
    const shafts = lightShafts({ color: 0xffe0b8, w: 15, h: 14, gain: 0.6, beams: 8 }); shafts.position.set(0, 1.5, -5); root.add(shafts);

    // Alas de vitral: dos mitades con bisagra al centro, contorno con relieve y luz que las atraviesa
    const ww = W * 1.2, wh = ww * 0.8, wingM = (layer) => new THREE.ShaderMaterial({
      uniforms: { uMap: { value: A.wings }, uTime: { value: 0 }, uLit: { value: 1 }, uSweep: { value: 0 }, uShade: { value: 1 } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv;varying vec3 vN,vV;uniform float uTime;void main(){vUv=uv;vec3 p=position;float a=abs(p.x);p.z+=sin(a*.55+.4)*.35-.14+.05*sin(uTime*2.+p.y*1.4+a);vec4 m=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*vec3(-cos(a*.55+.4)*.19*sign(p.x),0.,1.));vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uLit,uSweep,uShade;varying vec2 vUv;varying vec3 vN,vV;void main(){
        vec3 c=texture2D(uMap,vUv).rgb;float mx=max(c.r,max(c.g,c.b));float a=smoothstep(.006,.05,mx);if(a<.02)discard;
        ${layer ? 'gl_FragColor=vec4(c*.16,a*.95);' : `float gold=smoothstep(.02,.2,min(c.r,c.g)-c.b);float gl=smoothstep(.55,.0,gold);
        float cell=vn(vUv*vec2(46.,36.));float ripple=.8+.5*fbm(vUv*24.+vec2(uTime*.12,0.));vec3 col=c*ripple*(1.05+uLit*.9)*mix(1.25,1.55,gl);
        float f=abs(dot(normalize(vN),normalize(vV)));float sw=vUv.x*.6+vUv.y*.8-uSweep;col+=vec3(1.,.95,.9)*(smoothstep(.1,0.,abs(sw))*.55+smoothstep(.025,0.,abs(sw-.16))*.35)*(.35+cell);
        col+=c*gold*pow(max(0.,sin((vUv.x+vUv.y)*9.+uTime*.8)),18.)*3.;col*=.5+.36*f;gl_FragColor=vec4(col*uShade,a);`}}`
    });
    const wingG = new THREE.Group(), halves = [];
    for (const s of [-1, 1]) {
      const h = new THREE.Group();
      for (const layer of [1, 0]) {
        const g = new THREE.PlaneGeometry(ww / 2, wh, 26, 10); g.translate((s * ww) / 4, 0, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (s > 0 ? 0.5 : 0));
        const m = new THREE.Mesh(g, wingM(layer)); m.position.z = layer ? -0.07 : 0; m.renderOrder = layer ? 3 : 4; h.add(m); h.userData.m = h.userData.m || []; h.userData.m.push(m.material);
      }
      wingG.add(h); halves.push(h);
    }
    wingG.position.set(0, CY + 0.15, -0.7); root.add(wingG);
    const back = glow({ color: 0xffb8e6, size: 10, gain: 0.35, power: 2 }); back.position.set(0, CY, -1.6); root.add(back);

    // Marco de rosas con la foto
    const fr = new THREE.Group(), fs = 5.7 * Math.min(1, k * 1.08); const frm = reliefCutout(A.frame, A.frameD, { size: fs, relief: 0.1, metalness: 0.25, roughness: 0.4, envMapIntensity: 1.1 });
    const ph = photoMesh(photo, { shape: 'oval', w: fs * 0.43, h: fs * 0.57, reveal: 'burn', edge: 0xffd0f0, edgeGain: 2.6, zoom: 1.02 }); ph.position.z = -0.24;
    const bk = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshBasicMaterial({ color: 0x3a1030 })); bk.scale.set(fs * 0.43, fs * 0.57, 1); bk.position.z = -0.28;
    fr.add(bk, frm, ph); fr.position.set(0, CY, 0.7); root.add(fr);

    // Capullo de hilos de oro
    const prof = []; for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI; prof.push(new THREE.Vector2(Math.sin(a) * (0.86 - 0.12 * Math.cos(a)) * 0.95 + 0.001, -Math.cos(a) * 1.95)); }
    const cocoon = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uGrow: { value: 0 }, uCrack: { value: 0 } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uGrow,uCrack;varying vec2 vUv;varying vec3 vN,vV;void main(){float u=vUv.x*6.283*3.,v=vUv.y;float a1=abs(sin(u*2.+v*42.+vn(vUv*9.)*3.)),a2=abs(sin(u*2.-v*36.+vn(vUv*7.+4.)*3.));float th=smoothstep(.16,.0,a1)+smoothstep(.13,.0,a2);
        float g=smoothstep(uGrow,uGrow-.12,v+.12*vn(vUv*14.));float f=pow(max(0.,1.-abs(dot(vN,vV))),1.6);vec3 c=mix(vec3(1.,.55,.8),vec3(1.,.86,.55),vn(vUv*6.+uTime*.3));float cr=smoothstep(.05,.0,abs(vn(vUv*vec2(9.,5.))-.5))*uCrack;float a=clamp(th*.85+f*.55+.24,0.,1.)*g;gl_FragColor=vec4(c*(th*1.15+f*.8+.35)+vec3(1.,.95,.85)*cr*4.,clamp(a+cr,0.,1.)*(1.-smoothstep(.75,1.,uCrack)));}`
    })); cocoon.position.set(0, CY, 0.6); cocoon.renderOrder = 6; root.add(cocoon);
    const cg = glow({ color: 0xffd0a0, size: 6, gain: 1.1, power: 2.4 }); cg.position.set(0, CY, 0.2); root.add(cg);

    // Enjambre: cada mariposa bate las alas y sigue su propia órbita
    const NB = 150, bg = new THREE.InstancedBufferGeometry(), bp = [], bu = [], bi = [];
    for (const s of [-1, 1]) { const o = bp.length / 3; for (const [x, y] of [[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]]) { bp.push(x * s, y * 1.25, 0); bu.push(0.5 + x * s * 0.5, y + 0.5); } bi.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi);
    const sd = new Float32Array(NB * 4), r = ctx.rnd; for (let i = 0; i < sd.length; i++) sd[i] = r(); bg.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4)); bg.instanceCount = NB;
    const swarm = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: A.wings }, uTime: { value: 0 }, uIn: { value: 0 }, uOut: { value: 0 }, uAlpha: { value: 1 } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 aS;uniform float uTime,uIn,uOut;varying vec2 vUv;varying vec3 vT;varying float vL;
        vec3 path(float t){float a=aS.x*6.283+t*(.55+aS.y*.7)*(1.+uIn*1.6)*(aS.w>.5?1.:-1.);float far=2.6+aS.z*4.4;float near=.75+aS.z*.75;float r=mix(far,near,uIn);r=mix(r,3.3+aS.z*3.6,uOut);
          float y=(aS.y-.5)*mix(8.5,3.6,uIn);y=mix(y,(aS.y-.45)*9.,uOut);float fz=smoothstep(.1,.6,sin(a))*uOut;y+=fz*(y>.4?2.2:-2.2);return vec3(cos(a)*r,y+sin(t*1.3+aS.z*30.)*.35+.95*mix(1.,1.,uIn),sin(a)*r*.75+uOut*(aS.w-.35)*1.5);}
        void main(){vUv=uv;vT=.75+.5*cos(6.283*(aS.z*.6+vec3(.92,.62,.72)));float s=mix(.13,.3,aS.w*aS.w)*mix(1.,.75,uIn);
          float fl=sin(uTime*(11.+aS.y*7.)+aS.x*30.)*.62+.32;vec3 p=position*s;float c=cos(fl),n=sin(fl);p=vec3(p.x*c,p.y,abs(p.x)*n);
          vec3 a=path(uTime),d=normalize(path(uTime+.05)-a);float h=atan(d.y,d.x)-1.5708;float ch=cos(h*.6),sh=sin(h*.6);p.xy=mat2(ch,sh,-sh,ch)*p.xy;p.yz=mat2(.84,.54,-.54,.84)*p.yz;vL=.85+.5*n;gl_Position=projectionMatrix*modelViewMatrix*vec4(a+p,1.);}`,
      fragmentShader: 'uniform sampler2D uMap;uniform float uAlpha;varying vec2 vUv;varying vec3 vT;varying float vL;void main(){vec3 c=texture2D(uMap,vUv).rgb;float a=smoothstep(.01,.06,max(c.r,max(c.g,c.b)))*uAlpha;if(a<.03)discard;gl_FragColor=vec4(c*vT*vL*2.1+c*.2,a);}'
    })); swarm.frustumCulled = false; swarm.renderOrder = 16; root.add(swarm);

    const petals = flakes({ count: 90, box: [12, 14, 8], center: [0, 0, 1], vel: [0.3, -0.75, 0], size: [0.12, 0.28], colors: [0xffb6d9, 0xffd9ea, 0xff86bd, 0xfff0e0], shape: 'petal', glow: 0.1 });
    const pollen = motes({ count: 130, box: [12, 13, 8], vel: [0.06, 0.28, 0], size: [0.03, 0.12], colors: [0xffe2b0, 0xffb8e6, 0xffffff], gain: 1.6, shape: 'spark' });
    const pop = burst({ emitters: [{ t: HATCH, p: [0, CY, 0.8], n: 260, w: 1, h: 2.4 }, { t: PHOTO + 0.2, p: [0, CY, 1], n: 90, w: 2, h: 3 }], speed: [2, 9], gravity: -1, drag: 1.8, life: [0.8, 2.6], size: [0.06, 0.24], colors: [0xffd9a0, 0xff9ad8, 0xc9a0ff, 0xffffff], gain: 1.9, shape: 'star' });
    const ring = shockRing({ color: 0xffc4ec, size: 16, gain: 1.4 }); ring.position.set(0, CY, 0.9);
    root.add(petals, pollen, pop, ring);

    // Nombre en caligrafía: cada letra llega en brazos de su mariposa
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Lobster, material: M.goldText({ metalness: 0.45, roughness: 0.14 }), gradient: ['#e0107c', '#ff62b2', '#ffd9b0', '#fff8ea'], size: 1.5, depth: 0.26, bevel: 0.055, maxW: W * 0.79, maxH: 1.4, upper: false, tracking: 0.0 });
    name.position.set(0, -2.82, 1.9); const shade = footShade({ y: -3.5, color: 0x2c0530, alpha: 0.85 }); root.add(name, shade);

    // Cinta con el nivel
    const rib = canvasTexture(1024, 160, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ff8cc6'); g.addColorStop(0.5, '#f04a9c'); g.addColorStop(1, '#b52270'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffe2a6'; x.lineWidth = 6; x.strokeRect(-10, 13, w + 20, h - 26); x.fillStyle = '#fff6e6'; x.font = '900 86px "Playfair Display", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(90,0,50,.6)'; x.shadowBlur = 8; x.fillText(person.top ? person.top.points : `Nivel ${person.level}`, w / 2, h / 2 + 4, w - 240);
    });
    const rg = new THREE.PlaneGeometry(4.5 * Math.min(1, k * 1.1), 0.7, 60, 2), rm = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: rib }, uTime: { value: 0 }, uP: { value: 0 } }, side: THREE.DoubleSide, transparent: true,
      vertexShader: 'uniform float uTime,uP;varying vec2 vUv;varying float vL;void main(){vUv=uv;vec3 p=position;float e=abs(uv.x-.5)*2.;float w=sin(p.x*2.2-uTime*2.4);p.z+=w*.16*e;p.y+=cos(p.x*1.7-uTime*1.9)*.07*e-.16*e*e;vL=.88+.24*cos(p.x*2.2-uTime*2.4)*e;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform sampler2D uMap;uniform float uP;varying vec2 vUv;varying float vL;void main(){float e=abs(vUv.x-.5)*2.;if(e>uP)discard;float n=1.-e;if(n<.085*(1.-abs(vUv.y-.5)*2.))discard;gl_FragColor=vec4(texture2D(uMap,vUv).rgb*vL,1.);}'
    }), ribbon = new THREE.Mesh(rg, rm); ribbon.position.set(0, -3.9, 1.9); ribbon.renderOrder = 22; root.add(ribbon);

    return {
      update(t, rig) {
        const open = seg(t, HATCH, HATCH + 1.15, E.outBack), hold = Math.max(0, t - 8);
        rig.x = Math.sin(t * 0.38) * lerp(1.5, 0.8, seg(t, 2, 5)); rig.y = lerp(-1.4, 0, seg(t, 0, 4)) + Math.sin(hold * 0.42) * 0.2; rig.z = lerp(-5.4, 0, seg(t, 1.6, 4.2, E.io3)) - Math.sin(hold * 0.35) * 0.35; rig.ly = lerp(0.6, 0, seg(t, 1.6, 4));
        rig.shake = seg(t, 2.2, HATCH, E.in2) * 0.12 * (t < HATCH) + hit(t, HATCH, 4) * 0.35;
        ctx.fx.uFlash.value = hit(t, HATCH, 6) * 0.35; ctx.fx.uFlashC.value.set(0xffe2f0);
        plate.userData.u.uBright.value = lerp(0.42, 0.62, seg(t, 0, 2.5)) + seg(t, HATCH, HATCH + 0.6) * 0.06; shafts.material.uniforms.uAlpha.value = 0.4 + 0.5 * seg(t, HATCH, HATCH + 1);
        const u = swarm.material.uniforms; u.uIn.value = seg(t, 0.3, 2.4) * (1 - seg(t, HATCH, HATCH + 0.4)); u.uOut.value = seg(t, HATCH, HATCH + 1.5, E.out3); u.uAlpha.value = seg(t, 0, 0.7);
        const cu = cocoon.material.uniforms; cu.uGrow.value = seg(t, 0.7, 2.5, E.lin) * 1.3; cu.uCrack.value = seg(t, 2.35, HATCH + 0.12, E.in2); cocoon.visible = t < HATCH + 0.15; const pulse = 1 + seg(t, 2, HATCH, E.in2) * 0.08 * Math.sin(t * 26); cocoon.scale.setScalar(pulse); cocoon.rotation.y = t * 0.7;
        cg.material.uniforms.uAlpha.value = seg(t, 1, HATCH, E.in2) * 1.2 * (1 - seg(t, HATCH, HATCH + 0.5));
        // Como una mariposa de verdad: cierra despacio, abre de un tirón, y descansa entre aleteos
        const beat = (u) => { const p = (((u - HATCH) / 2.3) % 1 + 1) % 1; return (p < 0.34 ? E.io(p / 0.34) : p < 0.46 ? 1 - E.out3((p - 0.34) / 0.12) : 0) * 0.42 * seg(u, HATCH + 1.3, HATCH + 2.2); };
        const flap = (u) => beat(u) + Math.sin((u - HATCH) * 8) * 0.3 * hit(u, HATCH + 0.3, 1.8) + 0.05 * drift(u, 2);
        wingG.visible = t > HATCH - 0.02; wingG.scale.setScalar(lerp(0.25, 1, seg(t, HATCH, HATCH + 0.9, E.out3)));
        halves.forEach((h, i) => { const s = i ? 1 : -1; const fl = springy(flap, t - i * 0.035, 2.3, 0.4); h.rotation.y = s * (-lerp(1.5, 0.16, open) - fl); h.rotation.x = -0.10 * (fl - springy(flap, t - 0.14, 2.3, 0.4)); h.rotation.z = s * (lerp(0.35, 0, open) + 0.05 * fl); });
        for (const h of halves) for (const m of h.userData.m) { m.uniforms.uLit.value = 0.55 + hit(t, HATCH + 0.5, 1.1) * 1.2 + 0.18 * Math.sin(t * 1.3); m.uniforms.uSweep.value = lerp(-0.3, 1.7, ((t - 5) % 3.8) / 1.7); }
        back.material.uniforms.uAlpha.value = seg(t, HATCH, HATCH + 0.6) * (0.7 + hit(t, HATCH, 1.5));
        const f = seg(t, PHOTO - 0.7, PHOTO + 0.25, E.outBack); fr.visible = f > 0; fr.scale.setScalar(Math.max(0.001, f)); fr.rotation.y = lerp(3.6, 0, seg(t, PHOTO - 0.7, PHOTO + 0.5, E.out3)) + Math.sin(t * 0.8) * 0.13; fr.rotation.x = Math.sin(t * 0.6) * 0.04; fr.position.y = CY + Math.sin(t * 1.4) * 0.06;
        ph.userData.u.uReveal.value = seg(t, PHOTO + 0.1, PHOTO + 1.1); ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6.2) % 4.2) / 1.1);
        ring.userData.at(t, HATCH, 1);
        for (const l of name.userData.letters) { const a0 = NAME + l.i * 0.075, a = seg(t, a0, a0 + 0.95, E.out3), q = 1 - a, s = l.i % 2 ? 1 : -1; l.holder.visible = a > 0; l.holder.position.set(l.x + s * q * 5 + Math.sin(q * 7) * q, l.y + q * 3.2 + Math.sin(q * 12) * 0.5 * q, q * 2.2); l.holder.rotation.set(0, q * 3 * s, Math.sin(q * 9) * 0.5 + Math.sin(t * 1.5 + l.i * 0.7) * 0.025 * a); l.holder.scale.setScalar(0.3 + 0.7 * a); }
        shade.material.uniforms.uAlpha.value = 0.85 * seg(t, NAME - 0.3, NAME + 0.6);
        ribbon.visible = t > NAME + 1; rm.uniforms.uP.value = seg(t, NAME + 1, NAME + 1.8, E.out3) * 1.01;
      }
    };
  }
};
