// La actriz de «Pink City»: sus dibujos separados en piezas, el esqueleto de cada plano y su actuación fotograma clave a fotograma clave.
import { THREE, E, clamp01, lerp, hit, breathe } from './kit.js';
import { acetato, keys, pose, parpadeo } from './acetato.js';

const AT1 = { w: 1536, h: 2475, ss: 116, p: { hand: [1039, 1240, 189, 309, 234.5, 332.5, 126, 206], lockL: [1318, 0, 116, 325, 312, 344, 77, 216.5], lockR: [903, 1240, 130, 322, 458.5, 331.5, 87, 214.5], head: [431, 1240, 466, 524, 283.5, 55, 310.5, 349.5], tailL: [0, 1240, 425, 877, 39, 150, 283.5, 584.5], tailR: [848, 0, 464, 951, 518, 102.5, 309.5, 634], body: [0, 0, 842, 1234, 147.5, 329, 561, 823], ojoA: [0, 2127, 129, 106, 326, 266, 86, 71], ojoB: [137, 2127, 129, 108, 432, 244, 86, 72] } };
const AT2 = { w: 1536, h: 2102, ss: 92, p: { lockL: [870, 1195, 107, 206, 323, 326, 71.5, 137.5], lockR: [1335, 0, 98, 217, 459.5, 321, 65, 144.5], head: [849, 647, 366, 386, 323.5, 111, 244, 257], body: [0, 0, 843, 1189, 169.5, 321, 562, 792.5], arm: [442, 1195, 422, 598, 66.5, 53.5, 281, 399], tailL: [0, 1195, 436, 621, 64, 176, 290.5, 414], tailR: [849, 0, 480, 641, 513, 151.5, 320, 427.5], ojoA: [0, 1826, 105, 82, 361, 257, 70, 55], ojoB: [113, 1826, 105, 84, 442, 246, 70, 56] } };
const AT3 = { w: 2048, h: 2737, ss: 158, p: { front: [829, 0, 786, 1383, 415, 210, 393, 691.5], lockL: [596, 1560, 230, 440, 250, 349, 115, 220], lockR: [1621, 1210, 73, 309, 406, 352, 36.5, 154.5], head: [0, 1560, 590, 693, 177, 62, 295, 346.5], tailR: [1636, 1560, 269, 261, 398, 111.5, 134.5, 130.5], tailL: [1621, 0, 396, 1204, 26.5, 181.5, 198, 602], body: [0, 0, 823, 1554, 163, 333, 411.5, 777], f4: [832, 1560, 396, 376, 248, 220, 198, 188], f5: [1234, 1560, 396, 376, 248, 220, 198, 188], ojoA: [0, 2263, 172, 150, 261, 275, 86, 75], ojoB: [180, 2263, 172, 148, 368, 246, 86, 74] } };
const AT8 = { w: 1296, h: 759, piel: [1, 1, 1], p: { hand: [0, 0, 548, 753, 39.5, 453.5, 365.5, 502] } };
const AT6 = { w: 1792, h: 2521, ss: 503, p: { all: [0, 0, 1792, 1008, 0, 0, 1344, 756], ojoA: [0, 1012, 619, 495, 118, 272, 464, 371], ojoB: [627, 1012, 619, 495, 758, 272, 464, 371] } };
const AT7 = { w: 1296, h: 2593, ss: 287, p: { all: [0, 0, 1296, 1728, 0, 0, 864, 1152], ojoA: [0, 1732, 309, 279, 187, 448, 206, 186], ojoB: [317, 1732, 309, 278, 473, 445, 206, 185] } };
const todo = (w, h, X = 864, Y = 1152) => ({ w, h, p: { all: [0, 0, w, h, 0, 0, X, Y] } }), sm = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); }, TX = 864, TY = 1152;
/** Tiempos de la escena (el sonido usa los mismos) */
export const T = { OPEN: 0.22, DIVE: 1.5, LEAP: 2.34, PEACE: 3.8, LOVE: 5.0, WIPE: 6.02, HOME: 6.4, SHOT: 7.25, NAME: 7.9, LEVEL: 9.6, SECOND: 12.5 };
const back = (x) => { const c = 1.9; x -= 1; return 1 + (c + 1) * x * x * x + c * x * x; };

