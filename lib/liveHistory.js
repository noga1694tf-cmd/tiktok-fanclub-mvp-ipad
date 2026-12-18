// HISTORIAL DE CADA LIVE (por cuenta de TikTok)
// Guarda los tops COMPLETOS del LIVE (Tap Tap, donadores, chat) y lo que pasó (batallas, subidas de nivel,
// suscriptores, MVP nuevos, tops mostrados). Vive dentro del estado de la app, así que viaja en el respaldo
// de la cuenta conectada (Supabase) y sobrevive a los reinicios de Render.

export const SESSION_GAP_MS = 3 * 60 * 60 * 1000; // 3 h sin actividad: el siguiente LIVE se guarda aparte
export const DEFAULT_TIME_ZONE = 'America/Bogota';
const MAX_SESSIONS = 60;
const TOP_KEEP_OPEN = 100; // LIVE en curso: se guarda más para no perder a nadie si Render reinicia
const TOP_KEEP_CLOSED = 30;
const MAX_EVENTS = 400;
const EVENT_TYPES = new Set(['battle', 'levelup', 'sub', 'mvp', 'show']);
const TOTAL_FOR_EVENT = { battle: 'battles', levelup: 'levelUps', sub: 'subs', mvp: 'mvps', show: 'shows' };

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Fecha (AAAA-MM-DD) en la zona horaria de la streamer. */
export function dayKey(ms, timeZone) {
  const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(ms)
  );
}

const num = (v) => Math.max(0, Math.round(Number(v) || 0));
const text = (v, max = 40) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').slice(0, max);

function slimUser(u) {
  return {
    userId: text(u?.userId, 40),
    username: text(u?.username, 40),
    nickname: text(u?.nickname || u?.username || 'Fan', 40),
    score: num(u?.score)
  };
}

function emptyTotals() {
  return { coins: 0, likes: 0, messages: 0, battles: 0, levelUps: 0, subs: 0, mvps: 0, shows: 0 };
}

function sanitizeEvent(e) {
  if (!e || typeof e !== 'object' || !EVENT_TYPES.has(e.type)) return null;
  const out = { t: num(e.t), type: e.type };
  if (e.nickname !== undefined) out.nickname = text(e.nickname);
  if (e.username !== undefined) out.username = text(e.username);
  if (e.level !== undefined) out.level = num(e.level);
  if (e.kind !== undefined) out.kind = text(e.kind, 20);
  if (e.category !== undefined) out.category = text(e.category, 20);
  if (e.source !== undefined) out.source = text(e.source, 20);
  if (e.hostScore !== undefined) out.hostScore = num(e.hostScore);
  if (e.rivalScore !== undefined) out.rivalScore = num(e.rivalScore);
  if (Array.isArray(e.top3)) out.top3 = e.top3.slice(0, 3).map(slimUser);
  if (Array.isArray(e.names)) out.names = e.names.slice(0, 3).map((n) => text(n));
  return out;
}

/** Limpia lo que llega de un respaldo (Supabase / archivo) antes de usarlo. */
export function sanitizeHistory(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r === 'object' && r.id && r.account && r.date)
    .slice(0, MAX_SESSIONS)
    .map((r) => {
      const totals = { ...emptyTotals() };
      for (const k of Object.keys(totals)) totals[k] = num(r.totals?.[k]);
      const users = (arr) => (Array.isArray(arr) ? arr.slice(0, TOP_KEEP_OPEN).map(slimUser) : []);
      const out = {
        id: text(r.id, 80),
        account: text(r.account).toLowerCase(),
        date: text(r.date, 10),
        startedAt: num(r.startedAt),
        lastActivityAt: num(r.lastActivityAt),
        totals,
        donors: users(r.donors),
        tappers: users(r.tappers),
        chatters: users(r.chatters),
        events: Array.isArray(r.events) ? r.events.slice(-MAX_EVENTS).map(sanitizeEvent).filter(Boolean) : []
      };
      if (r.closed === true) out.closed = true;
      return out;
    });
}

/**
 * Junta el historial que ya hay con el de un respaldo (por id; gana la versión con actividad más reciente).
 * Así restaurar un respaldo viejo a mitad de un LIVE no borra el LIVE en curso.
 */
