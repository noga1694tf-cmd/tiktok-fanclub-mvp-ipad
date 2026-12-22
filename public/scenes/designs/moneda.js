// 9 · TU ROSTRO EN ORO — la prensa de la Casa Real acuña una moneda con la cara de la foto en relieve de oro; gira y se vuelve a todo color.
import { THREE, E, seg, hit, lerp, clamp01, motes, burst, glow, shockRing, photoMesh, letters3D, splitName, gemRing, circlePoints, canvasTexture, normalFromHeight, footShade, M, reliefCutout } from '../kit.js';
import { statRow } from '../top.js';
import { worldPlate } from '../stage.js';

const SLAM = 1.7, LIFT = 2.5, FACE = 4.3, COLOR = 5.6, NAME = 6.1, R = 2.3, CY = 1.35, AY = -2.5;

// Texto en arco para el canto de la moneda
function arcText(x, text, cx, cy, r, from, dir, size) {
  x.font = `900 ${size}px "Cinzel", Georgia, "Apple Color Emoji", "Segoe UI Emoji", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const ch = Array.from(text), ws = ch.map((c) => x.measureText(c).width + size * 0.12), tot = ws.reduce((a, b) => a + b, 0) / r; let a = from - (dir * tot) / 2;
  ch.forEach((c, i) => { const h = ws[i] / r; a += (dir * h) / 2; x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2)); x.fillText(c, 0, 0); x.restore(); a += (dir * h) / 2; });
}

// Altura de la cara: retrato en bajorrelieve + corona de laurel + textos
function coinHeight(photo, person) {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#3c3c3c'; x.fillRect(0, 0, S, S);
  // Retrato: volumen suave (desenfoque ancho) + rasgos (detalle fino)
  const P = 640, a = document.createElement('canvas'); a.width = a.height = P; const q = a.getContext('2d', { willReadFrequently: true });
  const grab = (blur) => { q.clearRect(0, 0, P, P); q.filter = `grayscale(1) blur(${blur}px)`; q.drawImage(photo.canvas, 0, 0, P, P); q.filter = 'none'; const d = q.getImageData(0, 0, P, P).data; const o = new Float32Array(P * P); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; return o; };
  const sup = typeof q.filter === 'string', box = (src, r) => { const t = new Float32Array(src.length), o = new Float32Array(src.length); for (let y = 0; y < P; y++) { let s = 0; for (let i = -r; i <= r; i++) s += src[y * P + Math.max(0, Math.min(P - 1, i))]; for (let i = 0; i < P; i++) { t[y * P + i] = s / (2 * r + 1); s += src[y * P + Math.min(P - 1, i + r + 1)] - src[y * P + Math.max(0, i - r)]; } } for (let i = 0; i < P; i++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.max(0, Math.min(P - 1, y)) * P + i]; for (let y = 0; y < P; y++) { o[y * P + i] = s / (2 * r + 1); s += t[Math.min(P - 1, y + r + 1) * P + i] - t[Math.max(0, y - r) * P + i]; } } return o; };
  let g0 = sup ? grab(0) : null; if (!g0) { q.drawImage(photo.canvas, 0, 0, P, P); const d = q.getImageData(0, 0, P, P).data; g0 = new Float32Array(P * P); for (let i = 0; i < g0.length; i++) g0[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; }
  const f1 = box(box(g0, 2), 2), f2 = box(box(g0, 9), 9), f3 = box(box(g0, 34), 34), im = q.createImageData(P, P);
  for (let y = 0; y < P; y++) for (let i = 0; i < P; i++) { const o = y * P + i, d = Math.hypot(i / P - 0.5, y / P - 0.47) * 2, dome = Math.max(0, 1 - d * d), v = 0.24 + 0.3 * Math.sqrt(dome) * smooth(0.98, 0.7, d) + (0.34 * (f3[o] - 0.45) + 0.7 * (f2[o] - f3[o]) + 0.62 * (f1[o] - f2[o])) * smooth(1, 0.82, d); const b = Math.max(0, Math.min(255, v * 255)); im.data[o * 4] = im.data[o * 4 + 1] = im.data[o * 4 + 2] = b; im.data[o * 4 + 3] = 255 * smooth(1, 0.985, Math.hypot(i / P - 0.5, y / P - 0.5) * 2); }
  q.putImageData(im, 0, 0); x.drawImage(a, S * 0.5 - 330, S * 0.5 - 330, 660, 660);
  const c = S / 2;
  x.strokeStyle = '#d8d8d8'; x.lineWidth = 9; x.beginPath(); x.arc(c, c, 334, 0, 7); x.stroke(); x.lineWidth = 7; x.beginPath(); x.arc(c, c, 446, 0, 7); x.stroke();
  x.fillStyle = '#e6e6e6'; for (let i = 0; i < 96; i++) { const t = (i / 96) * 6.2832; x.beginPath(); x.arc(c + Math.cos(t) * 470, c + Math.sin(t) * 470, 8.5, 0, 7); x.fill(); }
  x.fillStyle = '#ffffff'; x.shadowColor = 'rgba(255,255,255,.5)'; x.shadowBlur = 5; const nm = String(person.name).toLocaleUpperCase('es'), n = Array.from(nm).length; arcText(x, nm, c, c, 389, -Math.PI / 2, 1, Math.min(70, 1500 / n)); arcText(x, person.top ? `★ TOP ${person.top.rank} ★` : `★ NIVEL ${person.level} ★`, c, c, 391, Math.PI / 2, -1, 62); x.shadowBlur = 0;
  x.strokeStyle = '#ffffff'; x.lineWidth = 18; x.beginPath(); x.arc(c, c, 500, 0, 7); x.stroke();
  return cv;
}
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export default {
  id: 'moneda', name: 'Tu Rostro en Oro', tag: 'Acuña una moneda real con tu cara en relieve', emoji: '🪙', colors: ['#ffcf4a', '#7a5520', '#0d0d10'], unique: true,
  fonts: ['Cinzel'],
  assets: { bg: 'moneda_bg.webp', bgD: ['moneda_bg_d.webp', { data: true }], die: 'moneda_die.webp', dieD: ['moneda_die_d.webp', { data: true }] },
  top: { x: 2.3, y: 3.45, z: 2.6, s: 0.92, at: NAME + 0.4, accent: 0x14324a },
  background: 0x050403, bloom: { strength: 0.24, radius: 0.5, threshold: 1.1 }, look: { shadow: 0x050200, vig: 0.45 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.08, W / 7);
    const plate = worldPlate(ctx, A.bg, A.bgD, { z: -13, relief: 7, bright: 0.7 });
    ctx.env({ texture: A.bg, gain: 1.1, lights: [{ p: [-6, 10, 7], w: 7, h: 5, color: 0xfff2d8, gain: 12 }, { p: [11, 3, 5], w: 3, h: 9, color: 0xffe8c4, gain: 7 }, { p: [-12, -1, 4], w: 3, h: 9, color: 0xffffff, gain: 6 }, { p: [0, -10, 5], w: 12, h: 3, color: 0xffb060, gain: 1.6 }, { p: [3, 2, 16], w: 3, h: 10, color: 0xffffff, gain: 2 }] });
    const key = new THREE.DirectionalLight(0xfff0d0, 2.6); key.position.set(-5, 6, 6); const side = new THREE.DirectionalLight(0xffb866, 1.2); side.position.set(7, 0, 4); const hot = new THREE.PointLight(0xff8a2a, 0, 16, 1.4); hot.position.set(0, AY + 0.6, 2); root.add(key, side, hot);

    // Prensa y yunque
    const press = new THREE.Group(), DS = 5.3 * k, die = reliefCutout(A.die, A.dieD, { size: DS, relief: 0.3, metalness: 0.7, roughness: 0.32, envMapIntensity: 1.2 }), bb = new THREE.Box3().setFromObject(die); die.position.set(0, -bb.min.y, 0.9); press.add(die);
    const steel = M.metal({ color: 0x4a4c52, roughness: 0.32 }), brass = M.gold({ color: 0xd9a13e, roughness: 0.28 }); const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * k, 0.7 * k, 9, 40), steel); rod.position.y = bb.max.y - bb.min.y + 4.3; press.add(rod); root.add(press);
    const anvil = new THREE.Group(); [[2.75, 2.9, 0.5, 0, steel], [2.82, 2.82, 0.13, 0.12, brass], [3.2, 3.5, 1.1, -0.8, steel], [3.3, 3.3, 0.14, -0.3, brass]].forEach(([a, b, h, y, m]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(a * k, b * k, h, 72), m); c.position.y = y; anvil.add(c); }); anvil.position.y = AY - 0.4; root.add(anvil);

    // Moneda
    const coin = new THREE.Group(), hcv = coinHeight(photo, person), nmap = normalFromHeight(hcv, 2.4), th = 0.3;
    const gm = () => new THREE.MeshPhysicalMaterial({ color: 0xffd37a, metalness: 1, roughness: 0.27, envMapIntensity: 1.3, clearcoat: 0.25, clearcoatRoughness: 0.2, emissive: 0xff4a08, emissiveIntensity: 0 });
    const faceM = gm(); faceM.normalMap = nmap; faceM.normalScale.set(1.15, 1.15); const ao = new THREE.CanvasTexture(hcv); ao.colorSpace = THREE.NoColorSpace; faceM.onBeforeCompile = (s) => { s.uniforms.uAo = { value: ao }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uAo;').replace('#include <map_fragment>', 'float hh=texture2D(uAo,vNormalMapUv).r;diffuseColor.rgb*=mix(.42,1.12,smoothstep(.12,.72,hh));'); };
    const cg = new THREE.CircleGeometry(R * k * 0.985, 96), front = new THREE.Mesh(cg, faceM), backM = gm(); backM.normalMap = nmap; const backF = new THREE.Mesh(cg, faceM); front.position.z = th / 2; backF.position.z = -th / 2; backF.rotation.y = Math.PI;
    const ridge = canvasTexture(1024, 8, (x, w, h) => { for (let i = 0; i < w; i++) { const v = 128 + 127 * Math.sin((i / w) * Math.PI * 2 * 128); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, h); } }, { data: true, repeat: true });
    const edM = gm(); edM.bumpMap = ridge; edM.bumpScale = 3; const ed = new THREE.Mesh(new THREE.CylinderGeometry(R * k, R * k, th, 160, 1, true), edM); ed.rotation.x = Math.PI / 2;
    const lip = new THREE.Mesh(gemRing(circlePoints(120, R * 2 * k), [{ k: 0.955, z: th / 2 }, { k: 0.97, z: th / 2 + 0.07 }, { k: 0.992, z: th / 2 + 0.07 }, { k: 1, z: th / 2 - 0.02 }]), gm()), lip2 = lip.clone(); lip2.rotation.y = Math.PI;
    const ph = photoMesh(photo, { w: R * k * 1.29, reveal: 'diag', edge: 0xffe9a8, edgeGain: 3.2 }); ph.position.z = th / 2 + 0.03; ph.userData.u.uRim.value = 0.28;
    const bez = new THREE.Mesh(gemRing(circlePoints(96, R * k * 1.33), [{ k: 0.965, z: th / 2 + 0.03 }, { k: 0.985, z: th / 2 + 0.1 }, { k: 1.02, z: th / 2 + 0.1 }, { k: 1.045, z: th / 2 }]), gm()); coin.add(front, backF, ed, lip, lip2, ph, bez); root.add(coin); const mats = [faceM, edM, lip.material, bez.material];

    const halo = glow({ color: 0xff9a30, size: 10, gain: 0.5, power: 2.2 }); halo.position.set(0, CY, -1.6); root.add(halo);
    const sparks = burst({ emitters: [{ t: SLAM, p: [0, AY + 0.1, 0.6], n: 340, w: 4.4 * k, st: 0.05 }], dir: [0, 0.75, 0.35], spread: 1.1, speed: [4, 17], gravity: -13, drag: 0.7, life: [0.4, 1.6], size: [0.06, 0.24], colors: [0xffd27a, 0xff8a2a, 0xffffff], gain: 2.8, shape: 'streak' });
    const steam = burst({ emitters: [{ t: SLAM + 0.05, p: [0, AY, 0.4], n: 70, w: 5, st: 0.4 }], dir: [0, 1, 0], spread: 1, speed: [0.6, 3], gravity: 0.8, drag: 1.6, life: [0.9, 2.4], size: [0.5, 1.5], colors: [0xb8a48c], gain: 0.13, shape: 'dot' });
    const gl = burst({ emitters: [{ t: FACE, p: [0, CY, 0.6], n: 130 }, { t: COLOR + 0.3, p: [0, CY, 0.8], n: 150 }], speed: [2, 9], gravity: -2, drag: 1.8, life: [0.7, 2], size: [0.06, 0.24], colors: [0xffe9a8, 0xffc64a, 0xffffff], gain: 2, shape: 'star' });
    const dust = motes({ count: 130, box: [12, 12, 8], vel: [0.04, 0.12, 0], size: [0.03, 0.1], colors: [0xffd98a, 0xffb84a], gain: 1.4, shape: 'spark' });
    const ring = shockRing({ color: 0xffb45a, size: 15, gain: 1.5 }); ring.rotation.x = -1.25; ring.position.set(0, AY, 0.4); const ring2 = shockRing({ color: 0xffe0a0, size: 13, gain: 1.2 }); ring2.position.set(0, CY, 0.4); root.add(sparks, steam, gl, dust, ring, ring2);

    // Lluvia de monedas
    const NC = 46, mini = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 24), M.gold({ roughness: 0.2 }), NC), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), sd = Array.from({ length: NC }, () => [ctx.rnd(), ctx.rnd(), ctx.rnd(), ctx.rnd()]); mini.frustumCulled = false; root.add(mini);

    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Cinzel, material: M.goldText(), gradient: ['#c67f1c', '#ffd672', '#fff6d6'], size: 1.4, depth: 0.36, bevel: 0.06, maxW: W * 0.79, maxH: 1.2 }); name.position.set(0, -2.55, 2.2); const shade = footShade({ y: -3.3, h: 4.8, color: 0x050301, alpha: 0.8 }); root.add(name, shade);
    const lvl = statRow(person, { font: fonts.Cinzel, material: M.goldText(), numX: 0.94, maxW: W * 0.8, word: { gradient: ['#d98b1c', '#ffe9b0'], size: 0.5, depth: 0.12, bevel: 0.02, maxW: 2, maxH: 0.34 }, num: { gradient: ['#e09422', '#ffdb80', '#ffffff'], size: 0.92, depth: 0.22, bevel: 0.04 } }); lvl.position.set(0, -3.75, 2.2); root.add(lvl);

    return {
      update(t, rig) {
        const hold = Math.max(0, t - 8.5), up = seg(t, LIFT, FACE - 0.1, E.io3), down = seg(t, SLAM - 0.22, SLAM, E.in3), back = seg(t, SLAM + 0.35, LIFT + 0.6, E.io3), gone = seg(t, LIFT + 0.4, FACE, E.in2);
        rig.y = lerp(1.7, 0, up) + Math.sin(hold * 0.4) * 0.18; rig.ly = lerp(-1.5, 0, up); rig.z = lerp(-4.6, 0, seg(t, 1.9, FACE, E.io3)) - Math.sin(hold * 0.33) * 0.35; rig.x = lerp(-1.6, 0, seg(t, 0, 2.6)) + Math.sin(Math.max(0, t - 4) * 0.42) * 0.75; rig.shake = hit(t, SLAM, 3.4) * 1.5;
        ctx.fx.uFlash.value = hit(t, SLAM, 9) * 0.42 + hit(t, COLOR + 0.3, 7) * 0.2; ctx.fx.uFlashC.value.set(0xffd08a);
        plate.userData.u.uBright.value = lerp(0.35, 0.62, seg(t, 0, 1.5)) + up * 0.2;
        press.position.y = AY + lerp(lerp(3.5, 0.16, down), 3.9, back) + gone * 6 + Math.sin(t * 30) * 0.015 * seg(t, 1, SLAM - 0.2) * (t < SLAM); press.visible = gone < 1;
        anvil.position.y = AY - 0.4 - gone * 5; anvil.visible = gone < 1;
        // Caliente al salir de la prensa y luego se enfría
        const heat = t < SLAM ? 0.35 + 0.1 * Math.sin(t * 5) : 1.5 * Math.exp(-(t - SLAM) * 1.15); for (const m of mats) m.emissiveIntensity = heat; hot.intensity = hit(t, SLAM, 1.6) * 120 + 10 * (1 - up); faceM.normalScale.setScalar(t < SLAM ? 0.05 : 1.2);
        const spin = seg(t, LIFT, FACE + 0.55, E.out3), wob = hit(t, FACE, 1.6) * Math.sin((t - FACE) * 11) * 0.22;
        coin.position.set(0, lerp(AY + th / 2 + 0.02, CY, up) + Math.sin(up * Math.PI) * 0.9 + Math.sin(t * 1.3) * 0.05 * up, lerp(0, 0.7, up)); coin.rotation.set(lerp(-Math.PI / 2, 0, seg(t, LIFT, LIFT + 0.9, E.io3)), lerp(0, Math.PI * 8, spin) + (wob + Math.sin(t * 0.75) * 0.24) * seg(t, FACE - 0.2, FACE + 0.4), 0);
        const c = seg(t, COLOR, COLOR + 1); ph.visible = c > 0; ph.userData.u.uReveal.value = c; ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 7) % 4.2) / 1.1); bez.visible = c > 0; bez.scale.setScalar(lerp(0.9, 1, c));
        halo.material.uniforms.uAlpha.value = up * (0.6 + 0.12 * Math.sin(t * 1.8)) + hit(t, FACE, 2) * 0.6; ring.userData.at(t, SLAM, 0.9); ring2.userData.at(t, COLOR + 0.3, 0.9);
        mini.visible = t > FACE - 0.6; sd.forEach((s, i) => { const y = 7.5 - (((t - FACE + 0.6) * (2.2 + s[1] * 2.4) + s[2] * 16) % 16), on = t - FACE + 0.6 > s[2] * 2 ? 1 : 0; p3.set((s[0] - 0.5) * W * 1.5, y, s[3] < 0.35 ? 2.6 : -1.5 - s[3] * 3.5); q.setFromEuler(eu.set(t * (2 + s[1] * 4) + s[0] * 9, s[2] * 6, t * (1 + s[3] * 2))); mini.setMatrixAt(i, mt.compose(p3, q, s3.setScalar(on * (s[3] < 0.35 ? (Math.abs(p3.x) < W * 0.33 ? 0 : 1.1) : 0.9)))); }); mini.instanceMatrix.needsUpdate = true;
        shade.material.uniforms.uAlpha.value = 0.8 * seg(t, NAME - 0.3, NAME + 0.5);
        for (const l of name.userData.letters) { const a0 = NAME + l.i * 0.07, a = seg(t, a0, a0 + 0.6, E.outBack); l.holder.visible = t > a0; l.holder.rotation.y = (1 - a) * Math.PI * 1.5; l.holder.scale.setScalar(Math.max(0.001, a)); l.holder.position.y = l.y + (1 - a) * -0.6; }
        const lv = seg(t, NAME + 0.9, NAME + 1.5, E.outBack); lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv)); lvl.userData.count(seg(t, NAME + 0.95, NAME + 1.9, E.out3));
      },
      dispose() { lvl.userData.dispose(); }
    };
  }
};