// ---------------------------------------------------------------- 1 · La mirada: primerísimo plano
export const ojo = (ctx, map, target) => {
  const P = pose(), r = acetato(ctx, {
    map, target, atlas: AT6, size: [1344, 756], order: 30, depth: false, span: [0, T.DIVE + 0.7], neck: [672, 760], pose: (t) => { P.wind = 1 + hit(t, 0.45, 2) * 1.6; return P; },
    chains: { a: { pts: [[455, 40], [505, 190], [545, 320], [575, 430]], root: 'fix', R: 62, L: 300, f: [1.3, 0.9], wind: 0.035 }, b: { pts: [[640, 60], [690, 250], [765, 435]], root: 'fix', R: 88, L: 300, f: [1.2, 0.8], wind: 0.03 }, c: { pts: [[70, 60], [70, 330], [170, 590], [300, 710]], root: 'fix', R: 95, L: 300, f: [1.1, 0.7], wind: 0.03 }, d: { pts: [[1250, 60], [1235, 330], [1170, 590], [1040, 710]], root: 'fix', R: 95, L: 300, f: [1.1, 0.7], wind: 0.03 } },
    layers: [{ id: 'all', to: 'fix', bind0: 'fix', chain: ['a', 'b', 'c', 'd'], face: true, step: 26, pin: 60 }],
    eyes: { c: [[350, 472], [990, 472]], r: [160, 114], x: [[172, 158], [158, 172]], low: 1.0, a: 0, i: [[374, 482], [972, 482]], ir: 93, lash: [27, 19, 26] }
  });
  /** Abre a medias, vuelve a cerrar y abre de golpe; la pupila se contrae con la luz y se dilata al reconocer a la persona */
  r.act = (t) => { const lid = keys(t, [[T.OPEN, 1], [T.OPEN + 0.17, 0.5, sm], [T.OPEN + 0.27, 1, sm], [T.OPEN + 0.44, -0.07, E.out3], [T.OPEN + 0.62, 0], [1.06, 0], [1.13, 1], [1.17, 1], [1.3, -0.04, E.out3], [1.4, 0]]); r.draw(t, { lids: [lid, lid], gaze: [keys(t, [[0.5, -17], [0.72, -17], [0.77, 1.5, E.out3], [0.9, 0]]) + Math.sin(t * 41) * 0.35, keys(t, [[0.5, 7], [0.72, 7], [0.77, 0, E.out3]]) + Math.sin(t * 33) * 0.3], pupil: keys(t, [[0.4, 0.05], [0.62, -0.10, E.out3], [1.18, -0.05], [1.45, 0.15, back]]) }); return lid; };
  return r;
};

