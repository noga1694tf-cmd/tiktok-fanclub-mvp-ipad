// 19 · HORIZONTE DE SUCESOS — un astronauta cae en un agujero negro, cruza el horizonte y vuelve: al limpiarse el visor dorado, quien está dentro del casco eres tú.
// 3D: astronauta articulado. 2D: apuntes a tiza que se escriben solos sobre el espacio.
import { THREE, E, seg, hit, lerp, clamp01, springy, drift, letters3D, splitName, seeded, burst, addSelf, footShade, GLSL_NOISE } from '../kit.js';
import { screenLayer, drawing } from '../fx2d.js';
import { lensTable, GLSL_HOLE } from '../lente.js';
import { statRow } from '../top.js';
import { letterSkin, star, dot, vert } from '../letras.js';

const FALL = 1.7, CROSS = 3.95, OUTSIDE = 5.45, VISOR = 6.65, NAME = 7.9, LEVEL = 9.7, FLARE = 13.851, HY = 1.42;

export default {
  id: 'agujero', name: 'Horizonte de Sucesos', tag: 'Caída a un agujero negro y tu cara dentro del casco del astronauta', emoji: '🕳️', colors: ['#05060d', '#ff9a3d', '#9fc4ff'], len: 18.5, bye: 1.0, beat: { at: FLARE, every: 8.4014, song: 16.8028, len: 3.2, from: 10.9 },
  fonts: ['Orbitron', 'BebasNeue', 'Montserrat'],
  assets: { neb: 'agujero_nebula.webp', astro: 'agujero_astronauta.glb' },
  background: 0x020308, bloom: { strength: 0.3, radius: 0.6, threshold: 0.97 }, look: { exposure: 1.02, vig: 0.4, grain: 0.03, ca: 0.0016, sat: 1.08, con: 1.08, shadow: 0x02030c },
  top: { x: 2.4, y: 3.85, z: 3.2, s: 0.74, at: LEVEL + 0.35, accent: 0x7a3208 },
  warm: [1, 3, 4.6, 6.2, 8.6, 10.6],
  post: { uniforms: { uWave: 0, uSuck: 0 },
    uv: `{vec2 q=(uv-vec2(.5,.62))*vec2(uRes.x/uRes.y,1.);float r=length(q);float w=sin(r*46.-uTime*13.)*exp(-r*1.6)*uWave*.010;uv+=q/max(r,.01)*w*vec2(uRes.y/uRes.x,1.);
      if(uSuck>0.){float s=uSuck*uSuck,a=s*7.*exp(-r*2.2),k=1.+s*(9.+26.*s)*(.35+r);q=mat2(cos(a),-sin(a),sin(a),cos(a))*q*k;uv=vec2(.5,.62)+q*vec2(uRes.y/uRes.x,1.);}}`,
    col: 'if(uSuck>0.){vec2 z=abs(uv-.5);c*=smoothstep(.52,.48,max(z.x,z.y))*(1.-smoothstep(.93,1.,uSuck));c+=vec3(1.,.72,.42)*smoothstep(.02+.05*(1.-uSuck),0.,length((vUv-vec2(.5,.62))*vec2(uRes.x/uRes.y,1.)))*smoothstep(.5,.95,uSuck)*(1.-smoothstep(.96,1.,uSuck))*2.;}' },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person, post } = ctx, W = view.safeW, k = Math.min(1.06, W / 7), D = view.dist, rnd = seeded(19);
    A.neb.wrapS = A.neb.wrapT = THREE.MirroredRepeatWrapping; A.neb.needsUpdate = true;
    ctx.env({ base: 0x0a0d18, lights: [{ p: [0, 4, -9], w: 14, h: 3, color: 0xffa04a, gain: 9 }, { p: [-8, 3, 6], w: 3, h: 8, color: 0xffd9b0, gain: 6 }, { p: [9, -2, 5], w: 3, h: 9, color: 0x5f8dff, gain: 6 }, { p: [0, 10, 5], w: 6, h: 3, color: 0xffffff, gain: 4 }] });
    const sun = new THREE.DirectionalLight(0xffd2a4, 1.35), fill = new THREE.DirectionalLight(0x6f9bff, 0.9), back = new THREE.DirectionalLight(0xff8a30, 2.6); sun.position.set(-5, 5, 7); fill.position.set(7, -2, 5); back.position.set(0, 6, -8); root.add(sun, fill, back);

    // ---- Agujero negro: la luz se dobla a su alrededor, así que el disco de atrás se ve por encima y por debajo
    const hole = screenLayer(ctx, `
      vec2 q=p-uC;float cr=cos(uRo),sr=sin(uRo);q=mat2(cr,-sr,sr,cr)*q/uS;float tr;vec2 bq;vec3 g=hole(q,uTi,tr,bq);
      vec2 nu=bq*uS*.36+vec2(.5)+uDr;vec3 c=texture2D(uN,nu).rgb;c=c*c*1.35*uNeb;
      for(int i=0;i<2;i++){vec2 s=bq*uS*(16.+float(i)*15.)+uDr*(30.+float(i)*40.);vec2 e=floor(s);float h=h21(e+float(i)*9.);vec2 o1=h22(e+3.)*.7+.15;float sd=length(fract(s)-o1);c+=mix(vec3(.65,.8,1.),vec3(1.,.85,.65),h)*smoothstep(.07,.0,sd)*step(.80,h)*(.55+.45*sin(uTime*3.+h*60.))*1.3;}
      c=c*tr+g;
      float jet=exp(-abs(q.x)*(5.5-1.5*min(abs(q.y),2.))*1.3)*smoothstep(.9,1.5,abs(q.y))*exp(-abs(q.y)*.28)*(.6+.6*vn(vec2(q.x*7.,abs(q.y)*3.-uTime*9.)));c+=vec3(.45,.68,1.)*jet*uJet*1.6;o=vec4(c*uDim,1.);`,
    { uC: new THREE.Vector2(), uS: 0.2, uRo: 0.2, uTi: 0.17, uDr: new THREE.Vector2(), uN: A.neb, uL: lensTable(), uNeb: 1, uHot: 1, uJet: 0, uDim: 1 }, { order: -100, uni: GLSL_HOLE });

    // ---- Dentro del horizonte: túnel de recuerdos hecho de hilos de luz
    const tunnel = screenLayer(ctx, `vec2 q=p-vec2(.06*sin(uTime*1.7),.12+.05*cos(uTime*1.3));float a0=uTime*.5;q=mat2(cos(a0),-sin(a0),sin(a0),cos(a0))*q;float r=max(max(abs(q.x),abs(q.y)),.004);float z=.32/r+uTime*2.6;float s=abs(q.x)>abs(q.y)?q.y/r:q.x/r;float sd=abs(q.x)>abs(q.y)?step(0.,q.x):2.+step(0.,q.y);
      float g=floor(s*13.),h=h21(vec2(g,sd)),h2=h21(vec2(floor(z*3.),g+sd*17.));float li=smoothstep(.18,.0,abs(fract(s*13.)-.5)-.02)*(.25+1.3*step(.72,h2));float ri=smoothstep(.10,.0,abs(fract(z*1.5)-.5))*.5;
      vec3 t=texture2D(uN,vec2(s*.25+sd*.37,z*.11)).rgb;vec3 c=t*t*1.6+mix(vec3(1.,.52,.18),vec3(.45,.65,1.),h)*(li*.75+ri*.35*step(.5,h));c*=smoothstep(.02,.35,r)*(.6+.5*r);c+=vec3(1.,.93,.82)*exp(-r*(30.-26.*uOp))*(.7+3.*uOp);o=vec4(c,1.);`, { uN: A.neb, uOp: 0 }, { order: -99 });
    const black = screenLayer(ctx, 'float r=length(p-uC);o=vec4(vec3(0.),1.);o.rgb+=vec3(1.,.8,.55)*exp(-abs(r-uR)*60.)*step(.001,uR)*1.4+vec3(1.,.9,.75)*exp(-abs(p.y-uC.y)*180.)*uL*exp(-abs(p.x)*2.);o.a=uK;', { uC: new THREE.Vector2(0, HY / 5), uR: 0, uL: 0, uK: 0 }, { order: 58 });
    const streak = screenLayer(ctx, 'vec2 q=p-uC;float r=length(q),a=atan(q.y,q.x)*36.,id=floor(a),h=h21(vec2(id,1.));float l=smoothstep(.5,.1,abs(fract(a)-.5))*step(.62,h);float m=fract(-uTime*(1.2+h)+h*7.+.0);float d=smoothstep(.20,.0,abs(r*.7-m))*smoothstep(.15,.6,r);o=vec4(mix(vec3(1.,.75,.5),vec3(.7,.82,1.),h),l*d*uK);', { uC: new THREE.Vector2(0, HY / 5), uK: 0 }, { order: 12, add: true });

    // ---- Astronauta: traje de verdad con esqueleto. Los huesos se orientan por dirección, así codos, hombros y rodillas doblan como los de una persona
    const astro = new THREE.Group(), body = new THREE.Group(), bone = {}, suitM = A.astro; suitM.position.set(0.002, -0.3335, -0.02); body.add(suitM); astro.add(body); root.add(astro);
    // Luz que acompaña a la escena: naranja del disco por la izquierda y por detrás, azul de las estrellas por la derecha
    const visG = {}, visM = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uMap: { value: photo.texture }, uP: { value: 0 }, uFl: { value: 0 } }, vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=vec2((position.x+.0035)/.1290+.5,(position.y-.3318)/.1290+.5);
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 m=modelViewMatrix*vec4(transformed,1.);vN=normalMatrix*objectNormal;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uP,uFl;varying vec2 vUv;varying vec3 vN,vV;
        void main(){vec3 n=normalize(vN),v=normalize(vV),r=reflect(-v,n);vec2 q=vUv*2.-1.;float rr=length(q*vec2(1.,1.12));
          // Lo que se refleja en el oro: el agujero negro con su disco, curvado sobre el cristal
          vec2 s=(r.xy*vec2(1.,1.15)+vec2(.10,-.10))*mat2(.97,-.22,.22,.97);float d=abs(s.y+.20*s.x*s.x-.02),hl=length(s-vec2(0.,.03));float band=exp(-d*20.)*(.55+.75*vn(vec2(s.x*7.+uTime*.9,s.y*42.)))*smoothstep(1.1,.2,abs(s.x)),ar=exp(-abs(hl-.26)*20.)*(.6+.5*vn(vec2(atan(s.y,s.x)*3.+uTime*.7,hl*30.)));
          vec3 env=vec3(.030,.020,.016)+mix(vec3(1.,.42,.10),vec3(1.,.86,.62),clamp(band*1.1-.1*s.x,0.,1.))*band*1.8*smoothstep(.13,.22,hl)+vec3(1.,.70,.34)*ar*1.1;env*=smoothstep(.10,.20,hl)*.9+.1;env+=vec3(1.)*step(.90,h21(floor(s*52.)))*step(.88,h21(floor(s*52.)+4.))*.7*smoothstep(.4,.6,hl);
          vec3 gold=env*vec3(1.25,.90,.50)+vec3(.42,.24,.06)*(.10+.75*pow(1.-max(0.,dot(n,v)),1.6))+vec3(1.,.86,.55)*pow(max(0.,dot(r,normalize(vec3(-.5,.62,.6)))),42.)*1.2;
          vec3 ph=texture2D(uMap,vUv+n.xy*.010).rgb;ph*=1.-.38*smoothstep(.70,1.05,rr);ph=mix(ph,ph*vec3(1.06,.98,.90),.45);
          float w=q.y*.55+q.x*.18+(fbm(q*3.+4.)-.5)*.5,e=uP*2.1-1.05,m=smoothstep(e+.03,e-.03,w);vec3 c=mix(gold,ph*.99+env*.07,m);c+=vec3(1.,.72,.35)*exp(-abs(w-e)*30.)*step(.001,uP)*step(uP,.999)*1.3;
          float f=pow(1.-max(0.,dot(n,v)),3.);c+=mix(vec3(1.,.65,.3),vec3(.5,.7,1.),smoothstep(-.4,.4,q.x))*f*.5*m;c+=vec3(1.)*smoothstep(.05,.0,abs(length(q-vec2(.18,-.22))-1.06))*smoothstep(.1,.8,q.y-q.x*.6)*.26;c+=vec3(1.,.9,.75)*uFl;gl_FragColor=vec4(c,1.);}` });
    suitM.traverse((o) => { if (o.isBone) { bone[o.name] = o; o.userData.p0 = o.position.clone(); } if (o.isMesh) { o.frustumCulled = false; if (o.material.name === 'visor') { o.material = visM; visG.m = o; } else { const m = o.material; m.side = THREE.FrontSide; m.color.setRGB(0.92, 0.91, 0.9); m.envMapIntensity = 0.75; m.roughness = 1; m.normalScale.set(1.25, 1.25); m.onBeforeCompile = (h) => { h.uniforms.uHot = heat; h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHot;').replace('#include <opaque_fragment>', '{vec3 V=normalize(vViewPosition);float f=pow(1.-max(0.,dot(V,normal)),2.6),up=smoothstep(-.2,.9,normal.y);outgoingLight+=(vec3(1.,.50,.16)*smoothstep(.35,-.75,normal.x+normal.y*-.35)+vec3(.22,.42,1.)*smoothstep(-.1,.9,normal.x)*.55)*f*(.55+.6*up)*uHot;}\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'trajeDisco'; } } });
    const heat = { value: 1 }, Z = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), REST = {}; for (const k in bone) { const c = bone[k].children.find((o) => o.isBone); if (c) REST[k] = c.position.clone().normalize(); }
    REST.manoL = new THREE.Vector3(-0.35, -0.75, 0.56).normalize(); REST.manoR = new THREE.Vector3(0.35, -0.75, 0.56).normalize();
    /** Apunta un hueso hacia una dirección (en el espacio del cuerpo) y lo gira sobre sí mismo. */
    const wq = {}, aim = (k, x, y, z, tw = 0) => { const p = bone[k].parent.isBone ? wq[bone[k].parent.name] || q0.identity() : q0.identity(); Z.set(x, y, z).normalize(); const g = (wq[k] ||= new THREE.Quaternion()); g.setFromUnitVectors(REST[k], Z); if (tw) g.premultiply(q1.setFromAxisAngle(Z, tw)); bone[k].quaternion.copy(p).invert().multiply(g); }, turn = (k, x, y, z) => { const p = bone[k].parent.isBone ? wq[bone[k].parent.name] : null; bone[k].rotation.set(x, y, z); (wq[k] ||= new THREE.Quaternion()).copy(bone[k].quaternion); if (p) wq[k].premultiply(p); };
    // Brazo con mano en un punto: hombro y codo se resuelven solos (dos huesos)
    const UP = { L: bone.codoL.position.length(), R: bone.codoR.position.length() }, LO = { L: bone.manoL.position.length(), R: bone.manoR.position.length() }, sA = new THREE.Vector3(), dA = new THREE.Vector3(), pA = new THREE.Vector3(), eA = new THREE.Vector3();
    const reach = (S, x, y, z, px, py, pz, hx, hy, hz, tw = 0) => { sA.copy(bone['hombro' + S].userData.p0).applyQuaternion(wq.pecho).add(eA.copy(bone.pecho.userData.p0).applyQuaternion(wq.cadera)).add(bone.cadera.position); dA.set(x, y, z).sub(sA); const a = UP[S], b = LO[S], d = Math.min(dA.length(), (a + b) * 0.995); dA.normalize(); pA.set(px, py, pz); pA.addScaledVector(dA, -pA.dot(dA)).normalize(); const c = (a * a + d * d - b * b) / (2 * a * d), h = Math.sqrt(Math.max(0, 1 - c * c)); eA.copy(dA).multiplyScalar(c * a).addScaledVector(pA, h * a); aim('hombro' + S, eA.x, eA.y, eA.z); dA.multiplyScalar(d).sub(eA); aim('codo' + S, dA.x, dA.y, dA.z); aim('mano' + S, hx, hy, hz, tw); };

    // ---- Tiza: circunferencias, flechas y fórmulas que se escriben solas
    const chalk = (w, h, wu, draw, order = 34) => { const m = drawing(w, h, wu, (x, a, b) => { x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round'; draw(x, a, b); }, { order, depthTest: false }), map = m.material.map; m.material = new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uP: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Color('#e9f1ff') } }, transparent: true, depthWrite: false, depthTest: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uP,uA;uniform vec3 uC;varying vec2 vUv;void main(){float a=texture2D(uMap,vUv).a;float g=vn(vUv*vec2(420.,150.))*.6+vn(vUv*vec2(120.,60.))*.4;a*=smoothstep(.22,.55,g+.12)*smoothstep(uP*1.12,uP*1.12-.06,vUv.x);if(a<.01)discard;gl_FragColor=vec4(uC,a*uA);}` }); root.add(m); return m; };
    const eq = (txt, s = 92) => (x, w, h) => { x.font = `italic 600 ${s}px "Times New Roman",Times,serif`; x.textBaseline = 'middle'; x.fillText(txt, 14, h / 2); };
    const n1 = chalk(620, 130, 2.7 * k, eq('r = 2GM / c²')), n2 = chalk(760, 120, 2.7 * k, eq('t′ = t √(1 − r/R)', 82)), n3 = chalk(600, 220, 2.5 * k, (x, w, h) => { x.lineWidth = 6; x.beginPath(); x.moveTo(20, h - 30); x.quadraticCurveTo(w * 0.35, 10, w - 50, 50); x.stroke(); x.beginPath(); x.moveTo(w - 100, 22); x.lineTo(w - 46, 50); x.lineTo(w - 92, 92); x.stroke(); }), n4 = chalk(760, 130, 2.6 * k, eq('sin retorno…', 96));
    const L1 = chalk(560, 210, 2.15 * k, (x, w, h) => { x.font = 'italic 600 74px "Times New Roman",Times,serif'; x.textBaseline = 'middle'; x.fillText('singularidad', 10, 50); x.lineWidth = 6; x.beginPath(); x.moveTo(210, 96); x.quadraticCurveTo(250, 170, 390, 176); x.moveTo(350, 146); x.lineTo(394, 177); x.lineTo(346, 200); x.stroke(); }, 36), L2 = chalk(620, 120, 2.0 * k, eq('brillo → ∞', 88), 36);
    const orbit = screenLayer(ctx, `vec2 q=p-uC;float r=length(q),a=fract(atan(q.y,q.x)/6.2832+.75);float g=smoothstep(.2,.6,vn(p*190.)*.6+vn(p*60.)*.4+.1);float c=smoothstep(.0045,.0012,abs(r-uR+.004*sin(a*31.)))*step(a,uP);c+=smoothstep(.004,.001,abs(r-uR*1.32))*step(a,uP*1.2-.2)*step(.5,fract(a*34.))*.8;vec2 e=vec2(abs(q.x),q.y);c+=smoothstep(.003,.001,abs(q.y))*step(e.x,uR*1.5*uP)*step(.35,fract(q.x*26.))*.55;o=vec4(vec3(.90,.95,1.),c*g);`, { uC: new THREE.Vector2(), uR: 0.3, uP: 0 }, { order: 33 });

    // ---- Nombre de metal incandescente, nivel y restos en órbita
    const sk = letterSkin(person.name), space = (E0, E1, tint) => (c, L) => { // el cielo sigue de una letra a otra: al moverse parecen agujeros en el espacio
      const im = A.neb.image, r = im.width / im.height, w = Math.max(3.2, L.NW * 0.62), h = w / r; L.fill('#0b0820'); c.save(); c.filter = 'brightness(1.7) saturate(1.5) contrast(1.15)'; for (let q = Math.floor((L.x0 + L.X) / w); q * w < L.x1 + L.X; q++) c.drawImage(im, q * w - L.X, -h * 0.5, w + 0.002, h); c.restore();
      c.fillStyle = tint; c.fillRect(L.x0, L.y0, L.w, L.h);
      for (let k = 0; k < 60; k++) dot(c, L.x0 + L.rnd() * L.w, L.y0 + L.rnd() * L.h, 0.003 + L.rnd() ** 4 * 0.012, 'rgba(255,255,255,.95)'); L.spots(3, 0.22, 0.03).forEach((s) => star(c, s.x, s.y, 0.05 + L.rnd() * 0.03, '#fff', { n: 4, k: 0.14 }));
      L.line(0, 0.017, vert(c, -0.36, 0.36, '#fff2d8', E0, E1)); L.line(0.017, 0.018, E1, 0.6); L.line(0.035, 0.022, E1, 0.22);
    };
    const met = addSelf(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, map: sk.map, metalness: 0.2, roughness: 0.3, envMapIntensity: 0.4, clearcoat: 0.6 }), 0.5), GR = ['#ff6a12', '#ffb95a', '#ffffff'], name = letters3D(splitName(person.name, 12), { font: fonts.Orbitron, material: met, size: 1.05, depth: 0.3, bevel: 0.03, fat: 0.02, maxW: W * 0.77, maxH: 1.4, gradient: GR, tracking: 0.03, paint: sk.paint(space('#ffc26a', '#ff6a12', 'rgba(130,50,230,.20)')) }); name.position.set(0, -2.12, 2.6); root.add(name);
    const row = statRow(person, { font: fonts.Orbitron, material: met, maxW: 5.2, wordX: -1.2, numX: 1.3, word: { size: 0.72, depth: 0.2, bevel: 0.03, maxW: 2.2, maxH: 0.48, gradient: ['#54709c', '#cfe0ff', '#ffffff'], paint: sk.paint(space('#bfe0ff', '#5a8dff', 'rgba(60,120,255,.24)')) }, num: { size: 1.32, depth: 0.34, bevel: 0.045, gradient: GR, paint: sk.paint(space('#ffd27a', '#ff7a1a', 'rgba(255,80,60,.16)')) } }); row.position.set(0, -3.62, 2.6); root.add(row);
    const shade = footShade({ y: -2.9, h: 6.2, alpha: 0.96, color: 0x010206, z: 2.0 }); root.add(shade);
    const RN = 150, rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x6b5a4c, roughness: 0.8, metalness: 0.1, envMapIntensity: 1.3 }), RN), rk = Array.from({ length: RN }, () => [rnd() * 6.283, 2.7 + rnd() * 2.6, 0.02 + rnd() ** 3 * 0.12, rnd() * 9, 0.7 + rnd() * 0.6]), M4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(); rock.frustumCulled = false; root.add(rock);
    const dust = burst({ emitters: [{ t: OUTSIDE + 0.1, p: [0, HY, 1], n: 120, w: 1, h: 1 }, { t: VISOR + 0.1, p: [0, HY, 2], n: 60, w: 2, h: 2 }, { t: LEVEL + 0.3, p: [0, -3.6, 2.4], n: 90, w: 4 }, { t: FLARE, p: [0, HY, -2], n: 120, w: 3 }], speed: [2, 8], gravity: 0, drag: 1.1, life: [0.7, 1.7], size: [0.04, 0.15], colors: [0xffc27a, 0xffffff, 0x9fc4ff], gain: 1.6 }); root.add(dust);
    const HS = 0.50;
    return {
      update(t, rig) {
        const OUT = ctx.out, B = ctx.vez(t), FLARE = B.at; dust.material.uniforms.uTime.value = B.ts;
        const inside = t >= CROSS + 0.45 && t < OUTSIDE, after = t >= OUTSIDE, h = hole.userData.u, hold = Math.max(0, t - 9), fl = hit(t, FLARE, 1.3) * (t > FLARE ? 1 : 0), app = seg(t, 0, CROSS, E.in2), beat = hit(t, FLARE, 2.2) + hit(t, FLARE + 0.9, 2.4) * 0.7;
        hole.visible = !inside; tunnel.visible = inside; tunnel.userData.u.uOp.value = seg(t, OUTSIDE - 0.55, OUTSIDE, E.in2);
        // ---- Agujero: se acerca hasta tragarse la pantalla; al volver queda de aureola del casco
        if (!after) { const s = lerp(0.085, 0.24, seg(t, 0, FALL + 0.6, E.io)) * Math.pow(9.5, seg(t, FALL + 0.7, CROSS + 0.35, E.in2)); h.uS.value = s; h.uC.value.set(0.12 * (1 - app) * Math.sin(t * 0.8 + 1), 0.24 - app * 0.1); h.uRo.value = 0.42 - 0.62 * app; h.uTi.value = lerp(0.24, 0.13, app); h.uDr.value.set(t * 0.012, t * 0.02); h.uHot.value = 1; h.uJet.value = 0; } else { const o = seg(t, OUTSIDE, OUTSIDE + 1.6, E.out3); h.uS.value = lerp(1.7, HS, o) * (1 + fl * 0.05) * k; h.uC.value.set(-rig.x * 0.0 + Math.sin(t * 0.45) * -0.02, HY / 5 + 0.012 * Math.sin(t * 0.6)); h.uRo.value = -0.16 + (1 - o) * 0.9 + Math.sin(t * 0.3) * 0.05; h.uTi.value = 0.15 + 0.02 * Math.sin(t * 0.4); h.uDr.value.set(0.3 + t * 0.004, 0.2); h.uHot.value = 0.5 + fl * 0.4 + hit(t, VISOR, 3) * 0.12; h.uJet.value = fl * 1.2 + seg(t, B.first, B.first + 0.4) * 0.22; }
        h.uNeb.value = 0.9; h.uDim.value = 1; post.uWave.value = beat * 1.3 + hit(t, OUTSIDE, 2.5) * (after ? 1 : 0) + hit(t, LEVEL + 0.3, 5) * 0.5; post.uSuck.value = seg(t, OUT, OUT + 0.9, E.in2);
        const bu = black.userData.u, cr = seg(t, CROSS, CROSS + 0.3, E.in2); bu.uK.value = cr * (1 - seg(t, CROSS + 0.45, CROSS + 0.7)); bu.uR.value = t < CROSS + 0.45 ? lerp(1.2, 0.0, seg(t, CROSS, CROSS + 0.36, E.in2)) : 0; bu.uL.value = hit(t, CROSS + 0.36, 9); black.visible = bu.uK.value > 0.002;
        streak.userData.u.uK.value = seg(t, FALL + 0.6, CROSS) * (t < CROSS + 0.1 ? 0.8 : 0) + hit(t, OUTSIDE, 1.6) * (after ? 0.7 : 0); streak.visible = streak.userData.u.uK.value > 0.01;

        // ---- Cámara
        const back1 = 1 - seg(t, OUTSIDE, OUTSIDE + 1.9, E.out3); if (!after) { rig.x = Math.sin(t * 0.9) * 0.3; rig.y = 0; rig.z = 0; rig.roll = 0.05 * Math.sin(t * 0.8) + seg(t, FALL, CROSS, E.in2) * 0.35; rig.shake = seg(t, FALL + 0.8, CROSS, E.in2) * 1.6 + (inside ? 0.7 : 0); } else { rig.x = Math.sin(t * 0.42) * 0.5; rig.y = Math.sin(hold * 0.36) * 0.16; rig.z = back1 * 3 - Math.sin(hold * 0.3) * 0.35; rig.roll = back1 * -0.3 + Math.sin(t * 0.5) * 0.012; rig.shake = hit(t, OUTSIDE, 3) * 1.0 + hit(t, LEVEL + 0.3, 6) * 0.5 + beat * 0.45; }

        // ---- Astronauta: llega a la deriva dando vueltas; se estira al caer; después, en primer plano, se limpia el visor y saluda
        const fallQ = seg(t, FALL, CROSS + 0.1, E.in2), swim = (f, p) => Math.sin(t * f + p); astro.visible = (t > 0.35 && t < CROSS + 0.12) || after; suitM.position.set(0.002, -0.3335, -0.02);
        if (!after) {
          const s = lerp(4.6, 0.5, fallQ) * k, st = 1 + fallQ * 2.6; astro.position.set(lerp(-W * 0.72, 1.25 * k, seg(t, 0.35, FALL + 0.5, E.out3)) * (1 - fallQ), lerp(-1.9, 0.1, seg(t, 0.35, FALL + 0.8)) * (1 - fallQ) + fallQ * 0.7, 1); astro.rotation.set(0, 0, 0); astro.scale.set(s / Math.sqrt(st), s * st, s / Math.sqrt(st)); suitM.position.y = 0.0;
          body.rotation.set(0.35 + t * 0.42, -0.9 + t * 0.62, -0.75 + t * 0.35); turn('cadera', 0, 0, 0); turn('pecho', 0.12 + swim(1.3, 0) * 0.08, swim(1.0, 1) * 0.14, swim(0.9, 2) * 0.06); turn('cabeza', -0.1 + swim(0.8, 3) * 0.1, swim(0.7, 1) * 0.2, 0);
          // Nada en el vacío: brazos y piernas a contratiempo, con retraso en manos y pies
          const a1 = swim(1.9, 0), a2 = swim(1.9, -0.7), b1 = swim(1.7, 2), b2 = swim(1.7, 1.3); aim('hombroL', -0.95, -0.1 + a1 * 0.55, 0.35 + a1 * 0.25); aim('codoL', -0.6, 0.15 + a2 * 0.7, 0.75); aim('manoL', -0.5, 0.1 + a2 * 0.6, 0.8); aim('hombroR', 0.9, 0.2 - a1 * 0.5, 0.25 - a1 * 0.2); aim('codoR', 0.6, 0.35 - a2 * 0.7, 0.65); aim('manoR', 0.5, 0.3 - a2 * 0.6, 0.7);
          aim('musloL', -0.2, -0.9, 0.35 + b1 * 0.4); aim('rodillaL', -0.12, -0.85, -0.45 + b2 * 0.3); aim('musloR', 0.24, -0.9, 0.12 - b1 * 0.4); aim('rodillaR', 0.14, -0.8, -0.55 - b2 * 0.3);
        } else {
          const c = seg(t, OUTSIDE, VISOR + 0.1, E.out3), tn = springy((v) => (v > OUTSIDE + 0.2 ? 0 : 1), t, 0.8, 0.75), wave = springy((v) => (v > FLARE + 0.3 && v < FLARE + 3.0 ? 1 : 0), t, 1.35, 0.62), wp = springy((v) => (v > VISOR - 0.55 && v < VISOR + 1.15 ? 1 : 0), t, 1.5, 0.66), S = 26.4 * k, br = Math.sin(t * 1.15); void lerp;
          astro.scale.setScalar(S); astro.position.set(drift(t, 3) * 0.10, HY + lerp(-8, 0, c) + drift(t, 1) * 0.12, lerp(5, 0, c)); astro.rotation.set(0.04 + drift(t, 4) * 0.05, 0, drift(t, 2) * 0.045 + tn * 0.7); body.rotation.set(tn * -0.5, tn * 3.4 + drift(t * 0.8, 5) * 0.12, 0);
          turn('cadera', 0, 0, 0); turn('pecho', br * 0.012 + wp * 0.03, wave * -0.10 + wp * 0.05, wave * -0.05); turn('cabeza', drift(t, 6) * 0.05 - wp * 0.05 + wave * 0.02, drift(t * 1.1, 7) * 0.12 + wave * 0.12, drift(t, 8) * 0.04 + wave * 0.09);
          // Mano derecha: flota junto al cuerpo → pasa el guante por el visor → saluda con la palma abierta
          const w = clamp01((t - VISOR + 0.15) / 0.95), sw = Math.sin(w * Math.PI * 2.0), u = Math.sin(t * 6.6), u2 = Math.sin(t * 6.6 - 0.6), mix3 = (a, b, d, i) => a[i] + (b[i] - a[i]) * wp + (d[i] - a[i] - (b[i] - a[i]) * wp) * wave, F = [0.205 + drift(t, 11) * 0.012, 0.055 + drift(t, 12) * 0.018, 0.12 + drift(t, 13) * 0.012], G = [0.055 + sw * 0.055, 0.318 - Math.cos(w * Math.PI) * -0.030, 0.196 - Math.abs(sw) * 0.006], HX = Math.min(0.158, (view.w * 0.5) / S - 0.036), nar = clamp01((0.158 - HX) / 0.05), H = [HX + u * lerp(0.020, 0.008, nar), lerp(0.300, 0.315, nar) + Math.abs(u) * -0.005, lerp(0.12, 0.0, nar)], hf = [0.3, -0.72, 0.6], hg = [-0.62, 0.66, 0.06], hh = [0.12 + u2 * 0.42, 1, 0.05];
          reach('R', mix3(F, G, H, 0), mix3(F, G, H, 1), mix3(F, G, H, 2), lerp(0.6, 0.55, wave), lerp(-0.75, -1, wave), lerp(0.1, 0.25, wave), mix3(hf, hg, hh, 0), mix3(hf, hg, hh, 1), mix3(hf, hg, hh, 2), wp * 0.9 + wave * 0.3);
          reach('L', -0.215 + drift(t, 14) * 0.014, 0.045 + drift(t, 15) * 0.02, 0.105 + drift(t, 16) * 0.014, -0.7, -0.7, -0.1, -0.35, -0.68 + swim(1.2, 1) * 0.12, 0.6);
          aim('musloL', -0.16, -0.92, 0.32 + swim(0.8, 1) * 0.1); aim('rodillaL', -0.1, -0.9, -0.3 + swim(0.9, 2) * 0.1); aim('musloR', 0.2, -0.95, 0.06 + swim(0.85, 3) * 0.1); aim('rodillaR', 0.12, -0.9, -0.4 + swim(0.8, 4) * 0.1);
        }
        visM.uniforms.uP.value = seg(t, VISOR, VISOR + 0.95, E.io); visM.uniforms.uTime.value = t; visM.uniforms.uFl.value = hit(t, VISOR + 0.05, 6) * 0.35 + fl * 0.12; heat.value = after ? 1.1 + fl * 1.2 : 1.4;

        // ---- Tiza
        const ck = (m, a, d, x, y, z, rot, off = 99, al = 0.86) => { m.visible = t > a && t < off + 0.35; if (!m.visible) return; m.material.uniforms.uP.value = seg(t, a, a + d, E.lin); m.material.uniforms.uA.value = al * (1 - seg(t, off, off + 0.35)); m.position.set(x, y, z); m.rotation.z = rot; }, OF = FALL + 1.15;
        ck(n1, 0.35, 0.6, -W * 0.5 + 1.95 * k, 3.75, 0, 0.05, OF); ck(n2, 0.95, 0.6, W * 0.5 - 1.75 * k, -2.5, 0, -0.05, OF); ck(n3, 1.35, 0.35, W * 0.5 - 2.3 * k, -1.35, 0, 0.35, OF); ck(n4, 1.75, 0.45, -W * 0.5 + 1.8 * k, -3.75, 0, 0.04, OF + 0.3);
        ck(L1, 10.9, 0.55, -W * 0.5 + 1.35 * k, 4.3, 0, 0.06, B.first + 2.6); ck(L2, 11.4, 0.45, W * 0.5 - 1.15 * k, person.top ? -0.6 : 4.35, 0, -0.07, B.first + 2.6);
        const ou = orbit.userData.u; orbit.visible = t < OF + 0.4; ou.uC.value.copy(h.uC.value); ou.uR.value = h.uS.value * 1.75; ou.uP.value = seg(t, 0.15, 1.2, E.io); ou.uAlpha.value = 0.75 * (1 - seg(t, OF, OF + 0.4));

        // ---- Rocas en órbita, nombre que llega girando y nivel
        rock.visible = after; if (after) { const g = seg(t, OUTSIDE, OUTSIDE + 1.4, E.out3); for (let i = 0; i < RN; i++) { const [a, r, s, sp, y] = rk[i], an = a + t * (1.5 / Math.pow(r, 1.2)) + (1 - g) * 2, rr = r * lerp(0.2, 1, g) * k; p4.set(Math.cos(an) * rr * 1.18, HY + Math.sin(an) * rr * 0.2 * y - Math.cos(an) * 0.5, -2.6 + Math.sin(an) * -rr * 0.5); q4.setFromEuler(e4.set(t * sp * 0.3, t * sp * 0.2, sp)); M4.compose(p4, q4, s4.setScalar(s * g)); rock.setMatrixAt(i, M4); } rock.instanceMatrix.needsUpdate = true; }
        for (const [i, l] of name.userData.letters.entries()) { const a = NAME + i * Math.min(0.08, 0.7 / l.n), q = seg(t, a, a + 0.75, E.out3), an = (1 - q) * 4.2 + i, r = (1 - q) * 4.6; l.holder.visible = q > 0; l.holder.position.set(l.x + Math.cos(an) * r, l.y + Math.sin(an) * r * 0.5 + (1 - q) * 3.2, (1 - q) * 2.4 + Math.sin(t * 1.1 + l.x) * 0.05 + beat * 0.25 * Math.sin(i * 2 + t * 14)); l.holder.rotation.set((1 - q) * 2.4, (1 - q) * -3 + Math.sin(t * 0.9 + l.x * 0.7) * 0.09, (1 - q) * 1.8); l.holder.scale.setScalar(Math.max(0.001, q)); }
        const dn = seg(t, LEVEL, LEVEL + 0.3, E.in2); row.visible = dn > 0; row.position.z = lerp(11, 2.6, dn); row.scale.setScalar(k * (1 + hit(t, LEVEL + 0.3, 8) * 0.16)); row.rotation.y = Math.sin(t * 0.8) * 0.12; row.userData.count(seg(t, LEVEL + 0.1, LEVEL + 1.1, E.out3)); shade.material.uniforms.uAlpha.value = shade.userData.max * seg(t, NAME - 0.5, NAME + 0.2);
        ctx.fx.uFlash.value = (after ? hit(t, OUTSIDE, 4) * 0.7 : seg(t, OUTSIDE - 0.2, OUTSIDE, E.in2) * 0.7) + hit(t, LEVEL + 0.3, 9) * 0.14 + hit(t, FLARE, 7) * 0.1; ctx.fx.uFlashC.value.set(0xffe6c4); void D; void clamp01;
      },
      dispose() { row.userData.dispose?.(); }
    };
  }
};
