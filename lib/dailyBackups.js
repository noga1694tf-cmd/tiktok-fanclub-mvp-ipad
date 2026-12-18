// =========================================================================
// RESPALDOS DIARIOS ("fichas" por día)
// Cada día con cambios se guarda una ficha con TODO (configuración, MVPs con sus fotos, Super Fans, historial)
// en la base de datos de la cuenta. Durante el día la ficha de hoy se va actualizando (cada 30 min si hubo
// cambios), así la ficha de cada día queda como estaba todo al terminar ese día.
// Se guardan las fichas de los últimos 30 días + las 10 últimas copias "antes de recuperar".
// Desde el Studio (☁️ Nube) se puede recuperar todo o solo una parte, o descargar la ficha.
//
// Dónde: con la cuenta de Google + Supabase conectadas, en la misma tabla fanclub_accounts (una fila por ficha:
// google_sub = "diario:<cuenta>:<AAAA-MM-DD>" o "antes:<cuenta>:<AAAA-MM-DDTHH-MM-SS>"). Su updated_at queda fijo
// en el año 2000 para que el arranque (que restaura la fila MÁS RECIENTE) nunca tome una ficha por la cuenta;
// la hora real de guardado va dentro de la ficha (state_json.__ficha). Sin base de datos: data/daily-backups/.
// =========================================================================
import fs from 'fs';
import path from 'path';
import { dayKey } from './liveHistory.js';

export const DAILY_KEEP = 30;
export const BEFORE_KEEP = 10;
const SAVE_EVERY_MS = 30 * 60 * 1000;
const TICK_MS = 5 * 60 * 1000;
const OLD_STAMP = '2000-01-01T00:00:00.000Z';
const TABLE = 'fanclub_accounts';
export const FICHA_ID_RE = /^(diario|antes)-(\d{4}-\d{2}-\d{2}(?:T\d{2}-\d{2}-\d{2})?)$/;
export const RESTORE_PARTS = ['config', 'mvps', 'superfans', 'history'];
// Lo que NO se cambia al recuperar la configuración: la cuenta de TikTok y si la pantalla está encendida ahora
const CONFIG_KEEP_ON_RESTORE = ['tiktokUsername', 'autoConnect', 'isPoweredOn', 'timeZone'];

export function summarizeBackup(payload) {
  return {
    mvps: Array.isArray(payload?.mvps) ? payload.mvps.length : 0,
    superFans: Array.isArray(payload?.superFans) ? payload.superFans.length : 0,
    lives: Array.isArray(payload?.liveHistory) ? payload.liveHistory.length : 0,
    collection: String(payload?.config?.activeCollection || ''),
    clubTitle: String(payload?.config?.clubTitle || '').slice(0, 40)
  };
}

/** Solo las partes elegidas de una ficha, listas para applyBackupToState (nunca el PIN). */
export function pickBackupParts(payload, parts, currentConfig = {}) {
  const want = new Set(parts);
  const out = {};
  if (want.has('config') && payload?.config && typeof payload.config === 'object') {
    const cfg = { ...payload.config };
    delete cfg.eulerApiKey;
    for (const k of CONFIG_KEEP_ON_RESTORE) {
      if (k in currentConfig) cfg[k] = currentConfig[k];
      else delete cfg[k];
    }
    out.config = cfg;
  }
  if (want.has('mvps')) {
    if (Array.isArray(payload?.mvps)) out.mvps = payload.mvps;
    if (Array.isArray(payload?.excludedHandles)) out.excludedHandles = payload.excludedHandles;
    if (payload?.livePhotos && typeof payload.livePhotos === 'object') out.livePhotos = payload.livePhotos;
  }
  if (want.has('superfans') && Array.isArray(payload?.superFans)) out.superFans = payload.superFans;
  if (want.has('history')) {
    if (Array.isArray(payload?.history)) out.history = payload.history;
    if (Array.isArray(payload?.liveHistory)) out.liveHistory = payload.liveHistory;
  }
  return out;
}