// ---------------------------------------------------------------- 2 · El salto
export const salto = (ctx, map, target, U) => {
  const L = T.LEAP, W = (t) => keys(t, [[L, -8.4], [L + 0.5, 0.42, E.out3], [L + 0.86, 0.66, E.out2], [T.PEACE + 0.1, 0.12, (x) => x * x]]);
  const dir = [-0.568, -0.823], along = (x, y, px, py) => (x - px) * dir[0] + (y - py) * dir[1];
  const r = acetato(ctx, {
    map, target, atlas: AT2, size: [TX, TY], area: [-46, -36, 910, 1132], order: 12, span: [L - 0.05, T.PEACE + 0.1], neck: [442, 364], hip: [430, 610], chest: [430, 470], face: { c: [440, 300], r: [92, 84] },
    pose: (t) => { const q = t - L, wv = clamp01((q - 0.5) / 0.15); return pose({ gy: -W(t) / U, ga: keys(q, [[0, -0.20], [0.5, 0.07, E.out2], [1.5, -0.045]]) + Math.sin((q - 0.5) * 7.6) * 0.045 * wv, ha: Math.sin((q - 0.5) * 7.6 - 0.9) * -0.075 * wv + keys(q, [[0, 0.20], [0.3, 0.17], [0.62, -0.10, E.out2], [0.95, 0.055], [1.5, 0.01]]), lean: keys(q, [[0, 0.07], [0.5, -0.03, E.out2], [1.5, 0.02]]) + Math.sin((q - 0.5) * 7.6 - 0.4) * 0.03 * wv, yaw: keys(q, [[0.2, -5], [0.7, 3, E.out2], [1.5, 1]]), pitch: keys(q, [[0.1, 7], [0.5, -4, E.out2], [1.2, 0]]), breath: keys(q, [[0.2, 0], [0.7, 1.5], [1.5, 0.4]]), wind: 1.5,
      bones: { arm: keys(q, [[0, -0.42], [0.22, -0.40], [0.56, 0.10, E.out3], [0.74, -0.02], [1.5, 0.02]]) + Math.sin((q - 0.5) * 15.2 + 0.7) * 0.055 * wv, fore: Math.sin((q - 0.5) * 15.2) * 0.25 * wv + keys(q, [[0, -0.25], [0.56, 0.08, E.out3], [0.8, 0]]), hand: Math.sin((q - 0.5) * 15.2 - 0.95) * 0.27 * wv + keys(q, [[0, -0.35], [0.5, -0.2], [0.66, 0.12, E.out3], [0.8, 0]]), fist: keys(q, [[0, 0.16], [0.5, -0.07, E.out3], [1.5, 0.05]]) + Math.sin((q - 0.5) * 15.2 + 2.6) * 0.085 * wv, footA: Math.sin((q - 0.5) * 11.4) * 0.16 * wv + keys(q, [[0, 0.20], [0.55, -0.11, E.out3], [1.5, 0.08]]), footB: Math.sin((q - 0.5) * 11.4 + 2.4) * 0.14 * wv + keys(q, [[0, 0.22], [0.62, -0.13, E.out3], [1.5, 0.06]]) } }); },
    bones: { hand: { p: [184, 180], on: ['arm'], w: (x, y) => sm(along(x, y, 184, 180) / 26 + 0.5) }, fore: { p: [240, 285], on: ['arm'], w: (x, y) => sm(along(x, y, 240, 285) / 90 + 0.5) }, arm: { p: [322, 385], on: ['arm'], w: () => 1 }, fist: { p: [636, 588], on: ['body'], w: (x, y) => sm((x - 606) / 46) * sm((600 - y) / 60) }, footA: { p: [590, 862], on: ['body'], w: (x, y) => sm((x - 566) / 34) * sm((y - 770) / 26) }, footB: { p: [474, 962], on: ['body'], w: (x, y) => sm((y - 944) / 34) * sm((x - 440) / 22) } },
    chains: { tailL: { pts: [[345, 190], [300, 240], [285, 310], [225, 360], [150, 395], [108, 460], [130, 540], [118, 592]], L: 250, f: [1.9, 1.05], wind: 0.05, lim: 0.62 }, tailR: { pts: [[538, 180], [582, 230], [612, 310], [680, 360], [755, 392], [788, 460], [766, 530], [778, 584]], L: 250, f: [1.8, 1.0], wind: 0.05, lim: 0.62 }, lockL: { pts: [[366, 336], [352, 390], [345, 450]], L: 230, f: [2.3, 1.6], wind: 0.05, lim: 0.32 }, lockR: { pts: [[508, 332], [494, 392], [490, 458]], L: 230, f: [2.3, 1.6], wind: 0.05, lim: 0.32 }, flapL: { pts: [[352, 455], [270, 560], [196, 676]], root: 'body', R: 118, hold: -0.6, L: 420, f: [2.1, 1.5], wind: 0.05, lim: 0.34 }, flapR: { pts: [[600, 610], [625, 690], [640, 742]], root: 'body', R: 74, hold: -0.4, L: 420, f: [2.1, 1.5], wind: 0.05, lim: 0.3 } },
    layers: [{ id: 'tailL', chain: 'tailL' }, { id: 'tailR', chain: 'tailR' }, { id: 'arm', step: 18 }, { id: 'body', bind0: 'body', chain: ['flapL', 'flapR'], step: 22 }, { id: 'head', to: 'head', face: true, step: 20 }, { id: 'lockL', chain: 'lockL', step: 14 }, { id: 'lockR', chain: 'lockR', step: 14 }],
    eyes: { c: [[396, 287], [477, 276]], r: [26, 17], a: -0.148, i: [[401, 289], [474, 278]], ir: 12.5, lash: [4, 3, 5] }, mouth: { c: [441, 333], r: [26, 19] }
  });
  r.y = W; r.act = (t) => { const q = t - L, lid = keys(q, [[0.30, 1], [0.44, 0.35], [0.52, -0.05, E.out3], [0.64, 0]]); return r.draw(t, { lids: [lid, lid], gaze: [keys(q, [[0.5, -2.5], [0.62, 0, E.out3]]), 0], mouth: keys(q, [[0.2, 0.55], [0.55, 1.14, E.out3], [0.8, 1]]) + Math.sin(q * 15) * 0.05 * clamp01(q * 2 - 1.2) }); };
  return r;
};

