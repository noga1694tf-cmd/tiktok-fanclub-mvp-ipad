// 7 · REINO SUBMARINO — una concha gigante se abre en un templo hundido y suelta una burbuja con la foto; medusas, cardúmenes y luz de mar.
import { THREE, E, seg, hit, lerp, motes, burst, glow, shockRing, lightShafts, photoMesh, letters3D, counter3D, splitName, addRim, GLSL_NOISE, reliefCutout, footShade, addPose } from '../kit.js';
import { worldPlate } from '../stage.js';

const OPEN = 1.7, RISE = 2.5, PHOTO = 4.0, NAME = 5.5, CY = 1.0;

export default {
  id: 'oceano', name: 'Reino Submarino', tag: 'La concha se abre y tu foto es la perla', emoji: '🌊', colors: ['#2fe0d0', '#1470d8', '#ff8fb8'],
  fonts: ['Baloo2'],
  assets: { bg: 'oceano_bg.webp', bgD: ['oceano_bg_d.webp', { data: true }], shell: 'oceano_shell.webp', shellD: ['oceano_shell_d.webp', { data: true }], coral: 'oceano_coral.webp', coralD: ['oceano_coral_d.webp', { data: true }] },
  background: 0x011425, bloom: { strength: 0.2, radius: 0.55, threshold: 1.15 }, look: { shadow: 0x000a16, vig: 0.38 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.08, W / 7.5);
    const caustic = 'float cs(vec2 p,float t){float c=0.;vec2 q=p;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.7+t+float(i)),cos(q.x*1.6-t*.8+float(i)*1.7))*.55;c+=1./(1.+26.*abs(sin(q.x*1.3+q.y*1.1)));}return c/3.;}';
    const plate = worldPlate(ctx, A.bg, A.bgD, {
      z: -13, relief: 7,
      fx: 'uv+=vec2(sin(uv.y*22.+uTime*1.1),cos(uv.x*19.+uTime*.9))*.0022;SAMPLE vec2 q=uv*vec2(16.,20.);float c1=1./(1.+22.*abs(sin(q.x*.7+1.6*sin(q.y*.55+uTime*.6)+sin(q.x*.31-uTime*.4))));float c2=1./(1.+22.*abs(sin(q.y*.8+1.5*sin(q.x*.5-uTime*.5)+uTime*.2)));c+=vec3(.25,1.,.9)*(c1*c2*1.8+(c1+c2)*.05)*(.25+dot(c,vec3(.4)))*smoothstep(1.,.3,vUv.y);'
    });
    ctx.env({ texture: A.bg, gain: 0.8, lights: [{ p: [0, 12, 4], w: 12, h: 8, color: 0xc8fff6, gain: 4.2 }, { p: [-11, 0, 6], w: 3, h: 10, color: 0xffa8d0, gain: 3 }, { p: [11, 0, 6], w: 3, h: 10, color: 0x7ac8ff, gain: 3 }] });
    const top = new THREE.DirectionalLight(0xd4fff6, 1.05); top.position.set(1, 9, 5); const pearlL = new THREE.PointLight(0xffe2ea, 0, 14, 1.3); root.add(top, pearlL, new THREE.AmbientLight(0x4aa8d8, 0.4));
    const shafts = lightShafts({ color: 0x9ffcf0, w: 16, h: 15, gain: 0.8, beams: 9, spread: 0.85 }); shafts.position.set(0, 1.2, -5); root.add(shafts);

    // Concha: valva trasera (abanico detrás de la foto) y valva delantera que se abate hacia la cámara
    const S = 5.9 * k, by = CY - 2.9 * k, shell = reliefCutout(A.shell, A.shellD, { size: 1, relief: 0.24, metalness: 0.2, roughness: 0.26, iridescence: 0.8, iridescenceIOR: 1.5 }), mk = (tint) => { const m = shell.clone(true); m.traverse((o) => { if (o.isMesh) { const c = o.material.clone(); c.side = THREE.DoubleSide; c.envMapIntensity = 0.75; c.roughness = Math.min(0.42, c.roughness); addRim(c, { color: tint, power: 3, gain: 0.2 }); o.material = c; } }); m.scale.setScalar(S); return m; };
    const backS = new THREE.Group(), m1 = mk(0x9ff8ff); m1.position.y = S * 0.44; backS.add(m1); backS.position.set(0, by, -1.0);
    const frontS = new THREE.Group(), m2 = mk(0xffb8dc); m2.position.y = S * 0.44; m2.rotation.y = Math.PI; frontS.add(m2); frontS.position.set(0, by, -0.55);
    root.add(backS, frontS);
    const inGlow = glow({ color: 0xff9ec8, size: 7 * k, gain: 0.32, power: 2.2 }); inGlow.position.set(0, CY - 0.5, -0.5); inGlow.renderOrder = 7; root.add(inGlow);

    // Perla-burbuja con la foto
    const bub = new THREE.Group(), pr = 1.62 * k, ph = photoMesh(photo, { w: pr * 1.86, reveal: 'radial', bulge: 0.3, edge: 0xe0fff8, edgeGain: 2.4 }); ph.position.z = 0.05;
    const film = new THREE.Mesh(new THREE.SphereGeometry(pr, 56, 36), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMilk: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'uniform float uTime;varying vec3 vN,vV;void main(){vec3 p=position*(1.+.014*sin(position.y*3.2+uTime*3.)+.012*sin(position.x*3.8-uTime*2.4));vec4 m=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uMilk;varying vec3 vN,vV;void main(){float nv=max(0.,dot(vN,vV));float f=pow(max(0.,1.-nv),2.2);float sw=fbm(vN.xy*2.6+vec2(uTime*.1,-uTime*.07));vec3 ir=.5+.5*cos(6.283*(sw*1.4+nv*1.1+vec3(0.,.33,.67)));vec3 h=normalize(vec3(-.5,.75,.7));float s=smoothstep(.965,.985,dot(vN,h))+.5*smoothstep(.985,.995,dot(vN,normalize(vec3(.55,-.6,.75))));
        vec3 pearl=mix(vec3(1.,.9,.93),ir,.38)*(.42+.5*nv)+pow(max(0.,dot(vN,h)),30.)*.7;vec3 c=mix(ir*f*1.35+s*1.6+vec3(.6,1.,1.)*f*.35,pearl,uMilk);gl_FragColor=vec4(c,mix(clamp(f*.85+s,0.,1.),1.,uMilk));}`
    })); film.renderOrder = 10; bub.add(ph, film); root.add(bub);

    // Medusas
    const jellies = [[-2.9, 2.9, -2.2, 0.85, 0xff9ad0], [3, 1.7, -3, 1, 0x8fb8ff], [-3.5, -0.6, -4, 0.8, 0xa58bff], [2.7, 3.9, -4.5, 0.75, 0x7ff0e0]].map(([x, y, z, s, col], i) => {
      const g = new THREE.Group(), u = { uTime: { value: 0 }, uC: { value: new THREE.Color(col) }, uPh: { value: i * 1.9 } };
      const v = (body) => `uniform float uTime,uPh;varying vec3 vN,vV;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;float b=sin(uTime*2.+uPh);${body}vec4 m=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*normal);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`;
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ uniforms: u, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: v('float e=smoothstep(.6,-.1,p.y);p.xz*=1.+b*.16*e;p.y*=1.-b*.1;p.y+=sin(atan(p.z,p.x)*8.)*.025*e;'), fragmentShader: 'uniform float uTime;uniform vec3 uC;varying vec3 vN,vV;varying vec2 vUv;void main(){float f=pow(max(0.,1.-abs(dot(vN,vV))),1.6);float st=pow(.5+.5*sin(vUv.x*6.283*16.),6.)*.35;gl_FragColor=vec4(uC*(f*1.15+.16+st*.5)+vec3(1.)*pow(f,4.)*.6,1.);}' }));
      g.add(bell);
      for (let j = 0; j < 11; j++) { const a = (j / 11) * 6.283, L = j % 3 === 0 ? 2.1 : 1.4, rg = new THREE.PlaneGeometry(j % 3 === 0 ? 0.13 : 0.045, L, 1, 22); rg.translate(0, -L / 2, 0); const t = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: { ...u, uA: { value: a } }, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: v('float q=1.-uv.y;p.x+=sin(q*5.-uTime*2.6+uPh+position.y)*.2*q;p.z+=cos(q*4.2-uTime*2.1+uPh*2.)*.16*q;'), fragmentShader: 'uniform vec3 uC;varying vec2 vUv;varying vec3 vN,vV;void main(){gl_FragColor=vec4(uC*(.2+.8*vUv.y)*.75,1.);}' })); t.position.set(Math.cos(a) * 0.38, -0.04, Math.sin(a) * 0.38); g.add(t); }
      g.scale.setScalar(s); g.userData = { x: x * (W / 7.5), y, z, i }; root.add(g); return g;
    });

    // Cardumen que rodea la perla
    const NF = 130, fg = new THREE.InstancedBufferGeometry(), fp = [], fi = [], sec = [[0.5, 0.02], [0.34, 0.12], [0.1, 0.17], [-0.16, 0.12], [-0.34, 0.035]];
    sec.forEach(([x, h]) => { for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) fp.push(x, b * h, a * h * 0.45); });
    for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4); fi.push(a, a + 4, b, b, a + 4, b + 4); }
    const tb = fp.length / 3; fp.push(-0.32, 0, 0, -0.56, 0.19, 0, -0.5, 0, 0, -0.56, -0.19, 0, 0.06, 0.15, 0, -0.1, 0.29, 0, -0.14, 0.12, 0); fi.push(tb, tb + 1, tb + 2, tb, tb + 2, tb + 3, tb + 4, tb + 5, tb + 6);
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi); const sd = new Float32Array(NF * 4), r = ctx.rnd; for (let i = 0; i < sd.length; i++) sd[i] = r(); fg.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4)); fg.instanceCount = NF;
    const fish = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uP: { value: 0 }, uCy: { value: CY }, uR: { value: 3.0 * k } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 aS;uniform float uTime,uP,uCy,uR;varying vec3 vC;varying float vY;
        vec3 path(float t){float g=floor(aS.x*3.);float a=g*2.094+(aS.y-.5)*1.5+t*(.62+g*.06);float r=uR*(1.+(aS.z-.5)*.26)+sin(t*.8+g)*.12;vec3 p=vec3(cos(a)*r,sin(a*2.+g)*.5+(aS.w-.5)*1.05,sin(a)*r*.85);float c=cos(.42),s=sin(.42);p.xy=mat2(c,s,-s,c)*p.xy;p.y+=uCy-smoothstep(0.,1.6,p.z)*1.5;p.x+=(1.-uP)*9.*(g-.7);return p;}
        void main(){float t=uTime+aS.w*.3;vec3 a=path(t),f=normalize(path(t+.05)-a),u=vec3(0.,1.,0.),s=normalize(cross(f,u));u=cross(s,f);vec3 p=position;p.z+=sin(uTime*11.+aS.x*40.-p.x*6.)*.09*(.55-p.x);float sc=.27+.2*aS.z;vC=mix(mix(vec3(1.,.72,.25),vec3(1.,.42,.5),step(.66,aS.x)),vec3(.35,.9,1.),step(aS.x,.33));vY=position.y*4.;gl_Position=projectionMatrix*modelViewMatrix*vec4(a+(f*p.x+u*p.y+s*p.z)*sc,1.);}`,
      fragmentShader: 'varying vec3 vC;varying float vY;void main(){vec3 c=mix(vC*.55,vC*1.15+.12,smoothstep(-.6,.6,vY));c+=vec3(1.)*smoothstep(.12,.0,abs(vY-.08))*.35;gl_FragColor=vec4(c,1.);}' }));
    fish.frustumCulled = false; root.add(fish);

    // Corales a los lados
    const cs = 3 * k, coral = reliefCutout(A.coral, A.coralD, { size: 1, relief: 0.4, metalness: 0, roughness: 0.6, envMapIntensity: 0.8 }), sway = addPose(coral.material, { vertex: 'float w=smoothstep(.35,1.,P.y);transformed.x+=w*sin(uPoseT*1.5+P.x*5.)*.035;transformed.z+=w*cos(uPoseT*1.2+P.x*7.)*.03;' }, 'coral'); for (const s of [-1, 1]) { const c = coral.clone(true); c.scale.set(cs * s, cs, cs); const g = new THREE.Group(); g.add(c); g.position.set(s * W * 0.45, -3.55, 0.9); g.rotation.y = s * -0.35; g.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; }); root.add(g); }
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(40, 20, 1, 1), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_NOISE}${caustic} uniform float uTime;varying vec2 vP;void main(){float n=fbm(vP*vec2(1.2,3.));vec3 c=mix(vec3(.02,.13,.22),vec3(.16,.42,.5),n)+vec3(.5,1.,.9)*pow(cs(vP*.9,uTime*.7),1.7)*.9;gl_FragColor=vec4(c,.92*smoothstep(10.,4.,abs(vP.y)));}` })); sand.rotation.x = -Math.PI / 2; sand.position.set(0, -4.7, -2); sand.renderOrder = -3; root.add(sand);

    const bubbles = motes({ count: 150, box: [12, 14, 8], center: [0, 0, 1], vel: [0.05, 1.15, 0], size: [0.06, 0.34], colors: [0xc8fff8, 0xffffff, 0x9fe0ff], gain: 0.9, shape: 'bubble', sway: 0.35, twinkle: 0.1 });
    const plank = motes({ count: 140, box: [13, 13, 9], vel: [0.12, 0.06, 0], size: [0.02, 0.07], colors: [0xa8fff0, 0xffffff], gain: 1.2, shape: 'dot' });
    const L0 = { t: OPEN + 0.25, p: [0, by + 0.6, 0.5], n: 190, w: 4, h: 0.6, st: 0.9 }, jet = burst({ emitters: [L0, { t: RISE, p: [0, CY - 1, 0.6], n: 80, w: 2, h: 1, st: 0.5 }], dir: [0, 1, 0.2], spread: 0.55, speed: [2, 7], gravity: 1.5, drag: 0.9, life: [1, 2.6], size: [0.08, 0.42], colors: [0xe0fffa, 0xffffff], gain: 1, shape: 'bubble' });
    const pop = burst({ emitters: [{ t: PHOTO, p: [0, CY, 1.4], n: 170 }], speed: [2, 8], gravity: -1, drag: 2, life: [0.6, 1.8], size: [0.05, 0.2], colors: [0xffffff, 0xffb8dc, 0x9ffcf0], gain: 1.8, shape: 'star' });
    const ring = shockRing({ color: 0xa8fff4, size: 13, gain: 1.2 }); ring.position.set(0, CY, 0.8); root.add(bubbles, plank, jet, pop, ring);

    // Nombre nacarado: cada letra sube dentro de una burbuja
    const nm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.12, vertexColors: true, envMapIntensity: 1.35, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520], emissive: 0x064a70, emissiveIntensity: 0.3 });
    const name = letters3D(splitName(person.name, Math.round(12 * Math.min(1, W / 7.2))), { font: fonts.Baloo2, material: nm, gradient: ['#12c4d8', '#8ff6ec', '#ffffff', '#ffe0ee'], size: 1.4, depth: 0.42, bevel: 0.1, bevelSeg: 5, maxW: W * 0.79, maxH: 1.25 });
    name.position.set(0, -2.74, 2); const shade = footShade({ y: -3.4, color: 0x00182c, alpha: 0.85, z: 1.5 }); // El rótulo va delante de la valva abierta: mismo sitio en pantalla, más cerca de la cámara
    const foot = new THREE.Group(); foot.scale.setScalar(0.72); foot.position.z = 18.66 * 0.28; foot.add(name, shade); root.add(foot);
    const L = name.userData.letters, at = (i) => NAME + i * 0.1, bg = new THREE.SphereGeometry(1, 20, 14), bms = L.map((l) => { const m = new THREE.Mesh(bg, film.material.clone()); m.material.uniforms.uMilk.value = 0; m.renderOrder = 20; name.add(m); return m; });
    const pops = burst({ emitters: L.map((l) => ({ t: at(l.i) + 1.0, p: [l.x, -2.74 + l.y, 2.4], n: 12 })), speed: [1.2, 3.4], gravity: 0.5, life: [0.3, 0.8], size: [0.05, 0.16], colors: [0xffffff, 0xa8fff4], gain: 1.4, shape: 'bubble' }); foot.add(pops);
    const lvl = new THREE.Group(), word = letters3D('NIVEL', { font: fonts.Baloo2, material: nm, gradient: ['#8ff4ea', '#ffffff'], size: 0.5, depth: 0.14, bevel: 0.03, maxW: 1.9, maxH: 0.36 }), num = counter3D({ font: fonts.Baloo2, material: nm, gradient: ['#ff9ac8', '#ffe2ee', '#ffffff'], size: 0.95, depth: 0.28, bevel: 0.07 });
    word.position.x = -0.72; num.position.x = 0.82; lvl.add(word, num); lvl.position.set(0, -3.82, 2); foot.add(lvl);

    return {
      update(t, rig) {
        const o = seg(t, OPEN, OPEN + 1.5, E.io3), rise = seg(t, RISE, PHOTO, E.io3), hold = Math.max(0, t - 8);
        rig.x = Math.sin(t * 0.36) * lerp(0.5, 0.85, seg(t, 3, 6)); rig.y = lerp(3.4, 0, seg(t, 0, 3.4, E.io3)) + Math.sin(hold * 0.4) * 0.2; rig.ly = lerp(-0.6, 0, seg(t, 0.8, 4)); rig.z = lerp(-3.6, 0, seg(t, 1.4, 4.4, E.io3)) - Math.sin(hold * 0.33) * 0.35; rig.roll = Math.sin(t * 0.5) * 0.012; rig.shake = hit(t, OPEN, 3) * 0.25;
        ctx.fx.uFlash.value = hit(t, PHOTO, 9) * 0.14; ctx.fx.uFlashC.value.set(0xd8fff8); plate.userData.u.uBright.value = lerp(0.5, 0.78, seg(t, 0, 3)); shafts.material.uniforms.uAlpha.value = 0.55 + 0.35 * o;
        // La valva de enfrente se abate; la de atrás se reclina un poco
        const tremble = Math.sin(t * 40) * 0.012 * seg(t, 1.1, OPEN) * (t < OPEN);
        backS.rotation.x = lerp(0.1, -0.16, o) + Math.sin(t * 0.9) * 0.012; frontS.rotation.x = lerp(-0.06, 1.72, o) + tremble; frontS.position.y = by - o * 0.15; const intro = seg(t, 0, 0.9, E.out3); backS.scale.setScalar(lerp(0.9, 1, intro)); frontS.scale.setScalar(lerp(0.9, 1, intro));
        inGlow.material.uniforms.uAlpha.value = o * (0.7 + 0.12 * Math.sin(t * 1.8)) + hit(t, RISE, 1.5) * 0.7; pearlL.intensity = o * 3.2 + hit(t, PHOTO, 2) * 6; pearlL.position.set(0, bub.position.y, 1.8);
        bub.visible = t > OPEN + 0.1; bub.position.set(Math.sin(t * 0.9) * 0.06, lerp(by + 1.0, CY, rise) + Math.sin(t * 1.35) * 0.09, lerp(-0.45, 0.85, rise)); bub.scale.setScalar(lerp(0.42, 1, rise) * (1 + hit(t, PHOTO, 5) * 0.1 * Math.cos((t - PHOTO) * 22)));
        const p = seg(t, PHOTO - 0.1, PHOTO + 0.6); film.material.uniforms.uMilk.value = 1 - p; ph.visible = p > 0; ph.userData.u.uReveal.value = p; ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6) % 4.4) / 1.1);
        ring.userData.at(t, PHOTO, 1); shade.material.uniforms.uAlpha.value = 0.85 * seg(t, NAME - 0.3, NAME + 0.7);
        for (const g of jellies) { const d = g.userData, b = Math.sin(t * 2 + d.i * 1.9); g.position.set(d.x + Math.sin(t * 0.35 + d.i * 2) * 0.35, d.y - (1 - seg(t, 0.4 + d.i * 0.3, 3.6 + d.i * 0.3, E.out2)) * 7 + Math.sin(t * 0.5 + d.i) * 0.3 + b * 0.06, d.z); g.rotation.z = Math.sin(t * 0.45 + d.i * 1.3) * 0.2; }
        sway.uPoseT.value = t; fish.material.uniforms.uP.value = seg(t, 2.6, 5, E.out3); fish.visible = t > 2.4;
        for (const l of L) { const a = at(l.i), q = seg(t, a, a + 1, E.out3), b = bms[l.i], done = seg(t, a + 0.96, a + 1.06, E.lin); l.holder.visible = t > a; const y = l.y - (1 - q) * 5 + Math.sin(t * 1.5 + l.i * 0.6) * 0.045, x = l.x + Math.sin((1 - q) * 6 + l.i) * 0.6 * (1 - q); l.holder.position.set(x, y, 0); l.holder.rotation.set(0, (1 - q) * 2.2, (1 - q) * 0.6); const s = 0.55 + 0.45 * q + hit(t, a + 1, 8) * 0.18; l.holder.scale.setScalar(s); b.visible = t > a && done < 1; b.position.set(x, y, 0.1); b.scale.setScalar(Math.max(0.4, l.w * 0.8) * (1 + done * 0.3)); b.material.uniforms.uTime.value = t; }
        const lv = seg(t, NAME + 1.3, NAME + 1.9, E.outBack); lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv)); num.userData.set(Math.max(1, Math.round(person.level * seg(t, NAME + 1.35, NAME + 2.2, E.out3))));
      },
      dispose() { num.userData.dispose(); }
    };
  }
};