function fichaFromPayload(id, payload) {
  const meta = payload?.__ficha;
  if (!meta || typeof meta !== 'object') return null;
  const m = String(id).match(FICHA_ID_RE);
  if (!m) return null;
  return {
    id,
    kind: m[1],
    day: String(meta.day || m[2].slice(0, 10)),
    savedAt: String(meta.savedAt || ''),
    bytes: Number(meta.bytes) || 0,
    summary: meta.summary && typeof meta.summary === 'object' ? meta.summary : {}
  };
}

/** Fichas en disco (sin base de datos, o en pruebas). */
export class DiskFichaStore {
  constructor(dir) {
    this.dir = dir;
    this.where = 'server';
  }

  file(id) {
    return path.join(this.dir, `${id}.json`);
  }

  async put(id, payload) {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file(id), JSON.stringify(payload), 'utf8');
  }

  async get(id) {
    try {
      return JSON.parse(fs.readFileSync(this.file(id), 'utf8'));
    } catch {
      return null;
    }
  }

  async list() {
    if (!fs.existsSync(this.dir)) return [];
    const out = [];
    for (const name of fs.readdirSync(this.dir)) {
      const id = name.replace(/\.json$/, '');
      if (!FICHA_ID_RE.test(id)) continue;
      const ficha = fichaFromPayload(id, await this.get(id));
      if (ficha) out.push(ficha);
    }
    return out;
  }

  async remove(ids) {
    for (const id of ids) {
      try { fs.unlinkSync(this.file(id)); } catch { /* ya no estaba */ }
    }
  }
}

/** Fichas en Supabase: filas extra en fanclub_accounts (ver arriba). */
export class SupabaseFichaStore {
  constructor(cloud) {
    this.cloud = cloud;
    this.where = 'cloud';
  }

  accountId() {
    return String(this.cloud.auth?.profile?.id || '');
  }

  rowKey(id) {
    const [, kind, stamp] = String(id).match(FICHA_ID_RE) || [];
    return `${kind}:${this.accountId()}:${stamp}`;
  }

  url(query) {
    return `${this.cloud.getSupabaseUrl()}/rest/v1/${TABLE}?${query}`;
  }