// ---------------------------------------------------------------- 3 · ✌ contra la cámara
export const paz = (ctx, map, hand, target) => {
  const A = T.PEACE, beat = (t) => { const f = ((t - A - 0.2) % 0.469) / 0.469; return t < A + 0.2 ? 0 : Math.sin(Math.min(1, f * 1.7) * Math.PI) * (1 - f * 0.25); };
  const r = acetato(ctx, {
    map, target, atlas: { ...todo(1296, 1728), p: { all: [0, 0, 1296, 1728, 0, 0, TX, TY], hand: AT8.p.hand } }, size: [TX, TY], order: 30, span: [A - 0.05, T.LOVE + 0.1], neck: [482, 612], hip: [500, 1140], chest: [500, 780],
    pose: (t) => { const q = t - A, b = beat(t); return pose({ wind: 1.5, breath: b * 0.9, blow: hit(t, A, 5) * 0.16, bones: { head: keys(q, [[0, -0.10], [0.16, 0.055, E.out3], [0.34, 0.0], [1.3, -0.02]]) + Math.sin(q * 6.7) * 0.028 * clamp01(q * 3), hand: keys(q, [[0, 0.42], [0.13, -0.09, E.out3], [0.3, 0.02], [1.2, 0]]) + Math.sin(q * 13.4) * 0.035 * clamp01(q * 3 - 0.6) }, hs: keys(q, [[0, 2.6], [0.11, 0.05, E.out3], [0.2, 0.2], [0.42, 0.075], [1.25, 0.14]]) + b * 0.018, hd: b * 7 }); },
    bones: { head: { p: [482, 612], on: ['all'], w: (x, y) => sm((650 - y) / 120) }, hand: { p: [300, 800], on: ['hand'], w: () => 1 } },
    chains: { tL: { pts: [[258, 235], [205, 330], [190, 450], [110, 560], [55, 690], [85, 830], [60, 910]], root: 'fix', R: 105, L: 260, f: [1.5, 0.9], wind: 0.035, lim: 0.2 }, tR: { pts: [[610, 190], [690, 280], [705, 420], [760, 560], [825, 680], [790, 800], [835, 890]], root: 'fix', R: 110, L: 260, f: [1.5, 0.9], wind: 0.05, lim: 0.3 }, kL: { pts: [[335, 480], [370, 590], [425, 690], [435, 755]], root: 'fix', R: 52, L: 240, f: [2, 1.4], wind: 0.05, lim: 0.22 }, kR: { pts: [[602, 470], [586, 590], [612, 680], [604, 750]], root: 'fix', R: 52, L: 240, f: [2, 1.4], wind: 0.05, lim: 0.22 } },
    layers: [{ id: 'all', bind0: 'body', chain: ['tL', 'tR', 'kL', 'kR'], face: true, step: 22, pin: 90 }, { id: 'hand', to: 'fix', map: hand, atlas: AT8, step: 20, warp: (x, y, P, out, rx, ry) => { const s = 1 + P.hs * (1 + 0.55 * clamp01((730 - ry) / 260)); out[0] = 290 + (x - 290) * s; out[1] = 800 + (y - 800) * s - P.hd; } }],
    mouth: { c: [477, 502], r: [46, 36] }
  });
  r.act = (t) => r.draw(t, { mouth: 1 + beat(t) * 0.12 }); r.beat = beat; return r;
};

// ---------------------------------------------------------------- 4 · Ojos de corazón
export const amor = (ctx, map, target) => {
  const A = T.LOVE, doki = (t) => { const f = ((t - A) % 0.469) / 0.469; return Math.exp(-f * 7) + 0.65 * Math.exp(-Math.abs(f - 0.28) * 14); };
  const r = acetato(ctx, {
    map, target, atlas: AT7, size: [TX, TY], order: 30, span: [A - 0.05, T.HOME + 0.1], neck: [435, 960], hip: [435, 1150], chest: [435, 980],
    pose: (t) => { const q = t - A; return pose({ wind: 1.3, breath: doki(t) * 0.35, bones: { head: Math.sin(q * 6.7) * 0.022 * clamp01(q * 3) + Math.sin(q * 47) * 0.0035 * clamp01(q * 2 - 0.5) } }); },
    bones: { head: { p: [435, 1010], w: (x, y) => sm((1060 - y) / 200) } },
    chains: { tL: { pts: [[95, 215], [45, 330], [40, 490], [60, 650], [50, 810], [90, 880]], root: 'fix', R: 90, L: 260, f: [1.4, 0.9], wind: 0.045, lim: 0.25 }, tR: { pts: [[770, 205], [825, 330], [825, 490], [795, 650], [815, 810], [790, 900]], root: 'fix', R: 90, L: 260, f: [1.4, 0.9], wind: 0.045, lim: 0.25 }, kL: { pts: [[160, 660], [162, 780], [205, 900], [160, 1030]], root: 'fix', R: 62, L: 240, f: [1.8, 1.2], wind: 0.045, lim: 0.2 }, kR: { pts: [[694, 660], [712, 780], [650, 900], [690, 1020]], root: 'fix', R: 62, L: 240, f: [1.8, 1.2], wind: 0.045, lim: 0.2 } },
    layers: [{ id: 'all', to: 'fix', bind0: 'fix', chain: ['tL', 'tR', 'kL', 'kR'], face: true, step: 22, pin: 80 }],
    eyes: { c: [[290, 548], [576, 545]], r: [76, 57], a: 0, i: [[307, 556], [556, 548]], ir: 45, lash: [12, 8, 14] }, mouth: { c: [434, 728], r: [64, 40] }
  });
  r.doki = doki; r.act = (t) => { const q = t - A, d = doki(t), b = parpadeo(t, A + 0.80); return r.draw(t, { lids: [b - 0.03, b - 0.03], gaze: [Math.sin(q * 39) * 0.9, Math.cos(q * 31) * 0.7], pupil: 0.06 + d * 0.13, mouth: 1 + Math.sin(q * 26) * 0.07 + d * 0.08 }); };
  return r;
};

