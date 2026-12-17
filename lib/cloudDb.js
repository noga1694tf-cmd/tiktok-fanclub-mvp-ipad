import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const AUTH_FILE = path.join(DATA_DIR, 'google_auth.json');

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';

// SOLO identidad básica de Google (CERO Google Drive, CERO permisos de archivos!)
const SCOPES = ['openid', 'email', 'profile'].join(' ');
const TABLE_NAME = 'fanclub_accounts';
const COOKIE_NAME = 'mvp_account';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export class CloudAccountDB {
  constructor() {
    this.pendingStates = new Map(); // state -> { redirectUri, createdAt }
    this.auth = this.loadLocalAuth();
    this.lastSyncAt = this.auth?.lastSyncAt || '';
    this.lastSyncError = '';
    this.isSyncing = false;
    this.syncTimer = null;
  }

  getSupabaseUrl() {
    return String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  }

  getSupabaseKey() {
    return String(
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      ''
    ).trim();
  }

  isDbConfigured() {
    return Boolean(this.getSupabaseUrl() && this.getSupabaseKey());
  }

  isGoogleConfigured() {
    return Boolean(
      String(process.env.GOOGLE_CLIENT_ID || '').trim() &&
      String(process.env.GOOGLE_CLIENT_SECRET || '').trim()
    );
  }

  isConfigured() {
    return this.isDbConfigured() && this.isGoogleConfigured();
  }

  isLinked() {
    return Boolean(this.auth && this.auth.profile && this.auth.profile.id);
  }

  getSigningSecret() {
    return (
      String(process.env.SESSION_SECRET || '').trim() ||
      this.getSupabaseKey() ||
      String(process.env.GOOGLE_CLIENT_SECRET || '').trim() ||
      'tiktok-fanclub-mvp-local-secret'
    );
  }

  signSessionToken(profile) {
    const payload = Buffer.from(JSON.stringify({
      id: profile.id,
      email: profile.email || '',
      name: profile.name || '',
      picture: profile.picture || ''
    })).toString('base64url');
    const sig = crypto.createHmac('sha256', this.getSigningSecret()).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  verifySessionToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', this.getSigningSecret()).update(payload).digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return parsed?.id ? parsed : null;
    } catch {
      return null;
    }
  }

  readProfileFromCookie(req) {
    const cookies = parseCookies(req?.headers?.cookie || '');
    return this.verifySessionToken(cookies[COOKIE_NAME]);
  }

  setSessionCookie(res, profile) {
    const isProd = process.env.NODE_ENV === 'production';
    const token = this.signSessionToken(profile);
    const maxAge = 60 * 60 * 24 * 180; // 180 días
    const parts = [
      `${COOKIE_NAME}=${encodeURIComponent(token)}`,
      `Max-Age=${maxAge}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax'
    ];
    if (isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  clearSessionCookie(res) {
    const isProd = process.env.NODE_ENV === 'production';
    const parts = [
      `${COOKIE_NAME}=`,
      'Max-Age=0',
      'Path=/',
      'HttpOnly',
      'SameSite=Lax'
    ];
    if (isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  loadLocalAuth() {
    ensureDataDir();
    try {
      if (fs.existsSync(AUTH_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
        if (parsed?.profile?.id) return parsed;
      }
    } catch { /* ignore */ }
    return null;
  }

  saveLocalAuth(authObj) {
    ensureDataDir();
    this.auth = authObj;
    if (!authObj) {
      if (fs.existsSync(AUTH_FILE)) {
        try { fs.unlinkSync(AUTH_FILE); } catch { /* noop */ }
      }
      return;
    }
    try {
      fs.writeFileSync(AUTH_FILE, JSON.stringify(authObj, null, 2), 'utf8');
    } catch { /* ignore read-only fs */ }
  }

  getPublicStatus(baseUrl = '') {
    const callbackUrl = baseUrl ? `${baseUrl.replace(/\/$/, '')}/auth/google/callback` : '/auth/google/callback';
    return {
      provider: 'Supabase PostgreSQL',
      dbConfigured: this.isDbConfigured(),
      googleConfigured: this.isGoogleConfigured(),
      configured: this.isConfigured(),
      linked: this.isLinked(),
      isSyncing: this.isSyncing,
      lastSyncAt: this.lastSyncAt || '',
      lastSyncError: this.lastSyncError || '',
      callbackUrl,
      profile: this.auth?.profile
        ? {
            id: this.auth.profile.id,
            email: this.auth.profile.email || '',
            name: this.auth.profile.name || '',
            picture: this.auth.profile.picture || ''
          }
        : null
    };
  }

  resolveRedirectUri(req) {
    const envBase = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/$/, '');
    if (envBase) return `${envBase}/auth/google/callback`;
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = req.headers['x-forwarded-host'] || req.get('host');
    return `${proto}://${host}/auth/google/callback`;
  }

  createAuthUrl(req) {
    if (!this.isGoogleConfigured()) {
      throw new Error('Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor (.env o Render).');
    }
    if (!this.isDbConfigured()) {
      throw new Error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY para guardar tus datos en la base de datos.');
    }
    const redirectUri = this.resolveRedirectUri(req);
    const state = crypto.randomBytes(18).toString('hex');
    const now = Date.now();
    for (const [k, v] of this.pendingStates.entries()) {
      if (now - v.createdAt > 15 * 60 * 1000) this.pendingStates.delete(k);
    }
    this.pendingStates.set(state, { redirectUri, createdAt: now });

    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID.trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES,
      prompt: 'select_account',
      state
    });
    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  async handleCallback(code, state) {
    const pending = this.pendingStates.get(state);
    if (!pending) {
      throw new Error('Sesión de autorización expirada o inválida. Intenta iniciar sesión de nuevo.');
    }
    this.pendingStates.delete(state);

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code || ''),
        client_id: process.env.GOOGLE_CLIENT_ID.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        redirect_uri: pending.redirectUri,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'No se pudo autenticar con Google.');
    }

    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = userRes.ok ? await userRes.json() : {};
    const googleId = String(profile.id || profile.sub || '').trim();
    if (!googleId) {
      throw new Error('Google no devolvió el identificador de la cuenta.');
    }

    const saved = {
      profile: {
        id: googleId,
        email: profile.email || '',
        name: profile.name || profile.email || 'Cuenta Google',
        picture: profile.picture || ''
      },
      lastSyncAt: this.lastSyncAt || ''
    };
    this.saveLocalAuth(saved);
    this.lastSyncError = '';
    return saved;
  }

  supabaseHeaders(extra = {}) {
    const key = this.getSupabaseKey();
    const headers = {
      apikey: key,
      'Content-Type': 'application/json',
      ...extra
    };
    // Las claves legacy JWT (eyJ...) usan Authorization Bearer; las nuevas sb_secret_... solo usan apikey
    if (key.startsWith('eyJ') && key.split('.').length === 3) {
      headers.Authorization = `Bearer ${key}`;
    }
    return headers;
  }

  async pushBackup(backupPayload, onStatusChange = null) {
    if (!this.isLinked() || !this.isDbConfigured()) return { ok: false, skipped: true };
    this.isSyncing = true;
    this.lastSyncError = '';
    if (onStatusChange) onStatusChange();

    try {
      const p = this.auth.profile;
      const nowIso = new Date().toISOString();
      const url = `${this.getSupabaseUrl()}/rest/v1/${TABLE_NAME}?on_conflict=google_sub`;
      const res = await fetch(url, {
        method: 'POST',
        headers: this.supabaseHeaders({
          Prefer: 'resolution=merge-duplicates,return=minimal'
        }),
        body: JSON.stringify({
          google_sub: p.id,
          email: p.email || '',
          name: p.name || '',
          picture: p.picture || '',
          state_json: backupPayload,
          updated_at: nowIso
        })
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Error guardando en base de datos (${res.status}): ${txt.slice(0, 180)}`);
      }

      this.lastSyncAt = nowIso;
      if (this.auth) {
        this.auth.lastSyncAt = nowIso;
        this.saveLocalAuth(this.auth);
      }
      return { ok: true, syncedAt: nowIso };
    } catch (err) {
      this.lastSyncError = err.message || String(err);
      return { ok: false, error: this.lastSyncError };
    } finally {
      this.isSyncing = false;
      if (onStatusChange) onStatusChange();
    }
  }

  async pullBackup(overrideGoogleSub = '') {
    const sub = String(overrideGoogleSub || this.auth?.profile?.id || '').trim();
    if (!sub) throw new Error('No hay ninguna cuenta de Google vinculada.');
    if (!this.isDbConfigured()) throw new Error('Falta configurar la base de datos (SUPABASE_URL).');

    this.isSyncing = true;
    this.lastSyncError = '';

    try {
      const url = `${this.getSupabaseUrl()}/rest/v1/${TABLE_NAME}?google_sub=eq.${encodeURIComponent(sub)}&select=google_sub,email,name,picture,state_json,updated_at&limit=1`;
      const res = await fetch(url, {
        headers: this.supabaseHeaders()
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Error leyendo base de datos (${res.status}): ${txt.slice(0, 180)}`);
      }
      const rows = await res.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || !row.state_json || typeof row.state_json !== 'object' || Object.keys(row.state_json).length === 0) {
        return { found: false, backup: null, row: null };
      }

      this.lastSyncAt = row.updated_at || new Date().toISOString();
      if (!this.auth || this.auth.profile?.id !== row.google_sub) {
        this.saveLocalAuth({
          profile: {
            id: row.google_sub,
            email: row.email || '',
            name: row.name || row.email || 'Cuenta Google',
            picture: row.picture || ''
          },
          lastSyncAt: this.lastSyncAt
        });
      } else {
        this.auth.lastSyncAt = this.lastSyncAt;
        this.saveLocalAuth(this.auth);
      }
      return { found: true, backup: row.state_json, row };
    } catch (err) {
      this.lastSyncError = err.message || String(err);
      throw err;
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Al reiniciar Render (disco efímero), si ya existe una cuenta guardada en la DB,
   * restaura automáticamente la cuenta más reciente para que el iPad jamás pierda sus MVPs ni ajustes!
   */
  async pullLatestAccountOnBoot() {
    if (!this.isDbConfigured()) return { found: false };
    try {
      const url = `${this.getSupabaseUrl()}/rest/v1/${TABLE_NAME}?select=google_sub,email,name,picture,state_json,updated_at&order=updated_at.desc&limit=1`;
      const res = await fetch(url, { headers: this.supabaseHeaders() });
      if (!res.ok) return { found: false };
      const rows = await res.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || !row.state_json || Object.keys(row.state_json).length === 0) {
        return { found: false };
      }
      this.lastSyncAt = row.updated_at || new Date().toISOString();
      this.saveLocalAuth({
        profile: {
          id: row.google_sub,
          email: row.email || '',
          name: row.name || row.email || 'Cuenta Google',
          picture: row.picture || ''
        },
        lastSyncAt: this.lastSyncAt
      });
      return { found: true, backup: row.state_json, profile: this.auth.profile };
    } catch {
      return { found: false };
    }
  }

  scheduleAutoPush(getPayloadFn, onStatusChange = null, delayMs = 2000) {
    if (!this.isLinked() || !this.isDbConfigured()) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(async () => {
      this.syncTimer = null;
      await this.pushBackup(getPayloadFn(), onStatusChange);
    }, delayMs);
  }

  unlink() {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.lastSyncAt = '';
    this.lastSyncError = '';
    this.saveLocalAuth(null);
  }
}
