import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const AUTH_FILE = path.join(DATA_DIR, 'google_auth.json');

const BACKUP_FILENAME = 'tiktok-fanclub-mvp-backup.json';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.appdata'
].join(' ');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export class GoogleDriveSync {
  constructor() {
    this.pendingStates = new Map(); // state -> { redirectUri, createdAt }
    this.auth = this.loadAuth();
    this.lastSyncAt = this.auth?.lastSyncAt || '';
    this.lastSyncError = '';
    this.isSyncing = false;
    this.syncTimer = null;
  }

  isConfigured() {
    return Boolean(
      String(process.env.GOOGLE_CLIENT_ID || '').trim() &&
      String(process.env.GOOGLE_CLIENT_SECRET || '').trim()
    );
  }

  isLinked() {
    return Boolean(this.auth && (this.auth.refreshToken || this.auth.accessToken));
  }

  loadAuth() {
    ensureDataDir();
    try {
      if (fs.existsSync(AUTH_FILE)) {
        return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      }
    } catch { /* ignore */ }
    return null;
  }

  saveAuth(authObj) {
    ensureDataDir();
    this.auth = authObj;
    if (!authObj) {
      if (fs.existsSync(AUTH_FILE)) {
        try { fs.unlinkSync(AUTH_FILE); } catch { /* noop */ }
      }
      return;
    }
    fs.writeFileSync(AUTH_FILE, JSON.stringify(authObj, null, 2), 'utf8');
  }

  getPublicStatus(baseUrl = '') {
    const callbackUrl = baseUrl ? `${baseUrl.replace(/\/$/, '')}/auth/google/callback` : '/auth/google/callback';
    return {
      configured: this.isConfigured(),
      linked: this.isLinked(),
      isSyncing: this.isSyncing,
      lastSyncAt: this.lastSyncAt || '',
      lastSyncError: this.lastSyncError || '',
      callbackUrl,
      profile: this.auth?.profile
        ? {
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
    if (!this.isConfigured()) {
      throw new Error('Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor (.env o Render).');
    }
    const redirectUri = this.resolveRedirectUri(req);
    const state = crypto.randomBytes(18).toString('hex');
    // Limpiar estados vencidos (>15 min)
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
      access_type: 'offline',
      prompt: 'consent',
      state
    });
    return `${GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  async handleCallback(code, state) {
    const pending = this.pendingStates.get(state);
    if (!pending) {
      throw new Error('Sesión de autorización expirada o inválida. Intenta vincular de nuevo.');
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
      throw new Error(tokenData.error_description || tokenData.error || 'No se pudo obtener token de Google.');
    }

    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const profile = userRes.ok ? await userRes.json() : {};

    const expiresAt = Date.now() + Math.max(60, Number(tokenData.expires_in || 3600) - 90) * 1000;
    const saved = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || this.auth?.refreshToken || '',
      expiresAt,
      profile: {
        id: profile.id || '',
        email: profile.email || '',
        name: profile.name || profile.email || 'Cuenta Google',
        picture: profile.picture || ''
      },
      lastSyncAt: this.lastSyncAt || ''
    };
    this.saveAuth(saved);
    this.lastSyncError = '';
    return saved;
  }

  async getValidAccessToken() {
    if (!this.auth) throw new Error('No hay ninguna cuenta de Google vinculada.');
    if (this.auth.accessToken && Date.now() < (this.auth.expiresAt || 0)) {
      return this.auth.accessToken;
    }
    if (!this.auth.refreshToken || !this.isConfigured()) {
      throw new Error('La sesión de Google expiró. Vuelve a vincular tu cuenta.');
    }

    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        refresh_token: this.auth.refreshToken,
        grant_type: 'refresh_token'
      })
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(data.error_description || 'No se pudo renovar el acceso con Google.');
    }

    this.auth.accessToken = data.access_token;
    this.auth.expiresAt = Date.now() + Math.max(60, Number(data.expires_in || 3600) - 90) * 1000;
    this.saveAuth(this.auth);
    return this.auth.accessToken;
  }

  async findBackupFileId(accessToken) {
    const q = `name='${BACKUP_FILENAME}' and 'appDataFolder' in parents and trashed=false`;
    const url = `${DRIVE_FILES_URL}?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Error buscando respaldo en Google Drive (${res.status}): ${txt.slice(0, 140)}`);
    }
    const data = await res.json();
    return data?.files?.[0]?.id || null;
  }

  async pushBackup(backupPayload, onStatusChange = null) {
    if (!this.isLinked()) return { ok: false, skipped: true };
    this.isSyncing = true;
    this.lastSyncError = '';
    if (onStatusChange) onStatusChange();

    try {
      const accessToken = await this.getValidAccessToken();
      const existingId = await this.findBackupFileId(accessToken);
      const jsonContent = JSON.stringify(backupPayload, null, 2);

      if (existingId) {
        const res = await fetch(`${DRIVE_UPLOAD_URL}/${encodeURIComponent(existingId)}?uploadType=media`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json; charset=UTF-8'
          },
          body: jsonContent
        });
        if (!res.ok) throw new Error(`Error actualizando respaldo en Drive (${res.status})`);
      } else {
        const boundary = `mvp_sync_${crypto.randomBytes(8).toString('hex')}`;
        const metadata = JSON.stringify({
          name: BACKUP_FILENAME,
          parents: ['appDataFolder'],
          mimeType: 'application/json'
        });
        const multipartBody = [
          `--${boundary}`,
          'Content-Type: application/json; charset=UTF-8',
          '',
          metadata,
          `--${boundary}`,
          'Content-Type: application/json; charset=UTF-8',
          '',
          jsonContent,
          `--${boundary}--`
        ].join('\r\n');

        const res = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`
          },
          body: multipartBody
        });
        if (!res.ok) throw new Error(`Error creando respaldo en Drive (${res.status})`);
      }

      this.lastSyncAt = new Date().toISOString();
      if (this.auth) {
        this.auth.lastSyncAt = this.lastSyncAt;
        this.saveAuth(this.auth);
      }
      return { ok: true, syncedAt: this.lastSyncAt };
    } catch (err) {
      this.lastSyncError = err.message || String(err);
      return { ok: false, error: this.lastSyncError };
    } finally {
      this.isSyncing = false;
      if (onStatusChange) onStatusChange();
    }
  }

  async pullBackup() {
    if (!this.isLinked()) throw new Error('No hay ninguna cuenta de Google vinculada.');
    this.isSyncing = true;
    this.lastSyncError = '';

    try {
      const accessToken = await this.getValidAccessToken();
      const fileId = await this.findBackupFileId(accessToken);
      if (!fileId) {
        return { found: false, backup: null };
      }

      const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!res.ok) throw new Error(`Error descargando respaldo de Drive (${res.status})`);
      const backup = await res.json();
      this.lastSyncAt = new Date().toISOString();
      if (this.auth) {
        this.auth.lastSyncAt = this.lastSyncAt;
        this.saveAuth(this.auth);
      }
      return { found: true, backup };
    } catch (err) {
      this.lastSyncError = err.message || String(err);
      throw err;
    } finally {
      this.isSyncing = false;
    }
  }

  scheduleAutoPush(getPayloadFn, onStatusChange = null, delayMs = 3500) {
    if (!this.isLinked()) return;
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
    this.saveAuth(null);
  }
}
