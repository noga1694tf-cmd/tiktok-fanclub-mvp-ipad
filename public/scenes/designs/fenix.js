// 1 · FÉNIX DEL VOLCÁN — el cráter estalla, el fénix nace del fuego y abre las alas; la foto arde dentro de un corazón de rubí.
import { THREE, E, seg, hit, lerp, motes, burst, glow, shockRing, flameSheet, heartPoints, gemRing, photoMesh, letters3D, counter3D, splitName, M, footShade, addSelf, addFace } from '../kit.js';
import { FeatherSet, Wing } from '../plumage.js';
import { worldPlate } from '../stage.js';

const ERUPT = 1.35, OPEN = 3.15, BEAT = 4.0, HEART = 4.25, NAME = 5.9;

// Dónde están la boca, los ojos y la cresta en el modelo de la cabeza
const FACE = { mouth: { y: 0.132, z: 0.11, slope: -0.3 }, hinge: [0.13, 0.075], low: { y0: 0.025, y1: 0.045, x: 0.066 }, brow: [0.235, 0.12], eyes: { at: [[-0.0525, 0.2], [0.0525, 0.2]], r: [0.0135, 0.0095], z: 0.09 }, iris: [[1, 0.72, 0.12], [1, 0.3, 0.02]], turn: { y0: -0.03, y1: 0.13, x: 9, pivot: [0, -0.06] }, mane: { ring: [0.2, 0.34, 0.6, 0.7], c: [0, 0.15], y0: 0.3, amp: 0.009 } };

const TS = 3.2, TY = 0.45, ROOT = [0.62, 0.2, 0]; // tamaño y altura de la escultura; dónde nacen las alas