  async request(method, query, body, extraHeaders = {}) {
    const res = await fetch(this.url(query), {
      method,
      headers: this.cloud.supabaseHeaders(extraHeaders),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Base de datos (${res.status}): ${txt.slice(0, 160)}`);
    }
    return res;
  }

  async put(id, payload) {
    const [, kind, stamp] = String(id).match(FICHA_ID_RE);
    const p = this.cloud.auth?.profile || {};
    await this.request('POST', 'on_conflict=google_sub', {
      google_sub: this.rowKey(id),
      email: p.email || '',
      name: `${kind === 'diario' ? 'Respaldo diario' : 'Copia antes de recuperar'} ${stamp}`,
      picture: '',
      state_json: payload,
      updated_at: OLD_STAMP
    }, { Prefer: 'resolution=merge-duplicates,return=minimal' });
  }

  async get(id) {
    const res = await this.request('GET', `select=state_json&google_sub=eq.${encodeURIComponent(this.rowKey(id))}`);
    const rows = await res.json();
    return Array.isArray(rows) && rows[0]?.state_json ? rows[0].state_json : null;
  }

  async list() {
    const out = [];
    for (const kind of ['diario', 'antes']) {
      const prefix = `${kind}:${this.accountId()}:`;
      const res = await this.request('GET', `select=google_sub,ficha:state_json->__ficha&google_sub=like.${encodeURIComponent(prefix + '*')}`);
      const rows = await res.json();
      for (const row of Array.isArray(rows) ? rows : []) {
        const key = String(row.google_sub || '');
        if (!key.startsWith(prefix)) continue;
        const id = `${kind}-${key.slice(prefix.length)}`;
        const ficha = fichaFromPayload(id, { __ficha: row.ficha });
        if (ficha) out.push(ficha);
      }
    }
    return out;
  }

  async remove(ids) {
    if (!ids.length) return;
    const list = ids.map((id) => `"${this.rowKey(id)}"`).join(',');
    await this.request('DELETE', `google_sub=in.(${encodeURIComponent(list)})`, undefined, { Prefer: 'return=minimal' });
  }
}

export class DailyBackups {
  /**
   * @param {object} o
   * @param {() => object} o.getPayload  respaldo completo SIN el PIN
   * @param {() => string} o.getTimeZone
   * @param {object} o.cloud  CloudAccountDB (Supabase + cuenta de Google)
   * @param {string} o.dataDir
   */
  constructor({ getPayload, getTimeZone, cloud, dataDir, now = () => Date.now() }) {
    Object.assign(this, { getPayload, getTimeZone, cloud, now });
    this.disk = new DiskFichaStore(path.join(dataDir, 'daily-backups'));
    this.supabase = new SupabaseFichaStore(cloud);
    this.dirty = false;
    this.lastSaveAt = 0;
    this.lastError = '';
    this.saving = null;
    this.timer = null;
  }

  store() {
    return this.cloud.isLinked() && this.cloud.isDbConfigured() ? this.supabase : this.disk;
  }

  markDirty() {
    this.dirty = true;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick().catch(() => {}), TICK_MS);
    this.timer.unref?.();
  }

  async tick() {
    if (!this.dirty || this.now() - this.lastSaveAt < SAVE_EVERY_MS) return null;
    return this.saveToday();
  }

  buildFicha(kind, stamp) {
    const payload = this.getPayload();
    delete payload.studioPin;
    const savedAt = new Date(this.now()).toISOString();
    const summary = summarizeBackup(payload);
    payload.__ficha = { kind, stamp, day: stamp.slice(0, 10), savedAt, summary, bytes: 0 };
    payload.__ficha.bytes = Buffer.byteLength(JSON.stringify(payload));
    return payload;
  }

  /** Guarda (o actualiza) la ficha de hoy. Una sola a la vez. */
  async saveToday() {
    if (this.saving) return this.saving;
    this.saving = (async () => {
      const day = dayKey(this.now(), this.getTimeZone());
      const id = `diario-${day}`;
      this.dirty = false;
      try {
        const payload = this.buildFicha('diario', day);
        await this.store().put(id, payload);
        this.lastSaveAt = this.now();
        this.lastError = '';
        await this.prune().catch(() => {});
        return fichaFromPayload(id, payload);
      } catch (err) {
        this.dirty = true; // se reintenta en el próximo turno
        this.lastSaveAt = this.now(); // …pero no enseguida
        this.lastError = err.message || String(err);
        throw err;
      }
    })();
    try {
      return await this.saving;
    } finally {
      this.saving = null;
    }
  }

  /** Copia de cómo está todo justo antes de recuperar una ficha (para poder deshacerlo). */
  async saveBeforeRestore() {
    const local = new Date(this.now());
    const day = dayKey(this.now(), this.getTimeZone());
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: this.getTimeZone() || undefined, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }).format(local).replace(/:/g, '-');
    const id = `antes-${day}T${time}`;
    const payload = this.buildFicha('antes', `${day}T${time}`);
    await this.store().put(id, payload);
    await this.prune().catch(() => {});
    return fichaFromPayload(id, payload);
  }

  async list() {
    const items = await this.store().list();
    return items.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }

  async get(id) {
    if (!FICHA_ID_RE.test(String(id))) return null;
    return this.store().get(id);
  }

  async prune() {
    const items = await this.list();
    const daily = items.filter((x) => x.kind === 'diario').sort((a, b) => b.day.localeCompare(a.day));
    const before = items.filter((x) => x.kind === 'antes');
    const drop = [...daily.slice(DAILY_KEEP), ...before.slice(BEFORE_KEEP)].map((x) => x.id);
    if (drop.length) await this.store().remove(drop);
    return drop;
  }

  status() {
    return {
      where: this.store().where,
      keepDays: DAILY_KEEP,
      lastSaveAt: this.lastSaveAt ? new Date(this.lastSaveAt).toISOString() : '',
      pending: this.dirty,
      lastError: this.lastError
    };
  }
}
