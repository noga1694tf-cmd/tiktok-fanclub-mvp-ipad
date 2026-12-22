// 5 · PALACIO DE HIELO — dos cisnes de cristal se encuentran sobre el lago congelado; donde se tocan crece un corazón de hielo con la foto.
import { THREE, E, seg, hit, lerp, motes, burst, glow, shockRing, photoMesh, heartPoints, gemRing, letters3D, counter3D, splitName, iceMaterial, addRim, GLSL_NOISE, M, reliefCutout, footShade, addPose, cloneMat, springy, drift, breathe } from '../kit.js';
import { statRow } from '../top.js';
import { worldPlate } from '../stage.js';

const MEET = 3.0, HEART = 3.2, THAW = 4.5, NAME = 5.7, FY = -4.05;

// Copo de nieve único para cada nivel: el número decide sus ramas
function snowflake(level, R) {
  const p = [], add = (a, b) => p.push(a[0], a[1], 0, b[0], b[1], 0), rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  let s = level * 7919 + 13; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const br = Array.from({ length: 3 + (level % 4) }, (_, i) => ({ at: 0.24 + (i + r() * 0.4) * (0.68 / (3 + (level % 4))), len: 0.14 + r() * 0.24, sub: r() > 0.45 }));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6, seg2 = (u, v) => add(rot(u, a), rot(v, a)); seg2([0.36 * R, 0], [R, 0]);
    for (const b of br) for (const sg of [-1, 1]) { const x = (0.3 + b.at * 0.7) * R, l = b.len * R * (1.25 - b.at), e = [x + l * 0.62, sg * l]; seg2([x, 0], e); if (b.sub) { seg2([x + l * 0.3, sg * l * 0.5], [x + l * 0.72, sg * l * 0.5]); } }
    for (const sg of [-1, 1]) seg2([R, 0], [R * 0.92, sg * R * 0.08]);
    const h = [[0.36 * R, 0], rot([0.36 * R, 0], Math.PI / 3)]; seg2(h[0], h[1]);
  }
  return p;
}

