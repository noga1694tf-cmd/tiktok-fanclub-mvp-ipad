// 11 · EL TRONO — alguien está ocupado: tocan la puerta, suena la cadena, se abre y la cámara entra y se asoma a la taza. La foto aparece en el agua; el nombre sale en papel higiénico.
import { THREE, E, seg, hit, lerp, clamp01, springy, drift, burst, motes, splitName, canvasTexture, seeded, glow, M, GLSL_NOISE } from '../kit.js';
import { screenLayer, drawText, drawing, sfx, vgrad } from '../fx2d.js';
import { loft, roundBox, camPath } from '../forms.js';
import { statRow } from '../top.js';
import { letterSkin, dot, vert } from '../letras.js';

// Aquí el suelo es el plano XY y la altura va en Z: la cámara final mira hacia abajo, como quien se asoma a la taza
const KNOCK = [0.85, 1.08, 1.34], SHOUT = 1.78, FLUSH = 2.75, FREE = 3.75, OPEN = 4.1, THRONE = 5.0, DIVE = 6.1, SPLASH = 6.75, NAME = 8.1, LEVEL = 9.7, BUBBLE = 12.6, TY = 0.95, WATER = 1.72, LIDMAX = 1.535;

export default {
  id: 'bano', name: 'El Trono', tag: 'Suena la cadena, se abre el baño y apareces en la taza', emoji: '🚽', colors: ['#18a7a0', '#ffd84d', '#ffffff'], len: 17, bye: 1.7, beat: { at: 12.6, every: 7.8, song: 15.6, len: 1.9, from: 10.9 },
  fonts: ['Baloo2', 'Knewave', 'BebasNeue'],
  assets: { door: 'bano_puerta.webp', wall: 'bano_pared.webp', hall: ['bano_pasillo.webp', { repeat: true }], duck: 'bano_pato.glb' },
  background: 0x0b1416, bloom: { strength: 0.2, radius: 0.5, threshold: 1.25 }, look: { exposure: 0.98, vig: 0.28, grain: 0.02, ca: 0.0008, sat: 1.12, con: 1.05 }, shadows: true,
  top: { x: 2.35, y: 3.4, z: 5, s: 0.78, at: LEVEL + 0.25, accent: 0x0f7f86 },
  warm: [0.9, 3.0, 5.6, 7.2, 10.5],
  post: {
    uniforms: { uSwirl: 0, uWet: 0 },
    uv: `{vec2 q=(uv-.5)*vec2(uAspect,1.);float r=length(q);float a=uSwirl*9.*exp(-r*2.6);float z=1.+uSwirl*uSwirl*3.5*smoothstep(1.1,0.,r);q=mat2(cos(a),-sin(a),sin(a),cos(a))*q*z;uv=.5+q/vec2(uAspect,1.);
      uv+=uWet*(vec2(vn(vUv*vec2(9.,5.)+vec2(0.,uTime*3.)),vn(vUv*vec2(8.,6.)+vec2(7.,uTime*2.6)))-.5)*.07;}`
  },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person, post } = ctx, W = view.safeW, k = Math.min(1.08, W / 7), rnd = seeded(8);
    ctx.env({ base: 0x8fa8a8, gain: 0.9, lights: [{ p: [-3, 4, 13], w: 3.4, h: 6, color: 0xfff4dc, gain: 9 }, { p: [5, -5, 12], w: 1.4, h: 7, color: 0xffffff, gain: 7 }, { p: [-13, 0, 4], w: 5, h: 12, color: 0xbff4ff, gain: 4 }, { p: [13, -3, 4], w: 5, h: 12, color: 0xffd6a0, gain: 4 }] });
    ctx.scene.environmentIntensity = 0.5;
    const sun = new THREE.DirectionalLight(0xfff0d6, 2.3); sun.position.set(-5, -4, 13); sun.target.position.set(0, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 }); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    const inside = new THREE.PointLight(0xffe2a6, 0, 30, 1.2); inside.position.set(0, 2.2, 7); const hallL = new THREE.SpotLight(0xffd9a0, 420, 40, 0.62, 0.8, 1.8); hallL.position.set(-1.5, -17, 11); hallL.target.position.set(0, -7, 2.6);
    root.add(sun, sun.target, inside, hallL, hallL.target);
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.7, ...o }), add = (m, x = 0, y = 0, z = 0, cast = true) => { m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; root.add(m); return m; };
    const gold = M.gold({ roughness: 0.16, envMapIntensity: 1.5 }), china = new THREE.MeshPhysicalMaterial({ color: 0xfbfdff, roughness: 0.12, metalness: 0, envMapIntensity: 0.85, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide });

    // ---- Suelo de baldosas, paredes y pasillo
    const tiles = (a, b, line, n = 8) => canvasTexture(1024, 1024, (x, w) => {
      const s = w / n; x.fillStyle = line; x.fillRect(0, 0, w, w);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const g = x.createLinearGradient(i * s, j * s, i * s + s, j * s + s), c = new THREE.Color((i + j) % 2 ? a : b).offsetHSL((rnd() - 0.5) * 0.012, 0, (rnd() - 0.5) * 0.035); g.addColorStop(0, `#${c.clone().offsetHSL(0, 0, 0.03).getHexString()}`); g.addColorStop(1, `#${c.getHexString()}`); x.fillStyle = g; x.beginPath(); x.roundRect(i * s + 4, j * s + 4, s - 8, s - 8, 9); x.fill(); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(i * s + 12, j * s + s - 14); x.lineTo(i * s + 12, j * s + 12); x.lineTo(i * s + s - 14, j * s + 12); x.stroke(); }
    }, { repeat: true });
    const floorT = tiles('#f4fbf6', '#7fd0c2', '#d9e6df'); floorT.repeat.set(2.2, 2);
    add(new THREE.Mesh(new THREE.PlaneGeometry(22, 14.2), std({ map: floorT, roughness: 0.22, envMapIntensity: 0.5 })), 0, 0.1, 0, false);
    const wallM = (t) => std({ map: t, roughness: 0.45, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.16 });
    const back = add(new THREE.Mesh(new THREE.PlaneGeometry(13, 13), wallM(A.wall)), 0, 7.1, 6, false); back.rotation.x = Math.PI / 2;
    const sideT = tiles('#ffd9df', '#fff1ea', '#f3c9c6', 8); sideT.repeat.set(2, 1.6);
    for (const s of [-1, 1]) { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(14.2, 11), wallM(sideT)), s * 6.5, 0.1, 5.5, false); m.rotation.set(Math.PI / 2, -s * Math.PI / 2, 0); }
    // Pared del pasillo con el hueco de la puerta
    const DW = 3.7, DH = 7.3, hallM = std({ map: A.hall, roughness: 0.8 }), pane = (x0, x1, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(x0, x1, uv.getX(i)) / 9 + 0.5, lerp(z0, z1, uv.getY(i)) / 9.5); for (const [f, y, m] of [[1, -7.12, hallM], [-1, -6.98, wallM(sideT)]]) { const q = add(new THREE.Mesh(g, m), (x0 + x1) / 2, y, (z0 + z1) / 2, false); q.rotation.x = Math.PI / 2; q.scale.z = f; if (f < 0) q.rotation.y = 0; } };
    pane(-16, -DW / 2, 0, 12); pane(DW / 2, 16, 0, 12); pane(-DW / 2, DW / 2, DH, 12);
    const wood = std({ color: 0x5a3520, roughness: 0.45 }), plank = canvasTexture(512, 512, (x, w) => { for (let i = 0; i < 6; i++) { x.fillStyle = ['#7a4a2b', '#865332', '#6d4125', '#7f4d2d', '#74472a', '#8a5735'][i]; x.fillRect((i * w) / 6, 0, w / 6 - 3, w); x.strokeStyle = 'rgba(40,18,8,.22)'; for (let j = 0; j < 14; j++) { x.lineWidth = 1 + rnd() * 2; x.beginPath(); const px = ((i + rnd()) * w) / 6; x.moveTo(px, 0); x.bezierCurveTo(px + 8, w * 0.3, px - 8, w * 0.6, px + 4, w); x.stroke(); } } }, { repeat: true }); plank.repeat.set(5, 4);
    add(new THREE.Mesh(new THREE.PlaneGeometry(30, 22), std({ map: plank, roughness: 0.35 })), 0, -18.1, 0, false);
    for (const [w, h, x, z] of [[0.42, DH + 0.42, -DW / 2 - 0.2, DH / 2 + 0.2], [0.42, DH + 0.42, DW / 2 + 0.2, DH / 2 + 0.2], [DW + 1.1, 0.5, 0, DH + 0.25]]) { const m = add(new THREE.Mesh(roundBox(w, h, 0.5, 0.05, 0.05), wood), x, -7.1, z); m.rotation.x = Math.PI / 2; }

    // ---- Puerta con bisagra a la izquierda
    const hinge = new THREE.Group(); hinge.position.set(-DW / 2, -7.05, 0); root.add(hinge);
    const doorM = std({ map: A.door, roughness: 0.35, envMapIntensity: 0.6 }), edgeM = std({ color: 0x0d6f70, roughness: 0.4 }), door = new THREE.Mesh(new THREE.BoxGeometry(DW - 0.04, 0.22, DH - 0.16), [edgeM, edgeM, edgeM, edgeM, doorM, doorM].map((m) => m)); // caras: ±X, ±Y, ±Z
    door.material = [edgeM, edgeM, doorM, doorM, edgeM, edgeM]; door.position.set(DW / 2, 0, DH / 2 + 0.08); door.castShadow = true; hinge.add(door);
    { const uv = door.geometry.attributes.uv, p = door.geometry.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / DW + 0.5, p.getZ(i) / DH + 0.5); }
    const onDoor = (m, x, z, y = -0.13) => { m.position.set(x, y, z); m.castShadow = true; hinge.add(m); return m; };
    const plate = onDoor(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 32), gold), DW - 0.55, 3.3); const knob = onDoor(new THREE.Mesh(new THREE.SphereGeometry(0.24, 28, 20), gold), DW - 0.55, 3.3, -0.42); onDoor(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 16), gold), DW - 0.55, 3.3, -0.25); void plate;
    const signT = (txt, a, b) => canvasTexture(512, 200, (x, w, h) => { x.fillStyle = b; x.beginPath(); x.roundRect(0, 0, w, h, 60); x.fill(); x.fillStyle = a; x.beginPath(); x.roundRect(14, 14, w - 28, h - 28, 48); x.fill(); drawText(x, fonts, 'BebasNeue', txt, { x: 24, y: 24, w: w - 48, h: h - 48 }, { layers: [{ fill: '#fff' }], track: 0.05 }); });
    const sign = new THREE.Group(); onDoor(sign, DW - 0.98, 4.25, -0.17); // cartelito giratorio
    for (const [t, r] of [[signT('OCUPADO', '#d8202f', '#fff6e0'), 0], [signT('LIBRE', '#1aa65a', '#fff6e0'), Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.57), std({ map: t, transparent: true, roughness: 0.3 })); m.rotation.set(Math.PI / 2, 0, 0); const g = new THREE.Group(); g.add(m); m.position.y = -0.05; g.rotation.x = r; sign.add(g); }
    const wcT = canvasTexture(512, 512, (x, w) => { x.fillStyle = '#f7c948'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.49, 0, 7); x.fill(); x.fillStyle = '#0f4d58'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.435, 0, 7); x.fill(); x.strokeStyle = '#f7c948'; x.lineWidth = 6; x.beginPath(); x.arc(w / 2, w / 2, w * 0.39, 0, 7); x.stroke(); drawText(x, fonts, 'BebasNeue', 'W.C.', { x: w * 0.16, y: w * 0.4, w: w * 0.68, h: w * 0.34 }, { layers: [{ fill: vgrad('#fff3b8', '#f7b92e') }] }); x.fillStyle = '#ffd65c'; x.beginPath(); const c = w / 2, y = w * 0.37; x.moveTo(c - 74, y); x.lineTo(c - 92, y - 78); x.lineTo(c - 42, y - 40); x.lineTo(c, y - 104); x.lineTo(c + 42, y - 40); x.lineTo(c + 92, y - 78); x.lineTo(c + 74, y); x.fill(); });
    const wc = onDoor(new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), std({ map: wcT, transparent: true, roughness: 0.25, metalness: 0.3 })), DW / 2, 5.95, -0.13); wc.rotation.x = Math.PI / 2;
    // Luz que se cuela por debajo y por los bordes de la puerta
    const leak = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.1, 5), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAlpha: { value: 0.6 }, uC: { value: new THREE.Color(0xffd07a) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_NOISE}uniform float uTime,uAlpha;uniform vec3 uC;varying vec2 vUv;void main(){float x=abs(vUv.x-.5)*2.;float a=pow(vUv.y,3.)*smoothstep(1.,.55,x)*(.75+.35*vn(vec2(vUv.x*6.,uTime*2.)))*uAlpha;gl_FragColor=vec4(uC*a*1.6,a);}` })); leak.position.set(0, -9.6, 0.03); root.add(leak);
    const gapL = new THREE.Mesh(new THREE.PlaneGeometry(DW, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdf9a).multiplyScalar(2.4) })); gapL.rotation.x = Math.PI / 2; gapL.position.set(0, -7.0, 0.04); root.add(gapL);

    // ---- El trono
    const wcG = new THREE.Group(); wcG.position.set(0, TY, 0); root.add(wcG);
    const put = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; wcG.add(q); return q; };
    const R = (z, y, rx, ry, egg = 0.1) => ({ z, y, rx, ry, egg });
    put(loft([R(0, 0.6, 1.3, 1.75), R(0.1, 0.6, 1.32, 1.77), R(0.3, 0.6, 1.2, 1.62), R(0.7, 0.62, 1.02, 1.42), R(1.1, 0.55, 1.12, 1.52), R(1.6, 0.35, 1.55, 1.95), R(2.0, 0.12, 1.9, 2.3), R(2.3, 0.02, 2.08, 2.5), R(2.48, 0, 2.12, 2.55), R(2.6, 0, 2.06, 2.48), R(2.64, 0, 1.94, 2.35), R(2.62, 0, 1.76, 2.12), R(2.5, 0, 1.7, 2.02), R(2.3, 0, 1.76, 2.06), R(2.0, 0, 1.72, 1.92, 0.04), R(1.6, 0, 1.6, 1.68, 0), R(1.2, 0, 1.3, 1.32, 0), R(0.9, 0, 0.8, 0.8, 0)], 72), china);
    put(roundBox(3.7, 1.35, 2.7, 0.3, 0.12), china, 0, 3.5, 3.6); put(roundBox(3.95, 1.5, 0.34, 0.34, 0.1), china, 0, 3.52, 5.1);
    // Botón de descarga sobre el tanque: la tapa abierta se apoya en su frente y ahí una palanca estorbaría
    put(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 40).rotateX(Math.PI / 2), gold, 0, 3.55, 5.3); const lever = put(new THREE.CylinderGeometry(0.32, 0.34, 0.16, 40).rotateX(Math.PI / 2), gold, 0, 3.55, 5.38);
    for (const x of [-0.82, 0.82]) put(new THREE.CapsuleGeometry(0.15, 0.42, 6, 18).rotateZ(Math.PI / 2), gold, x, 2.44, 3.0);
    const oval = (rx, ry) => { const s = new THREE.Shape(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2, x = Math.cos(a) * rx * (1 - 0.1 * (0.5 - 0.5 * Math.sin(a))), y = Math.sin(a) * ry; if (i) s.lineTo(x, y); else s.moveTo(x, y); } return s; };
    const seatS = oval(2.12, 2.52); seatS.holes.push(oval(1.62, 1.92));
    const slab = (s, d, b) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 40 }); return g; };
    const goldSeat = M.gold({ color: 0xffb52e, roughness: 0.17, envMapIntensity: 2.1 }), seat = new THREE.Group(); seat.position.set(0, 2.42, 2.72); wcG.add(seat); const seatM = new THREE.Mesh(slab(seatS, 0.1, 0.1), goldSeat); seatM.position.y = -2.42; seatM.castShadow = seatM.receiveShadow = true; seat.add(seatM);
    const lid = new THREE.Group(); lid.position.set(0, 2.42, 3.07); wcG.add(lid); const lidM = new THREE.Mesh(slab(oval(2.16, 2.56), 0.08, 0.1), china); lidM.position.set(0, -2.42, -0.05); lidM.castShadow = true; lid.add(lidM);
    const crest = new THREE.Mesh(new THREE.CircleGeometry(0.95, 48), std({ map: wcT, transparent: true, metalness: 0.3, roughness: 0.25 })); crest.position.set(0, -2.42, 0.16); lid.add(crest);

    // Agua: remolino que se va calmando hasta que se ve la foto, con espuma, ondas y reflejos
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.66, 72), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: photo.texture }, uSpin: { value: 1 }, uShow: { value: 0 }, uAng: { value: 0 }, uFoam: { value: 1 }, uPop: { value: 0 } },
      vertexShader: 'uniform float uSpin;varying vec2 vP;void main(){vP=position.xy/1.66;vec3 p=position;p.z-=uSpin*.55*(1.-smoothstep(0.,.8,length(vP)));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform sampler2D uMap;uniform float uTime,uSpin,uShow,uAng,uFoam,uPop;varying vec2 vP;
        void main(){float r=length(vP),a=atan(vP.y,vP.x);float tw=uSpin*(5.5*(1.-r)+1.2/(r+.18));
          vec2 rip=vec2(vn(vP*4.+uTime*.7),vn(vP*4.-uTime*.6+9.))-.5;float ring=sin(r*26.-uTime*5.)*.006*(1.-uSpin)*smoothstep(1.,.2,r);
          float aa=a+tw+uAng;vec2 q=vec2(cos(aa),sin(aa))*(r+ring)*(1.+.5*uSpin*r)+rip*.045*(.35+uSpin);
          vec3 ph=texture2D(uMap,clamp(q*.5+.5,.002,.998)).rgb;
          float sp=fbm(vec2(a*1.6+tw*1.25+uAng+log(r+.05)*2.4,r*4.-uTime*1.2));vec3 w=mix(vec3(.02,.30,.42),vec3(.20,.80,.86),smoothstep(.25,.75,sp));w=mix(w,vec3(.9,1.,1.),smoothstep(.62,.8,sp));w*=mix(.35,1.,smoothstep(.0,.4,r+.25*(1.-uSpin)));
          vec3 c=mix(w,ph*1.02,uShow);
          float ca=pow(vn(vP*7.+vec2(uTime*.8,-uTime*.5))*vn(vP*8.-vec2(uTime*.6,uTime*.7)+4.),2.2);c+=vec3(.75,1.,1.)*ca*mix(1.1,.16,uShow*(1.-uSpin));
          float fo=smoothstep(.90,.985,r+.055*fbm(vec2(a*5.+uTime*.4,uTime*.3))+uFoam*.12*(vn(vec2(a*9.+uTime,uTime*.6))));c=mix(c,vec3(.95,1.,1.),fo*.92);
          c+=vec3(1.)*smoothstep(.035,.0,abs(length(vP-vec2(-.42,.5))-.17))*step(.05,vP.y-vP.x-.35)*.0;
          gl_FragColor=vec4(c,1.);}` })); water.position.set(0, 0, WATER); wcG.add(water);
    const wu = water.material.uniforms;

    // ---- Alfombra, papel con el nombre y rollo
    const matT = canvasTexture(1024, 512, (x, w, h) => { x.fillStyle = '#15427c'; x.beginPath(); x.roundRect(8, 8, w - 16, h - 16, 90); x.fill(); x.save(); x.clip(); for (let i = 0; i < 26000; i++) { const px = rnd() * w, py = rnd() * h, a = rnd() * 7; x.strokeStyle = `hsla(${208 + rnd() * 14},75%,${20 + rnd() * 24}%,.5)`; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 9, py + Math.sin(a) * 9); x.stroke(); } x.restore(); x.strokeStyle = 'rgba(255,214,92,.95)'; x.lineWidth = 12; x.setLineDash([26, 18]); x.beginPath(); x.roundRect(44, 44, w - 88, h - 88, 62); x.stroke(); });
    const mat = add(new THREE.Mesh(roundBox(6.5 * k, 2.1 * k, 0.16, 0.5, 0.06), [std({ map: matT, roughness: 1, envMapIntensity: 0.3 }), std({ color: 0x0f3364, roughness: 1 })]), 0, -4.02, 0.09); { const g = mat.geometry, uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (6.5 * k) + 0.5, p.getY(i) / (2.1 * k) + 0.5); }
    const lines = splitName(person.name, 13), NW = W * 0.965, NH = lines.length > 1 ? 1.62 : 1.34, NY = -2.36, PXW = 2048, PXH = Math.round((PXW * NH) / NW);
    const splash = (x, S) => { // agua con ola, espuma y burbujas dentro de las letras del papel
      const n = Math.max(8, Math.round(S)), t = document.createElement('canvas'), c = t.getContext('2d'), q = seeded(6), wave = (y, col, a, ph) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, n); for (let i = 0; i <= n; i += 2) c.lineTo(i, y * n + Math.sin((i / n) * Math.PI * 4 + ph) * a * n); c.lineTo(n, n); c.fill(); }; t.width = t.height = n;
      c.fillStyle = '#18b9cf'; c.fillRect(0, 0, n, n); wave(0.52, '#8ff0f2', 0.03, 0.8); wave(0.565, '#0f9fc4', 0.03, 0); wave(0.8, '#0b7fb0', 0.025, 2);
      for (let i = 0; i < 20; i++) { const u = (0.06 + q() * 0.88) * n, v = (0.62 + q() * 0.33) * n, r = (0.010 + q() * 0.022) * n; c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(u, v, r, 0, 7); c.fill(); }
      return x.createPattern(t, 'repeat');
    };
    const tp = canvasTexture(PXW, PXH, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f2efe9'); g.addColorStop(0.12, '#ffffff'); g.addColorStop(0.88, '#ffffff'); g.addColorStop(1, '#e8e4dc'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(150,170,180,.20)'; x.lineWidth = 4; for (let i = 0; i < 34; i++) for (let j = 0; j < 6; j++) { const px = (i + (j % 2) * 0.5) * (w / 33), py = (j + 0.5) * (h / 6); x.beginPath(); x.moveTo(px, py + 13); x.bezierCurveTo(px - 26, py - 8, px - 11, py - 23, px, py - 9); x.bezierCurveTo(px + 11, py - 23, px + 26, py - 8, px, py + 13); x.stroke(); } // corazoncitos en relieve
      x.strokeStyle = 'rgba(120,135,145,.6)'; x.setLineDash([12, 11]); x.lineWidth = 4; for (const u of [0.25, 0.5, 0.75]) { x.beginPath(); x.moveTo(w * u, 0); x.lineTo(w * u, h); x.stroke(); } x.setLineDash([]);
      drawText(x, fonts, 'Baloo2', lines, { x: w * 0.02, y: h * 0.03, w: w * 0.96, h: h * 0.94 }, { layers: [{ stroke: '#ffffff', lw: 0.2, fill: '#fff' }, { fill: '#0a4c5a', stroke: '#0a4c5a', lw: 0.035, dx: 0.03, dy: 0.04 }, { fill: splash }], upper: false, pad: 0.07 });
    });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(NW, NH, 90, 1), new THREE.ShaderMaterial({ uniforms: { uMap: { value: tp }, uP: { value: 0 }, uTime: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: 'uniform float uP,uTime;varying vec2 vUv;varying float vL;void main(){vUv=uv;vec3 p=position;float w=smoothstep(uP,uP-.3,uv.x);p.z+=(sin(uv.x*17.-uTime*1.4)*.05+sin(uv.x*7.+uTime)*.05)*w+.1*smoothstep(uP-.12,uP,uv.x);vL=1.-cos(uv.x*17.-uTime*1.4)*.05*w;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform sampler2D uMap;uniform float uP;varying vec2 vUv;varying float vL;void main(){if(vUv.x>uP)discard;gl_FragColor=vec4(texture2D(uMap,vUv).rgb*vL*1.02*(1.-.3*smoothstep(uP-.05,uP,vUv.x)),1.);}' })); strip.position.set(0, NY, 0.75); strip.renderOrder = 5; root.add(strip);
    const shadeM = new THREE.Mesh(new THREE.PlaneGeometry(NW * 1.05, NH * 1.35), new THREE.ShaderMaterial({ uniforms: { uP: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uP;varying vec2 vUv;void main(){vec2 q=abs(vUv-.5)*2.;float a=smoothstep(1.,.72,q.y)*smoothstep(1.,.95,q.x)*smoothstep(uP+.04,uP-.04,vUv.x)*.42;gl_FragColor=vec4(.0,.09,.1,a);}' })); shadeM.position.set(0.1, NY - 0.16, 0.42); shadeM.renderOrder = 4; root.add(shadeM);
    const roll = new THREE.Group(); root.add(roll); { const paper = std({ color: 0xffffff, roughness: 0.95 }), end = canvasTexture(256, 256, (x, w) => { x.fillStyle = '#fbf9f4'; x.fillRect(0, 0, w, w); x.strokeStyle = 'rgba(150,150,150,.4)'; for (let r = 30; r < 128; r += 5) { x.beginPath(); x.arc(w / 2, w / 2, r, 0, 7); x.stroke(); } x.fillStyle = '#b98a5a'; x.beginPath(); x.arc(w / 2, w / 2, 44, 0, 7); x.fill(); x.fillStyle = '#2a1a10'; x.beginPath(); x.arc(w / 2, w / 2, 36, 0, 7); x.fill(); }), m = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, NH, 40), [paper, std({ map: end }), std({ map: end })]); m.castShadow = true; roll.add(m); }

    // Nivel (o puntos) en letras de oro sobre la alfombra
    const sk = letterSkin(''), tank = (c, L) => { // loza blanca llena de agua hasta la mitad, con ola, burbujas y brillo de esmalte
      L.fill(vert(c, -0.4, 0.1, '#e9f2f4', '#c4dde6')); const wave = (y, col, ph) => { c.fillStyle = col; c.beginPath(); c.moveTo(L.x0, L.y1); for (let q = L.x0; q <= L.x1 + 0.02; q += 0.02) c.lineTo(q, y + Math.sin((q + L.X) * 11 + ph) * 0.028); c.lineTo(L.x1, L.y1); c.fill(); };
      wave(-0.10, '#a8ecff', 1.4); wave(-0.055, vert(c, -0.08, 0.4, '#27c4e8', '#0a6fc0'), 0);
      for (let k = 0; k < 16; k++) { const q = L.x0 + L.rnd() * L.w, y = L.rnd() * 0.36, r = 0.008 + L.rnd() * 0.022; dot(c, q, y, r, 'rgba(255,255,255,.55)'); dot(c, q - r * 0.3, y - r * 0.3, r * 0.35, '#fff'); }
      L.line(0, 0.032, vert(c, -0.36, 0.36, '#f2f7f8', '#a9cbd9')); L.line(0.032, 0.008, 'rgba(10,70,110,.55)'); L.line(0.05, 0.022, vert(c, -0.36, 0, 'rgba(255,255,255,.9)', 'rgba(255,255,255,0)'));
    };
    const gm = M.goldText({ map: sk.map, color: 0xb9c4c8, metalness: 0, roughness: 0.42, envMapIntensity: 0.32, clearcoat: 0.6 }), G = ['#c9690a', '#ffcf3f', '#fff8d2'], row = statRow(person, { font: fonts.Baloo2, material: gm, maxW: 5.4, wordX: -1.0, numX: 1.25, word: { size: 0.8, depth: 0.24, bevel: 0.045, maxW: 2.2, maxH: 0.62, gradient: G, paint: sk.paint(tank) }, num: { size: 1.35, depth: 0.32, bevel: 0.05, gradient: G, paint: sk.paint(tank) } }); row.position.set(0, -4.02, 0.42); row.scale.setScalar(k); root.add(row);

    // ---- Patitos de goma con corona
    const ducks = [[-W * 0.5 + 0.95, 0.15, 0.62, 0], [W * 0.5 - 0.9, 0.55, 0.52, 1], [W * 0.5 - 0.72, -0.95, 0.4, 2]].map(([x, y, s, i]) => { const g = new THREE.Group(), m = i ? A.duck.clone(true) : A.duck; m.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (!i) { o.material.roughness = 0.28; o.material.metalness = 0; o.material.envMapIntensity = 0.8; } } }); m.scale.setScalar(s * 2.6); m.rotation.x = 0.62; g.add(m); g.position.set(x, y, 0.9); root.add(g); return { g, m, x, y, s, i }; });

    // ---- Burbujas de jabón, vapor, gotas y destellos dibujados
    const BN = 26, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN,vV;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vN=normalize(mat3(instanceMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'varying vec3 vN,vV;void main(){vec3 n=normalize(vN);float f=pow(1.-max(0.,dot(n,normalize(vV))),2.4);vec3 ir=.55+.45*cos(6.283*(f*1.6+n.y*.35+vec3(0.,.33,.67)));float hi=smoothstep(.955,.985,dot(n,normalize(vec3(-.45,.5,.75))))*.75;gl_FragColor=vec4(ir*f*.9+hi,f*.8+hi);}' }), BN); bub.frustumCulled = false; bub.renderOrder = 30; root.add(bub);
    const bs = Array.from({ length: BN }, () => ({ x: (rnd() - 0.5) * W * 1.25, y: (rnd() - 0.5) * 10, z: rnd() * 11, s: 0.08 + rnd() ** 2 * 0.34, v: 0.5 + rnd() * 0.8, p: rnd() * 9 })), m4 = new THREE.Matrix4(), qI = new THREE.Quaternion(), vS = new THREE.Vector3(), vP = new THREE.Vector3();
    const drops = burst({ emitters: [{ t: SPLASH, p: [0, TY, WATER + 0.2], n: 230, w: 2.4, h: 2.4, st: 0.1 }, { t: BUBBLE + 1.05, p: [0, TY, WATER + 1.4], n: 50, w: 1.6, h: 1.6 }], speed: [3, 11], dir: [0, 0, 1], spread: 0.75, gravity: 0, drag: 1.1, life: [0.6, 1.5], size: [0.07, 0.34], colors: [0xffffff, 0xaef3ff, 0x4fd6ee], gain: 1.05, additive: false });
    const steam = motes({ count: 70, box: [6, 5, 8], center: [0, -6.4, 3.6], vel: [0, -1.1, 0.7], size: [0.6, 2.2], colors: [0xffe9c0, 0xffffff], gain: 0.1, twinkle: 0.2 }); const dust = motes({ count: 90, box: [12, 11, 4], center: [0, 0, 3.2], vel: [0, 0.1, 0.25], size: [0.02, 0.06], colors: [0xfff0b8, 0xffffff], gain: 1.2, twinkle: 0.9 });
    root.add(drops, steam, dust);
    const holy = glow({ color: 0xffd98a, size: 15, gain: 0.55, power: 1.7, order: 1 }); holy.rotation.x = Math.PI / 2; holy.position.set(0, 6.6, 4.2); root.add(holy);
    // Rayos dibujados detrás del trono: el momento sagrado
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uTime,uAlpha;varying vec2 vUv;void main(){float r=length(vUv),a=atan(vUv.y,vUv.x)+uTime*.35;float s=smoothstep(-.06,.06,sin(a*14.));float al=smoothstep(1.,.35,r)*smoothstep(.12,.3,r)*uAlpha;gl_FragColor=vec4(mix(vec3(1.,.78,.25),vec3(1.,.95,.7),s)*1.05,al*mix(.35,.9,s));}' })); rays.rotation.x = Math.PI / 2; rays.position.set(0, 6.7, 4.1); root.add(rays);

    // Letreros de cómic pegados a la cámara
    const fx = new THREE.Group(); root.add(fx);
    const toc = [0, 1, 2].map((i) => { const m = sfx(ctx, '¡TOC!', { w: 2.5 - i * 0.1, fill: ['#ffffff', '#ffe14d'], stroke: '#3a1405', rim: '#ff8a1f', ratio: 0.55, rot: [0.25, -0.18, 0.1][i] }); fx.add(m); return m; });
    const flush = sfx(ctx, '¡FLUSHHH!', { w: 6.2, font: 'Knewave', fill: ['#ffffff', '#5fe3ff', '#1296e6'], stroke: '#04263f', rim: '#ffffff', arc: -0.28, ratio: 0.42, rot: 0.1 }); fx.add(flush);
    const pop = sfx(ctx, '¡PLOP!', { w: 2.6, fill: ['#ffffff', '#7af0ff'], stroke: '#053a4a', rim: '#ffffff', ratio: 0.55, rot: -0.15 }); root.add(pop);
    const talk = drawing(1024, 560, 3.5, (x, w, h) => { x.lineJoin = 'round'; const b = (o) => { x.beginPath(); x.ellipse(w * 0.5, h * 0.42, w * 0.46 - o, h * 0.37 - o, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(w * 0.6 + o, h * 0.66); x.lineTo(w * 0.8 - o * 0.6, h * 0.98 - o * 2.2); x.lineTo(w * 0.79 - o, h * 0.58); x.fill(); }; x.fillStyle = '#1a0d08'; b(0); x.fillStyle = '#ffffff'; b(15); drawText(x, fonts, 'Knewave', '¡OCUPADO!', { x: w * 0.08, y: h * 0.16, w: w * 0.84, h: h * 0.52 }, { layers: [{ fill: '#e02236' }], jitter: 0.05, pad: 0.05 }); }, { order: 71, depthTest: false }); fx.add(talk);
    const stars = screenLayer(ctx, `vec3 c=vec3(0.);float a=0.;for(int i=0;i<9;i++){float f=float(i);vec2 h=h22(vec2(f,floor(uTime*1.6+f*.37)));float t=fract(uTime*1.6+f*.37);vec2 q=p-(h*2.-1.)*vec2(uAsp*.95,.95);float s=.09*sin(t*3.1416)*(.5+h.x);q=abs(q);float z=s*1.35+.0001,d=sqrt(q.x/z)+sqrt(q.y/z);float k=smoothstep(1.,.86,d);a=max(a,k);}o=vec4(vec3(1.,.98,.82)*1.25,a);`, {}, { order: 55 });

    const D = view.dist, cam = camPath([
      [0, [0.5, -23.5, 3.2], [0, -7, 3.75], 30], [2.7, [-0.2, -21.4, 3.4], [0.1, -7, 3.75], 30], [4.0, [0, -20.6, 3.5], [0, -7, 3.6], 31], [5.15, [0, -11.4, 4.3], [0, 2, 2.6], 38, E.io3], [6.05, [0, -9.4, 4.9], [0, 2.2, 2.6], 38],
      [6.85, [0, -0.6, 9.4], [0, TY, 1.6], 40, E.io3], [7.5, [0, TY - 0.35, 8.6], [0, TY, 1.6], 36], [8.9, [0, 0, D], [0, 0, 0], 30, E.io3], [99, [0, 0, D], [0, 0, 0], 30]]);
        return {
      update(t, rig) {
        const OUT = ctx.out + 0.25, B = ctx.vez(t), BUBBLE = B.at; drops.material.uniforms.uTime.value = B.ts;
        // Cámara: del pasillo al trono y de ahí a mirar dentro de la taza
        const c = cam(t), live = Math.max(0, t - 9), up = seg(t, 5.95, 6.95, E.io);
        rig.eye = c.eye; rig.at = c.at; rig.fov = c.fov; rig.eye[0] += Math.sin(live * 0.42) * 0.55 * seg(t, 9, 11) + drift(t, 1) * 0.12; rig.eye[1] += Math.sin(live * 0.31) * 0.32 * seg(t, 9, 11);
        rig.up = [0, Math.sin(up * Math.PI / 2), Math.max(0.0001, Math.cos(up * Math.PI / 2))]; if (up >= 1) rig.up = [Math.sin(live * 0.37) * 0.02, 1, 0];
        const knock = KNOCK.reduce((s, a) => s + hit(t, a, 13), 0), rumble = seg(t, FLUSH, FLUSH + 0.25) * (1 - seg(t, FREE - 0.3, FREE));
        rig.shake = knock * 0.25 + rumble * 0.4 + hit(t, OPEN + 0.05, 4) * 0.5 + hit(t, SPLASH, 4) * 0.9 + hit(t, LEVEL + 0.32, 7) * 0.35;
        post.uWet.value = hit(t, SPLASH + 0.02, 2.2) * 0.8; const sw = seg(t, OUT, OUT + 1.35, E.in2); post.uSwirl.value = sw;
        ctx.fx.uFlash.value = hit(t, OPEN + 0.12, 5) * 0.35 + hit(t, SPLASH, 7) * 0.35; ctx.fx.uFlashC.value.set(0xfff0c8);

        // Puerta: tiembla con los golpes, retumba con la cadena y se abre de par en par
        const shut = 1 - seg(t, OPEN, OPEN + 0.2), swing = springy((u) => (u > OPEN ? 1 : 0), t, 1.15, 0.5);
        hinge.rotation.z = swing * 1.92 + (Math.sin(t * 95) * (knock * 0.012 + rumble * 0.008)) * shut; hinge.visible = t < 7;
        knob.scale.setScalar(1 + hit(t, FREE, 10) * 0.12); sign.rotation.x = springy((u) => (u > FREE ? Math.PI : 0), t, 2.4, 0.4) + Math.sin(t * 60) * (knock + rumble) * 0.06;
        leak.material.uniforms.uAlpha.value = (0.5 + 0.12 * Math.sin(t * 7) * Math.sin(t * 3.1) + rumble * 0.5) * shut + seg(t, OPEN, OPEN + 0.4) * 1.1; gapL.visible = t < OPEN + 0.1;
        const inn = seg(t, OPEN, OPEN + 0.5); inside.intensity = lerp(1.5, 9, inn) * (1 - 0.85 * up); hallL.intensity = 420 * (1 - 0.6 * inn); sun.intensity = lerp(0.8, 1.55, up);
        holy.material.uniforms.uAlpha.value = inn * (1 - up) * 0.8; rays.material.uniforms.uAlpha.value = seg(t, THRONE - 0.5, THRONE) * (1 - up) * 0.85; rays.visible = up < 1 && t > OPEN;
        steam.visible = t > FLUSH && t < DIVE + 0.6; steam.material.uniforms.uAlpha && (steam.material.uniforms.uAlpha.value = seg(t, FLUSH, FLUSH + 0.6) * (1 - seg(t, DIVE, DIVE + 0.6)));

        // El trono: la tapa se abre sola, el asiento brinca y la palanca baja
        // Se abre hasta apoyarse en el tanque (nunca más allá) y ahí rebota dos veces
        const op = seg(t, THRONE + 0.42, THRONE + 0.72, E.in2), bo = Math.max(0, t - THRONE - 0.72), half = 0.3;
        lid.rotation.x = -(LIDMAX * op - (op < 1 ? 0 : Math.abs(Math.sin(bo / half * Math.PI)) * 0.34 * Math.pow(0.3, Math.floor(bo / half)) * (bo < half * 4)) - hit(t, SPLASH, 5) * Math.abs(Math.sin(t * 34)) * 0.07);
        seat.rotation.x = -Math.max(0, hit(t, THRONE + 0.75, 7) * 0.3 + hit(t, BUBBLE + 1.05, 6) * 0.12) * Math.abs(Math.sin((t - THRONE) * 16)); lever.position.z = 5.38 - (seg(t, OUT - 0.25, OUT) * (1 - seg(t, OUT + 0.4, OUT + 0.7)) + seg(t, FLUSH - 0.2, FLUSH)) * 0.1;
        const hop = hit(t, THRONE + 0.45, 6) * Math.abs(Math.sin((t - THRONE) * 18)); wcG.scale.set(1 + hop * 0.02, 1 + hop * 0.02, 1 - hop * 0.05);
        // El remolino pierde fuerza y la foto se va formando en el agua
        const calm = seg(t, SPLASH + 0.1, SPLASH + 1.75, E.out3), spin = (1 - calm) + sw * 1.2 + hit(t, BUBBLE + 1.05, 3) * 0.05; wu.uSpin.value = spin; wu.uShow.value = seg(t, SPLASH - 0.1, SPLASH + 0.9) * (1 - sw * 0.7); wu.uAng.value = -(1 - calm) * 9 + sw * sw * 16; wu.uFoam.value = 0.35 + spin * 0.7;

        // Papel: el rollo corre de lado a lado y deja el nombre
        const p = seg(t, NAME, NAME + 0.95, E.io), end = NW / 2 + 0.35; strip.material.uniforms.uP.value = p * 1.03; shadeM.material.uniforms.uP.value = p; strip.visible = shadeM.visible = p > 0;
        const rx = -NW / 2 + p * NW, off = seg(t, NAME + 0.9, NAME + 1.6, E.in2); roll.visible = t > NAME - 0.5 && off < 1; roll.position.set(lerp(-NW / 2 - 3 * (1 - seg(t, NAME - 0.45, NAME, E.out3)), rx, p > 0 ? 1 : 0) + off * 4 + (p >= 1 ? end - NW / 2 : 0), NY, 1.2 + Math.abs(Math.sin(off * 6)) * 0.3); roll.rotation.y = (roll.position.x / 0.62); roll.scale.set(1 - p * 0.28, 1, 1 - p * 0.28);

        // Alfombra y nivel
        const mt = springy((u) => (u > NAME + 0.55 ? 1 : 0), t, 2.2, 0.55); mat.scale.set(Math.max(0.001, mt), Math.max(0.001, mt), 1); mat.visible = t > NAME + 0.55;
        const dn = seg(t, LEVEL, LEVEL + 0.32, E.in2); row.visible = dn > 0; row.position.z = lerp(9, 0.42, dn); row.rotation.x = (1 - dn) * -0.7 + Math.sin(t * 1.3) * 0.05 * dn; row.rotation.y = Math.sin(t * 0.9) * 0.12 * dn; row.scale.setScalar(k * (1 + hit(t, LEVEL + 0.32, 8) * 0.14)); row.userData.count(seg(t, LEVEL + 0.1, LEVEL + 1.15, E.out3));

        // Patitos: caen, rebotan y bailan al compás
        for (const d of ducks) {
          const a = NAME + 0.75 + d.i * 0.22, f = seg(t, a, a + 0.42, E.in2), beat = Math.max(0, t - a - 0.42), b = Math.abs(Math.sin(beat * 3.3 + d.i)) * (0.35 + 0.65 * seg(beat, 0.8, 2)), sq = hit(t, a + 0.42, 7);
          d.g.visible = f > 0; d.g.position.set(d.x, d.y, lerp(12, 0.95, f) + b * 0.5); d.g.rotation.set(Math.PI / 2 - 0.85 + Math.sin(beat * 3.3 + d.i) * 0.07, 0, Math.sin(beat * 1.65 + d.i * 2) * 0.32 + (d.x > 0 ? 0.35 : -0.35)); d.g.scale.set(1 + sq * 0.25 - b * 0.05, 1 - sq * 0.3 + b * 0.08, 1 + sq * 0.25 - b * 0.05); d.g.rotation.order = 'ZXY';
        }
        // Burbujas: suben hacia la cámara; una enorme infla y revienta sobre la foto
        const big = seg(t, BUBBLE, BUBBLE + 1.05, E.out3), on = seg(t, SPLASH + 0.6, SPLASH + 2);
        bs.forEach((b, i) => { let z = (b.z + t * b.v) % 12; vP.set(b.x + Math.sin(t * 0.8 + b.p) * 0.3, b.y + Math.cos(t * 0.6 + b.p) * 0.25, z + 0.4); let s = b.s * on * clamp01(z * 0.8) * clamp01((12 - z) * 0.6); if (i === 0) { const live2 = t > BUBBLE && t < BUBBLE + 1.05; vP.set(Math.sin(t * 5) * 0.06, TY + Math.cos(t * 4) * 0.05, WATER + 0.5 + big * 1.6); s = live2 ? big * 1.25 * (1 + Math.sin(t * 17) * 0.02) : 0; } vS.setScalar(Math.max(0.0001, s)); bub.setMatrixAt(i, m4.compose(vP, qI, vS)); }); bub.instanceMatrix.needsUpdate = true;
        pop.position.set(1.5 * k, TY + 1.25, 5); pop.userData.at(t, BUBBLE + 1.05, BUBBLE + 1.8, k);

        // Letreros: siempre de frente a la cámara
        fx.position.set(0, -11.5, 4.2); fx.rotation.set(Math.PI / 2, 0, 0); const near = 0.62 * Math.min(1.15, W / 6.6);
        toc.forEach((m, i) => { m.position.set([-1.25, 1.35, -0.7][i] * near * 1.25, [1.3, 0.35, -0.75][i], 0); m.userData.at(t, KNOCK[i], KNOCK[i] + 0.55, near); });
        const tk = springy((u) => (u > SHOUT ? 1 : 0), t, 3.6, 0.42); talk.visible = t > SHOUT && t < FLUSH + 0.05; talk.position.set(0, -0.35, 0.1); talk.scale.setScalar(Math.max(0.001, tk * near * (1 - seg(t, FLUSH - 0.1, FLUSH + 0.05)))); talk.rotation.z = -0.06 + Math.sin(t * 34) * 0.012;
        flush.position.set(0, 0.6, 0.2); flush.userData.at(t, FLUSH, FREE + 0.1, near * 0.92 * (1 + 0.05 * Math.sin(t * 38)));
        stars.userData.u.uAlpha.value = seg(t, THRONE - 0.3, THRONE) * (1 - seg(t, DIVE, DIVE + 0.3)) + 0.55 * seg(t, NAME + 1, NAME + 2) * (1 - sw);
      },
      dispose() { row.userData.dispose?.(); }
    };
  }
};
