// =========================================================================
// PIN DEL STUDIO
// Protege todo lo que CAMBIA algo (MVPs, configuración, alertas en pantalla, respaldo, cuenta de Google).
// La pantalla del LIVE (MVPs, fotos, animaciones) sigue funcionando sin PIN.
// Cada dispositivo pone el PIN una vez y queda recordado (cookie firmada por 1 año); si se cambia o se quita
// el PIN, todos los dispositivos tienen que volver a ponerlo.
// Si se olvida: en Render › Environment se puede poner STUDIO_PIN=<nuevo PIN> y ese manda sobre el guardado.
// =========================================================================
import crypto from 'crypto';

export const PIN_RE = /^\d{6,8}$/;
export const PIN_COOKIE = 'studio_pin';
const COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

function scryptHex(pin, salt) {
  return crypto.scryptSync(String(pin), String(salt), 32).toString('hex');
}

/** Registro guardado: { salt, hash, setAt } (PIN activo) o { disabled: true, setAt } (PIN quitado). */
export function sanitizePinRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const setAt = Number(raw.setAt) || 0;
  if (!setAt) return null;
  if (raw.disabled === true) return { disabled: true, setAt };
  const salt = String(raw.salt || '');
  const hash = String(raw.hash || '');
  if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(hash)) return null;
  return { salt, hash, setAt };
}

export function createPinRecord(pin, now = Date.now()) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: scryptHex(pin, salt), setAt: now };
}

export function disabledPinRecord(now = Date.now()) {
  return { disabled: true, setAt: now };
}

/** De dos registros, el más nuevo (así un respaldo viejo no revive un PIN cambiado o quitado). */
export function newerPinRecord(current, incoming) {
  const a = sanitizePinRecord(current);
  const b = sanitizePinRecord(incoming);
  if (!a) return b;
  if (!b) return a;
  return b.setAt > a.setAt ? b : a;
}

/** PIN fijado en el servidor (variable STUDIO_PIN de Render): manda sobre el guardado y no se cambia desde la web. */
export function envPinRecord(envValue) {
  const pin = String(envValue || '').trim();
  if (!PIN_RE.test(pin)) return null;
  const salt = crypto.createHash('sha256').update('studio-env-pin-v1').digest('hex').slice(0, 32);
  return { salt, hash: scryptHex(pin, salt), setAt: 1, env: true };
}

export function isPinActive(rec) {
  return Boolean(rec && rec.hash && rec.salt);
}

export function verifyPin(pin, rec) {
  if (!isPinActive(rec) || !PIN_RE.test(String(pin || ''))) return false;
  const a = Buffer.from(scryptHex(pin, rec.salt), 'hex');
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sessionToken(rec) {
  return crypto.createHmac('sha256', Buffer.from(rec.hash, 'hex')).update(`studio-session:${rec.setAt}`).digest('base64url');
}

export function tokenMatches(token, rec) {
  if (!isPinActive(rec) || !token) return false;
  const a = Buffer.from(String(token));
  const b = Buffer.from(sessionToken(rec));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function readPinCookie(cookieHeader = '') {
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === PIN_COOKIE) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function pinCookieHeader(rec, secure) {
  return `${PIN_COOKIE}=${sessionToken(rec)}; Path=/; Max-Age=${COOKIE_MAX_AGE_S}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

export function clearPinCookieHeader(secure) {
  return `${PIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/**
 * Límite de intentos fallidos: 5 por dispositivo/IP cada 10 minutos y 20 en total por hora.
 * Con un PIN de 6 números, adivinarlo probando llevaría años. Los dispositivos que ya tienen el PIN siguen funcionando.
 */
export class PinAttemptLimiter {
  constructor({ perIp = 5, ipWindowMs = 10 * 60 * 1000, total = 20, totalWindowMs = 60 * 60 * 1000, now = () => Date.now() } = {}) {
    Object.assign(this, { perIp, ipWindowMs, total, totalWindowMs, now });
    this.byIp = new Map(); // ip -> [ms de cada fallo]
    this.all = []; // ms de cada fallo (todas las IP)
  }

  prune(list, windowMs) {
    const cutoff = this.now() - windowMs;
    while (list.length && list[0] <= cutoff) list.shift();
    return list;
  }

  /** { ok: true } o { ok: false, retryAfterS } */
  check(ip) {
    const all = this.prune(this.all, this.totalWindowMs);
    if (all.length >= this.total) return { ok: false, retryAfterS: Math.ceil((all[0] + this.totalWindowMs - this.now()) / 1000) };
    const mine = this.prune(this.byIp.get(ip) || [], this.ipWindowMs);
    if (mine.length >= this.perIp) return { ok: false, retryAfterS: Math.ceil((mine[0] + this.ipWindowMs - this.now()) / 1000) };
    return { ok: true };
  }

  fail(ip) {
    const t = this.now();
    this.all.push(t);
    const mine = this.byIp.get(ip) || [];
    mine.push(t);
    this.byIp.set(ip, mine);
    if (this.byIp.size > 1000) this.byIp.delete(this.byIp.keys().next().value);
  }

  success(ip) {
    this.byIp.delete(ip);
  }
}
