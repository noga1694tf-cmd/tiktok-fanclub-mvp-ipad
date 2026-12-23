// El protagonista de «Despertar»: cada dibujo separado en piezas, con su esqueleto y su actuación.
// Las articulaciones giran enteras y solo cede la tela; el pelo, las bandas y la bufanda van con muelles. Al cerrar los ojos cambia el dibujo, nunca se pinta encima del pelo.
import { THREE, E, clamp01, lerp, hit, breathe } from './kit.js';
import { acetato, keys, pose, parpadeo } from './acetato.js';

const sm = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); }, q12 = (t, f = 12) => Math.floor(t * f) / f;
/** Tiempos de la escena (el sonido usa los mismos) */
export const T = { P1: 0.1, P2: 0.68, P3: 1.26, EYES: 1.98, FULL: 2.42, PALM: 3.35, FIRE: 3.78, CRY: 4.95, SHOUT: 5.42, LEAP: 6.85, PUNCH: 7.78, HIT: 8.36 };
Object.assign(T, { LAND: T.HIT + 0.62, NAME: T.HIT + 1.62, LEVEL: T.HIT + 3.1, SECOND: T.HIT + 6.0 });

const AT1 = { w: 1300, h: 1922, p: { cola: [0, 1650, 453, 264, 510.5, 221.5, 302, 176], all: [0, 0, 1072, 1642, 54, 57, 715, 1095] } };
const AT2 = { w: 1300, h: 2015, p: { cola: [0, 1541, 424, 466, 483, 27.5, 282.5, 311], all: [0, 0, 1193, 1533, 34.5, 112.5, 795.5, 1022] } };
const AT3 = { w: 1300, h: 1880, p: { cola: [0, 1486, 539, 386, 452, 72.5, 359.5, 257.5], all: [0, 0, 1127, 1478, 76.5, 115.5, 751.5, 985] } };
const AT4 = { w: 1600, h: 3128, p: { cola: [0, 2652, 760, 468, 21.5, 113, 422.5, 260], all: [0, 0, 1436, 1934, 35.5, 77.5, 797.5, 1074.5], puno: [0, 1942, 850, 702, 126, 530, 369.5, 305] } };
/** El cartel que sostiene: su mano cae siempre en el mismo punto del borde de arriba */
export const CARTEL = [592, 135, 452, 646];
const AT5 = { w: 2048, h: 1753, p: { cola: [837, 0, 604, 567, 54, 175, 302, 283.5], all: [0, 0, 829, 1637, 185.5, 45.5, 414.5, 818.5], cartel: [0, 0, 1, 1, CARTEL[0] - 16, CARTEL[1] - 12, CARTEL[2] + 32, CARTEL[3] + 26], dedos: [0, 1645, 177, 100, 656.5, 111.5, 88.5, 50], f6: [1729, 0, 272, 132, 340, 150, 136, 66], f7: [1449, 0, 272, 172, 340, 150, 136, 86], fm: [185, 1645, 173, 56, 378, 153, 86.5, 28] } };
const AT8 = { w: 2024, h: 1907, ss: 255, p: { all: [0, 0, 2016, 1134, 0, 0, 1344, 756], ojoA: [0, 1140, 555, 249, 186, 296, 370, 166], ojoB: [565, 1140, 531, 243, 796, 302, 354, 162] } };
const TALLA = [864, 1152], AREA = [-26, -26, 890, 1152];
/** Mechón de pelo: solo se mueve la punta */
const punta = (x0, y0, x1, y1, R = 34) => ({ pts: [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], root: 'body', R, L: 520, f: [3.1, 2.3], wind: 0.085, lim: 0.24, hold: -0.35 });
const falda = (pts, R, o = {}) => ({ pts, root: 'body', R, L: 420, f: [2.0, 1.45], wind: 0.05, lim: 0.32, hold: -0.5, ...o });
const banda = (pts, R = 24) => ({ pts, root: 'body', R, L: 150, f: [2.2, 1.6], wind: 0.16, lim: 0.7, hold: -0.2 });
const cola = (pts, o = {}) => ({ pts, root: 'body', L: 190, f: [1.35, 0.85], wind: 0.17, lim: 0.62, z: 0.2, ...o });

