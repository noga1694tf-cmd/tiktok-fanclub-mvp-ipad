// 8 · CUENTO POP-UP — un libro con el nombre en la portada se abre y su mundo de papel se levanta pieza por pieza alrededor de la foto.
import { THREE, E, seg, hit, lerp, motes, burst, flakes, photoMesh, letters3D, splitName, canvasTexture, M, addPose } from '../kit.js';
import { worldPlate } from '../stage.js';

const OPEN = 1.7, POP = 2.7, PHOTO = 4.4, NAME = 5.4, TAG = 6.7, BY = -2.75;

function pageTexture(rnd, side) {
  return canvasTexture(768, 1024, (x, w, h) => {
    x.fillStyle = '#f6e9cf'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${150 + rnd() * 60},${110 + rnd() * 50},${60 + rnd() * 40},${rnd() * 0.06})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 9, 1 + rnd() * 2); }
    const g = x.createLinearGradient(side > 0 ? 0 : w, 0, side > 0 ? w * 0.35 : w * 0.65, 0); g.addColorStop(0, 'rgba(90,50,10,.5)'); g.addColorStop(1, 'rgba(90,50,10,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(190,140,50,.8)'; x.lineWidth = 5; x.strokeRect(36, 36, w - 72, h - 72); x.lineWidth = 2; x.strokeRect(50, 50, w - 100, h - 100);
    x.fillStyle = 'rgba(80,60,40,.5)'; for (let j = 0; j < 22; j++) x.fillRect(90, 720 + j * 13, (w - 180) * (j % 5 === 4 ? 0.6 : 0.92 + rnd() * 0.08), 3);
  });
}