export default {
  id: 'fenix', name: 'Fénix del Volcán', tag: 'Erupción, alas de fuego y corazón de rubí', emoji: '🔥', colors: ['#ff5a1f', '#ffc247', '#5a0b16'],
  fonts: ['Cinzel'],
  assets: { bg: 'fenix_bg.webp', bgD: ['fenix_bg_d.webp', { data: true }], fly: 'fenix_pluma.webp', cov: 'fenix_cobertera.webp', tail: 'fenix_cola.webp', sculpt: 'fenix_talla.webp', body: 'fenix_body.glb' },
  background: 0x0a0203, bloom: { strength: 0.24, radius: 0.5, threshold: 1.1 }, look: { shadow: 0x0a0004, vig: 0.42 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = W / 7.5;
    const plate = worldPlate(ctx, A.bg, A.bgD, {
      z: -13, relief: 7, bright: 0.72, uniforms: { uA: { value: 0 } },
      fx: `vec3 b=texture2D(uMap,uv).rgb;float hot=smoothstep(.12,.55,b.r-b.b*1.2);uv.y+=(fbm(vec2(uv.x*26.,uv.y*13.+uTime*.55))-.5)*.016*hot;SAMPLE float f=fbm(uv*vec2(20.,15.)+vec2(0.,uTime*.8));c*=1.+hot*(f*2.2-.7)*(1.+uA*2.);c+=vec3(1.,.2,.03)*uA*.1*(1.-vUv.y);`
    });
    ctx.env({ texture: A.bg, gain: 1.1, lights: [{ p: [0, 9, 9], w: 12, h: 5, color: 0xfff0d8, gain: 6 }, { p: [-11, 2, 4], w: 4, h: 9, color: 0xff8a42, gain: 2.6 }, { p: [0, 3, 15], w: 12, h: 9, color: 0xfff6ea, gain: 1 }, { p: [11, 2, 4], w: 4, h: 9, color: 0xff5a3a, gain: 2.2 }, { p: [0, -9, 5], w: 14, h: 4, color: 0xff7a20, gain: 2 }] });
    const key = new THREE.DirectionalLight(0xfff0dc, 2.8); key.position.set(-3, 6, 9);
    const under = new THREE.PointLight(0xff5a18, 0, 26, 1.4); under.position.set(0, -4, 4);
    root.add(key, under);

    // Columna de lava
    const pillar = flameSheet({ w: 7.5, h: 13, gain: 1.5, inner: 0xffc860, scale: 2.6, speed: 1.9 }); pillar.position.set(0, 0.4, -4);
    const aura = flameSheet({ w: 10.5 * k, h: 10.5 * k, gain: 0.8, scale: 3.4, speed: 0.75, shape: 'radial', inner: 0xff8a2a, outer: 0xff1a04 }); aura.position.set(0, 1.2, -2);
    const halo = glow({ color: 0xff4a10, size: 12, gain: 0.45, power: 2.2 }); halo.position.set(0, 1, -3.4);
    const lava = burst({ emitters: [{ t: ERUPT, p: [0, -4.8, -2], n: 220, w: 2.4, st: 0.9 }, { t: 1.9, p: [0, -4.8, -1], n: 120, w: 3, st: 1 }], dir: [0, 1, 0.12], spread: 0.36, speed: [7, 17], gravity: -11, drag: 0.35, life: [1.1, 2.3], size: [0.1, 0.38], colors: [0xff6a14, 0xffa63a, 0xff3806], gain: 2.4, shape: 'streak' });
    const feathers = burst({ emitters: [{ t: OPEN + 0.15, p: [-2.4 * k, 1.8, 0.5], n: 70, w: 3, h: 2 }, { t: OPEN + 0.15, p: [2.4 * k, 1.8, 0.5], n: 70, w: 3, h: 2 }], speed: [1.5, 6], gravity: 0.6, life: [1, 2.6], size: [0.08, 0.26], colors: [0xffb347, 0xff5a14, 0xfff0b0], gain: 2, shape: 'spark' });
    const embers = motes({ count: 190, box: [13, 14, 9], center: [0, 0, 1], vel: [0.12, 1.15, 0], size: [0.03, 0.14], colors: [0xff8a2c, 0xff4a10, 0xffd27a], gain: 2.3, shape: 'spark', sway: 0.45 });
    const ring = shockRing({ color: 0xffa24a, size: 17, gain: 1.7 }); ring.position.set(0, -1, 0);
    const ring2 = shockRing({ color: 0xffd48a, size: 14, gain: 1.4 }); ring2.position.set(0, 0.6, -1.4);
    root.add(pillar, halo, aura, lava, feathers, embers, ring, ring2);

    // Fénix: esqueleto con unas mil plumas independientes
    const bird = new THREE.Group(), BQ = 0.86 * k; bird.scale.setScalar(BQ);
    const flight = new FeatherSet(260, { map: A.fly, camber: 0.2, self: 0.08 }), sculpt = new FeatherSet(420, { map: A.sculpt, rows: 6, camber: 0.42, self: 0.1, deep: 0.8, rich: [1.05, 1.02, 1.3], freq: 9, metalness: 0.2, roughness: 0.45, envMapIntensity: 0.8 }), covert = new FeatherSet(160, { map: A.cov, rows: 5, camber: 0.3, self: 0.07, freq: 9 }), plume = new FeatherSet(16, { map: A.tail, rows: 26, camber: 0.1, self: 0.06, deep: 0.4, freq: 2.6, wave: 4.2, tipFrom: 0.72 });
    const wings = [1, -1].map((side) => new Wing(side, { flight, covert, sculpt, root: ROOT, seed: side > 0 ? 5 : 11 }));
    // Cola: plumas largas de pavo real de fuego y otras cortas que tapan su nacimiento
    const tail = []; for (let i = 0; i < 11; i++) { const a = (i - 5) / 5; tail.push({ set: plume, i: plume.add(0, 0.4, i * 0.37, 1.05), a, len: 3.5 - Math.abs(a) * 0.75 - (i % 2) * 0.35, wid: 0.78, z: -0.16 - (i % 2) * 0.05, long: 1 }); }
    for (let i = 0; i < 14; i++) { const a = (i - 6.5) / 6.5; tail.push({ set: flight, i: flight.add(0, 0.25, i * 0.21, 1), a: a * 1.05, len: 1.7 - Math.abs(a) * 0.35, wid: 0.36, z: -0.06 + (i % 2) * 0.03 }); }
    for (let i = 0; i < 9; i++) { const a = (i - 4) / 4; tail.push({ set: covert, i: covert.add(0, 0.05, i * 0.3, 1), a: a * 1.1, len: 0.95 - Math.abs(a) * 0.2, wid: 0.4, z: 0.1 - Math.abs(a) * 0.12, y: -0.52 }); }
    bird.add(flight.mesh, covert.mesh, plume.mesh, sculpt.mesh);
    // Cabeza, cuello, pecho y vientre: una sola escultura
    let face = null; const torso = new THREE.Group();
    A.body.traverse((o) => { if (o.isMesh) { const m = o.material; m.side = THREE.DoubleSide; m.envMapIntensity = 1.1; m.metalness = Math.min(0.35, m.metalness); m.color.setRGB(1.22, 0.96, 0.62); addSelf(m, 0.26); face = addFace(m, FACE); } });
    A.body.scale.setScalar(TS); A.body.position.set(0, TY, 0); torso.add(A.body); bird.add(torso);
    root.add(bird);
    const sets = [flight, covert, plume, sculpt], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

    // Corazón de rubí con la foto
    const heart = new THREE.Group(), hw = 2.95 * Math.min(1, k * 1.05), pts = heartPoints(26, hw);
    const ruby = new THREE.Mesh(gemRing(pts, [{ k: 1, z: -0.02 }, { k: 0.95, z: 0.2, half: true }, { k: 0.835, z: 0.33 }]), M.gem({ color: 0xc4001f, envMapIntensity: 1.15, emissive: 0x5c0008 }));
    const back = new THREE.Mesh(gemRing(pts, [{ k: 1, z: -0.02 }, { k: 0.6, z: -0.5, half: true }, { k: 0.02, z: -0.75 }]), M.gem({ color: 0xc4001f, envMapIntensity: 1.15, emissive: 0x5c0008 }));
    const bezel = new THREE.Mesh(gemRing(heartPoints(80, hw), [{ k: 0.845, z: 0.31 }, { k: 0.83, z: 0.4 }, { k: 0.79, z: 0.4 }, { k: 0.775, z: 0.27 }]), M.gold({ roughness: 0.16 }));
    const rim = new THREE.Mesh(gemRing(heartPoints(80, hw), [{ k: 0.985, z: -0.1 }, { k: 1.045, z: -0.02 }, { k: 1.04, z: 0.07 }, { k: 0.985, z: 0.1 }]), M.gold());
    const ph = photoMesh(photo, { shape: 'heart', w: hw * 0.79, reveal: 'burn', edge: 0xffa030, edgeGain: 4, offY: 0.03, zoom: 0.98 }); ph.position.z = 0.3;
    const hGlow = glow({ color: 0xff1a28, size: 5.6, gain: 0.55, power: 2.6 }); hGlow.position.z = -0.9;
    heart.add(hGlow, back, ruby, rim, bezel, ph);
    root.add(heart);

    // Nombre: metal fundido que cae y se enfría
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Cinzel, material: M.goldText({ emissive: 0xff5a10, envMapIntensity: 0.75 }), gradient: ['#ff8a0a', '#ffc930', '#fff1a8'], size: 1.5, depth: 0.42, bevel: 0.06, maxW: W * 0.8, maxH: 1.55, perLetter: true });
    name.position.set(0, -2.85, 1.7);
    const L = name.userData.letters, at = (i) => NAME + i * Math.min(0.11, 0.9 / L.length);
    const sparks = burst({ emitters: L.map((l) => ({ t: at(l.i) + 0.26, p: [l.x, -2.85 + l.y - 0.4, 1.9], n: Math.round(150 / L.length) + 5 })), speed: [2, 7], gravity: -9, life: [0.3, 0.9], size: [0.05, 0.17], colors: [0xffb54a, 0xff6a1a], gain: 2.6, shape: 'streak' });
    const shade = footShade({ y: -3.5, color: 0x120102, alpha: 0.72 }); root.add(name, sparks, shade);

    // Nivel
    const lvl = new THREE.Group(), goldT = M.goldText({ envMapIntensity: 0.75 });
    const word = letters3D('NIVEL', { font: fonts.Cinzel, material: goldT, gradient: ['#ff9a2e', '#ffe7ae'], size: 0.5, depth: 0.12, bevel: 0.02, maxW: 2.2, maxH: 0.36 });
    const num = counter3D({ font: fonts.Cinzel, material: goldT, gradient: ['#ff8a0a', '#ffc930', '#fff1a8'], size: 0.98, depth: 0.26, bevel: 0.045 });
    word.position.set(-0.78, 0, 0); num.position.set(0.98, 0.02, 0);
    const bar = (s) => { const b = new THREE.Mesh(new THREE.ConeGeometry(0.045, 1.5 * k, 4), M.gold()); b.rotation.z = s * Math.PI / 2; b.position.set(s * (2.05 + 0.75 * k), 0, 0); return b; };
    const bl = bar(-1), br = bar(1);
    lvl.add(word, num, bl, br); lvl.position.set(0, view.h > 11 && L.some((l) => Math.abs(l.y - L[0].y) > 0.2) ? -4.5 : -4.05, 1.7); // en celular hay sitio para separar el nivel de un nombre de dos líneas
    root.add(lvl);

    // Postura completa del ave en el segundo t. Los tres huesos repiten el mismo aleteo con retraso: el ala se mueve como un látigo
    const RATE = (x) => (x <= 0 ? 0 : x / 2.7 + (1 / 1.35 - 1 / 2.7) * 1.9 * (1 - Math.exp(-x / 1.9)));
    const stroke = (n) => { if (n <= 0) return 1; const q = n % 1; return q < 0.42 ? Math.cos((Math.PI * q) / 0.42) : -Math.cos((Math.PI * (q - 0.42)) / 0.58); };
    const down = (n) => { if (n <= 0) return 0; const q = n % 1; return q < 0.42 ? Math.sin((Math.PI * q) / 0.42) : -Math.sin((Math.PI * (q - 0.42)) / 0.58) * 0.72; };
    const mix3 = (a, b, q) => a.map((x, i) => lerp(x, b[i], q));
    const flightAt = (t) => {
      const n = RATE(t - BEAT), amp = lerp(1, 0.62, seg(t, BEAT + 1.5, BEAT + 5)), s0 = stroke(n), s1 = stroke(n - 0.07), s2 = stroke(n - 0.15), v = down(n), vl = down(n - 0.12), up = Math.max(0, -down(n - 0.05));
      const cry = seg(t, OPEN + 0.02, OPEN + 0.2) * (1 - seg(t, OPEN + 0.75, OPEN + 1.1)), rise = seg(t, 1.75, OPEN + 0.1, E.out3), o = (d) => seg(t, OPEN + d, OPEN + d + 0.72, E.outBack);
      const shiver = cry * Math.sin(t * 38) * 0.8;
      // Alas abiertas: hombro, antebrazo y mano [subida, hacia delante, giro]
      const fly = [[14 + 25 * amp * s0, 8 - 17 * amp * s0, -10 * amp * v], [40 + 27 * amp * s1 + 14 * amp * up, 12 - 19 * amp * s1, -7 * amp * v], [48 + 33 * amp * s2 - 24 * amp * up, 15 - 24 * amp * s2, -5 * amp * vl]];
      // Envuelto: los brazos cruzan por delante y las plumas cuelgan como un manto
      const br = Math.sin(t * 5) * 1.5, wrap = [[-26 + br, 26, 0], [16 + br, 124, 0], [-58 + br, 156, 0]];
      const bones = [mix3(wrap[0], fly[0], o(0)), mix3(wrap[1], fly[1], o(0.07)), mix3(wrap[2], fly[2], o(0.15))]; bones[1][0] += shiver; bones[2][0] += shiver * 1.6;
      const op = seg(t, OPEN + 0.05, OPEN + 0.6), snap = hit(t, OPEN + 0.1, 3.2) * seg(t, OPEN, OPEN + 0.12);
      const settle = seg(t, BEAT, BEAT + 1.2), look = Math.sin(t * 0.72) * 0.34 * (1 - cry), nod = Math.sin(t * 0.72 - 0.5) * 0.06;
      return {
        x: Math.sin(t * 0.7) * 0.05, y: lerp(-9.5, 1.3, rise) - 0.16 * amp * stroke(n - 0.2) * settle - 0.12 * hit(t, OPEN, 5) + 0.16 * (1 - settle) * op, z: lerp(-3, -0.4, rise), power: Math.max(0, v) * amp,
        pitch: lerp(0.35, 0, rise) + 0.05 * amp * vl * settle - 0.1 * cry, yaw: Math.sin(t * 0.55) * 0.1 + lerp(-1.1, 0, seg(t, 1.8, OPEN, E.out2)), roll: Math.sin(t * 0.8 + 1) * 0.025,
        wing: { bones, fan: lerp(0.35, 1, op) - 0.2 * amp * up, body: lerp(0.2, 0.55, op), bend: -0.2 * amp * vl - 0.35 * snap + 0.03 * Math.sin(t * 2.2), side: 0.1 * amp * vl + 0.14 * snap, ruffle: 0.35 + cry * 1.4 + Math.abs(v) * 0.5 },
        fan: lerp(0.18, 0.62, seg(t, OPEN, OPEN + 0.7, E.outBack)) + 0.05 * Math.sin(t * 1.3) + 0.12 * amp * Math.max(0, v), tailX: Math.sin(t * 0.9) * 0.05, tailZ: 0.12 * amp * vl * settle - 0.25 * snap,
        head: [0.1 + nod * 1.5 - 0.27 * cry + 0.06 * amp * vl, look * 1.25, Math.sin(t * 0.5) * 0.06], cry
      };
    };

    // Brasas que se sueltan de las puntas de las alas en cada golpe de aire
    const trail = []; for (let t = OPEN + 0.08; t < 12; t += 0.05) { const f = flightAt(t); if (f.power < 0.25 && t > OPEN + 0.5) continue; for (const w of wings) { w.update(f.wing); trail.push({ t, p: [(w.tip.x * BQ + f.x * k), w.tip.y * BQ + f.y, w.tip.z * BQ + f.z], n: 7, w: 0.5, h: 0.6, st: 0.05 }); } }
    const wake = burst({ emitters: trail, speed: [0.3, 1.8], gravity: 0.5, drag: 1.2, life: [0.5, 1.5], size: [0.04, 0.17], colors: [0xffb347, 0xff5a14, 0xffe0a0], gain: 2.4, shape: 'spark' }); root.add(wake);

    return {
      update(t, rig) {
        const pre = seg(t, 0, ERUPT, E.in2), er = hit(t, ERUPT, 1.1), open = seg(t, OPEN, OPEN + 0.85, E.outBack), hold = Math.max(0, t - 8);
        rig.y = lerp(-3.4, 0, seg(t, 0, 3.4, E.io3)) + Math.sin(hold * 0.5) * 0.18; rig.ly = lerp(-1.6, 0, seg(t, 0, 3.2, E.io3));
        rig.z = lerp(-4.4, 0, seg(t, ERUPT, 3.6, E.io3)) + hit(t, OPEN + 0.1, 3) * 1.1 - Math.sin(hold * 0.35) * 0.35;
        rig.x = Math.sin(t * 0.42) * lerp(0.2, 0.75, seg(t, 4, 9));
        rig.shake = pre * 0.35 + hit(t, ERUPT, 2.2) * 1.3 + hit(t, OPEN + 0.2, 4) * 0.7;
        ctx.fx.uFlash.value = hit(t, ERUPT, 8) * 0.45 + hit(t, HEART, 8) * 0.18; ctx.fx.uFlashC.value.set(0xffb060);
        plate.userData.u.uA.value = pre * 0.35 + er * 1 + 0.14 + 0.06 * Math.sin(t * 2.1);
        under.intensity = 14 + er * 260 + 50 * Math.sin(t * 7) * er;
        pillar.material.uniforms.uAlpha.value = seg(t, ERUPT - 0.05, ERUPT + 0.3) * (1 - seg(t, 3, 4.4)); pillar.scale.set(1, lerp(0.35, 1.08, seg(t, ERUPT, 2.1, E.out3)), 1); pillar.position.y = lerp(-4.6, 0.4, seg(t, ERUPT, 2.1, E.out3));
        ring.userData.at(t, ERUPT, 1.1); ring2.userData.at(t, OPEN + 0.12, 0.95);
        // Vuelo: sube envuelto en sus alas, las abre de golpe con el grito y aletea con fuerza
        const f = flightAt(t);
        bird.visible = t > 1.7;
        bird.position.set(f.x * k, f.y, f.z); bird.rotation.set(f.pitch, f.yaw, f.roll);
        for (const w of wings) w.update(f.wing);
        torso.scale.set(1 + 0.012 * Math.sin(t * 2.1), 1, 1 + 0.03 * Math.sin(t * 2.1)); torso.rotation.set(f.head[0] * 0.12, f.head[1] * 0.08, f.head[2] * 0.5);
        for (const q of tail) {
          const a = q.a * f.fan, sw = Math.sin(t * 1.7 - 0.9) * 0.05 + f.tailX;
          v0.set(q.a * 0.2, q.y ?? -0.76, q.z); v1.set(Math.sin(a) + sw, -Math.cos(a), -0.1 + f.tailZ * (q.long ? 1 : 0.5)).normalize(); v2.set(Math.sin(a) * 0.35, 0, 1);
          q.set.put(q.i, v0, v1, v2, q.len, q.wid, (0.1 + f.tailZ * 0.35) * (q.long ? 1 : 0.4), q.a * (q.long ? 0.13 : 0.05) - sw * 0.5, 0, q.long ? 0.045 : 0.012);
        }
        { const bt = (t + 0.4) % 3.1, bl = bt < 0.16 ? Math.sin((bt / 0.16) * Math.PI) : 0, call = Math.pow(Math.max(0, Math.sin(t * 0.9 - 1)), 8) * seg(t, 5, 6);
          face.uFaceT.value = t; face.uTurn.value.set(f.head[1], f.head[0]); face.uJaw.value = lerp(0.3, -0.16 + 0.03 * Math.sin(t * 44), f.cry) - 0.24 * call; face.uSnarl.value = 0.6 * f.cry; face.uFrown.value = 0.2 + 0.8 * f.cry; face.uBlink.value = f.cry > 0.05 ? 0 : bl; face.uWind.value = 0.4 + f.power + f.cry; face.uEye.value = 0.3 + 0.7 * f.cry; face.uThroat.value = f.cry * 0.8; }
        for (const q of sets) { q.u.uHot.value = lerp(0.9, 0, seg(t, 2.1, 3.6, E.out2)) + hit(t, OPEN, 3) * 0.3; q.u.uFire.value = 0.7 + 0.2 * Math.sin(t * 3.1) + 1.2 * hit(t, OPEN, 1.6) + 0.5 * f.power; q.flush(t); }
        aura.material.uniforms.uAlpha.value = seg(t, OPEN - 0.2, OPEN + 0.7) * (0.75 + 0.2 * Math.sin(t * 1.3)); aura.position.y = bird.position.y + 0.3;
        halo.material.uniforms.uAlpha.value = seg(t, 1.6, 3) * (0.55 + hit(t, OPEN, 2));
        // Corazón
        const h = seg(t, HEART, HEART + 0.75, E.outBack), beat = Math.pow(Math.max(0, Math.sin(t * 2.6)), 10) * 0.035 * seg(t, 6, 7);
        heart.visible = h > 0; heart.scale.setScalar(Math.max(0.001, h) * (1 + beat)); heart.position.set(0, bird.position.y - 0.98, 1.35);
        heart.rotation.set(0, lerp(-3.4, 0, seg(t, HEART, HEART + 1.05, E.out3)) + Math.sin(t * 0.8) * 0.16, 0);
        ph.userData.u.uReveal.value = seg(t, HEART + 0.55, HEART + 1.55); ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6.4) % 4.2) / 1.1);
        ruby.material.emissiveIntensity = back.material.emissiveIntensity = 0.4 + hit(t, HEART + 0.5, 1.8) * 1.6 + beat * 16;
        hGlow.material.uniforms.uAlpha.value = 0.55 + hit(t, HEART + 0.4, 2) + beat * 10;
        shade.material.uniforms.uAlpha.value = 0.72 * seg(t, NAME - 0.4, NAME + 0.5);
        // Letras
        for (const l of L) {
          const a = at(l.i), d = seg(t, a, a + 0.26, E.in2), land = a + 0.26, sq = hit(t, land, 9) * Math.cos((t - land) * 26);
          l.holder.visible = t > a; l.holder.position.y = l.y + (1 - d) * 8.4; l.holder.scale.set(1 + sq * 0.2, 1 - sq * 0.24, 1); l.holder.rotation.x = (1 - d) * 1.2;
          const m = l.holder.userData.mat; if (m) m.emissiveIntensity = 1.5 * (t < land ? 1 : Math.exp(-(t - land) * 1.5)) + 0.05 + 0.1 * Math.max(0, Math.sin(t * 1.7 - l.i * 0.5));
          rig.shake += hit(t, land, 10) * 0.16;
        }
        const lv = seg(t, NAME + 1.1, NAME + 1.75, E.outBack);
        lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv)); num.userData.set(Math.max(1, Math.round(person.level * seg(t, NAME + 1.15, NAME + 2.1, E.out3))));
        bl.scale.y = br.scale.y = seg(t, NAME + 1.5, NAME + 2.1, E.out3) || 0.001;
      },
      dispose() { num.userData.dispose(); }
    };
  }
};