// ---------------------------------------------------------------- La mirada
export const mirada = (ctx, map, target) => {
  const r = acetato(ctx, {
    map, target, atlas: AT8, size: [1344, 756], order: 30, depth: false, span: [T.P3 - 0.1, T.PALM + 0.2], neck: [672, 760],
    pose: (t) => pose({ wind: 1.1 + hit(t, T.EYES + 0.1, 2.4) * 3 + 1.4 * clamp01((t - T.FULL) * 2) }),
    chains: { a: { pts: [[590, 40], [650, 240], [725, 420], [822, 552]], root: 'fix', R: 92, L: 300, f: [1.4, 0.9], wind: 0.03 }, b: { pts: [[305, 60], [298, 220], [300, 384]], root: 'fix', R: 34, L: 300, f: [1.9, 1.3], wind: 0.05, lim: 0.12 }, c: { pts: [[960, 80], [1005, 230], [1054, 346]], root: 'fix', R: 40, L: 300, f: [1.9, 1.3], wind: 0.045, lim: 0.12 }, d: { pts: [[1240, 80], [1190, 300], [1110, 580]], root: 'fix', R: 70, L: 300, f: [1.2, 0.8], wind: 0.03 }, e: { pts: [[60, 60], [150, 330], [250, 560]], root: 'fix', R: 74, L: 300, f: [1.2, 0.8], wind: 0.03 } },
    layers: [{ id: 'all', to: 'fix', bind0: 'fix', chain: ['a', 'b', 'c', 'd', 'e'], face: true, step: 22, pin: 70 }],
    eyes: { c: [[370, 382], [970, 385]], r: [150, 60], a: 0, i: [[391, 366], [952, 366]], ir: 64 }
  });
  /** Se abren con tres dibujos, la pupila se cierra de golpe con la luz y queda temblando */
  r.act = (t) => { const lid = keys(t, [[T.EYES, 1], [T.EYES + 0.18, 0, E.out2]]), q = q12(t, 24); return r.draw(t, { lids: [lid, lid], gaze: [Math.sin(q * 41) * 0.6, Math.cos(q * 37) * 0.4], pupil: keys(t, [[T.EYES + 0.1, 0.06], [T.FULL + 0.12, 0.06], [T.FULL + 0.24, -0.13, E.out3], [T.PALM, -0.07]]) }); };
  return r;
};