export function mergeHistory(current, incoming) {
  const byId = new Map();
  for (const r of [...(Array.isArray(current) ? current : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!r?.id) continue;
    const prev = byId.get(r.id);
    if (!prev || Number(r.lastActivityAt || 0) > Number(prev.lastActivityAt || 0)) byId.set(r.id, r);
  }
  return Array.from(byId.values())
    .sort((a, b) => Number(b.startedAt || 0) - Number(a.startedAt || 0))
    .slice(0, MAX_SESSIONS);
}

export class LiveHistory {
  /**
   * @param {() => object} getState devuelve appState (el historial vive en appState.liveHistory, más nuevo primero)
   * @param {() => string} getTimeZone zona horaria de la streamer
   */
  constructor(getState, getTimeZone) {
    this.getState = getState;
    this.getTimeZone = getTimeZone;
  }

  get list() {
    const state = this.getState();
    if (!Array.isArray(state.liveHistory)) state.liveHistory = [];
    return state.liveHistory;
  }

  latestFor(account) {
    const acc = String(account || '').toLowerCase();
    return this.list.find((r) => r.account === acc) || null;
  }

  isOpen(record, now = Date.now()) {
    return Boolean(record) && !record.closed && now - Number(record.lastActivityAt || 0) < SESSION_GAP_MS;
  }

  /** LIVE abierto de esa cuenta, o uno nuevo si pasaron más de 3 h desde la última actividad. */
  ensureSession(account, now = Date.now()) {
    const acc = String(account || '').toLowerCase();
    if (!acc) return { record: null, created: false };
    const latest = this.latestFor(acc);
    if (latest && this.isOpen(latest, now)) return { record: latest, created: false };

    // Los LIVES anteriores ya cerraron: se guardan solo sus mejores 30 de cada top
    for (const r of this.list) {
      r.donors = (r.donors || []).slice(0, TOP_KEEP_CLOSED);
      r.tappers = (r.tappers || []).slice(0, TOP_KEEP_CLOSED);
      r.chatters = (r.chatters || []).slice(0, TOP_KEEP_CLOSED);
    }
    const record = {
      id: `live-${acc}-${now}`,
      account: acc,
      date: dayKey(now, this.getTimeZone()),
      startedAt: now,
      lastActivityAt: now,
      totals: emptyTotals(),
      donors: [],
      tappers: [],
      chatters: [],
      events: []
    };
    this.list.unshift(record);
    if (this.list.length > MAX_SESSIONS) this.list.length = MAX_SESSIONS;
    return { record, created: true };
  }

  /** Copia los tops completos del LIVE (todo el LIVE, no solo desde la última reconexión). */
  snapshotStats(record, full, now = Date.now()) {
    if (!record || !full) return;
    record.donors = (full.donors || []).slice(0, TOP_KEEP_OPEN).map(slimUser);
    record.tappers = (full.tappers || []).slice(0, TOP_KEEP_OPEN).map(slimUser);
    record.chatters = (full.chatters || []).slice(0, TOP_KEEP_OPEN).map(slimUser);
    record.totals.coins = num(full.totals?.totalCoins);
    record.totals.likes = num(full.totals?.totalLikes);
    record.totals.messages = num(full.totals?.totalMessages);
    record.lastActivityAt = now;
  }

  addEvent(record, type, data = {}, now = Date.now()) {
    if (!record) return null;
    const event = sanitizeEvent({ ...data, type, t: now });
    if (!event) return null;
    record.events.push(event);
    if (record.events.length > MAX_EVENTS) record.events.splice(0, record.events.length - MAX_EVENTS);
    const totalKey = TOTAL_FOR_EVENT[type];
    if (totalKey) record.totals[totalKey] = num(record.totals[totalKey]) + 1;
    record.lastActivityAt = now;
    return event;
  }

  /** Lista para el selector de fechas (sin los tops ni eventos, que se piden aparte). */
  summaries(now = Date.now()) {
    return this.list.map((r) => ({
      id: r.id,
      account: r.account,
      date: r.date,
      startedAt: r.startedAt,
      lastActivityAt: r.lastActivityAt,
      isOpen: this.isOpen(r, now),
      totals: r.totals
    }));
  }

  get(id) {
    return this.list.find((r) => r.id === id) || null;
  }
}
