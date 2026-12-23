// Bosque de los Cuervos: el ojo de un cuervo con la luna dentro; grazna, alza el vuelo y lo seguimos de lado entre los árboles hasta el claro, donde la bandada destapa la foto dentro de un aro de espinas y el cuervo se posa junto al nombre.
import { THREE, E, seg, hit, lerp, clamp01, springy, drift, glance, letters3D, splitName, seeded, motes, burst, addSelf, footShade, GLSL_NOISE } from '../kit.js';
import { worldPlate } from '../stage.js';
import { screenLayer, sprite } from '../fx2d.js';
import { statRow } from '../top.js';
import { letterSkin, bramble, dot, vert } from '../letras.js';
import { frames, flockOf } from '../fotogramas.js';
import { CLIPS } from '../clips.js';

const BLINK = 0.95, CAW = 1.75, FLY = 2.45, SLOW = 3.75, CLEAR = 5.6, MOON = 6.6, NAME = 8.2, PERCH = 9.0, LEVEL = 9.9, EYES = 13.477, MY = 1.45;

export default {
  id: 'cuervos', name: 'Bosque de los Cuervos', tag: 'Persigue al cuervo entre los árboles; la bandada destapa tu foto bajo la luna', emoji: '🌕', colors: ['#0c1822', '#b7d3e6', '#8f1420'], len: 18, bye: 1.9, beat: { at: EYES, every: 6.8768, song: 13.7536, len: 1.6, from: 11.4 },
  fonts: ['Cinzel', 'PlayfairDisplay'],
  assets: { bg: 'cuervos_bg.webp', bgD: ['cuervos_bg_d.webp', { data: true }], eye: 'cuervos_ojo.webp', moon: 'cuervos_luna.webp', far: 'cuervos_lejos.webp', t1: 'cuervos_arbol1.webp', t2: 'cuervos_arbol2.webp', branch: 'cuervos_rama.webp', fly: 'cuervos_aleteo.webp', mini: 'cuervos_mini.webp', land: 'cuervos_posa.webp', idle: 'cuervos_quieto.webp' },
  background: 0x05090d, bloom: { strength: 0.34, radius: 0.7, threshold: 0.92 }, look: { exposure: 1.02, vig: 0.5, grain: 0.05, ca: 0.0012, sat: 0.95, con: 1.1, shadow: 0x020710 },
  top: { x: 2.35, y: 3.5, z: 2, s: 0.8, at: LEVEL + 0.25, accent: 0x5a0d18 },
  warm: [1.2, 3.2, 4.6, 6.8, 9.6, 12],
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.08, W / 7), D = view.dist, H2 = view.w * 0.5, wide = view.w > 8.6, rnd = seeded(19);
    ctx.env({ base: 0x0a141c, lights: [{ p: [0, 6, -10], w: 9, h: 9, color: 0xd6ecff, gain: 6 }, { p: [-11, 4, 5], w: 3, h: 9, color: 0x9cc4e6, gain: 4 }, { p: [11, 1, 5], w: 2, h: 9, color: 0x4f7ea4, gain: 3 }] });
    const moonL = new THREE.DirectionalLight(0xcfe6ff, 2.6); moonL.position.set(1, 7, -8); const fill = new THREE.DirectionalLight(0x6fa0c8, 0.9); fill.position.set(-3, 2, 9); root.add(moonL, fill);

    // ---- El claro. La luna vive dentro del cuadro: detrás de las ramas y de la niebla, nunca por delante
    const PZ = -13, OFF = -0.02, MG = 1.2, side = Math.max(view.w, view.h) * ((D - PZ) / D) * MG, MR = Math.min(3.5, view.w * 0.5), uvAt = (x, y) => new THREE.Vector3((x * (D - PZ)) / D / side + 0.5, (y * (D - PZ)) / D / side + 0.5 - OFF, (MR * (D - PZ)) / D / side);
    const far = worldPlate(ctx, A.bg, A.bgD, { z: PZ, relief: 4, margin: MG, offY: OFF, uniforms: { uMoonT: { value: A.moon }, uMc: { value: uvAt(0, MY + 0.55) }, uLit: { value: 1 }, uFog: { value: 1 }, uBolt: { value: 0 }, uDim: { value: 1 } },
      fx: `float L0=dot(c,vec3(.33));vec2 mq=(uv-uMc.xy)/uMc.z;float mr=length(mq);float sky=smoothstep(0.004,0.012,L0)*(1.-smoothstep(.16,.34,vD));vec3 mo=texture2D(uMoonT,mq*.5*1.0+.5).rgb;mo=pow(mo,vec3(1.15))*vec3(.80,.92,1.)*.74*uLit;
        float cl=smoothstep(.42,.80,fbm(vec2(mq.x*1.1-uTime*.07,mq.y*3.2+2.))*.75+.25*vn(vec2(mq.x*2.-uTime*.11,mq.y*7.)));c+=vec3(.16,.26,.34)*exp(-max(0.,mr-1.)*2.6)*sky*uLit*.9;c=mix(c,mix(mo,vec3(.085,.135,.17)+mo*.25,cl*.8),smoothstep(1.,.985,mr)*sky);
        float n=fbm(uv*vec2(3.,5.)+vec2(uTime*.05,0.));float low=smoothstep(.62,.12,uv.y);c+=vec3(.10,.19,.25)*n*low*.75*uFog;c*=uDim;c+=vec3(.55,.72,.95)*uBolt*(.25+1.4*dot(c,vec3(.33)))*smoothstep(.1,.9,uv.y);` });

    // ---- Primer plano: el ojo con la luna reflejada. Parpadea con su membrana, mira y se le eriza la pluma
    const eyeS = Math.max(view.w, view.h) * 1.2, eyeM = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: A.eye }, uTime: { value: 0 }, uBlink: { value: 0 }, uLook: { value: new THREE.Vector2() }, uRuff: { value: 0 }, uAlpha: { value: 1 }, uRed: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uBlink,uRuff,uAlpha,uRed;uniform vec2 uLook;varying vec2 vUv;
        void main(){vec2 uv=vUv,E=vec2(.4615,.548);vec2 e=(uv-E)/vec2(.058,.058);float r=length(e);
          float fe=smoothstep(1.2,2.6,r);uv+=(vec2(vn(uv*vec2(26.,14.)+uTime*.8),vn(uv*vec2(15.,24.)-uTime*.7))-.5)*(.003+.013*uRuff)*fe;
          float ey=smoothstep(1.02,.8,r);uv-=uLook*.016*ey;
          vec3 c=texture2D(uMap,uv).rgb;c*=1.18;c+=vec3(.5,.07,.05)*uRed*ey*(.25+dot(c,vec3(.4)));
          float top=1.25-uBlink*2.5,bot=-1.25+uBlink*.35,lid=max(smoothstep(top-.05,top+.05,e.y+.22*e.x*e.x),smoothstep(bot+.05,bot-.05,e.y-.15*e.x*e.x))*smoothstep(1.24,1.12,r)*step(.02,uBlink);
          vec3 lc=vec3(.035,.045,.065)*(1.+1.6*smoothstep(-.9,.9,e.y))+vec3(.16,.2,.28)*smoothstep(.14,.0,abs(e.y+.22*e.x*e.x-top-.05))*.7+.02*sin(e.y*26.+e.x*3.);c=mix(c,lc,lid);
          c*=mix(.55,1.,smoothstep(1.05,.2,length(vUv-vec2(.5,.52))));gl_FragColor=vec4(c,uAlpha);}` }), eye = new THREE.Mesh(new THREE.PlaneGeometry(eyeS, eyeS), eyeM); eye.renderOrder = 40; root.add(eye);

    // ---- La persecución: capas del bosque que corren a distinta velocidad, con la luna quieta al fondo
    const runG = new THREE.Group(); root.add(runG);
    const sky = screenLayer(ctx, `vec2 q=p;vec3 s=mix(vec3(.075,.135,.165),vec3(.028,.058,.080),smoothstep(-.5,1.,q.y));vec2 m=(q-uMo.xy)/uMo.z;float r=length(m);vec3 mo=texture2D(uMoonT,m*.5*1.0+.5).rgb*vec3(.90,.97,1.);s+=vec3(.20,.31,.39)*exp(-max(0.,r-1.)*1.7);s=mix(s,mo*1.02+.02,smoothstep(1.,.988,r));
      float cl=smoothstep(.45,.85,fbm(vec2(q.x*1.1+uS*.012,q.y*3.4+4.)));s=mix(s,vec3(.075,.125,.155),cl*.62);
      for(int i=0;i<2;i++){float f=float(i),sc=mix(1.,1.65,f);vec2 u=vec2((q.x+uS*mix(.05,.13,f))/(4.*sc)+f*.37,(q.y+mix(.98,1.10,f))/(2.*sc));vec3 t=texture2D(uFar,vec2(abs(fract(u.x)*2.-1.),clamp(u.y,.01,.99))).rgb;float L=dot(t,vec3(.33)),op=(1.-smoothstep(0.018,0.05,L))*step(u.y,.99);s=mix(s,mix(t*.75,vec3(.055,.10,.13),mix(.55,.12,f)),op*mix(.8,.96,f));s=mix(s,vec3(.10,.165,.20),smoothstep(.10,-.95,q.y)*mix(.42,.30,f)*(.6+.6*fbm(vec2(q.x*1.6+uS*mix(.09,.2,f),q.y*2.+f*5.))));}
      o=vec4(s,1.);`, { uMoonT: A.moon, uFar: A.far, uMo: new THREE.Vector3(0.12, 0.26, 0.62), uS: 0 }, { order: -40 });
    const TR = Array.from({ length: 9 }, (_, i) => { const d = i / 8, tex = i % 5 === 2 ? A.t2 : A.t1, h = lerp(8.5, 15, d) * (0.85 + rnd() * 0.3), m = sprite(tex, { h, order: -30 + i, alphaTest: 0.02 }); m.material.color.setRGB(lerp(0.62, 0.10, d), lerp(0.82, 0.14, d), lerp(0.94, 0.18, d)); m.position.set(0, h * 0.5 - lerp(5.1, 6.6, d), lerp(-7, -1.2, d)); if (rnd() < 0.5) m.scale.x = -1; runG.add(m); return { m, x0: rnd() * 40, v: lerp(5, 13.5, d), span: Math.max(26, view.w * 1.9 + 12) }; });
    const near = screenLayer(ctx, `float a=0.;for(int i=0;i<4;i++){float f=float(i);float sp=5.2+f*.5,x=mod(f*2.9+f*f*.7-uS*.27,sp*1.5+uAsp*2.)-sp*.75-uAsp+.35*sin(p.y*1.7+f*3.)*.12;float w=.10+.05*sin(f*5.)+.03*vn(vec2(p.y*3.,f*9.)),b=.03+uV*.10;a=max(a,smoothstep(w+b,w-b,abs(p.x-x)));}float g=smoothstep(-.72,-1.15,p.y+.10*fbm(vec2(p.x*2.+uS*.29,3.)));o=vec4(mix(vec3(.004,.008,.012),vec3(.05,.09,.115),g*.7),max(a*.97,g*.85));`, { uS: 0, uV: 1 }, { order: 30 });
    const rv = frames(A.fly, CLIPS.cv_vuelo, { h: 6.4 * k, order: 20, depthTest: false }); rv.userData.u.uTint.value.set(0.86, 0.98, 1.1); rv.userData.u.uSat.value = 0.22; rv.userData.u.uGain.value = 1.05; rv.userData.u.uRim.value.set(0.22, 0.33, 0.42); rv.userData.u.uRimD.value.set(0.35, 0.9); rv.userData.u.uRimW.value = 1.5; root.add(rv);
    const pals = flockOf(A.fly, CLIPS.cv_vuelo, 4, { h: 3.2 * k, order: 10, color: 0x070c12, shade: 0.55 }), specks = flockOf(A.mini, CLIPS.cv_mini, 22, { h: 0.8, order: -34, color: 0x04080c, shade: 0.94 }); pals.material.depthTest = specks.material.depthTest = false; root.add(pals, specks);
    // Tiempo propio del vuelo: cámara lenta justo cuando cruza por delante de la luna
    const TS = []; { let a = 0; for (let i = 0; i <= 240; i++) { const t = FLY - 0.3 + (i / 240) * (CLEAR - FLY + 0.8); TS.push(a); a += ((CLEAR - FLY + 0.8) / 240) * (1 - 0.68 * seg(t, SLOW - 0.35, SLOW + 0.1) * (1 - seg(t, SLOW + 0.65, SLOW + 1.15))); } } const tau = (t) => { const x = clamp01((t - FLY + 0.3) / (CLEAR - FLY + 0.8)) * 240, i = Math.min(239, Math.floor(x)); return lerp(TS[i], TS[i + 1], x - i); };
    { const Sm = tau(SLOW + 0.3) * 24 + 3; for (const r of TR) { const q = ((((r.x0 - Sm * r.v * 0.085) % r.span) + r.span) % r.span) - r.span * 0.5; if (Math.abs(q) < 4.6) r.x0 += (q < 0 ? -1 : 1) * (4.6 - Math.abs(q)); } } // que ningún tronco tape la luna en la cámara lenta
    // Transición: cuervos enormes que pasan rozando la cámara
    const swarm = flockOf(A.fly, CLIPS.cv_vuelo, 7, { h: 1, order: 72, color: 0x010305, shade: 0.97 }), dip = screenLayer(ctx, 'o=vec4(.004,.007,.011,uK);', { uK: 0 }, { order: 71 }); swarm.material.depthTest = false; root.add(swarm);

    // Ojos que miran desde lo oscuro
    const EN = 13, eg = new THREE.InstancedBufferGeometry(); { const b = new THREE.PlaneGeometry(1, 1); eg.index = b.index; eg.setAttribute('position', b.attributes.position); eg.setAttribute('uv', b.attributes.uv); const o = new Float32Array(EN * 4); for (let i = 0; i < EN; i++) { const s = i % 2 ? 1 : -1; o.set([s * (1.7 + rnd() * (H2 - 1.2)), -1.4 + rnd() * 5.6 - (i % 3) * 0.6, 0.32 + rnd() * 0.3, rnd()], i * 4); } eg.setAttribute('aE', new THREE.InstancedBufferAttribute(o, 4)); eg.instanceCount = EN; }
    const eyes = new THREE.Mesh(eg, new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uOn: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aE;varying vec2 vUv;varying float vS;void main(){vUv=uv*2.-1.;vS=aE.w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*vec3(aE.z*1.5,aE.z*.62,1.)+vec3(aE.xy,0.),1.);}', fragmentShader: 'uniform float uTime,uOn;varying vec2 vUv;varying float vS;void main(){float on=smoothstep(vS*.6,vS*.6+.12,uOn);float bl=smoothstep(.0,.06,abs(fract(uTime*.31+vS)-.5)*.2+.0);float o=on*mix(.05,1.,bl);vec2 q=vec2(abs(vUv.x)-.5,vUv.y);q=mat2(.94,-.34,.34,.94)*q;float d=length(q*vec2(2.6,2.2/max(.04,o)));float a=smoothstep(1.,.55,d);float pu=smoothstep(.13,.05,abs(q.x))*smoothstep(1.,.7,d);vec3 c=mix(vec3(1.,.16,.05),vec3(1.,.78,.35),smoothstep(.8,.1,d))*1.7*a*(1.-pu*.92);c+=vec3(.8,.08,.03)*exp(-d*1.6)*.35*on;gl_FragColor=vec4(c*on,a);}' })); eyes.position.z = -4.5; eyes.renderOrder = 7; eyes.frustumCulled = false; root.add(eyes);

    // ---- El aro de espinas y la foto, que lo llena de lado a lado
    const PR = 1.98 * k, moon = new THREE.Group(); moon.position.set(0, MY, -0.9); root.add(moon);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(PR * 1.07, 96), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uMap: { value: photo.texture }, uShow: { value: 0 }, uLit: { value: 1 }, uOn: { value: 1 } }, transparent: true,
      vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uShow,uLit,uOn;varying vec2 vP;
        void main(){float r=length(vP),a=atan(vP.y,vP.x);vec3 ph=texture2D(uMap,vP*.5+.5).rgb;float g=dot(ph,vec3(.3,.59,.11));
          vec3 dk=vec3(.010,.018,.026)+vec3(.05,.09,.12)*pow(fbm(vec2(a*1.6+r*3.-uTime*.8,r*4.-uTime*.5)),2.)*1.3;float n=fbm(vP*3.4+vec2(0.,7.))*.8+r*.25;float q=uShow*1.35-.12,rv=smoothstep(n-.05,n+.05,q);
          vec3 c=mix(dk,mix(vec3(g)*vec3(.80,.92,1.05)*1.15,ph*1.03,smoothstep(.55,1.,uShow)),rv);c+=vec3(.7,.88,1.)*smoothstep(.08,0.,abs(q-n))*step(uShow,.99)*step(.01,uShow)*.8;c*=1.-.62*smoothstep(.80,1.02,r);c*=uLit;gl_FragColor=vec4(c,smoothstep(1.,.985,r)*uOn);}` })); disc.renderOrder = 5; moon.add(disc);
    const thornM = new THREE.MeshStandardMaterial({ color: 0x141b22, roughness: 0.7, metalness: 0.2, envMapIntensity: 1.4 }), wreath = new THREE.Group(); wreath.position.z = 0.25; moon.add(wreath);
    for (let j = 0; j < 4; j++) { const pts = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2, r = PR * (1.06 + 0.07 * Math.sin(a * (5 + j) + j * 1.7)); return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.13 * Math.cos(a * (5 + j) + j * 2.3)); }), cv = new THREE.CatmullRomCurve3(pts, true), g = new THREE.TubeGeometry(cv, 260, 0.05 - j * 0.006, 6, true); const m = new THREE.Mesh(g, thornM); wreath.add(m); const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.26, 5), thornM, 34), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(); for (let i = 0; i < 34; i++) { const u = (i + rnd()) / 34, p = cv.getPointAt(u % 1); v.copy(p).normalize().multiplyScalar(rnd() < 0.72 ? 1 : -0.4).add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() * 0.7)).normalize(); q.setFromUnitVectors(up, v); M4.compose(p.addScaledVector(v, 0.1), q, new THREE.Vector3(1, 0.7 + rnd() * 0.7, 1)); spikes.setMatrixAt(i, M4); } spikes.frustumCulled = false; wreath.add(spikes); }
    // Bandada del claro: cada ave usa el aleteo real, mira hacia donde vuela y se inclina en la curva
    const FN = 78, flock = flockOf(A.mini, CLIPS.cv_mini, FN, { h: 1, order: 9, color: 0x060b11, shade: 0.8 }), FB = Array.from({ length: FN }, (_, i) => ({ a: rnd() * 6.283, r: rnd(), v: 0.8 + rnd() * 0.55, h: rnd() - 0.5, s: 0.95 + rnd() * 0.75, f: rnd() * 22, w: rnd(), stay: i < 15, z: rnd() * 6.28 })); flock.material.depthTest = false; root.add(flock);
    const flyAt = (b, t, inn, open, out, o) => { const a = b.a + t * b.v * (b.stay ? 0.62 : 1.45) * (1 - 0.4 * open), R0 = lerp(PR * (0.2 + 0.95 * b.r), PR * (1.15 + 1.5 * b.r), open), R = (b.stay ? lerp(R0, lerp(PR * 1.5, Math.max(PR * 2.1, H2 * 0.95), b.r), out) : R0 * (1 + out * out * 5)) * (1 + 3.2 * (1 - inn) ** 2); o.x = Math.cos(a) * R; o.y = MY + Math.sin(a) * R * (b.stay ? lerp(0.8, 0.5, out) : 0.8) + b.h * PR * 0.9 + (b.stay ? out * PR * 0.7 : 0) + Math.sin(t * 1.3 + b.z) * 0.15; o.z = Math.sin(a + b.z) * 1.5 - (b.stay ? out * 2.5 : 0); return o; }, oA = {}, oB = {};

    // ---- El cuervo que se posa: frena, estira las patas, pliega las alas y luego vive en la rama
    const cl = CLIPS.cv_posa2, cq = CLIPS.cv_quieto, BH = 2.0 * k, mkR = (tex, c, order) => { const f = frames(tex, c, { h: c.H * BH, fps: c.fps, order, depthTest: false }); f.userData.u.uTint.value.set(0.88, 0.98, 1.08); f.userData.u.uSat.value = 0.3; f.userData.u.uGain.value = 1.5; f.userData.u.uRim.value.set(0.24, 0.35, 0.45); f.userData.u.uRimW.value = 1.6; root.add(f); return f; }, seat = (m, c, x, y, z, flip, s = 1) => { m.scale.set(flip * s, s, 1); m.position.set(x + (0.5 - c.cx) * m.userData.w * s * flip, y + (0.5 - c.foot) * m.userData.h * s, z); };
    // Vida en la rama: gira la cabeza, te mira un rato, vuelve a su postura; cuando toca, se agacha y grazna
    const rest = (t, c) => { if (c > 0 && c < 2) return Math.min(cq.n - 1, cq.grazna + c * cq.fps); const q = ((t % 5.4) + 5.4) % 5.4; return q < 1.7 ? lerp(80, 89.9, E.io(q / 1.7)) : q < 2.3 ? lerp(0, 14, E.io((q - 1.7) / 0.6)) : q < 4.6 ? lerp(14, 34, E.io((q - 2.3) / 2.3)) : lerp(34, 42, E.io((q - 4.6) / 0.8)); };
    const perches = [{ x: Math.min(H2 - 1.25 * k, W * 0.5 + 1.1), y: -1.22, at: PERCH, flip: -1, o: 21 }, ...(wide ? [{ x: -Math.min(H2 - 2.1, W * 0.5 + 2.2), y: 2.35, at: CLEAR + 1.9, flip: 1, o: 21, s: 0.85 }] : [])].map((p) => ({ ...p, a: mkR(A.land, cl, p.o), b: mkR(A.idle, cq, p.o) }));

    // ---- Ramas que enmarcan, árboles a los lados en pantallas anchas, plumas que caen
    const mkB = (w, o) => { const b = sprite(A.branch, { w, order: o }); b.material.color.setScalar(wide ? 1.25 : 0.62); root.add(b); return b; }, BW = wide ? 1.5 : 1, bL = mkB((wide ? 8.4 : 6.8) * k, 4), bR = mkB(6.2 * k * BW, 4), flank = wide ? [-1, 1].map((s) => { const m = sprite(s < 0 ? A.t1 : A.t2, { h: 10.5, order: 2, depthTest: false }); m.material.color.setScalar(0.6); m.position.set(s * (H2 + 0.2) * 1.15, 0.1, -2.6); m.scale.x = s < 0 ? 1 : -1; root.add(m); return m; }) : [];
    const FE = 26, featherG = new THREE.InstancedBufferGeometry(); { const b = new THREE.PlaneGeometry(0.34, 1, 2, 8); featherG.index = b.index; featherG.setAttribute('position', b.attributes.position); featherG.setAttribute('uv', b.attributes.uv); const o = new Float32Array(FE * 4); for (let i = 0; i < FE; i++) o.set([rnd(), rnd(), rnd(), rnd()], i * 4); featherG.setAttribute('aA', new THREE.InstancedBufferAttribute(o, 4)); featherG.instanceCount = FE; }
    const feathers = new THREE.Mesh(featherG, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uW: { value: view.w } }, vertexShader: `attribute vec4 aA;uniform float uTime,uW;varying vec2 vUv;varying float vL;mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
      void main(){vUv=uv;vec3 p=position*(.45+.5*aA.w);p.z+=p.y*p.y*.5;float t=uTime*(.55+.3*aA.y)+aA.x*20.;float sw=sin(t*1.7);p=rz(sw*.9+aA.z*6.)*rx(1.1+sin(t*1.3)*.5)*p;vL=.6+.4*sw;vec3 c=vec3((aA.x-.5)*uW*1.2+sw*.7,6.2-mod(t*1.15+aA.y*13.,13.),(aA.z-.3)*5.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p+c,1.);}`,
      fragmentShader: 'uniform float uAlpha;varying vec2 vUv;varying float vL;void main(){vec2 p=vUv*2.-1.;float w=.8*pow(max(0.,1.-pow(abs(p.y*.98+.05),2.6)),.7)*(.55+.45*smoothstep(1.,-.4,p.y));float br=.10*sin(p.y*46.-abs(p.x)*16.);float a=smoothstep(w,w-.14,abs(p.x)+br*.5);float ra=smoothstep(.07,.02,abs(p.x));a=max(a*step(-.72,p.y),ra*step(p.y,.9));if(a<.05)discard;vec3 c=mix(vec3(.012,.018,.028),vec3(.16,.22,.32),.5*smoothstep(.0,.9,abs(p.x)/w)*vL+ra*.35);gl_FragColor=vec4(c,a*uAlpha);}' })); feathers.frustumCulled = false; feathers.renderOrder = 4; root.add(feathers);
    const mist = motes({ count: 120, box: [13, 12, 8], center: [0, 0, 1], vel: [0.18, 0.12, 0], size: [0.03, 0.11], colors: [0xbfe0ff, 0x7fb0d8], gain: 0.8, twinkle: 0.8 }); root.add(mist);
    const puff = burst({ emitters: [{ t: MOON, p: [0, MY, 1], n: 120, w: 3, h: 3, st: 0.12 }, { t: LEVEL + 0.32, p: [0, -3.85, 1], n: 60, w: 4 }, { t: PERCH + 0.85, p: [perches[0].x, perches[0].y, 1], n: 26 }], speed: [2, 9], gravity: -1.4, drag: 1.7, life: [0.8, 2], size: [0.05, 0.2], colors: [0x05080c, 0x10181f, 0x22303c], additive: false, shape: 'ink' }); root.add(puff);

    // ---- Nombre en plata de luna y nivel
    const shade = footShade({ y: -3.3, h: 5, alpha: 0.72, color: 0x02060a }); root.add(shade);
    const sk = letterSkin(person.name), iron = (A, B, C, edge) => (c, L) => { // forja vieja: filo de luna, grietas y arañazos de garra
      L.fill(vert(c, -0.4, 0.4, A, [B, 0.45], C));
      for (let k = 0; k < 70; k++) { dot(c, L.x0 + L.rnd() * L.w, L.y0 + L.rnd() * L.h, 0.004 + L.rnd() * 0.016, k % 3 ? 'rgba(8,14,22,.28)' : 'rgba(230,245,255,.25)'); }
      c.strokeStyle = 'rgba(5,9,14,.85)'; for (let k = 0; k < 4; k++) { let q = L.x0 + L.rnd() * L.w, y = L.y0 + L.rnd() * L.h; c.lineWidth = 0.010; c.beginPath(); c.moveTo(q, y); for (let j = 0; j < 5; j++) { q += (L.rnd() - 0.5) * 0.09; y += 0.035 + L.rnd() * 0.04; c.lineTo(q, y); } c.stroke(); }
      if (L.i % 2 === 0) { c.save(); c.translate((L.rnd() - 0.5) * 0.3, (L.rnd() - 0.5) * 0.2); c.rotate(0.5); for (let k = -1; k < 2; k++) { c.beginPath(); c.moveTo(k * 0.055, -0.3); c.quadraticCurveTo(k * 0.055 + 0.02, 0, k * 0.055, 0.3); c.quadraticCurveTo(k * 0.055 - 0.012, 0, k * 0.055, -0.3); c.fillStyle = 'rgba(5,9,14,.75)'; c.fill(); } c.restore(); }
      L.line(0, 0.012, edge, 0.95); L.line(0.012, 0.010, 'rgba(4,8,14,.8)');
    };
    const silver = addSelf(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, map: sk.map, metalness: 0.6, roughness: 0.32, envMapIntensity: 0.7, clearcoat: 0.25 }), 0.26), SG = ['#5d7892', '#c9dcea', '#ffffff'];
    const name = letters3D(splitName(person.name, 13), { font: fonts.Cinzel, material: silver, size: 1.1, depth: 0.24, bevel: 0.03, fat: 0.022, maxW: W * 0.82, maxH: 1.45, gradient: SG, tracking: 0.05, paint: sk.paint(iron('#dcebf6', '#8fabc2', '#33495e', '#eef8ff')) }); name.position.set(0, -2.2, 1.2); root.add(name);
    const thorn = bramble({ w: name.userData.w + 0.7 * k, h: name.userData.h, n: Math.max(5, Math.round(name.userData.w * 1.25)), r: 0.05, color: 0x2a1c1a, rim: 0x86acc6, seed: person.name.length + 4 }); thorn.position.set(0, -2.2, 1.2); root.add(thorn);
    const blood = addSelf(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, map: sk.map, metalness: 0.1, roughness: 0.42, envMapIntensity: 0.35, clearcoat: 0.25 }), 0.5), row = statRow(person, { font: fonts.Cinzel, material: blood, maxW: 5.2, wordX: -1.0, numX: 1.15, word: { size: 0.75, depth: 0.2, bevel: 0.022, fat: 0.018, maxW: 2.1, maxH: 0.5, gradient: SG, paint: sk.paint(iron('#dcebf6', '#a3bccf', '#5b7690', '#eef8ff')) }, num: { size: 1.3, depth: 0.3, bevel: 0.035, fat: 0.022, gradient: ['#6d0a16', '#e0283a', '#ffb0a0'], paint: sk.paint(iron('#ff8a7a', '#d81f30', '#6a0914', '#ffb8a4')) } }); row.position.set(0, -3.85, 1.3); root.add(row);
    const veil = screenLayer(ctx, 'float r=length(p*vec2(.8,1.));o=vec4(.0,.004,.01,smoothstep(.35,1.35,r)*.85);', {}, { order: 45 });
    return {
      update(t, rig) {
        const OUT = ctx.out, B = ctx.vez(t), EYES = B.at, gone = seg(t, OUT + 0.1, OUT + 1.15, E.io), run = t >= FLY && t < CLEAR, hold = Math.max(0, t - 9);
        eye.visible = t < FLY; runG.visible = sky.visible = near.visible = rv.visible = pals.visible = specks.visible = run; far.visible = moon.visible = eyes.visible = t >= CLEAR;
        const calls = hit(t, CAW, 4) + hit(t, CAW + 0.32, 4);
        // ---- El ojo
        eyeM.uniforms.uBlink.value = Math.max(1 - Math.abs(clamp01((t - BLINK) / 0.26) * 2 - 1), 1 - Math.abs(clamp01((t - BLINK - 0.42) / 0.2) * 2 - 1), 1 - Math.abs(clamp01((t - 0.12) / 0.5) * 2 - 1) * 1.0 * (t < 0.62 ? 1 : 9)); if (t < 0.37) eyeM.uniforms.uBlink.value = 1;
        eyeM.uniforms.uLook.value.set(glance(t, 2, 0.8) * 0.6, glance(t, 5, 1.1) * 0.35); eyeM.uniforms.uRuff.value = calls * 0.9 + 0.12; eyeM.uniforms.uRed.value = seg(t, CAW - 0.1, CAW + 0.15) * 1.4;
        const ez = 1.25 - 0.16 * seg(t, 0, CAW, E.io) + 0.5 * seg(t, CAW + 0.3, FLY + 0.2, E.in2); eye.scale.setScalar(ez); eye.position.set(-0.0385 * -eyeS * ez * 0.9 + 0.15 * Math.sin(t * 0.9), -0.048 * eyeS * ez * 0.7 - calls * 0.12, 0); eye.rotation.z = Math.sin(t * 1.3) * 0.02 + calls * 0.03 * Math.sin(t * 50) - seg(t, CAW - 0.1, CAW + 0.2) * 0.05;
        veil.userData.u.uAlpha.value = t < FLY ? 1 : 0.35;

        // ---- Transiciones: el enjambre roza la cámara en los dos cortes
        const cut = Math.abs(t - FLY) < 0.55 ? FLY : CLEAR, w = (t - cut + 0.4) / 0.85; swarm.visible = w > 0 && w < 1; dip.userData.u.uK.value = Math.max(0, 1 - Math.abs(t - cut) / 0.16); dip.visible = dip.userData.u.uK.value > 0; if (swarm.visible) { for (let i = 0; i < 7; i++) { const q = clamp01(w * 1.5 - i * 0.075), s = 7 + ((i * 37) % 9); swarm.userData.set(i, lerp(-H2 - s, H2 + s, q), Math.sin(i * 2.4) * 2.6 + q * 1.6, 3, s, 0.12, 1, w * 26 + i * 5); } swarm.userData.done(); }

        if (run) {
          // ---- Vuelo de lado: entra pegado a la cámara, cruza la luna a cámara lenta y acelera
          const T = tau(t), S = T * 24 + 3, v = (tau(t + 0.02) - tau(t - 0.02)) / 0.04, e = seg(t, FLY - 0.1, SLOW, E.out2), x = seg(t, SLOW + 0.6, CLEAR + 0.2, E.in2), bf = (T * 24) % CLIPS.cv_vuelo.n, beat = Math.sin((bf / CLIPS.cv_vuelo.n) * 6.283 + 0.6), sc = lerp(1.75, 0.86, e) + x * 0.9;
          for (const s of [sky, near]) s.userData.u.uS.value = S; near.userData.u.uV.value = v; for (const r of TR) r.m.position.x = ((((r.x0 - S * r.v * 0.085) % r.span) + r.span) % r.span) - r.span * 0.5;
          rv.userData.at(bf); rv.scale.setScalar(sc); rv.position.set(lerp(-H2 - 1.5 * k, 0.35 * k, e) + x * (H2 + 4) + Math.sin(T * 1.7) * 0.18, lerp(-1.5, 1.15, e) + beat * 0.16 * sc - x * 1.2 + Math.sin(T * 2.3) * 0.15, 1); rv.rotation.z = 0.10 * (1 - e) + Math.sin(T * 2.3 + 1) * 0.05 - x * 0.12;
          for (let i = 0; i < 4; i++) { const l = [-3.6, 3.9, -5.4, 2.2][i] * k * lerp(1.8, 1, e), y = [-1.3, 2.9, 2.6, -2.5][i]; pals.userData.set(i, l + Math.sin(T * 1.3 + i * 2) * 0.4 + x * (H2 + 2) * 0.8, y + Math.sin(T * 1.9 + i) * 0.3, -1 - i * 0.6, [0.9, 0.62, 0.5, 0.75][i], Math.sin(T * 1.6 + i) * 0.07, 1, bf + i * 6.3); } pals.userData.done();
          for (let i = 0; i < 22; i++) { const h = Math.sin(i * 91.7) * 43758.5, a = h - Math.floor(h), b = (a * 57.3) % 1; specks.userData.set(i, ((a * 19 + T * (0.8 + b)) % 14) - 7 + 0.6, 0.2 + b * 4.6 + Math.sin(T + i) * 0.2, -8, 0.5 + b * 0.8, 0.05, 1, T * 26 + i * 4.7, 0.9); } specks.userData.done();
          rig.x = Math.sin(T * 0.9) * 0.3; rig.y = -0.35 + e * 0.35; rig.roll = 0.05 * Math.sin(T * 1.4); rig.shake = 0.28 * v;
        } else {
          const back = 1 - seg(t, CLEAR, CLEAR + 1.5, E.out3); rig.x = Math.sin(t * 0.42) * 0.55 * seg(t, 7, 9.5); rig.y = -back * 0.9 + Math.sin(hold * 0.33) * 0.2; rig.z = back * 5.5 - Math.sin(hold * 0.3) * 0.35; rig.roll = back * 0.14 + Math.sin(t * 0.5) * 0.008;
          rig.shake = hit(t, MOON, 4) * 0.55 + hit(t, LEVEL + 0.32, 7) * 0.4 + hit(t, EYES, 4) * 0.5 + (t < FLY ? calls * 0.25 : 0);
        }
        const bolt = (hit(t, OUT, 7) + hit(t, EYES, 9) + hit(t, EYES + 0.17, 7) * 0.8 + hit(t, MOON, 6) * 0.5) * (t >= CLEAR ? 1 : 0); ctx.fx.uFlash.value = bolt * 0.10 + hit(t, CAW, 10) * 0.05; ctx.fx.uFlashC.value.set(0xa8ccf0);
        const fu = far.userData.u; fu.uBolt.value = bolt; fu.uDim.value = 0.95; fu.uLit.value = 1 + bolt * 0.35;

        // ---- La bandada se cierra sobre el aro, se abre y destapa la foto; unas cuantas se quedan rondando
        flock.visible = t >= CLEAR; if (flock.visible) { const inn = seg(t, CLEAR - 0.3, MOON - 0.1, E.io), open = seg(t, MOON - 0.1, MOON + 1.1, E.io), out = seg(t, MOON + 0.45, NAME + 0.3, E.in2); FB.forEach((b, i) => { flyAt(b, t, inn, open, out, oA); flyAt(b, t + 0.05, inn, open, out, oB); const dx = oB.x - oA.x, dy = oB.y - oA.y, turn = clamp01(Math.abs(dx) / 0.09), f = dx < 0 ? -1 : 1, al = b.stay ? 1 - seg(out, 0.6, 0.9) * (1 - clamp01((Math.hypot(oA.x, oA.y - MY) / PR - 1.12) * 9)) : 1 - seg(out, 0.75, 1); flock.userData.set(i, oA.x + gone * oA.x * 1.5, oA.y + gone * 4, oA.z, b.s * (b.stay ? lerp(1, 0.62, out) : 1 + out * 0.8), Math.max(-0.75, Math.min(0.75, Math.atan2(dy, Math.abs(dx) + 0.03))) * f, f * lerp(0.35, 1, turn), t * 24 * (0.9 + b.w * 0.35) + b.f, al); }); flock.userData.done(); }
        disc.material.uniforms.uShow.value = seg(t, MOON - 0.05, MOON + 1.25, E.io) * (1 - seg(t, OUT + 0.55, OUT + 1.2)); disc.material.uniforms.uLit.value = 1 + hit(t, MOON, 3) * 0.3 + bolt * 0.25; const wr = seg(t, CLEAR + 0.15, MOON + 0.5, E.out3); disc.material.uniforms.uOn.value = seg(t, CLEAR + 0.4, MOON - 0.1);
        moon.scale.setScalar(1 + hit(t, MOON, 5) * 0.05); moon.rotation.y = drift(t, 2) * 0.08; wreath.visible = wr > 0; wreath.scale.setScalar(lerp(1.9, 1, wr)); wreath.rotation.z = (1 - wr) * 2.2 + t * 0.02;
        eyes.material.uniforms.uOn.value = seg(t, CLEAR + 0.3, MOON, E.lin) * 0.3 * (1 - seg(t, MOON, MOON + 0.5)) + seg(t, B.first, B.first + 0.7, E.lin);

        for (const [i, l] of name.userData.letters.entries()) { const a = NAME + i * Math.min(0.09, 0.9 / l.n), q = seg(t, a, a + 0.6, E.out3); l.holder.visible = q > 0; l.holder.position.set(l.x, l.y + (1 - q) * 1.1, (1 - q) * 2.4); l.holder.rotation.set((1 - q) * 1.2, (1 - q) * -1.4 + Math.sin(t * 0.9 + l.x) * 0.06, (1 - q) * 0.5); l.holder.scale.setScalar(lerp(0.4, 1, q)); }
        thorn.userData.grow(seg(t, NAME + 0.35, NAME + 2.1, E.io), t);
        const dn = seg(t, LEVEL, LEVEL + 0.32, E.in2); row.visible = dn > 0; row.position.z = lerp(8, 1.3, dn); row.scale.setScalar(k * (1 + hit(t, LEVEL + 0.32, 8) * 0.13)); row.rotation.y = Math.sin(t * 0.8) * 0.1; row.userData.count(seg(t, LEVEL + 0.1, LEVEL + 1.1, E.out3)); shade.material.uniforms.uAlpha.value = shade.userData.max * seg(t, NAME - 0.4, NAME + 0.4);
        silver.userData.self.uSelfK.value = 0.5 + bolt * 0.6;

        // ---- Cuervos posados. La rama cede con el peso; en la despedida el de la derecha despega hacia la cámara
        let sink = 0; perches.forEach((p, i) => {
          const r = t - p.at, T1 = (cl.n - 1) / cl.fps, land = r > 0 && r < T1, touch = p.at + cl.toca / cl.fps, dipB = springy((u) => (u > touch ? (u < touch + 0.12 ? 1.6 : 0.35) : 0), t, 1.8, 0.3) * 0.22, fly = i === 0 && t > OUT + 0.25; if (i === 0) sink = dipB; const y = p.y - dipB * (i ? 0.4 : 1);
          p.a.visible = land || fly; p.b.visible = r >= T1 && !fly;
          if (fly) { const q = clamp01((t - OUT - 0.25) / 1.25), g = E.in2(q), s = 1 + g * 7; p.a.userData.at(lerp(cl.despega, 0, Math.min(1, q * 1.5)) + (q > 0.667 ? 0 : 0)); seat(p.a, cl, lerp(p.x, -0.6, E.io(q)), lerp(y, -BH * 0.5 * s, g) + Math.sin(q * 3.14) * 1.4, 2, p.flip, s); p.a.userData.u.uSil.value = seg(q, 0.45, 0.95); }
          else if (land) { const q = clamp01(r / (cl.toca / cl.fps)), g = 1 - E.out2(q); p.a.userData.at(r * cl.fps); seat(p.a, cl, p.x - p.flip * g * (i ? 5 : 3.6), y + g * 2.4, 2, p.flip, (p.s || 1) * (1 + g * 0.35)); p.a.userData.u.uSil.value = 0; }
          else if (r > 0) { p.b.userData.at(rest(t - p.at - T1 + 0.9 + i * 2.6, i ? NaN : t - B.at + 0.12)); seat(p.b, cq, p.x, y, 2, p.flip, p.s || 1); }
        });

        const bi = seg(t, CLEAR, CLEAR + 1.6, E.out3), sw = Math.sin(t * 0.7) * 0.014; bL.position.set((wide ? perches[1].x + 0.35 * k : -H2 + 1.6 * k) - (1 - bi) * 5, (wide ? perches[1].y - 0.32 : 3.95) + Math.sin(t * 0.8) * 0.05, 1.8); bL.rotation.z = (wide ? -0.02 : -0.18) + sw; bR.position.set((wide ? perches[0].x - 0.5 * k * BW : H2 - 1.75 * k) + (1 - bi) * 5, (wide ? perches[0].y - 0.30 * BW : -1.5) - sink + Math.sin(t * 0.7 + 1) * 0.03, 0.9); bR.scale.x = -1; bR.rotation.z = 0.10 + sw + sink * 0.08; for (const [b, sx] of [[bL, 1], [bR, -1]]) { const f = (D + 1.6) / (D - b.position.z); b.position.set(b.position.x * f, b.position.y * f, -1.6); b.scale.set(sx * f, f, 1); } bL.visible = bR.visible = t >= CLEAR; // pasan por detrás del aro y de la foto for (const m of flank) m.visible = t >= CLEAR;
        feathers.material.uniforms.uAlpha.value = seg(t, MOON, MOON + 1.2) * 0.95; mist.visible = t >= CLEAR;
      },
      dispose() { row.userData.dispose?.(); }
    };
  }
};
