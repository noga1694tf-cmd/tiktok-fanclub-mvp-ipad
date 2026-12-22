// Actuación de personajes 3D. En vez de mover todo el cuerpo con una curva, cada articulación es un resorte con masa que persigue
// su pose: el movimiento nace en la cadera y llega con retraso a pecho, hombro, codo, muñeca y dedos, se pasa un poco y se asienta.
// Se calcula una sola vez por tramos de 1/120 s y se guarda, así cualquier segundo se puede volver a dibujar igual.
import { THREE, clamp01 } from './kit2d.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), HZ = 120, DT = 1 / HZ, START = -0.6;
const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// Vaivén que no se repite: tres ondas que nunca coinciden
export const wob = (t, s) => Math.sin(t * 1.13 + s * 5.1) * 0.5 + Math.sin(t * 0.71 + s * 2.3) * 0.35 + Math.sin(t * 1.97 + s * 9.7) * 0.15;
// Respiración: entra más rápido de lo que sale
export const breath = (t) => { const p = (((t / 3.3) % 1) + 1) % 1; return p < 0.4 ? smooth(p / 0.4) : 1 - smooth((p - 0.4) / 0.6); };

// Cuerpo: [frecuencia Hz, amortiguación, adelanto s]. Cuanto más pesado, más lento; la cabeza se adelanta porque primero se mira.
const BODY = { sway: [1.3, 0.8, 0.06], sq: [2.6, 0.55, 0.04], hipTwist: [1.8, 0.7, 0.04], lean: [2.1, 0.62, 0.02], twist: [2.0, 0.66, 0.02], side: [1.8, 0.66, 0], nod: [2.7, 0.62, 0.05], look: [2.9, 0.68, 0.07], tilt: [1.9, 0.6, -0.04] };
const LIMB = { up: [2.5, 0.72, 0], fo: [2.7, 0.6, -0.05], ha: [3.0, 0.48, -0.1] }, NAMES = Object.keys(BODY), PARTS = ['up', 'fo', 'ha'];
const ROW = 1 + NAMES.length + 2 * 11 + 3 + 3 + 6 + 1; // giro, cuerpo, brazos, cabello, torsiones, mangas, velocidad de giro

