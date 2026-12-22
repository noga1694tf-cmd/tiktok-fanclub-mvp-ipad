// 2 · LEÓN GUARDIÁN — una estatua de piedra despierta: la luz la convierte en oro, rompe la roca, abre las alas y ruge con la foto en su escudo.
import { THREE, E, seg, hit, lerp, motes, burst, flakes, glow, shockRing, lightShafts, photoMesh, letters3D, counter3D, splitName, gemRing, circlePoints, canvasTexture, M, addMagic, addWingBend, goldify, addFace, springy, drift, breathe, glance } from '../kit.js';
import { worldPlate } from '../stage.js';

const WAKE = 1.6, BREAK = 3.5, PHOTO = 4.6, NAME = 5.7;
const DISC = { x: 0, y: -0.112, r: 0.122, z: 0.262 }; // escudo dentro del modelo (medido sobre el león)

// Cara del león en el modelo: boca, bisagra de la mandíbula, ojos, melena y giro de la cabeza
const FACE = { cx: 0, mouth: { y: 0.187, z: 0.13, slope: -0.3 }, hinge: [0.19, 0.08], low: { y0: 0.085, y1: 0.12, x: 0.085 }, brow: [0.29, 0.13], eyes: { at: [[-0.05, 0.271], [0.05, 0.271]], r: [0.018, 0.0075], z: 0.05 }, iris: [[1, 0.8, 0.35], [1, 0.5, 0.08]],
  mane: { c: [0, 0.22], ring: [0.085, 0.13, 0.19, 0.24], y0: 0, amp: 0.0065 }, turn: { y0: 0.06, y1: 0.17, pivot: [0.1, 0], x: 0.185 } };