// ---------------------------------------------------------------- El fuego en la mano
export const mano = (ctx, map, target) => {
  const r = acetato(ctx, {
    map, target, atlas: AT1, size: TALLA, area: AREA, order: 20, span: [T.PALM - 0.05, T.CRY + 0.1], neck: [405, 330], hip: [390, 960], chest: [370, 560],
    pose: (t) => { const f = hit(t, T.FIRE, 3.4), q = t - T.PALM; return pose({ breath: keys(q, [[0, 0.2], [0.45, 1.3], [0.62, -0.4, E.out3], [1.6, 0.8]]), lean: -f * 0.012, wind: 1 + clamp01((t - T.FIRE) * 5) * 1.6, blow: clamp01((t - T.FIRE) * 8) * 0.10 + f * 0.22, bones: { head: keys(q, [[0, 0.03], [0.40, 0.035], [0.55, -0.028, E.out3], [1.6, -0.012]]) + Math.sin(t * 2.3) * 0.006, brazo: keys(q, [[0, -0.09], [0.38, -0.10], [0.50, 0.035, E.out3], [0.75, 0]]) + Math.sin(t * 2.1) * 0.010 + Math.sin(q12(t, 24) * 60) * 0.005 * f } }); },
    bones: { head: { p: [405, 345], w: (x, y) => sm((398 - y) / 62) * sm((620 - x) / 60) }, brazo: { p: [232, 690], on: ['all'], w: (x, y) => sm(((y < 560 ? 196 : lerp(196, 246, clamp01((y - 560) / 130))) - x) / 34) * sm((724 - y) / 60) } },
    chains: { t1: cola([[540, 318], [610, 268], [690, 236], [764, 258], [806, 330]]), t2: cola([[540, 334], [602, 362], [664, 350], [724, 334], [770, 348]]), fL: falda([[226, 730], [185, 850], [182, 985]], 74), fR: falda([[572, 790], [625, 890], [632, 990]], 78), v: banda([[146, 640], [141, 720]], 26), p1: punta(425, 120, 442, 60), p2: punta(372, 118, 366, 64), p3: punta(318, 150, 286, 142, 28), p4: punta(312, 215, 282, 224, 28), p5: punta(520, 150, 540, 134, 26), p6: punta(520, 190, 546, 184, 28) },
    layers: [{ id: 'cola', chain: ['t1', 't2'], step: 15 }, { id: 'all', bind0: 'body', chain: ['fL', 'fR', 'v', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'], step: 17 }]
  });
  r.act = (t) => r.draw(t); r.palma = [118, 452]; return r;
};

// ---------------------------------------------------------------- El grito
export const grito = (ctx, map, target) => {
  const r = acetato(ctx, {
    map, target, atlas: AT2, size: TALLA, area: AREA, order: 20, span: [T.CRY - 0.05, T.LEAP + 0.1], neck: [432, 330], hip: [432, 720], chest: [432, 490],
    pose: (t) => { const q = t - T.SHOUT, y = q > 0 ? 1 : 0, j = q12(t, 24), carga = clamp01((t - T.CRY) / (T.SHOUT - T.CRY)); return pose({ gy: y ? Math.sin(j * 71) * 1.6 * Math.exp(-q * 0.8) : 5 * sm(carga), gx: y ? Math.sin(j * 53) * 2.2 : Math.sin(j * 67) * 1.4 * carga, breath: y ? keys(q, [[0, -1.6], [0.12, 2.4, E.out3], [0.5, 1.6], [1.4, 1.9]]) : -1.6 * sm(carga), lean: y ? Math.sin(j * 31) * 0.004 : 0, wind: y ? 2.6 : 1 + carga, blow: y ? 0.10 + hit(q, 0, 3) * 0.2 : 0.02,
      bones: { head: y ? keys(q, [[0, 0.05], [0.12, -0.035, E.out3], [0.5, 0]]) + Math.sin(j * 47) * 0.007 : 0.05 * sm(carga), L: y ? keys(q, [[0, -0.12], [0.12, 0.08, E.out3], [0.4, 0.02]]) + Math.sin(j * 57) * 0.012 : -0.12 * sm(carga), R: y ? keys(q, [[0, 0.12], [0.12, -0.08, E.out3], [0.4, -0.02]]) + Math.sin(j * 61 + 1) * 0.012 : 0.12 * sm(carga) } }); },
    bones: { head: { p: [432, 330], w: (x, y) => sm((372 - y) / 52) * sm((130 - Math.abs(x - 432)) / 30) }, L: { p: [262, 548], on: ['all'], w: (x, y) => sm((258 - x) / 46) * sm((694 - y) / 24) }, R: { p: [604, 548], on: ['all'], w: (x, y) => sm((x - 608) / 46) * sm((694 - y) / 24) } },
    chains: { t1: cola([[512, 302], [574, 262], [604, 190], [578, 118], [604, 56], [650, 30]]), t2: cola([[512, 314], [584, 332], [646, 302], [700, 250], [762, 248]]), fL: falda([[290, 590], [240, 650], [216, 706]], 56), fR: falda([[578, 590], [628, 650], [650, 706]], 56), sL: falda([[392, 610], [386, 690]], 40, { wind: 0.09 }), sR: falda([[474, 610], [480, 690]], 40, { wind: 0.09 }), vL: banda([[194, 628], [180, 682]]), vR: banda([[686, 624], [700, 676]]), p1: punta(425, 160, 398, 122, 26), p2: punta(455, 158, 464, 120, 26), p3: punta(480, 170, 505, 138, 24), p4: punta(385, 175, 366, 160, 24), p5: punta(372, 205, 342, 190, 26), p6: punta(500, 205, 530, 196, 26) },
    layers: [{ id: 'cola', chain: ['t1', 't2'], step: 14 }, { id: 'all', bind0: 'body', chain: ['fL', 'fR', 'sL', 'sR', 'vL', 'vR', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'], step: 16 }]
  });
  r.act = (t) => r.draw(t); r.punos = [[142, 606], [722, 606]]; return r;
};

// ---------------------------------------------------------------- El salto
export const salto = (ctx, map, target) => {
  const D = T.PUNCH - T.LEAP, r = acetato(ctx, {
    map, target, atlas: AT3, size: TALLA, area: AREA, order: 20, span: [T.LEAP - 0.05, T.PUNCH + 0.1], neck: [372, 335], hip: [390, 700], chest: [370, 520],
    pose: (t) => { const q = (t - T.LEAP) / D, s = q12(t, 24); return pose({ ga: keys(q, [[0, 0.26], [0.32, 0.03, E.out3], [0.78, -0.03], [1, -0.16, E.in2]]), wind: 2.6, blow: 0.12, breath: keys(q, [[0, -1], [0.4, 1.2], [1, 0]]), lean: keys(q, [[0, -0.05], [0.4, 0.02], [1, 0.05]]),
      bones: { head: keys(q, [[0, -0.10], [0.4, 0.02, E.out2], [1, 0.05]]), atras: keys(q, [[0, 0.16], [0.35, -0.05, E.out3], [0.8, 0.03], [1, 0.20, E.in2]]) + Math.sin(s * 9) * 0.01, puno: keys(q, [[0, -0.22], [0.35, 0.06, E.out3], [0.75, 0.10], [1, -0.18, E.in2]]) + Math.sin(s * 47) * 0.012, pieA: keys(q, [[0, 0.22], [0.4, -0.06, E.out2], [1, 0.10]]), pieB: keys(q, [[0, -0.20], [0.4, 0.06, E.out2], [1, -0.08]]) } }); },
    bones: { head: { p: [372, 338], w: (x, y) => sm((388 - y) / 54) * sm((x - 262) / 26) * sm((492 - x) / 30) }, atras: { p: [292, 292], on: ['all'], w: (x, y) => sm((284 - x) / 44) * sm((436 - y) / 30) }, puno: { p: [634, 452], on: ['all'], w: (x, y) => sm((x - 622 + (y - 470) * 0.22) / 44) * sm((640 - y) / 14) * sm((x - 596) / 20) }, pieA: { p: [352, 770], on: ['all'], w: (x, y) => sm((y - 758) / 34) * sm((420 - x) / 30) * sm((x - 288) / 26) }, pieB: { p: [688, 962], on: ['all'], w: (x, y) => sm((y - 944) / 40) * sm((x - 600) / 40) } },
    chains: { t1: cola([[468, 290], [540, 252], [568, 178], [612, 108], [686, 82], [734, 150]]), t2: cola([[468, 304], [560, 328], [642, 300], [704, 252], [762, 250], [806, 308]]), fL: falda([[286, 500], [222, 560], [182, 622]], 56), fR: falda([[566, 590], [618, 640], [652, 702]], 58), sL: falda([[366, 620], [356, 690]], 42, { wind: 0.09 }), sR: falda([[462, 640], [456, 712]], 44, { wind: 0.09 }), vL: banda([[180, 350], [205, 382]], 30), vR: banda([[752, 512], [800, 506]], 26), p1: punta(398, 160, 416, 118, 26), p2: punta(356, 160, 350, 124, 26), p3: punta(312, 200, 282, 194, 26), p4: punta(462, 215, 492, 196, 26), p5: punta(470, 250, 498, 256, 24) },
    layers: [{ id: 'cola', chain: ['t1', 't2'], step: 14 }, { id: 'all', bind0: 'body', chain: ['fL', 'fR', 'sL', 'sR', 'vL', 'vR', 'p1', 'p2', 'p3', 'p4', 'p5'], step: 16 }]
  });
  r.act = (t) => r.draw(t); r.puno = [700, 560]; return r;
};

// ---------------------------------------------------------------- El puñetazo: el puño va en su propia lámina y crece hacia la cámara
export const golpe = (ctx, map, target) => {
  const D = T.HIT - T.PUNCH, r = acetato(ctx, {
    map, target, atlas: AT4, size: TALLA, area: AREA, order: 20, depth: false, span: [T.PUNCH - 0.05, T.HIT + 0.1], neck: [592, 445], hip: [560, 1120], chest: [580, 640],
    pose: (t) => { const q = clamp01((t - T.PUNCH) / D); return pose({ wind: 2.8, blow: -0.10, lean: keys(q, [[0, 0.05], [0.3, 0, E.out3], [1, -0.03]]), bones: { head: keys(q, [[0, 0.07], [0.3, -0.01, E.out3], [1, -0.05]]), otro: keys(q, [[0, 0.16], [0.35, -0.02, E.out3], [1, 0.12]]) }, ps: q }); },
    bones: { head: { p: [592, 450], w: (x, y) => sm((506 - y) / 60) * sm((x - 400) / 34) * sm((740 - x) / 30) }, otro: { p: [650, 690], on: ['all'], w: (x, y) => sm((x - 652) / 40) * sm((760 - y) / 30) * sm((y - 560) / 26) } },
    chains: { t1: cola([[424, 334], [352, 268], [282, 198], [214, 150], [176, 116]]), t2: cola([[424, 352], [336, 370], [252, 332], [158, 262], [66, 250], [24, 302]]), fL: falda([[232, 860], [140, 940], [124, 1026]], 84), fR: falda([[690, 820], [728, 900], [736, 984]], 66), vL: banda([[170, 512], [96, 462], [74, 436]], 34), vR: banda([[722, 742], [736, 800]], 30), p1: punta(530, 130, 512, 84, 30), p2: punta(585, 130, 602, 84, 30), p3: punta(652, 165, 690, 128, 30), p4: punta(690, 220, 728, 196, 30), p5: punta(455, 190, 420, 176, 30) },
    layers: [{ id: 'cola', chain: ['t1', 't2'], step: 16 }, { id: 'all', bind0: 'body', chain: ['fL', 'fR', 'vL', 'vR', 'p1', 'p2', 'p3', 'p4', 'p5'], step: 17 }, { id: 'puno', step: 26, warp: (x, y, P, out) => { const s = P.ps2 || 1; out[0] = 292 + (x - 292) * s + (P.px || 0); out[1] = 640 + (y - 640) * s + (P.py || 0); } }]
  });
  r.act = (t) => r.draw(t); r.puno = [300, 690]; return r;
};

// ---------------------------------------------------------------- El final: te presenta
// Sigue vivo mientras se muestre: ciclo de 16 s de parpadeos, risa, ladeos y pulgar arriba, siempre a dibujos enteros
export const final = (ctx, map, target, photo, strip) => {
  const S = T, C = 16, D0 = S.SECOND + 2.6, vuelta = (t) => (t < D0 ? t : D0 + ((t - D0) % C)), golpes = [[S.NAME + 0.1, 1], [S.LEVEL + 0.3, 1]];
  // Gestos: [desde, hasta, dibujo]  m: a medias · c: cerrado · r: risa
  const GES = [[S.HIT, S.LAND + 0.10, 'c'], [S.LAND + 0.10, S.LAND + 0.18, 'm'], [S.NAME + 0.05, S.NAME + 1.15, 'r'], [S.LEVEL + 0.32, S.LEVEL + 1.45, 'r']], par = (a) => [[a, a + 0.05, 'm'], [a + 0.05, a + 0.14, 'c'], [a + 0.14, a + 0.22, 'm']];
  GES.push(...par(S.NAME - 0.42), ...par(S.LEVEL + 2.0), ...par(D0 + 1.3), ...par(D0 + 4.1), ...par(D0 + 4.45), [D0 + 6.4, D0 + 8.0, 'r'], ...par(D0 + 10.2), ...par(D0 + 13.4));
  const cara = (t) => { const s = ctx.vez(t).at, q = t - s; if (q > -0.95 && q < -0.02) return q < -0.88 || q > -0.09 ? 'm' : 'c'; if (q >= -0.02 && q < 1.9) return 'r'; if (t > ctx.out && t < ctx.out + 1.2) return t < ctx.out + 0.1 ? 'm' : t < ctx.out + 0.3 ? 'c' : t < ctx.out + 0.38 ? 'm' : 'r'; const v = vuelta(t); let g = ''; for (const [a, b, k] of GES) if (v >= a && v < b) g = k; return g; };
  const pu = { uFoto: { value: photo.texture }, uTira: { value: strip }, uTime: { value: 0 }, uFl: { value: 0 }, uSh: { value: -1 }, uC: { value: new THREE.Color(0xd1122e) } }, K = CARTEL;
  const cartel = (u) => new THREE.ShaderMaterial({ uniforms: Object.assign(u, pu), transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D uFoto,uTira;uniform float uTime,uFl,uSh;uniform vec3 uC;varying vec2 vP;const vec4 K=vec4(${K.map((v) => v.toFixed(1)).join(',')});
      vec3 srgb(vec3 c){return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));}
      float bx(vec2 p,vec4 r){vec2 d=abs(p-r.xy-r.zw*.5)-r.zw*.5;return max(d.x,d.y);}
      void main(){float d=bx(vP,K),s=bx(vP-vec2(9.,11.),K);if(d>3.&&s>0.)discard;vec3 c;float a=1.;float e=max(fwidth(vP.x),fwidth(vP.y));
        if(d>0.){c=vec3(.05,.02,.05);a=max(smoothstep(3.,3.-e,d),.55*smoothstep(0.,-e*2.,s));}
        else{c=vec3(1.,.985,.95);vec4 F=vec4(K.x+15.,K.y+15.,K.z-30.,K.w-128.),B=vec4(K.x+15.,K.y+K.w-101.,K.z-30.,86.);float f=bx(vP,F),b=bx(vP,B);
          if(f<0.){vec2 q=(vP-F.xy)/F.zw;float ar=F.z/F.w;vec2 g=vec2((q.x-.5)*ar,.5-q.y)*(1./1.02)+.5;c=srgb(texture2D(uFoto,clamp(g,.004,.996)).rgb);float k=clamp((q.y-.62)*1.3+(q.x-.5)*.5,0.,1.);vec2 h=mat2(.707,-.707,.707,.707)*(vP/9.5);float dt=smoothstep(.10,-.08,length(fract(h)-.5)-sqrt(k)*.52);c=mix(c,uC*.55,dt*.75);float l=q.x+q.y*.45;c+=.5*(smoothstep(.10,.094,abs(l-uSh))+smoothstep(.022,.016,abs(l-uSh-.17)));c=mix(c,vec3(1.),uFl);}
          else if(f<4.)c=vec3(.05,.02,.05);else if(b<0.){vec2 q=(vP-B.xy)/B.zw;vec4 t=texture2D(uTira,vec2(q.x,1.-q.y));float st=step(.5,fract((q.x*B.z+q.y*B.w)/26.-uTime*.5));c=mix(uC,uC*.80,st*.6);c=mix(c,t.rgb,t.a);}else if(b<4.)c=vec3(.05,.02,.05);}
        gl_FragColor=vec4(c*a,a);}` });
  const zona = { p: [418, 244], w: (x, y) => sm((264 - y) / 44) * sm((x - 300) / 24) * sm((560 - x) / 30) }, r = acetato(ctx, {
    map, target, atlas: AT5, size: [1152, 864], area: [10, 4, 1066, 864], order: 20, span: [S.HIT - 0.05, S.HIT + 600], sinFin: true, neck: [418, 236], hip: [418, 640], chest: [425, 400],
    pose: (t) => { const q = t - S.LAND, v = vuelta(t), s = t - ctx.vez(t).at, g = golpes.reduce((m, [a]) => m + hit(t, a, 5), 0), carga = s > -0.95 && s < 0 ? sm((s + 0.95) / 0.5) : 0, sal = s >= 0 ? Math.exp(-s * 2.2) : 0; return pose({ gy: q < 0 ? -Math.pow(-q / (S.LAND - S.HIT), 1.4) * 900 : 0, breath: (breathe(t, 3.6) - 0.5) * 0.9 + (q > 0 ? -hit(t, S.LAND, 7) * 2.2 : 0) + g * 0.8 - carga * 1.4 + sal * 2, lean: Math.sin(v * 0.7) * 0.004 + (q > 0 ? Math.exp(-q * 5) * Math.sin(q * 16) * 0.02 : 0) - carga * 0.012 + sal * 0.012, wind: 1.05 + 0.3 * Math.sin(t * 0.6) + sal * 2.2 + g, blow: q < 0 ? -0.34 : 0.02 * Math.sin(t * 0.8) + hit(t, S.LAND, 4) * 0.2 - sal * 0.2,
      bones: { head: keys(v, [[S.LAND, 0.05], [S.LAND + 0.3, -0.02, E.out3], [S.NAME, 0.01], [S.NAME + 0.18, -0.045, E.out3], [S.NAME + 1.1, -0.03], [S.NAME + 1.4, 0], [S.LEVEL + 0.3, 0.01], [S.LEVEL + 0.5, 0.04, E.out3], [S.LEVEL + 1.4, 0.03], [S.LEVEL + 1.8, 0], [D0 + 2.2, 0], [D0 + 2.6, 0.035], [D0 + 5.4, 0.035], [D0 + 5.9, -0.02], [D0 + 6.3, -0.02], [D0 + 6.5, -0.045, E.out3], [D0 + 8, -0.035], [D0 + 8.5, 0.01], [D0 + 11.4, 0.01], [D0 + 11.9, -0.03], [D0 + 14.6, -0.03], [D0 + 15.4, 0]]) + Math.sin(t * 1.9) * 0.004 + carga * 0.05 - sal * 0.05, pulgar: g * -0.05 + sal * -0.05 + Math.sin(t * 1.75) * 0.007 } }); },
    bones: { head: zona, pulgar: { p: [252, 442], on: ['all'], w: (x, y) => sm((112 - Math.hypot(x - 338, (y - 366) * 1.05)) / 62) * sm((x - 252) / 30) } },
    chains: { t1: cola([[338, 232], [278, 244], [222, 236], [164, 196], [104, 184], [64, 212]], { L: 150 }), t2: cola([[338, 244], [276, 286], [206, 308], [136, 320], [84, 372], [92, 452]], { L: 150 }), fL: falda([[290, 520], [256, 596], [270, 658]], 44, { wind: 0.03 }), fR: falda([[548, 520], [570, 590], [560, 654]], 36, { wind: 0.03 }), v: banda([[292, 452], [282, 492]], 18), p1: punta(404, 78, 396, 50, 17), p2: punta(428, 80, 436, 54, 17), p3: punta(448, 92, 464, 70, 16), p4: punta(372, 84, 362, 64, 16), p5: punta(350, 104, 334, 98, 16), p6: punta(350, 128, 330, 130, 16), p7: punta(478, 114, 496, 104, 16), p8: punta(478, 142, 500, 150, 16) },
    layers: [{ id: 'cola', chain: ['t1', 't2'], step: 11 }, { id: 'all', bind0: 'body', chain: ['fL', 'fR', 'v', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'], step: 11 }, { id: 'fm', step: 11 }, { id: 'f6', step: 11 }, { id: 'f7', step: 11 }, { id: 'cartel', to: 'fix', material: cartel, step: 400 }, { id: 'dedos', to: 'fix', step: 40 }]
  });
  r.cartel = pu; r.cara = cara;
  r.act = (t) => { const g = cara(t), L = r.layers; L.fm.mesh.visible = g === 'm'; L.f6.mesh.visible = g === 'c'; L.f7.mesh.visible = g === 'r'; pu.uTime.value = t; return r.draw(t); };
  return r;
};
export { parpadeo };