export function createActing({ J, rest, keys, yaw, spot = () => 0, cuts = [] }) {
  const eu = new THREE.Euler(), feet = V(0, -0.4328, 0);
  const turn = (a, b, q = Q()) => q.setFromUnitVectors(a, b);
  const len = {}, dir0 = {};
  for (const s of ['R', 'L']) { len[s] = {}; dir0[s] = {}; for (const p of PARTS) { len[s][p] = rest[s][p].length(); dir0[s][p] = rest[s][p].clone().normalize(); } }

  // Una pose se escribe con el sitio de las muñecas; aquí se pasa a direcciones de cada hueso (el codo sale solo)
  function limb(s, a) {
    const sh = J['sh' + s], l1 = len[s].up, l2 = len[s].fo, to = a.at.clone().sub(sh), D = Math.min(to.length(), (l1 + l2) * 0.995), dir = to.normalize();
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), pole = a.pole.clone().addScaledVector(dir, -a.pole.dot(dir)).normalize();
    const el = dir.clone().multiplyScalar(x).addScaledVector(pole, y);
    return { up: el.clone().normalize(), fo: dir.clone().multiplyScalar(D).sub(el).normalize(), ha: a.hand.clone().normalize(), roll: a.roll || 0, curl: a.curl || 0 };
  }
  const K = keys.map((k) => ({ t: k.t, d: k.d || 0.2, k: k.k || 1, l: k.l ?? 0.045, calm: k.calm ?? 1, body: k.pose, R: limb('R', k.pose.R), L: limb('L', k.pose.L) }));
  // Índice de la pose que manda en t y cuánto ha entrado
  const at = (t) => { let i = 0; while (i + 1 < K.length && K[i + 1].t <= t) i++; return i; };
  const mixDir = (s, p, t, out) => { const d = s === 'L'; let i = 0; while (i + 1 < K.length && K[i + 1].t + (d ? K[i + 1].l : 0) <= t) i++; const b = K[i], a = K[Math.max(0, i - 1)], k = smooth((t - b.t - (d ? b.l : 0)) / b.d); return typeof b[s][p] === 'number' ? a[s][p] + (b[s][p] - a[s][p]) * k : out.copy(a[s][p]).lerp(b[s][p], k).normalize(); };
  const mixBody = (n, t) => { const i = at(t), b = K[i], a = K[Math.max(0, i - 1)]; return (a.body[n] || 0) + ((b.body[n] || 0) - (a.body[n] || 0)) * smooth((t - b.t) / b.d); };

  // ---- esqueleto a partir del estado
  const hipQ = Q(), chestQ = Q(), headQ = Q(), tmpQ = Q(), one = V(1, 1, 1), scl = V(1, 1, 1);
  const bone = (pos, q, from, s = one) => new THREE.Matrix4().compose(pos, q, s).multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
  function frameOf(b, br) {
    hipQ.setFromEuler(eu.set(0, b.hipTwist, b.sway));
    chestQ.copy(hipQ).multiply(tmpQ.setFromEuler(eu.set(b.lean - 0.018 * br, b.twist, b.side - b.sway * 0.8)));
    headQ.copy(chestQ).multiply(tmpQ.setFromEuler(eu.set(b.nod - b.lean * 0.5 + 0.01 * br, b.look, b.tilt)));
    const hip = bone(feet, hipQ, feet, scl.set(1 - b.sq * 0.35, 1 + b.sq, 1 - b.sq * 0.35));
    const chest = bone(J.waist.clone().applyMatrix4(hip), chestQ, J.waist, scl.set(1 + 0.01 * br, 1 + 0.012 * br, 1 + 0.022 * br));
    return { hip, chest, head: bone(J.neck.clone().applyMatrix4(chest), headQ, J.neck) };
  }
  function armOf(s, F, up, fo, ha, roll, br) {
    // El hombro también trabaja: sube cuando el brazo se levanta y va hacia delante cuando alcanza algo
    const lift = clamp01(up.y + 0.25), sh = J['sh' + s].clone(); sh.y += 0.014 * lift + 0.002 * br; sh.x *= 1 - 0.1 * lift; sh.z += 0.007 * up.z; sh.applyMatrix4(F.chest);
    const el = sh.clone().addScaledVector(up, len[s].up), wr = el.clone().addScaledVector(fo, len[s].fo);
    const qu = turn(dir0[s].up, up), qf = turn(dir0[s].fo, fo), qh = Q().setFromAxisAngle(ha, roll).multiply(turn(dir0[s].ha.clone().applyQuaternion(qf).normalize(), ha)).multiply(qf);
    return { sh, el, wr, qu, qf, qh };
  }

  // ---- simulación
  const S = { yaw: 0, yv: 0, b: {}, bv: {}, R: null, L: null, hair: V(0, 0, 0), hv: V(0, 0, 0), tw: [0, 0, 0], tv: [0, 0, 0] }, tip = V(0, -0.02, -0.12), tmp = V(0, 0, 0), ax = V(0, 0, 0), wr = V(0, 0, 0), qy = Q(), goal = V(0, 0, 0);
  let data = new Float32Array(ROW * HZ * 11), rows = 0, first = true;
  const spring = (x, v, to, f, z, vref = 0) => { const w = Math.PI * 2 * f; v += ((to - x) * w * w - (v - vref) * 2 * z * w) * DT; return [x + v * DT, v]; };

  function bodyGoal(n, t) {
    let g = mixBody(n, t);
    if (n === 'look') { const w = spot(t); if (w) g += w * Math.max(-0.95, Math.min(0.95, wrap(-S.yaw - S.b.twist - S.b.hipTwist))); }
    const alive = clamp01(t + 0.4);
    return g + alive * ({ sway: 0.011 * wob(t * 0.8, 1), side: 0.012 * wob(t * 0.9, 2), twist: 0.022 * wob(t * 0.8, 3), hipTwist: 0.016 * wob(t * 0.7, 4), nod: 0.022 * wob(t, 5), look: 0.045 * wob(t * 0.85, 6), tilt: 0.026 * wob(t * 0.75, 7) }[n] || 0);
  }
  function step(i) {
    const t = START + i * DT, y = yaw(t);
    if (first) {
      S.yaw = y.to; for (const n of NAMES) { S.b[n] = 0; S.bv[n] = 0; } for (const n of NAMES) S.b[n] = bodyGoal(n, t);
      S.tw = [S.yaw, S.yaw, S.yaw];
    } else if (cuts.some((c) => t >= c && t - DT < c)) {
      // Cambio de plano: el cuerpo aparece ya en su nuevo ángulo, sin latigazo
      const d = y.to - S.yaw; S.yaw = y.to; S.yv = 0; S.tw = S.tw.map((a) => a + d);
      for (const s of ['R', 'L']) for (const p of PARTS) { S[s][p].applyAxisAngle(UP, d); S[s][p + 'w'].applyAxisAngle(UP, d); }
    } else [S.yaw, S.yv] = spring(S.yaw, S.yv, y.to, y.f, y.z);
    const fast = K[at(t)].k, br = breath(t);
    if (!first) for (const n of NAMES) { const [f, z, lead] = BODY[n]; [S.b[n], S.bv[n]] = spring(S.b[n], S.bv[n], bodyGoal(n, t + lead), f * (n === 'look' && spot(t) ? 1.7 : 0.5 + 0.5 * fast), z); }
    const F = frameOf(S.b, br); qy.setFromAxisAngle(UP, S.yaw);
    const body = chestQ.clone().premultiply(qy);
    const row = i * ROW; let o = row; data[o++] = S.yaw; for (const n of NAMES) data[o++] = S.b[n];
    const sleeves = [];
    for (const s of ['R', 'L']) {
      const side = s === 'R' ? 11 : 23;
      if (first) S[s] = { roll: 0, rv: 0, curl: 0, cv: 0, sl: null, sv: V(0, 0, 0) };
      const A = S[s];
      PARTS.forEach((p, j) => {
        const [f0, z, lead] = LIMB[p]; mixDir(s, p, t + lead, goal);
        const amp = [0.045, 0.06, 0.1][j] * K[at(t)].calm; goal.x += amp * wob(t * 0.9, side + j * 3); goal.y += amp * (wob(t * 0.8, side + j * 3 + 1) + (j ? 0 : 0.5 * (br - 0.5))); goal.z += amp * wob(t * 0.7, side + j * 3 + 2);
        goal.normalize().applyQuaternion(body);
        if (first) { A[p] = goal.clone(); A[p + 'w'] = V(0, 0, 0); return; }
        // Resorte giratorio: el hueso acelera hacia su pose, con inercia respecto al giro del cuerpo
        const d = A[p], w = A[p + 'w'], W = Math.PI * 2 * f0 * fast; ax.crossVectors(d, goal); const sn = ax.length(), an = Math.atan2(sn, d.dot(goal)); if (sn > 1e-5) ax.multiplyScalar(1 / sn); else ax.set(0, 0, 0);
        wr.set(0, S.yv * (0.75 - j * 0.12), 0); w.addScaledVector(ax, an * W * W * DT); tmp.copy(w).sub(wr); w.addScaledVector(tmp, -Math.min(0.9, 2 * z * W * DT));
        tmp.crossVectors(w, d); d.addScaledVector(tmp, DT).normalize();
      });
      const rg = mixDir(s, 'roll', t - 0.07), cg0 = mixDir(s, 'curl', t - 0.13);
      if (first) { A.roll = rg; A.curl = cg0; }
      qy.setFromAxisAngle(UP, -S.yaw); const lu = A.up.clone().applyQuaternion(qy), lf = A.fo.clone().applyQuaternion(qy), lh = A.ha.clone().applyQuaternion(qy);
      const X = armOf(s, F, lu, lf, lh, A.roll, br);
      // Los dedos se quedan atrás cuando la mano se mueve
      tmp.crossVectors(A.haw, A.ha).applyQuaternion(qy); const palm = rest[s].palm.clone().applyQuaternion(X.qh), cg = cg0 + 0.07 * wob(t * 1.2, side + 9) - Math.max(-0.55, Math.min(0.55, 0.055 * tmp.dot(palm)));
      if (!first) { [A.roll, A.rv] = spring(A.roll, A.rv, rg, 2.8 * fast, 0.6); [A.curl, A.cv] = spring(A.curl, A.cv, cg, 3.4 * fast, 0.5); }
      for (const v of [lu, lf, lh]) { data[o++] = v.x; data[o++] = v.y; data[o++] = v.z; } data[o++] = A.roll; data[o++] = A.curl;
      // Manga: una tela que persigue a la muñeca
      const wp = X.wr.clone().applyAxisAngle(UP, S.yaw); if (!A.sl) A.sl = wp.clone();
      const w2 = Math.PI * 2 * 1.9; A.sv.addScaledVector(tmp.copy(wp).sub(A.sl), w2 * w2 * DT); A.sv.multiplyScalar(1 - 2 * 0.36 * w2 * DT); A.sl.addScaledVector(A.sv, DT);
      sleeves.push(A.sl.clone().sub(wp).applyAxisAngle(UP, -S.yaw).clampLength(0, 0.085));
    }
    // Cabello: la punta cuelga de la cabeza y llega tarde
    const h = tip.clone().applyMatrix4(F.head); if (first) S.hair.copy(h);
    { const w = Math.PI * 2 * 1.5; S.hv.addScaledVector(tmp.copy(h).sub(S.hair), w * w * DT); S.hv.multiplyScalar(1 - 2 * 0.32 * w * DT); S.hair.addScaledVector(S.hv, DT); }
    tmp.copy(S.hair).sub(h).multiplyScalar(1.5).clampLength(0, 0.11); data[o++] = tmp.x; data[o++] = tmp.y; data[o++] = tmp.z;
    // Torsión de cabello, falda y mangas cuando gira: siguen de largo y vuelven
    [[1.15, 0.3], [1.35, 0.34], [1.8, 0.4]].forEach(([f, z], j) => { if (!first) [S.tw[j], S.tv[j]] = spring(S.tw[j], S.tv[j], S.yaw, f, z); data[o++] = 1.15 * Math.tanh((S.yaw - S.tw[j]) / 1.15); });
    for (const v of sleeves) { data[o++] = v.x; data[o++] = v.y; data[o++] = v.z; }
    data[o++] = S.yv; first = false;
  }
  function need(i) { if ((i + 1) * ROW > data.length) { const d = new Float32Array(Math.max(data.length * 1.5, (i + 1) * ROW)); d.set(data); data = d; } while (rows <= i) step(rows++); }

  const buf = new Float32Array(ROW), dv = (o) => V(buf[o], buf[o + 1], buf[o + 2]);
  return {
    need: (t) => need(Math.ceil((t - START) * HZ) + 1),
    /** Estado del cuerpo en el segundo t */
    sample(t, extra = {}) {
      const x = Math.max(0, (t - START) * HZ), i = Math.floor(x), k = x - i; need(i + 1);
      for (let j = 0; j < ROW; j++) buf[j] = data[i * ROW + j] + (data[(i + 1) * ROW + j] - data[i * ROW + j]) * k;
      if (Math.abs(data[(i + 1) * ROW] - data[i * ROW]) > 0.5) for (let j = 0; j < ROW; j++) buf[j] = data[i * ROW + j]; // justo en un corte
      let o = 0; const out = { yaw: buf[o++] }, b = {}, br = breath(t); for (const n of NAMES) b[n] = buf[o++] + (extra[n] || 0);
      const F = frameOf(b, br); Object.assign(out, { hip: F.hip, chest: F.chest, head: F.head, body: b, breath: br });
      for (const s of ['R', 'L']) {
        const up = dv(o), fo = dv(o + 3), ha = dv(o + 6), roll = buf[o + 9]; out['curl' + s] = buf[o + 10]; o += 11;
        const sh = extra.shake || 0; if (sh) { const q = s === 'R' ? 0 : 2.1; up.x += sh * Math.sin(t * 67 + q); up.z += sh * Math.cos(t * 59 + q); fo.x += sh * 1.4 * Math.sin(t * 73 + q * 2); fo.z += sh * Math.sin(t * 81 + q); ha.x += sh * 1.6 * Math.cos(t * 71 + q); }
        up.normalize(); fo.normalize(); ha.normalize();
        const X = armOf(s, F, up, fo, ha, roll, br);
        out['up' + s] = bone(X.sh, X.qu, J['sh' + s]); out['fo' + s] = bone(X.el, X.qf, J['el' + s]); out['ha' + s] = bone(X.wr, X.qh, J['wr' + s]); out['wrist' + s] = X.wr; out['fore' + s] = fo; out['qf' + s] = X.qf;
      }
      out.hair = dv(o); o += 3; out.twist = dv(o); o += 3; out.sleeveR = dv(o); o += 3; out.sleeveL = dv(o); o += 3; out.spin = buf[o];
      return out;
    }
  };
}