// ---------------------------------------------------------------- 5 · Plano final con el móvil
const ESQ = { o: [465.2, 224.6], u: [290, 16.8], v: [-36.4, 645.3] }; // esquina y lados de la pantalla en el dibujo
// Mientras siga en pantalla no se para: repite el ciclo de miradas, parpadeos y ladeos cada 15 s, con un saltito y una risa a la mitad
const CICLO = 15, DESDE = 12.25, vuelta = (t) => (t < DESDE + CICLO ? t : DESDE + ((t - DESDE) % CICLO));
export const final = (ctx, map, target, photo) => {
  const mini = (t) => { const k = Math.floor((t - T.SECOND - 7.05) / CICLO), m = T.SECOND + 7.5 + k * CICLO; return k >= 0 && m < ctx.out ? m : 1e6; };
  const S = T, inR = (t, a, b) => t > a && t < b, hop = (t, a, d = 0.42) => { const f = (t - a) / d; return f > 0 && f < 1 ? 4 * f * (1 - f) : 0; }, crouch = (t, a) => { const f = (t - a) / 0.16; return f > -1 && f < 0 ? Math.sin((f + 1) * Math.PI) : f > 2.6 && f < 4.4 ? Math.sin(((f - 2.6) / 1.8) * Math.PI) * 0.7 : 0; };
  const saltos = [[S.NAME, 26], [S.LEVEL, 40], [S.LEVEL + 0.47, 24]], brincos = (t, s2, m2, end) => [...saltos, [s2 + 1.25, 34], [s2 + 1.72, 20], [m2, 30], [m2 + 0.47, 18], [end, 26], [end + 0.47, 20]];
  const mira = [[S.HOME, 0, 0], [S.HOME + 0.6, 0, 0], [8.52, 0, 0], [8.62, 5.2, 1], [9.24, 5.2, 1.4], [9.33, 0, 0], [10.75, 0, 0], [10.85, -4.2, 0.5], [11.5, -4.2, 0.5], [11.6, 3.6, 3], [12.1, 3.6, 3], [12.2, 0, 0], [14.05, 0, 0], [14.15, 5, 1], [14.7, 5, 1], [14.8, 0, 0], [17.2, 0, 0], [17.3, -4, 0.6], [18, -4, 0.6], [18.1, 0, 0], [20.9, 0, 0], [21, 4.6, 1.2], [21.8, 4.6, 1.2], [21.9, 0, 0], [23.6, 0, 0], [23.7, -3.6, 2.6], [24.3, -3.6, 2.6], [24.4, 3.2, 2.4], [24.9, 3.2, 2.4], [25, 0, 0]], kx = mira.map(([t, x]) => [t, x]), ky = mira.map(([t, , y]) => [t, y]);
  const pu = { uFoto: { value: photo.texture }, uTime: { value: 0 }, uFl: { value: 0 }, uOn: { value: 0 }, uFoc: { value: 0 }, uSh: { value: -1 } };
  const pantalla = (u) => new THREE.ShaderMaterial({ uniforms: Object.assign(u, pu), transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D uFoto;uniform float uTime,uFl,uOn,uFoc,uSh;varying vec2 vP;const vec2 U=vec2(${ESQ.u.map((x) => x.toFixed(1))}),V=vec2(${ESQ.v.map((x) => x.toFixed(1))}),O=vec2(${ESQ.o.map((x) => x.toFixed(1))});
      vec3 srgb(vec3 c){return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308)));}float hrt(vec2 p){p.x=abs(p.x);p.y+=.55;if(p.y+p.x>1.)return length(p-vec2(.25,.75))-.35355;return sqrt(min(dot(p-vec2(0.,1.),p-vec2(0.,1.)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y);}
      vec3 foto(vec2 q){return texture2D(uFoto,clamp(q,.004,.996)).rgb;}float br(vec2 q,vec2 s){vec2 d=abs(q)-s;float o=step(max(d.x,d.y),0.)*step(-.013,max(d.x,d.y));return o*step(s.x-.08,abs(q.x))*step(s.y-.08,abs(q.y));}
      void main(){vec2 d=vP-O;float dt=U.x*V.y-U.y*V.x;vec2 s=vec2(d.x*V.y-d.y*V.x,U.x*d.y-U.y*d.x)/dt;if(s.x<-.03||s.x>1.03||s.y<-.03||s.y>1.03)discard;
      vec2 q=vec2(s.x-.5,(.335-s.y)*2.224);float z=1./(1.46+.05*uFoc);vec2 f=q*z+.5;vec3 c=foto(f);float bl=1.-uFoc,fuera=smoothstep(.47,.60,abs(q.y*z));bl=max(bl,fuera*1.6);if(bl>.01){vec3 a=vec3(0.);for(int i=0;i<12;i++){float g=float(i)*2.399,r=sqrt(float(i)+.5)*.29;a+=foto(f+vec2(cos(g),sin(g))*r*.034*bl);}c=mix(c,a/12.,min(1.,bl*2.));}c=mix(c,c*vec3(.75,.42,.62),fuera*.55);c=srgb(c);
      float cam=1.-max(uSh,0.);if(cam>0.){float b=br(q,vec2(.30,.33)*(1.+.28*(1.-uFoc)));c=mix(c,mix(vec3(1.),vec3(1.,.42,.72),uFoc),b);c=mix(c,vec3(1.,.25,.5),smoothstep(.0,-.05,hrt((q-vec2(-.39,.62))/.055))*step(.5,fract(uTime*1.6)));}
      else{for(int i=0;i<5;i++){float n=float(i),h=fract(uTime*(.16+.03*n)+n*.37);vec2 e=q-vec2(.36-.05*n*.6+.05*sin(uTime*2.+n*2.),-.55+h*1.25);float k=smoothstep(.02,-.06,hrt(e/(.035+.012*mod(n,3.))))*smoothstep(0.,.12,h)*smoothstep(1.,.65,h);c=mix(c,mix(vec3(1.,.36,.66),vec3(1.,.86,.94),mod(n,2.)),k*.92);}}
      float sw=s.x+s.y*-.4,st=fract(uTime*.2)*3.4-1.1;c+=(.10+.24*max(uSh,0.))*(smoothstep(.10,.095,abs(sw-st))+smoothstep(.02,.015,abs(sw-st-.17)));c=mix(c,vec3(1.),.05*smoothstep(.5,.0,s.x+s.y));
      c=mix(vec3(.13,.04,.17),c,uOn);c=mix(c,vec3(1.,.96,.98),clamp(uFl,0.,1.));gl_FragColor=vec4(c,1.);}` });
  const r = acetato(ctx, {
    map, target, atlas: { ...AT3, p: { ...AT3.p, screen: [0, 0, 1, 1, 423, 216, 340, 676] } }, size: [TX, TY], area: [-70, 6, 930, 1110], order: 12, span: [S.HOME - 0.05, 17.4], sinFin: true, neck: [362, 414], hip: [330, 1060], chest: [365, 540], face: { c: [365, 318], r: [96, 88] },
    pose: (t) => {
      const q = t - S.HOME, u = vuelta(t), s2 = ctx.vez(t).at, m2 = mini(t), end = ctx.out + 0.2, br = brincos(t, s2, m2, end), idle = clamp01((q - 0.7) / 0.8), j = br.reduce((s, [a, h]) => s + hop(t, a) * h, 0), c = br.reduce((s, [a, h]) => s + crouch(t, a) * h * 0.28, 0), risa = clamp01(hit(t, S.LEVEL, 1.6) * (t > S.LEVEL) + hit(t, s2, 1.4) + hit(t, m2, 1.8) + (t > end ? 0.8 : 0));
      const ladea = keys(u, [[S.HOME, -0.17], [S.HOME + 0.42, 0.085, E.out3], [S.HOME + 0.72, -0.015], [S.SHOT - 0.05, 0], [S.SHOT + 0.1, -0.035, E.out3], [S.NAME - 0.05, 0], [S.NAME + 0.22, 0.06, E.out3], [8.45, 0.01], [8.75, 0.055], [9.3, 0.05], [9.52, -0.02], [9.8, -0.055, E.out3], [10.4, -0.03], [10.8, 0.0], [11.05, -0.045], [11.6, -0.04], [11.95, 0.04], [12.3, 0.02], [12.46, 0.05], [12.72, -0.075, E.out3], [13.5, -0.06], [14.0, 0.0], [14.3, 0.05], [14.9, 0.03], [15.6, -0.035], [17, -0.02], [17.3, -0.045], [18, -0.03], [18.6, 0.03], [19.6, 0.01], [19.96, 0.05], [20.2, -0.06, E.out3], [20.9, -0.03], [21.5, 0.05], [22.6, 0.03], [23.5, -0.02], [24.2, -0.05], [24.9, 0.045], [26, 0.03], [27.25, 0.023]]);
      return pose({ gx: keys(q, [[0, -300], [0.5, 14, E.out3], [0.85, 0]]) + Math.sin(t * 1.12) * 3.2 * idle, gy: keys(q, [[0, 1080], [0.46, -34, E.out3], [0.78, 6], [1.0, 0]]) - j + c, ga: keys(q, [[0, -0.2], [0.46, 0.03, E.out3], [0.9, 0]]) + Math.sin(t * 1.12 - 0.35) * 0.0075 * idle, lean: Math.sin(t * 1.12 - 0.2) * 0.011 * idle - j * 0.0004, ha: ladea + Math.sin(t * 1.47 + 0.6) * 0.011 * idle + Math.sin(t * 13.4) * 0.018 * risa, hy: c * 0.35 - j * 0.10, yaw: keys(u, kx) * 1.15 + Math.sin(t * 0.83) * 0.8 * idle, pitch: keys(u, ky) * 0.9 - risa * 1.6 + c * 0.12, breath: breathe(t, 2.9) * 1.15 + risa * (0.5 + 0.5 * Math.sin(t * 13.4)) * 0.6, wind: 1 + hit(t, S.SHOT, 2) * 1.2 + hit(t, s2, 1.4) * 0.8, blow: hit(t, S.SHOT, 3.2) * 0.07 * (t > S.SHOT) });
    },
    chains: { tailL: { pts: [[192, 208], [160, 300], [166, 400], [130, 500], [92, 600], [86, 700], [112, 805]], L: 270, f: [1.55, 0.82], wind: 0.052, z: 0.22, lim: 0.6 }, tailR: { pts: [[428, 146], [470, 152], [500, 208], [512, 300]], L: 320, f: [1.7, 1.2], wind: 0.03, lim: 0.24 }, lockL: { pts: [[284, 352], [302, 440], [338, 500], [350, 560]], L: 250, f: [2.0, 1.25], wind: 0.048, z: 0.24, lim: 0.3 }, lockR: { pts: [[438, 360], [428, 430], [424, 500]], L: 260, f: [2.1, 1.4], wind: 0.04, lim: 0.2 } },
    layers: [{ id: 'tailR', chain: 'tailR', step: 18 }, { id: 'body' }, { id: 'tailL', chain: 'tailL', step: 20 }, { id: 'head', to: 'head', face: true, step: 18 }, { id: 'f4', to: 'head', half: [360, 338, -0.23], step: 14 }, { id: 'f5', to: 'head', half: [360, 338, -0.23], step: 14 }, { id: 'lockL', chain: 'lockL', step: 13 }, { id: 'lockR', chain: 'lockR', step: 13 }, { id: 'screen', material: pantalla, step: 60 }, { id: 'front' }],
    eyes: { c: [[304, 315], [411, 286]], r: [32, 23], a: -0.225, i: [[309, 316], [403, 291]], ir: 16.5, lash: [5, 3.5, 6] }, mouth: { c: [383, 363], r: [30, 12] }
  });
  const PARP = [S.HOME + 0.62, S.SHOT + 0.06, 8.56, 9.28, 10.8, 11.55, 12.16, 14.1, 14.76, 15.5, 17.24, 18.04, 19.3, 20.94, 21.86, 22.8, 23.66, 24.36, 24.96, 26.3];
  /** Cada gesto cambia de dibujo a 24 por segundo, como los acetatos: medio párpado, risa, guiño con colmillo */
  r.act = (t) => {
    const f = Math.floor(t * 24) / 24, fu = Math.floor(vuelta(t) * 24) / 24, u = vuelta(t), s2 = ctx.vez(t).at, m2 = mini(t), end = ctx.out + 0.2, risa = inR(f, m2, m2 + 0.95) || inR(f, S.NAME, S.NAME + 0.55) || inR(f, S.LEVEL, S.LEVEL + 1.05) || inR(f, s2 + 2.3, s2 + 2.45) || (f > end && f < end + 3), guino = inR(f, s2 + 0.9, s2 + 2.3), pre = (a) => (f >= a - 0.09 && f < a ? 0.6 : 0), sale = (a) => (f >= a && f < a + 0.09 ? 0.45 : 0), lid = Math.max(...PARP.map((a) => parpadeo(fu, a)), pre(S.NAME), pre(m2), sale(m2 + 0.95), pre(S.LEVEL), sale(S.NAME + 0.55), sale(S.LEVEL + 1.05), sale(s2 + 2.45));
    const boca4 = risa || inR(f, s2 + 2.3, s2 + 2.6), L = r.layers; L.f4.u.uUp.value = risa ? 1 : 0; L.f4.u.uLow.value = boca4 ? 1 : 0; L.f5.u.uUp.value = L.f5.u.uLow.value = guino ? 1 : 0; L.f4.mesh.visible = risa || boca4; L.f5.mesh.visible = guino; pu.uTime.value = t;
    return r.draw(t, { lids: [lid, lid], gaze: [keys(u, kx) + Math.sin(t * 37) * 0.12, keys(u, ky) + Math.sin(t * 29) * 0.1], pupil: hit(t, S.SHOT, 3) * (t > S.SHOT ? -0.12 : 0) + (inR(t, 8.6, 9.3) ? 0.1 : 0.03) });
  };
  r.pu = pu; r.ESQ = ESQ; return r;
};

// ---------------------------------------------------------------- 6 · Aparición con ✌ y guiño
export const bis = (ctx, map, target) => {
  const A = T.SECOND;
  const r = acetato(ctx, {
    map, target, atlas: AT1, size: [TX, TY], area: [-30, 20, 894, 980], order: 50, span: [A - 0.5, A + 1.6], neck: [463, 402], hip: [440, 860], chest: [440, 580], face: { c: [428, 320], r: [100, 90] },
    pose: (t) => { const q = t - A; return pose({ gy: keys(q, [[-0.4, 900], [-0.08, -26, E.out3], [0.14, 0], [0.9, -4], [1.02, -34], [1.3, 1000, (x) => x * x]]), ga: keys(q, [[-0.4, 0.22], [-0.06, -0.05, E.out3], [0.2, 0], [1.0, 0.02], [1.3, -0.12]]), ha: keys(q, [[-0.4, 0.18], [-0.02, -0.10, E.out3], [0.2, 0.045], [0.42, -0.02], [0.9, 0.03]]) + Math.sin(q * 6.7) * 0.02, lean: keys(q, [[-0.4, 0.06], [0, -0.02, E.out3], [0.3, 0.01]]), yaw: keys(q, [[-0.2, -4], [0.1, 3], [0.8, 0]]), breath: 0.6 + 0.4 * Math.sin(q * 6), wind: 1.3, bones: { hand: keys(q, [[-0.4, -0.5], [-0.02, 0.12, E.out3], [0.16, -0.04], [0.3, 0]]) + Math.sin(q * 13.4) * 0.05 * clamp01(q * 4 - 0.6) } }); },
    bones: { hand: { p: [286, 520], on: ['hand'], w: () => 1 } },
    chains: { tailL: { pts: [[305, 165], [262, 240], [235, 330], [185, 420], [110, 490], [94, 580], [130, 660], [115, 715]], L: 270, f: [1.7, 0.95], wind: 0.05, lim: 0.55 }, tailR: { pts: [[560, 165], [610, 240], [642, 340], [700, 440], [765, 520], [778, 600], [745, 680], [772, 725]], L: 270, f: [1.65, 0.95], wind: 0.05, lim: 0.55 }, lockL: { pts: [[352, 350], [350, 430], [340, 530]], L: 240, f: [2.1, 1.4], wind: 0.045, lim: 0.26 }, lockR: { pts: [[520, 340], [500, 430], [490, 530]], L: 240, f: [2.1, 1.4], wind: 0.045, lim: 0.26 } },
    layers: [{ id: 'tailL', chain: 'tailL' }, { id: 'tailR', chain: 'tailR' }, { id: 'body' }, { id: 'head', to: 'head', face: true, step: 20 }, { id: 'lockL', chain: 'lockL', step: 14 }, { id: 'lockR', chain: 'lockR', step: 14 }, { id: 'hand', step: 18 }],
    eyes: { c: [[369, 304], [475, 283]], r: [32, 22], a: -0.17, i: [[378, 305], [471, 285]], ir: 15.5, lash: [5, 3.5, 6] }, mouth: { c: [433, 359], r: [29, 17] }
  });
  r.act = (t) => { const q = t - A, w = keys(Math.floor(q * 24) / 24, [[0.02, 0], [0.10, 1], [0.78, 1], [0.94, 0]]); return r.draw(t, { lids: [w, w * 0.12], gaze: [0, 0], mouth: 1 + 0.12 * w + Math.sin(q * 13) * 0.04 }); };
  return r;
};