function marble(seed) {
  return canvasTexture(1024, 256, (x, w, h) => {
    let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    x.fillStyle = '#0c0f12'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const g = x.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 60 + r() * 160); g.addColorStop(0, `rgba(${40 + r() * 30},${46 + r() * 26},${56 + r() * 20},.16)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    for (let i = 0; i < 16; i++) {
      let px = r() * w, py = r() * h, a = r() * 6.3; x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 26; k++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 22; py += Math.sin(a) * 12; x.lineTo(px, py); }
      x.strokeStyle = r() > 0.45 ? `rgba(226,178,88,${0.25 + r() * 0.4})` : `rgba(210,220,235,${0.1 + r() * 0.2})`; x.lineWidth = 0.6 + r() * 1.8; x.stroke();
    }
  });
}

export default {
  id: 'leon', name: 'León Guardián', tag: 'La estatua despierta: de piedra a oro vivo', emoji: '🦁', colors: ['#f6b93b', '#7a1420', '#1a1208'],
  fonts: ['Cinzel'],
  assets: { bg: 'leon_bg.webp', bgD: ['leon_bg_d.webp', { data: true }], lion: 'leon.glb' },
  background: 0x080503, bloom: { strength: 0.24, radius: 0.5, threshold: 1.1 }, look: { shadow: 0x060300, vig: 0.45 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, S = Math.min(7.2, W * 0.95), FY = -2.1;
    const plate = worldPlate(ctx, A.bg, A.bgD, { z: -13, relief: 7, bright: 0.2, offY: 0.03 });
    ctx.env({ texture: A.bg, gain: 1.25, lights: [{ p: [0, 12, 5], w: 7, h: 7, color: 0xfff4dc, gain: 11 }, { p: [-12, 1, 5], w: 3, h: 12, color: 0xffe2b4, gain: 6 }, { p: [12, 1, 5], w: 3, h: 12, color: 0xffd0a0, gain: 5 }, { p: [0, 2, 14], w: 16, h: 3, color: 0xffffff, gain: 2.4 }] });
    const sun = new THREE.DirectionalLight(0xfff0d0, 0.4); sun.position.set(0.5, 9, 5);
    const front = new THREE.DirectionalLight(0xffffff, 0.5); front.position.set(-3, 2, 9);
    root.add(sun, front);
    const shafts = lightShafts({ color: 0xffdc94, w: 15, h: 14, gain: 1.05, beams: 7, spread: 0.8 }); shafts.position.set(0, 1.4, -4);
    const shaft2 = lightShafts({ color: 0xffe9b8, w: 6, h: 12, gain: 0.34, beams: 3, spread: 0.5, order: 12 }); shaft2.position.set(0, 2, 2.4);
    root.add(shafts, shaft2);

    // Sol de rayos: hay tantos rayos encendidos como niveles
    const sunG = new THREE.Group(), N = Math.max(12, Math.min(60, person.level)), rays = [];
    const rayGeo = new THREE.ConeGeometry(0.055, 1, 4); rayGeo.translate(0, 0.5, 0);
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group(), big = i % 5 === 0, m = new THREE.Mesh(rayGeo, M.gold({ emissive: 0xffa630, emissiveIntensity: 0 }));
      m.scale.set(big ? 1.5 : 1, big ? 1.5 : 0.95, big ? 1.5 : 1); m.position.y = 2.1; g.rotation.z = -(i / N) * Math.PI * 2; g.add(m); sunG.add(g); rays.push(m);
    }
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.07, 10, 96), M.gold()); const hoop2 = new THREE.Mesh(new THREE.TorusGeometry(1.84, 0.03, 8, 96), M.gold());
    const sunGlow = glow({ color: 0xff9a2a, size: 9, gain: 0.5, power: 2.1 }); sunGlow.position.z = -0.3;
    sunG.add(sunGlow, hoop, hoop2); sunG.position.set(0, FY + S * 0.72, -1.7);
    root.add(sunG);

    // León
    const lion = A.lion, magics = [], wings = []; let face = null;
    lion.traverse((o) => {
      if (!o.isMesh) return;
      o.material.side = THREE.DoubleSide; o.material.envMapIntensity = 0.62; o.material.roughness = 0.4; o.material.metalness = 1;
      magics.push(addMagic(o.material, { stoneAt: [DISC.x, DISC.y, 0.3], edge: 0xffc860, edgeGain: 3.4, stoneColor: 0x8a857c }));
      goldify(o.material); face = addFace(o.material, FACE); wings.push(addWingBend(o.material, { hinge: 0.19, half: 0.5, dir: 1, yMin: -0.2, yMax: 9 }));
    });
    const holder = new THREE.Group(); holder.add(lion); lion.scale.setScalar(S); holder.position.set(0, FY + S * 0.47, 0);
    root.add(holder);
    const zDisc = DISC.z * S;

    // Escudo con la foto
    const shield = new THREE.Group(), r = DISC.r * S * 1.34;
    const ph = photoMesh(photo, { w: r * 1.86, reveal: 'radial', edge: 0xffd070, edgeGain: 3.5 }); ph.position.z = 0.05;
    const rim = new THREE.Mesh(gemRing(circlePoints(72, r * 2), [{ k: 0.9, z: 0.03 }, { k: 0.94, z: 0.12 }, { k: 1.02, z: 0.12 }, { k: 1.07, z: -0.05 }]), M.gold({ roughness: 0.14 }));
    const studs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0xc2132e, roughness: 0.05, clearcoat: 1, envMapIntensity: 2, emissive: 0x5a0010 }), 16), mt = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; studs.setMatrixAt(i, mt.makeTranslation(Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985, 0.13)); }
    shield.add(ph, rim, studs); shield.position.set(DISC.x * S, DISC.y * S, zDisc + 0.3); holder.add(shield);

    // Pedestal de mármol: el nombre va tallado en la grada de arriba y el nivel en la de abajo
    const ped = new THREE.Group(), goldEdge = M.gold({ roughness: 0.22 });
    const step = (w, h, y, d, seed) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshPhysicalMaterial({ map: marble(seed), roughness: 0.16, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.75 })); b.position.set(0, y - h / 2, 1.2 - d / 2 + 0.6);
      const e = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.08), goldEdge); e.position.set(0, y - 0.035, b.position.z);
      const e2 = e.clone(); e2.position.y = y - h + 0.03; ped.add(b, e, e2); return b.position.z + d / 2;
    };
    const f1 = step(W * 0.9, 1.35, FY, 3.6, 77), f2 = step(W * 1.02, 0.95, FY - 1.35, 4.6, 1234);
    root.add(ped);
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Cinzel, material: M.goldText({ emissive: 0xffa030, emissiveIntensity: 0 }), gradient: ['#d98b1c', '#ffd672', '#fff3c9'], size: 1.4, depth: 0.34, bevel: 0.055, maxW: W * 0.76, maxH: 0.98 });
    name.position.set(0, FY - 0.69, f1 + 0.12);
    const lvl = new THREE.Group(), g2 = M.goldText();
    const word = letters3D('NIVEL', { font: fonts.Cinzel, material: g2, gradient: ['#d98b1c', '#ffe09a'], size: 0.5, depth: 0.12, bevel: 0.02, maxW: 2.1, maxH: 0.32 });
    const num = counter3D({ font: fonts.Cinzel, material: g2, gradient: ['#e09422', '#ffdb80', '#fff4cf'], size: 0.8, depth: 0.2, bevel: 0.035 });
    word.position.x = -0.68; num.position.x = 0.92; lvl.add(word, num); lvl.position.set(0, FY - 1.84, f2 + 0.1);
    root.add(name, lvl);

    const dust = motes({ count: 170, box: [12, 12, 9], vel: [0.05, 0.16, 0], size: [0.03, 0.1], colors: [0xffdf9a, 0xffc060], gain: 1.5, shape: 'dot', sway: 0.5 });
    const cy = holder.position.y;
    const rock = burst({ emitters: [{ t: BREAK, p: [0, cy + 0.4, 1.2], n: 190, w: 5, h: 5, st: 0.05 }], speed: [3, 11], gravity: -10, drag: 0.7, life: [0.7, 1.7], size: [0.1, 0.42], colors: [0x6e6a62, 0x4a4640, 0x9a958a], shape: 'rock', additive: false });
    const goldB = burst({ emitters: [{ t: BREAK + 0.05, p: [0, cy + 0.6, 1.4], n: 260, w: 3, h: 3 }, { t: PHOTO, p: [0, cy + DISC.y * S, zDisc + 0.4], n: 110 }], speed: [2, 10], gravity: -2, drag: 1.7, life: [0.8, 2.6], size: [0.05, 0.2], colors: [0xffd27a, 0xffa030, 0xfff2c0], gain: 2, shape: 'spark' });
    const rise = burst({ emitters: [{ t: NAME, p: [0, FY - 1.4, f1 + 0.4], n: 120, w: W * 0.9, h: 0.2, st: 0.7 }], dir: [0, 1, 0.3], spread: 0.7, speed: [0.6, 2.4], gravity: -0.6, life: [0.7, 1.8], size: [0.1, 0.3], colors: [0xe8c88a, 0xffe2a8], gain: 0.55, shape: 'dot' });
    const ring = shockRing({ color: 0xffd488, size: 17, gain: 1.5 }), ring2 = shockRing({ color: 0xffb648, size: 12, gain: 1.4 });
    ring.position.set(0, cy + S * 0.22, 1.6); ring2.position.copy(ring.position);
    const conf = flakes({ count: 70, box: [11, 13, 6], center: [0, 0, 1.5], vel: [0.1, -0.7, 0], size: [0.06, 0.15], colors: [0xffcf5a, 0xfff0b8, 0xd98b1c], shape: 'rect', spin: 3, glow: 0.4 });
    root.add(dust, rock, goldB, rise, ring, ring2, conf);

    return {
      update(t, rig) {
        const wake = seg(t, WAKE, BREAK, E.in2), alive = seg(t, BREAK, BREAK + 0.5, E.out3), roar = seg(t, BREAK, BREAK + 0.25) * (1 - seg(t, BREAK + 0.9, BREAK + 1.5)), hold = Math.max(0, t - 8);
        rig.y = lerp(-2.6, -0.25, seg(t, 0.6, 5.4, E.io3)); rig.ly = lerp(1.6, 0, seg(t, 0.6, 5.2, E.io3));
        rig.z = lerp(-8.2, 0, seg(t, 0.2, 3.4, E.io3)) - roar * 1.4 - Math.sin(hold * 0.35) * 0.3; rig.x = lerp(-2.6, 0, seg(t, 0, 3.2, E.io3)) + Math.sin(Math.max(0, t - 4) * 0.45) * 0.85;
        rig.shake = wake * 0.25 * (t < BREAK) + roar * 1 + hit(t, NAME + 0.8, 6) * 0.5;
        ctx.fx.uFlash.value = hit(t, BREAK, 7) * 0.4 + hit(t, PHOTO, 8) * 0.25; ctx.fx.uFlashC.value.set(0xffdf9a);
        plate.userData.u.uBright.value = lerp(0.1, 0.42, seg(t, 0, 1.4)) + wake * 0.2 * (1 - alive) + alive * 0.36;
        sun.intensity = lerp(0.15, 1, wake) + alive * 1.1; front.intensity = 0.25 + alive * 0.95; ctx.scene.environmentIntensity = lerp(0.3, 0.6, seg(t, 0, 1.5)) + alive * 0.45;
        shafts.material.uniforms.uAlpha.value = lerp(0.1, 0.8, seg(t, 0.6, 2.4)); shaft2.material.uniforms.uAlpha.value = seg(t, 0.8, 2.2) * lerp(1, 0.45, alive);
        for (const m of magics) m.uStone.value = t > BREAK + 0.45 ? 9 : lerp(-0.12, 0.42, wake) + seg(t, BREAK, BREAK + 0.45, E.out2) * 0.9;
        // Las alas se encogen antes de abrirse, se pasan y se asientan; después suben y bajan con la respiración
        for (const w of wings) { w.uFold.value = springy((u) => 0.62 + 0.10 * seg(u, BREAK - 0.45, BREAK - 0.1) - (0.72 + 0.03 * drift(u * 0.8, 3)) * seg(u, BREAK, BREAK + 0.22), t, 1.35, 0.34); w.uFlap.value = springy((u) => (0.05 * (breathe(u) - 0.5) * 2 + 0.03 * drift(u, 1)) * seg(u, BREAK + 0.4, BREAK + 1.4) + 0.5 * seg(u, BREAK, BREAK + 0.12) * (1 - seg(u, BREAK + 0.2, BREAK + 0.42)) - 0.34 * seg(u, BREAK + 0.45, BREAK + 0.6) * (1 - seg(u, BREAK + 0.7, BREAK + 1)), t, 1.9, 0.42); }
        // Primero se encienden los ojos en la piedra; luego ruge, sacude la cabeza y se queda respirando, parpadeando y mirando
        const bl = (t + 0.3) % 2.9, idle = t > BREAK + 3 ? Math.pow(Math.max(0, Math.sin((t - BREAK - 3) * 1.05 - 0.7)), 7) : 0;
        face.uFaceT.value = t * alive; face.uWind.value = roar * 1.6; face.uJaw.value = 0.34 * (1 - roar) * (1 - 0.65 * idle) + 0.04 * (0.5 - breathe(t)) * alive - (0.3 + 0.03 * Math.sin(t * 46)) * roar; face.uSnarl.value = Math.max(roar, idle * 0.7); face.uFrown.value = 0.3 * alive + 0.7 * Math.max(roar, idle);
        face.uTurn.value.set((glance(t, 1, 2.1) * 0.2 * seg(t, BREAK + 1.2, BREAK + 2) + drift(t, 4) * 0.03 + Math.sin(t * 23) * 0.05 * roar) * alive, springy((u) => 0.14 * seg(u, WAKE, BREAK, E.in2) - 0.36 * seg(u, BREAK, BREAK + 0.12) * (1 - seg(u, BREAK + 0.95, BREAK + 1.35)) - 0.1 * seg(u, BREAK, BREAK + 0.3), t, 2.1, 0.5) + (0.03 * breathe(t - 0.15) + 0.03 * glance(t, 2, 2.7)) * alive); face.uBlink.value = 0; face.uEye.value = (bl < 0.17 && t > BREAK + 1.6 ? 0 : 1) * (seg(t, WAKE - 0.5, WAKE + 0.2) * (1.6 + 0.4 * Math.sin(t * 7)) * (1 - 0.45 * alive) + roar * 2);
        { const br = breathe(t) * alive * (1 - roar), puff = springy((u) => seg(u, BREAK - 0.3, BREAK - 0.05) * -0.02 + seg(u, BREAK, BREAK + 0.15) * 0.05 - seg(u, BREAK + 0.9, BREAK + 1.4) * 0.03, t, 1.8, 0.4); holder.scale.set(1 + puff * 0.5 + br * 0.006, 1 + puff * 0.7 + br * 0.007, 1 + puff + br * 0.02); holder.rotation.z = drift(t * 0.7, 6) * 0.007 * alive; }
        ring.userData.at(t, BREAK + 0.05, 1); ring2.userData.at(t, BREAK + 0.4, 1);
        const p = seg(t, PHOTO, PHOTO + 0.9); ph.userData.u.uReveal.value = p; ph.visible = p > 0; ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6) % 4) / 1.1);
        const s = seg(t, PHOTO - 0.35, PHOTO + 0.1, E.outBack); rim.scale.setScalar(Math.max(0.001, s)); studs.scale.setScalar(Math.max(0.001, s)); rim.visible = studs.visible = s > 0;
        sunG.rotation.z = t * 0.055; const lit = seg(t, BREAK + 0.2, NAME + 1.6, E.io) * N;
        sunG.scale.setScalar(Math.max(0.001, seg(t, BREAK - 0.05, BREAK + 0.8, E.outBack))); sunG.visible = t > BREAK - 0.05;
        rays.forEach((m, i) => { const on = Math.max(0, Math.min(1, lit - i)); m.scale.y = (i % 5 === 0 ? 1.5 : 0.95) * lerp(0.12, 1, on); m.material.emissiveIntensity = on * (0.35 + 1.6 * Math.exp(-Math.max(0, lit - i) * 0.35) + 0.25 * Math.max(0, Math.sin(t * 2 - i * 0.6))); });
        sunGlow.material.uniforms.uAlpha.value = 0.75 + 0.12 * Math.sin(t * 1.7);
        const n = seg(t, NAME, NAME + 0.8, E.out3);
        name.visible = t > NAME; name.userData.letters.forEach((l) => { const k = seg(t, NAME + l.i * 0.045, NAME + 0.55 + l.i * 0.045, E.outBack); l.holder.scale.set(1, Math.max(0.001, k), 1); l.holder.position.z = (1 - k) * -0.4; });
        name.userData.material.emissiveIntensity = hit(t, NAME + 0.5, 1.4) * 1.5 + 0.06;
        lvl.visible = t > NAME + 0.75; lvl.scale.setScalar(Math.max(0.001, seg(t, NAME + 0.75, NAME + 1.25, E.outBack))); num.userData.set(Math.max(1, Math.round(person.level * seg(t, NAME + 0.8, NAME + 1.8, E.out3))));
        conf.material.uniforms.uAlpha.value = seg(t, NAME + 0.5, NAME + 1.6); goldEdge.emissiveIntensity = n * 0;
      },
      dispose() { num.userData.dispose(); }
    };
  }
};