export default {
  id: 'libro', name: 'Cuento Pop-Up', tag: 'Un libro de papel que se arma con tu historia', emoji: '📖', colors: ['#d8574a', '#1f7f78', '#f4c65a'], unique: true,
  fonts: ['Baloo2', 'PlayfairDisplay'], shadows: true,
  assets: { bg: 'libro_bg.webp', castle: 'libro_castle.webp', arch: 'libro_arch.webp', forest: 'libro_forest.webp', dragon: 'libro_dragon.webp', cloud: 'libro_cloud.webp', balloon: 'libro_balloon.webp' },
  top: { x: -2.45, y: 2.55, z: 2.4, s: 0.88, at: NAME + 0.5, accent: 0xb8362e, paper: true },
  background: 0x0c0a10, bloom: { strength: 0.14, radius: 0.5, threshold: 1.2 }, look: { vig: 0.42, grain: 0.03, ca: 0.0008, shadow: 0x080302 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.06, W / 7.4), rnd = ctx.rnd;
    const plate = worldPlate(ctx, A.bg, null, { z: -14, margin: 1.35, offY: 0.04, bright: 0.8, fx: 'SAMPLE float b=dot(c,vec3(.33));c*=1.+.35*smoothstep(.3,.9,b)*sin(uTime*2.3+uv.x*31.+uv.y*17.);' });
    ctx.env({ base: 0x3a2c24, lights: [{ p: [0, 12, 6], w: 12, h: 8, color: 0xfff1dc, gain: 2.6 }, { p: [-11, 2, 6], w: 5, h: 8, color: 0xffc27a, gain: 1.8 }, { p: [10, 1, 7], w: 5, h: 8, color: 0x9fc8ff, gain: 1.6 }] });
    const key = new THREE.SpotLight(0xffe9cc, 270, 40, 0.62, 0.7, 1.75); key.position.set(-5.5, 9.5, 11); key.target.position.set(0, -0.6, 0); key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 5; key.shadow.camera.near = 4; key.shadow.camera.far = 28;
    const fill = new THREE.DirectionalLight(0xbfd6ff, 0.35); fill.position.set(6, 3, 8); const inner = new THREE.PointLight(0xffc46a, 0, 8, 1.4); inner.position.set(0, -0.6, -0.4); root.add(key, key.target, fill, inner);

    const world = new THREE.Group(); world.position.y = BY; root.add(world);
    const table = new THREE.Mesh(new THREE.CircleGeometry(13, 48), new THREE.MeshStandardMaterial({ color: 0x6a3d26, roughness: 0.85, metalness: 0, transparent: true, map: canvasTexture(1024, 1024, (x, w, h) => { x.fillStyle = '#c9966a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { x.strokeStyle = `rgba(${60 + rnd() * 50},${30 + rnd() * 24},12,${0.05 + rnd() * 0.16})`; x.lineWidth = 0.6 + rnd() * 3; const y = rnd() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + rnd() * 24 - 12, w * 0.7, y + rnd() * 24 - 12, w, y + rnd() * 10 - 5); x.stroke(); } x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(w / 2, h / 2, w * 0.24, w / 2, h / 2, w * 0.49); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) })); table.rotation.x = -Math.PI / 2; table.position.y = -0.3; table.receiveShadow = true; table.renderOrder = -5; world.add(table);

    // Libro
    const PW = 3.35 * k, PD = 4.3 * k, book = new THREE.Group(); world.add(book);
    const cloth = new THREE.MeshStandardMaterial({ color: 0x7c1a24, roughness: 0.72 }), gold = M.gold({ roughness: 0.25 }), edge = new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTexture(64, 128, (x, w, h) => { for (let j = 0; j < h; j++) { x.fillStyle = j % 3 ? '#efe0c2' : '#c9b48a'; x.fillRect(0, j, w, 1); } }) });
    const lines = splitName(person.name, 11), cover = canvasTexture(1024, 1312, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#9c2531'); g.addColorStop(1, '#5a0f1a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '255,190,170' : '30,0,5'},${rnd() * 0.07})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); }
      const go = x.createLinearGradient(0, 0, w, h); ['#b9812a', '#ffe9a8', '#d59a34', '#fff3c4', '#b07a24'].forEach((c, i) => go.addColorStop(i / 4, c)); x.strokeStyle = go; x.fillStyle = go; x.lineWidth = 12; x.strokeRect(52, 52, w - 104, h - 104); x.lineWidth = 4; x.strokeRect(78, 78, w - 156, h - 156);
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.save(); x.translate(a > 0 ? 100 : w - 100, b > 0 ? 100 : h - 100); x.scale(a, b); x.lineWidth = 7; x.beginPath(); x.moveTo(0, 150); x.bezierCurveTo(0, 40, 40, 0, 150, 0); x.moveTo(20, 110); x.bezierCurveTo(90, 110, 110, 90, 110, 20); x.stroke(); x.beginPath(); x.arc(64, 64, 15, 0, 7); x.fill(); x.restore(); }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(30,0,0,.7)'; x.shadowBlur = 6; x.shadowOffsetY = 4; x.font = '700 64px "Playfair Display", Georgia, serif'; x.fillText('LA LEYENDA DE', w / 2, 400);
      lines.forEach((l, i) => { let s = 190; x.font = `900 ${s}px "Playfair Display", Georgia, "Apple Color Emoji", "Segoe UI Emoji", serif`; const m = x.measureText(l.toUpperCase()).width; if (m > w * 0.76) s *= (w * 0.76) / m; x.font = `900 ${s}px "Playfair Display", Georgia, "Apple Color Emoji", "Segoe UI Emoji", serif`; x.fillText(l.toUpperCase(), w / 2, 590 + i * 180 - (lines.length - 1) * 40); });
      x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 40 : 92; x.lineTo(w / 2 + Math.cos(a) * r, 960 + Math.sin(a) * r); } x.fill();
    });
    const board = (w) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, PD + 0.16), cloth); m.castShadow = m.receiveShadow = true; return m; };
    const block = (side) => { const g = new THREE.Group(), b = board(PW + 0.08); b.position.set((side * (PW + 0.08)) / 2, -0.25, 0); const p = new THREE.Mesh(new THREE.BoxGeometry(PW, 0.2, PD), [edge, edge, new THREE.MeshStandardMaterial({ map: pageTexture(rnd, side), roughness: 0.95, envMapIntensity: 0.4 }), edge, edge, edge]); p.position.set((side * PW) / 2, -0.11, 0); p.castShadow = p.receiveShadow = true; g.add(b, p); book.add(g); return g; };
    const right = block(1), left = block(-1); // la mitad izquierda gira como tapa
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(PW + 0.08, PD + 0.16), new THREE.MeshStandardMaterial({ map: cover, roughness: 0.5, metalness: 0.15 })); cv.rotation.set(Math.PI / 2, Math.PI, 0, 'XYZ'); cv.rotation.set(Math.PI / 2, 0, Math.PI); cv.position.set(-(PW + 0.08) / 2, -0.297, 0); cv.receiveShadow = true; left.add(cv);

    // Láminas de papel: varias capas para que se vea el grosor
    const layer = (tex, w, h, x, z, at, { lean = 0, tint = 0xffffff, n = 4, flip = 1, thick = 0.022 } = {}) => {
      const g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
      for (let i = 0; i < n; i++) { const top = i === n - 1, m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.45, color: top ? tint : 0xb9a98c })); m.position.z = (i - n + 1) * thick; if (top || i === 0) { m.castShadow = true; m.receiveShadow = true; } g.add(m); }
      g.scale.x = flip; g.position.set(x, 0, z); g.userData = { at, lean }; world.add(g); return g;
    };
    const H = Math.min(6.3, W * 0.86), pops = [
      layer(A.arch, W * 1.04, W * 0.984, 0, -1.75 * k, POP, { n: 5 }), layer(A.castle, H * 0.905, H * 1.04, 0, -1.05 * k, POP + 0.32),
      layer(A.forest, W * 0.8, W * 0.314, -W * 0.19, -0.35 * k, POP + 0.6), layer(A.forest, W * 0.8, W * 0.314, W * 0.19, -0.15 * k, POP + 0.7, { flip: -1 }),
      layer(A.forest, W * 0.48, W * 0.188, -W * 0.31, 1.15 * k, POP + 0.95, { tint: 0xffe9d0 }), layer(A.forest, W * 0.48, W * 0.188, W * 0.31, 1.2 * k, POP + 1.05, { flip: -1, tint: 0xffe9d0 })
    ];

    // Colgantes con hilo
    const string = new THREE.MeshBasicMaterial({ color: 0xd8c7a0 }), hang = (tex, w, h, x, y, z, at, sp) => { const g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, h); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.5, color: i === 2 ? 0xffffff : 0xb9a98c })); m.position.z = (i - 2) * 0.022; m.castShadow = i === 2; g.add(m); } const s = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 9, 4), string); s.position.y = 4.5 + h * 0.36; g.add(s); g.userData = { x, y, z, at, sp }; root.add(g); return g; };
    const hung = [hang(A.cloud, 2.1 * k, 1.31 * k, -2.5 * k, 3.7, -0.2, POP + 1, 0.9), hang(A.cloud, 1.7 * k, 1.06 * k, 2.55 * k, 4.15, -0.9, POP + 1.15, 1.1), hang(A.balloon, 1.35 * k, 1.8 * k, 2.75 * k, 1.75, 0.7, POP + 1.3, 0.7), hang(A.cloud, 1.3 * k, 0.81 * k, 0.5, 4.55, -1.6, POP + 1.25, 1.3)];
    let wings = []; const fly = new THREE.Group(); { const geo = new THREE.PlaneGeometry(1.7 * k, 1.275 * k, 26, 20), wingM = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: A.dragon, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, color: i === 2 ? 0xffffff : 0xb9a98c })); m.position.z = (i - 2) * 0.02; m.castShadow = i === 2; wingM.push(addPose(m.material, { uniforms: { uFlapP: 0, uU: 1.275 * k }, vertex: 'float w=smoothstep(.46,.6,P.y)*smoothstep(.72,.58,P.x);float hy=.0*uU;transformed.y=mix(transformed.y,hy+(transformed.y-hy)*uFlapP,w);transformed.z+=w*(1.-uFlapP)*.3*uU*(P.y-.46);float tl=smoothstep(.3,.0,P.x)*smoothstep(.5,.3,P.y);transformed.y+=tl*sin(uPoseT*5.)*.06*uU;' }, 'papel')); fly.add(m); } wings = wingM; } root.add(fly);

    // Medallón de papel con la foto
    const med = new THREE.Group(), R = 1.5 * k, scal = (r, n, a) => { const s = new THREE.Shape(); for (let i = 0; i <= n * 10; i++) { const q = (i / (n * 10)) * Math.PI * 2, rr = r * (1 + a * Math.abs(Math.sin((q * n) / 2))); i ? s.lineTo(Math.cos(q) * rr, Math.sin(q) * rr) : s.moveTo(rr, 0); } return s; };
    [[1.22, 18, 0.1, 0xd8574a, -0.16], [1.12, 24, 0.07, 0xf4c65a, -0.08], [1.04, 1, 0, 0xfff6e4, 0]].forEach(([s, n, a, c, z]) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(scal(R * s, n, a), { depth: 0.05, bevelEnabled: false, curveSegments: 6 }), M.paper({ color: c })); m.position.z = z; m.castShadow = m.receiveShadow = true; med.add(m); });
    const ph = photoMesh(photo, { w: R * 1.92, reveal: 'up', edge: 0xfff2d0, edgeGain: 1 }); ph.position.z = 0.062; ph.userData.u.uRim.value = 0.12; med.add(ph); root.add(med);
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.9) * 0.16, -i * 0.05, Math.sin(i * 0.9) * 0.16))), 160, 0.022, 6), M.metal({ roughness: 0.3 })); spring.castShadow = true; root.add(spring);

    // Nombre: letras de cartulina de colores que brincan de la página
    const pal = [0xd8574a, 0x1f8f86, 0xf2b93b, 0x3f6fb5, 0xe5799a, 0xf08a3c], L0 = splitName(person.name, Math.round(12 * Math.min(1, W / 7.2)));
    const name = letters3D(L0, { font: fonts.Baloo2, material: M.paper(), size: 1.4, depth: 0.2, bevel: 0.018, bevelSeg: 1, maxW: W * 0.65, maxH: 1.12, colorFor: (i) => pal[i % pal.length] }); const stand = BY - 0.29 - new THREE.Box3().setFromObject(name).min.y; name.position.set(0, stand, 4.4); root.add(name);
    const shadowL = letters3D(L0, { font: fonts.Baloo2, material: M.paper({ color: 0xfff6e4 }), size: 1.4, depth: 0.06, bevel: 0.07, bevelSeg: 1, maxW: W * 0.65, maxH: 1.12 }); shadowL.position.set(0, stand, 4.24); root.add(shadowL);

    // Etiqueta con el nivel (o los puntos, más grande)
    const TW = person.top ? 2.9 : 2.3;
    const tag = new THREE.Group(), tt = canvasTexture(1024, 280, (x, w, h) => { x.fillStyle = '#1f7f78'; x.beginPath(); x.moveTo(0, 20); x.lineTo(w, 20); x.lineTo(w - 70, h / 2); x.lineTo(w, h - 20); x.lineTo(0, h - 20); x.lineTo(70, h / 2); x.fill(); x.strokeStyle = '#f4c65a'; x.lineWidth = 7; x.setLineDash([22, 14]); x.strokeRect(108, 44, w - 216, h - 88); x.fillStyle = '#fff4dc'; x.font = '900 130px "Baloo 2", Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(person.top ? person.top.points : `NIVEL ${person.level}`, w / 2, h / 2 + 8, w - 260); });
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(TW * k, TW * 0.26 * k, 20, 1), new THREE.MeshStandardMaterial({ map: tt, alphaTest: 0.5, roughness: 0.95, color: i === 2 ? 0xffffff : 0x9a8f7a, side: THREE.DoubleSide })); m.position.z = i * 0.02; m.castShadow = i === 2; tag.add(m); } tag.position.set(0, BY + 0.1, 6.6); root.add(tag);

    const dust = motes({ count: 120, box: [12, 12, 8], center: [0, 0, 1], vel: [0.04, 0.14, 0], size: [0.03, 0.1], colors: [0xffe0a0, 0xffc870], gain: 1.4, shape: 'spark' });
    const conf = flakes({ count: 90, box: [11, 13, 7], center: [0, 0, 1.4], vel: [0.12, -0.8, 0], size: [0.08, 0.2], colors: pal, shape: 'rect', spin: 2.6 });
    const magic = burst({ emitters: [{ t: OPEN + 0.55, p: [0, BY + 0.2, 0], n: 240, w: 5, h: 0.2, st: 0.8 }, { t: PHOTO, p: [0, 0.7, 1.6], n: 90 }], dir: [0, 1, 0.1], spread: 0.6, speed: [2, 8], gravity: -2.4, drag: 1, life: [0.8, 2.2], size: [0.05, 0.22], colors: [0xffe08a, 0xffb84a, 0xffffff], gain: 2, shape: 'star' }); root.add(dust, conf, magic);

    return {
      update(t, rig) {
        const op = seg(t, OPEN, OPEN + 1, E.io3), hold = Math.max(0, t - 8), top = 1 - seg(t, 1.35, 3.5, E.io3);
        rig.y = lerp(1.9, 14.2, top) + Math.sin(hold * 0.4) * 0.35; rig.z = lerp(0.2, -7.6, top) + 0.0 - Math.sin(hold * 0.33) * 0.35; rig.ly = lerp(-0.75, -4.4, top); rig.x = Math.sin(t * 0.38) * lerp(0.35, 1.25, seg(t, 3, 6)); rig.shake = hit(t, OPEN + 0.95, 8) * 0.12;
        plate.userData.u.uBright.value = lerp(0.45, 0.85, seg(t, 1.4, 3.4)); plate.position.y = lerp(0.6, -9, top);
        // Tapa: cerrada encima → abierta a la izquierda; el libro se centra al abrirse
        left.rotation.z = lerp(-Math.PI, 0, op); left.position.y = Math.sin(op * Math.PI) * 0.12 + lerp(0.02, 0, op); book.position.x = lerp(-PW / 2, 0, op); book.rotation.y = lerp(-0.14, 0, op); left.position.z = 0;
        inner.intensity = hit(t, OPEN + 0.55, 1) * 34 + seg(t, POP, POP + 1) * 5 * (0.85 + 0.15 * Math.sin(t * 5));
        for (const g of pops) { const a = seg(t, g.userData.at, g.userData.at + 0.75, E.outBack), w = hit(t, g.userData.at + 0.5, 3) * Math.sin((t - g.userData.at) * 17) * 0.12; g.visible = t > g.userData.at; g.rotation.x = lerp(-Math.PI / 2, 0, a) + w + Math.sin(t * 1.1 + g.position.x) * 0.006; }
        for (const g of hung) { const d = g.userData, a = seg(t, d.at, d.at + 1, E.outBack); g.visible = t > d.at; g.position.set(d.x, d.y + (1 - a) * 6 + Math.sin(t * d.sp) * 0.07, d.z); g.rotation.set(0, Math.sin(t * d.sp * 0.9 + d.x) * 0.3, Math.sin(t * d.sp + d.y) * 0.04); }
        for (const w of wings) { w.uPoseT.value = t; w.uFlapP.value = 0.45 + 0.55 * Math.sin(t * 7.5); }
        const fa = t * 0.62 + 1.2, fr = 2.5 * k; fly.visible = t > POP + 1.2; fly.position.set(Math.sin(fa) * fr, 2.9 + Math.sin(t * 1.3) * 0.25, 0.6 + Math.cos(fa) * 1.5); fly.rotation.set(0, Math.cos(fa) >= 0 ? 0.25 : Math.PI - 0.25, Math.sin(t * 6) * 0.1); fly.scale.setScalar(Math.max(0.001, seg(t, POP + 1.2, POP + 1.8, E.outBack)));
        const p = seg(t, PHOTO - 0.45, PHOTO + 0.5, E.elastic), my = 0.55; med.visible = spring.visible = t > PHOTO - 0.45; med.position.set(Math.sin(t * 1.3) * 0.03, lerp(BY + 0.3, my, p) + Math.sin(t * 1.7) * 0.035, 1.35 * k); med.scale.setScalar(lerp(0.3, 1, Math.min(1.06, p))); med.rotation.set(Math.sin(t * 1.2) * 0.04, Math.sin(t * 0.9) * 0.16 + (1 - Math.min(1, p)) * 2.6, Math.sin(t * 1.5) * 0.03); ph.userData.u.uReveal.value = 1; ph.userData.u.uSheen.value = lerp(-2, 2.4, ((t - 6.4) % 4.6) / 1.1);
        spring.position.set(0, med.position.y - 0.2, 1.05 * k); spring.scale.y = Math.max(0.05, (med.position.y - 0.2 - BY) / 2.95);
        [name, shadowL].forEach((g, gi) => { for (const l of g.userData.letters) { const at = NAME + l.i * 0.09, a = seg(t, at, at + 0.55, E.outBack); l.holder.visible = t > at; l.holder.position.y = l.y - (1 - a) * 0.6 + Math.sin(seg(t, at, at + 0.5, E.lin) * Math.PI) * 0.75; l.holder.rotation.set(lerp(-1.5, 0, a), 0, Math.sin(l.i * 2.3) * 0.055 + hit(t, at + 0.4, 4) * Math.sin((t - at) * 18) * 0.12 + Math.sin(t * 1.6 + l.i) * 0.012); l.holder.scale.setScalar(Math.max(0.001, seg(t, at, at + 0.25))); } });
        const g = seg(t, TAG, TAG + 0.8, E.outBack); tag.visible = g > 0; tag.position.y = BY + 0.15 - (1 - g) * 1.6; tag.rotation.z = Math.sin(t * 1.4) * 0.025 + (1 - g) * 0.5; tag.rotation.y = Math.sin(t * 1.1) * 0.1;
        conf.material.uniforms.uAlpha.value = seg(t, PHOTO, PHOTO + 1);
      }
    };
  }
};