export default {
  id: 'hielo', name: 'Palacio de Hielo', tag: 'Dos cisnes de cristal y un corazón congelado', emoji: '❄️', colors: ['#9fe3ff', '#3fa9f5', '#0b1c4a'],
  fonts: ['Cinzel'],
  assets: { bg: 'hielo_bg.webp', bgD: ['hielo_bg_d.webp', { data: true }], swan: 'hielo_swan.webp', swanD: ['hielo_swan_d.webp', { data: true }] },
  top: { x: 0, y: -1.85, z: 2.9, s: 0.86, at: NAME + 0.7, accent: 0x0a3f86 },
  background: 0x020a1c, bloom: { strength: 0.2, radius: 0.55, threshold: 1.15 }, look: { shadow: 0x000614, vig: 0.38 },
  build(ctx) {
    const { root, view, assets: A, photo, fonts, person } = ctx, W = view.safeW, k = Math.min(1.05, W / 7.5), HY = 0.95;
    const plate = worldPlate(ctx, A.bg, A.bgD, {
      z: -13, relief: 7, uniforms: { uA: { value: 0 } },
      fx: `SAMPLE float top=smoothstep(.42,.9,vUv.y);float w=fbm(vec2(uv.x*4.+uTime*.05,uv.y*1.2-uTime*.03));float band=pow(max(0.,sin(uv.x*7.+w*7.+uTime*.25)),3.);c+=mix(vec3(.08,.9,.6),vec3(.45,.25,1.),smoothstep(.3,.7,w))*band*top*(.16+uA*.4);`
    });
    ctx.env({ texture: A.bg, gain: 0.7, lights: [{ p: [0, 11, 6], w: 12, h: 5, color: 0xe6f8ff, gain: 4.5 }, { p: [-11, 1, 5], w: 3, h: 11, color: 0x7af0d0, gain: 2.4 }, { p: [11, 1, 5], w: 3, h: 11, color: 0xa59bff, gain: 3 }, { p: [0, -9, 6], w: 12, h: 3, color: 0x3f8fff, gain: 1.2 }] });
    const d1 = new THREE.DirectionalLight(0xf4fbff, 1.9); d1.position.set(-3, 7, 7); const d2 = new THREE.DirectionalLight(0x8f8bff, 0.9); d2.position.set(6, 1, -3); const pl = new THREE.PointLight(0xbfefff, 0, 14, 1.4); pl.position.set(0, HY - 1.6, 2);
    root.add(d1, d2, pl);

    // Lago congelado con reflejo
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(44, 26), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uP: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `${GLSL_NOISE} uniform float uTime,uP;varying vec2 vP;void main(){float cr=smoothstep(.035,0.,abs(vn(vP*.9)-.5))*.6+smoothstep(.03,0.,abs(vn(vP*2.1+7.)-.5))*.35;float fr=fbm(vP*1.6);float d=length(vP-vec2(0.,3.5));float ring=smoothstep(.5,0.,abs(d-uP*12.))*(1.-uP)*step(.001,uP);
        vec3 c=mix(vec3(.02,.09,.2),vec3(.2,.5,.75),fr*.5)+vec3(.6,.9,1.)*cr*(.35+ring*2.)+vec3(.5,.9,1.)*ring*.8;gl_FragColor=vec4(c,mix(.5,.86,fr)*smoothstep(13.,6.,abs(vP.y)));}`
    })); lake.rotation.x = -Math.PI / 2; lake.position.set(0, FY, -3.5); lake.renderOrder = -2; root.add(lake);

    // Cisnes: uno mira a la derecha y el otro es su reflejo
    const ss = Math.min(4.15, W * 0.545), swans = [], mirrors = [];
    const swan = reliefCutout(A.swan, A.swanD, { size: 1, relief: 0.3, metalness: 0.15, roughness: 0.16, envMapIntensity: 1.15, normal: 1.7, color: 0xe6f4ff, clearcoat: 1, clearcoatRoughness: 0.05 }); addRim(swan.material, { color: 0xc8f4ff, power: 2.2, gain: 0.5 });
    // Cuello que se arquea, cabeza que asiente, plumas que se abren y ojos que se encienden
    const pose = addPose(swan.material, { uniforms: { uNeck: 0, uNod: 0, uWing: 0, uEye: 0 },
      vertex: `float nk=smoothstep(.2,.95,P.y)*smoothstep(.56,.68,P.x),hd=smoothstep(.76,.86,P.x)*smoothstep(.44,.56,P.y);transformed.x+=nk*uNeck*.05;transformed.y-=nk*nk*uNeck*.03;transformed.xy=rotP(transformed.xy,vec2(.3,.337),uNod*hd);
        float wg=smoothstep(.66,.3,P.x)*smoothstep(.12,.4,P.y);transformed.xy=rotP(transformed.xy,vec2(.08,-.22),-uWing*wg*(.6+.4*sin(P.x*24.+P.y*8.)*.4));transformed.z+=wg*sin(uPoseT*2.8+P.x*22.+P.y*9.)*(.012+uWing*.05);transformed.y+=wg*sin(uPoseT*2.4+P.x*30.)*.007;`,
      glow: 'float e=smoothstep(.017,.007,length((P-vec2(.936,.718))*vec2(1.,.84)));totalEmissiveRadiance+=vec3(.25,.85,1.)*e*uEye;' }, 'swan');
    const dark = new Map();
    for (const s of [1, -1]) {
      const g = new THREE.Group(), m = swan.clone(true); m.scale.set(ss, ss, ss); g.add(m); g.scale.x = s; root.add(g); swans.push(g);
      const r = swan.clone(true); r.traverse((o) => { if (o.isMesh) { if (!dark.has(o.material)) { const c = cloneMat(o.material); c.transparent = true; c.opacity = 0.5; c.color.multiplyScalar(0.55); dark.set(o.material, c); } o.material = dark.get(o.material); o.renderOrder = -4; } });
      const h = new THREE.Group(); r.scale.set(ss, -ss, ss); h.add(r); h.scale.x = s; root.add(h); mirrors.push(h);
    }

    // Corona de cristales que brota detrás del corazón
    const cg = new THREE.ConeGeometry(0.5, 1, 6, 1); cg.translate(0, 0.5, 0); const hexB = new THREE.CylinderGeometry(0.5, 0.42, 1, 6, 1); hexB.translate(0, 0.5, 0);
    const crystals = new THREE.Group(), icem = iceMaterial({ flatShading: true, color: 0x7cc4f4, opacity: 0.8, envMapIntensity: 1.7, roughness: 0.05 }), r = ctx.rnd, list = [];
    for (let i = 0; i < 34; i++) {
      const a = lerp(-0.62, Math.PI + 0.62, (i + r() * 0.6) / 34), len = lerp(1.1, 2.5, r()) * (0.8 + 0.45 * Math.sin(Math.max(0, a))) * k, w = lerp(0.16, 0.36, r()) * k, g = new THREE.Group();
      const b = new THREE.Mesh(hexB, icem), c = new THREE.Mesh(cg, icem); b.scale.set(w, len * 0.72, w); c.scale.set(w, len * 0.28, w); c.position.y = len * 0.72; g.add(b, c); g.rotation.set((r() - 0.5) * 0.5, r() * 0.5, a - Math.PI / 2); g.position.set(Math.cos(a) * 0.9 * k, Math.sin(a) * 0.8 * k, -0.9 - r() * 0.7); g.userData = { d: Math.abs(a - Math.PI / 2) * 0.13 + r() * 0.12 }; crystals.add(g); list.push(g);
    }
    crystals.position.set(0, HY, 0); root.add(crystals);

    // Corazón de hielo
    const heart = new THREE.Group(), hw = 3.55 * k, pts = heartPoints(30, hw), im = iceMaterial({ flatShading: true, side: THREE.DoubleSide, opacity: 0.94, color: 0x9ad8ff, envMapIntensity: 1.8, roughness: 0.04 });
    const rim = new THREE.Mesh(gemRing(pts, [{ k: 1, z: -0.1 }, { k: 0.95, z: 0.26, half: true }, { k: 0.86, z: 0.34 }]), im), bev = new THREE.Mesh(gemRing(heartPoints(80, hw), [{ k: 0.868, z: 0.32 }, { k: 0.85, z: 0.41 }, { k: 0.815, z: 0.41 }, { k: 0.8, z: 0.26 }]), M.metal({ color: 0xeaf6ff, roughness: 0.12 }));
    const bk = new THREE.Mesh(gemRing(pts, [{ k: 1, z: -0.1 }, { k: 0.6, z: -0.5, half: true }, { k: 0.02, z: -0.7 }]), im);
    const ph = photoMesh(photo, { shape: 'heart', w: hw * 0.815, reveal: 'shards', edge: 0xc8f6ff, edgeGain: 3, offY: 0.03 }); ph.position.z = 0.29;
    const hg = glow({ color: 0x3f9cff, size: 7.5, gain: 0.34, power: 2.3 }); hg.position.z = -1.3;
    heart.add(hg, bk, rim, bev, ph); heart.position.set(0, HY, 0.5); root.add(heart);

    const snow = motes({ count: 210, box: [13, 14, 9], center: [0, 0, 1], vel: [0.18, -0.62, 0], size: [0.04, 0.17], colors: [0xffffff, 0xd8f2ff], gain: 1.1, shape: 'snow', additive: false, twinkle: 0.2 });
    const gl = motes({ count: 90, box: [12, 12, 7], vel: [0.03, 0.05, 0], size: [0.04, 0.16], colors: [0xffffff, 0x9fe8ff], gain: 1.8, shape: 'star', twinkle: 1 });
    const MY = FY + ss * 0.44;
    const pop = burst({ emitters: [{ t: MEET, p: [0, MY, 1], n: 90 }, { t: HEART + 0.15, p: [0, HY, 1], n: 230, w: 2, h: 2 }, { t: THAW, p: [0, HY, 1.4], n: 80, w: 2, h: 2 }], speed: [2, 10], gravity: -3, drag: 1.6, life: [0.7, 2], size: [0.06, 0.24], colors: [0xffffff, 0x9fe8ff, 0xc9c4ff], gain: 1.7, shape: 'star' });
    const ring = shockRing({ color: 0xa8ecff, size: 16, gain: 1.4 }); ring.position.set(0, HY, 0.7); root.add(snow, gl, pop, ring);

    // Nombre arriba, en letras de hielo con escarcha
    const nm = M.metal({ color: 0xffffff, metalness: 0.35, roughness: 0.08, vertexColors: true, emissive: 0x0f56b0, emissiveIntensity: 0.25, envMapIntensity: 1.5 }); addRim(nm, { color: 0xd8f8ff, power: 2.6, gain: 0.35 });
    const name = letters3D(splitName(person.name, Math.round(13 * Math.min(1, W / 7.2))), { font: fonts.Cinzel, material: nm, gradient: ['#4fb4ff', '#c4eeff', '#ffffff', '#ffffff'], size: 1.4, depth: 0.36, bevel: 0.06, maxW: W * 0.8, maxH: 1.15 });
    name.position.set(0, 3.9, 0.9); const shade = footShade({ y: 4.3, h: 3.6, color: 0x010a22, alpha: 0.62, z: -0.6 }), shade2 = footShade({ y: -4.2, h: 3.2, color: 0x010a22, alpha: 0.7, z: 1.6 }); shade.rotation.z = Math.PI; root.add(name, shade, shade2);

    // Nivel dentro de su copo
    const lvl = new THREE.Group(), fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(snowflake(person.level, 1.12), 3));
    const bars = [], bp = fg.attributes.position, tube = new THREE.CylinderGeometry(0.026, 0.026, 1, 5); tube.rotateZ(Math.PI / 2);
    const inst = new THREE.InstancedMesh(tube, M.metal({ color: 0xd8f4ff, roughness: 0.1, emissive: 0x4fc3ff, emissiveIntensity: 0.55 }), bp.count / 2), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), zx = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < bp.count; i += 2) { const ax = bp.getX(i), ay = bp.getY(i), bx = bp.getX(i + 1), by = bp.getY(i + 1), l = Math.hypot(bx - ax, by - ay); q.setFromAxisAngle(zx, Math.atan2(by - ay, bx - ax)); mt.compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, 0), q, new THREE.Vector3(l + 0.03, 1, 1)); inst.setMatrixAt(i / 2, mt); bars.push(l); } fg.dispose();
    const num = counter3D({ font: fonts.Cinzel, material: nm, gradient: ['#4fb8ff', '#d8f4ff', '#ffffff'], size: person.level > 99 ? 0.6 : 0.82, depth: 0.2, bevel: 0.04 }); num.position.z = 0.3;
    const word = letters3D('NIVEL', { font: fonts.Cinzel, material: nm, gradient: ['#8fdcff', '#ffffff'], size: 0.42, depth: 0.08, bevel: 0.014, maxW: 1.7, maxH: 0.3 }); word.position.set(0, -1.32, 0.2);
    const stat = person.top ? statRow(person, { font: fonts.Cinzel, material: nm, maxW: W * 0.8, word: { gradient: ['#8fdcff', '#ffffff'], size: 0.42, depth: 0.1, bevel: 0.016 }, num: { gradient: ['#4fb8ff', '#d8f4ff', '#ffffff'], size: 0.92, depth: 0.22, bevel: 0.04 } }) : null;
    if (stat) { num.visible = word.visible = false; stat.position.set(0, -3.62, 2.6); lvl.position.y = -1.8; root.add(stat); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 6), new THREE.MeshBasicMaterial({ color: 0x06245c, transparent: true, opacity: 0.88 })); disc.position.z = 0.05; lvl.add(disc, inst, num, word); lvl.position.set(0, FY + 1.42, 2.3); lvl.scale.setScalar(0.8); root.add(lvl);

    return {
      update(t, rig) {
        const glide = seg(t, 0.2, MEET, E.io3), bow = seg(t, MEET - 0.8, MEET + 0.2), hold = Math.max(0, t - 8);
        rig.y = lerp(-1.9, 0, seg(t, 1.4, 4.6, E.io3)) + Math.sin(hold * 0.4) * 0.2; rig.ly = lerp(-1.9, 0, seg(t, 1.6, 4.4, E.io3)); rig.z = lerp(-4.2, 0, seg(t, 1.8, 4.6, E.io3)) - Math.sin(hold * 0.35) * 0.35; rig.x = Math.sin(t * 0.4) * lerp(0.3, 0.8, seg(t, 3, 6));
        rig.shake = hit(t, HEART + 0.1, 4) * 0.55; ctx.fx.uFlash.value = hit(t, HEART + 0.08, 7) * 0.32 + hit(t, MEET, 9) * 0.1; ctx.fx.uFlashC.value.set(0xd8f4ff);
        plate.userData.u.uBright.value = lerp(0.35, 0.62, seg(t, 0, 2)) + seg(t, HEART, HEART + 0.7) * 0.08; plate.userData.u.uA.value = seg(t, HEART, HEART + 1); lake.material.uniforms.uP.value = t > MEET ? seg(t, MEET, MEET + 1.6, E.out2) * (t < MEET + 1.6) : 0;
        // Nadan a brazadas: cada empuje los adelanta, el cuello se queda atrás y al frenar se va hacia delante. El agua los mece a destiempo
        const gap = ss * 0.485, path = (u) => lerp(W * 0.5 + ss * 0.9, gap, seg(u, 0.2, MEET, E.io3)) + 0.10 * Math.sin(u * 5.2) * seg(u, 0.4, 1) * (1 - seg(u, MEET - 0.7, MEET - 0.1)), x = path(t), lag = (springy(path, t, 1.1, 0.4) - x) / ss, y = FY + ss * 0.41 + drift(t * 1.4, 2) * 0.04;
        swans.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(s * x, y + 0.02 * drift(t * 1.3, 5 + i), 0.7); g.rotation.set(0, 0, s * (lerp(0.1, -0.035, bow) - lag * 0.10 + 0.012 * drift(t, 7 + i * 3))); mirrors[i].position.set(s * x, FY - (y - FY), 0.7); mirrors[i].rotation.z = -g.rotation.z; });
        { const spread = hit(t, HEART + 0.05, 1.1) + 0.55 * seg(t, HEART, HEART + 0.4) * (1 - seg(t, HEART + 0.4, HEART + 2.4)), bk = (t + 0.6) % 3.3; pose.uPoseT.value = t; pose.uNeck.value = Math.max(-0.95, Math.min(0.5, -0.35 * (1 - bow) - lag * 0.9 + 0.05 * drift(t, 1) + 0.05 * breathe(t) - 0.5 * springy((u) => hit(u, HEART + 0.05, 1.1) + 0.55 * seg(u, HEART, HEART + 0.4) * (1 - seg(u, HEART + 0.4, HEART + 2.4)), t, 1.5, 0.42))); pose.uNod.value = 0.2 * (1 - glide) + 0.14 * hit(t, MEET + 0.1, 1.6) - 0.16 * spread + drift(t - 0.25, 1) * 0.045 + lag * 0.25; pose.uWing.value = 0.46 * springy((u) => -0.25 * seg(u, HEART - 0.35, HEART - 0.05) * (1 - seg(u, HEART, HEART + 0.1)) + hit(u, HEART + 0.05, 1.1) + 0.55 * seg(u, HEART, HEART + 0.4) * (1 - seg(u, HEART + 0.4, HEART + 2.4)), t, 1.7, 0.36) + 0.06 * breathe(t - 0.3) + 0.02 * drift(t, 8) + 0.03; pose.uEye.value = (0.5 + 2.4 * spread) * (bk < 0.18 ? 0 : 1); }
        pl.intensity = hit(t, MEET, 1.8) * 12 + seg(t, HEART, HEART + 1) * 3;
        for (const g of list) { const a = seg(t, HEART + g.userData.d, HEART + 0.5 + g.userData.d, E.outBack); g.visible = a > 0; g.scale.set(Math.max(0.001, Math.min(1, a * 1.4)), Math.max(0.001, a), Math.max(0.001, Math.min(1, a * 1.4))); }
        const h = seg(t, HEART, HEART + 0.7, E.outBack); heart.visible = h > 0; heart.scale.setScalar(Math.max(0.001, h)); heart.rotation.y = lerp(2.6, 0, seg(t, HEART, HEART + 1, E.out3)) + Math.sin(t * 0.75) * 0.15; heart.position.y = lerp(MY, HY, seg(t, HEART, HEART + 0.8, E.out3)) + Math.sin(t * 1.3) * 0.05; crystals.position.y = heart.position.y;
        const u = ph.userData.u; u.uReveal.value = seg(t, HEART + 0.35, HEART + 0.95); u.uFrost.value = 1 - seg(t, THAW - 0.2, THAW + 1); u.uSheen.value = lerp(-2, 2.4, ((t - 6.2) % 4.2) / 1.1); hg.material.uniforms.uAlpha.value = 0.65 + hit(t, HEART + 0.2, 1.4) + 0.1 * Math.sin(t * 2);
        ring.userData.at(t, HEART + 0.12, 1.1); shade.material.uniforms.uAlpha.value = 0.62 * seg(t, NAME - 0.3, NAME + 0.6); shade2.material.uniforms.uAlpha.value = 0.7 * seg(t, NAME + 0.5, NAME + 1.3);
        for (const l of name.userData.letters) { const a = seg(t, NAME + l.i * 0.055, NAME + 0.55 + l.i * 0.055, E.outBack); l.holder.visible = a > 0; l.holder.scale.set(Math.max(0.001, a), Math.max(0.001, a), Math.max(0.001, a)); l.holder.rotation.y = (1 - a) * 2.4; l.holder.position.y = l.y + (1 - a) * 1.4 + Math.sin(t * 1.3 + l.i * 0.6) * 0.025; }
        nm.emissiveIntensity = 0.2 + hit(t, NAME + 0.6, 1.5) * 0.7;
        const lv = seg(t, NAME + 0.9, NAME + 1.6, E.outBack); lvl.visible = lv > 0; lvl.scale.setScalar(Math.max(0.001, lv * (stat ? 0.84 : 0.86)));
        if (stat) { stat.visible = lv > 0; stat.scale.setScalar(Math.max(0.001, lv)); stat.userData.count(seg(t, NAME + 1, NAME + 1.9, E.out3)); }
        inst.rotation.z = lerp(-2.4, 0, seg(t, NAME + 0.9, NAME + 2, E.out3)) + Math.max(0, t - NAME - 2) * 0.07; num.userData.set(Math.max(1, Math.round(person.level * seg(t, NAME + 1, NAME + 1.9, E.out3))));
      },
      dispose() { num.userData.dispose(); stat?.userData.dispose(); }
    };
  }
};
