import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import {
  loadState,
  saveState,
  buildBackupPayload,
  applyBackupToState,
  DEFAULT_CONFIG,
  DEFAULT_MVPS,
  SAMPLE_MVP_IDS
} from './lib/storage.js';
import { TikTokFanClubDetector } from './lib/tiktokDetector.js';
import { LiveHistory, isValidTimeZone } from './lib/liveHistory.js';
import { upsertSuperFan } from './lib/superFans.js';
import { readCachedAvatarDataUrl, restoreCachedAvatar, fetchAvatarDataUrl } from './lib/tiktokProfile.js';
import { sanitizeLivePhotos } from './lib/storage.js';
import {
  sanitizeHandle,
  lookupTikTokProfile,
  cacheAvatarImage,
  getCachedAvatarPath,
  proxyAvatarRequest
} from './lib/tiktokProfile.js';
import { CloudAccountDB } from './lib/cloudDb.js';
import { getVersionInfo } from './lib/version.js';
import { AssetMap } from './lib/assetMap.js';
import {
  PIN_RE,
  sanitizePinRecord,
  createPinRecord,
  disabledPinRecord,
  envPinRecord,
  isPinActive,
  verifyPin,
  tokenMatches,
  readPinCookie,
  pinCookieHeader,
  clearPinCookieHeader,
  PinAttemptLimiter
} from './lib/studioPin.js';
import { DailyBackups, FICHA_ID_RE, RESTORE_PARTS, pickBackupParts } from './lib/dailyBackups.js';
import { attachCameraLink, parseIceServers } from './lib/cameraLink.js';
import { startKeepAwake } from './lib/keepAwake.js';
import { clientIp } from './lib/hosting.js';
import { PLATE_IDS } from './public/studio/catalog.js';
import { SCENES } from './public/scenes/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DEBUG_EVENTS = String(process.env.DEBUG_EVENTS || 'false').toLowerCase() === 'true';
const PLAQUES_DIR = path.join(__dirname, 'public', 'plaques');
if (!fs.existsSync(PLAQUES_DIR)) fs.mkdirSync(PLAQUES_DIR, { recursive: true });

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server);

const versionInfo = getVersionInfo(true);
const googleSync = new CloudAccountDB();
const assetMap = new AssetMap({ log: (msg) => console.log(`[Archivos] ${msg}`) });
assetMap.start();

app.use(express.json({ limit: '16mb' }));
// Las piezas de three.js (cargadores, efectos) piden 'three' por su nombre y eso solo funciona con "importmap",
// que Safari del iPad no entiende antes de iOS 16.4: la página 3D no cargaba. Se reescribe a la ruta real del archivo.
const THREE_VENDOR_DIR = path.join(__dirname, 'node_modules', 'three');
const threeAddonCache = new Map();

function rewriteThreeBareImports(code) {
  return code
    .replace(/(from\s*|import\s*\(?\s*)(['"])three\2/g, '$1$2/vendor/three/build/three.module.js$2')
    .replace(/(from\s*|import\s*\(?\s*)(['"])three\/addons\//g, '$1$2/vendor/three/examples/jsm/');
}

app.get(/^\/vendor\/three\/examples\/jsm\/.+\.js$/, (req, res, next) => {
  const filePath = path.normalize(path.join(THREE_VENDOR_DIR, decodeURIComponent(req.path.slice('/vendor/three/'.length))));
  if (!filePath.startsWith(THREE_VENDOR_DIR + path.sep)) return next();
  let code = threeAddonCache.get(filePath);
  if (code === undefined) {
    try {
      code = rewriteThreeBareImports(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return next();
    }
    threeAddonCache.set(filePath, code);
  }
  res.type('application/javascript');
  res.setHeader('Cache-Control', 'public, max-age=604800');
  return res.send(code);
});

app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three'), {
  maxAge: '7d'
}));

// Direcciones y huellas de los archivos pesados (ver lib/assetMap.js)
app.get('/asset-map.js', async (_req, res) => {
  await assetMap.ready;
  res.setHeader('Cache-Control', 'no-cache');
  res.type('application/javascript').send(assetMap.toModule());
});

// Los archivos pesados se guardan en el aparato según su contenido: publicar una versión no obliga a bajarlos otra vez.
// El código se pregunta siempre («no-cache»): si no cambió, el servidor contesta sin volver a mandarlo.
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    if (assetMap.setHeaders(res, filePath)) return;
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.html') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate'); // la página en sí no se guarda nunca
    } else if (ext === '.js' || ext === '.css' || ext === '.json') {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (ext === '.glb' || ext === '.png' || ext === '.jpg' || ext === '.webp' || ext === '.svg' || ext === '.mp3') {
      res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    }
  }
}));

const appState = loadState();
if (process.env.TIKTOK_USERNAME && !appState.config.tiktokUsername) {
  appState.config.tiktokUsername = process.env.TIKTOK_USERNAME.trim().replace(/^@/, '');
}
if (process.env.EULER_API_KEY && !appState.config.eulerApiKey) {
  appState.config.eulerApiKey = process.env.EULER_API_KEY.trim();
}

// =========================================================================
// PIN DEL STUDIO (ver lib/studioPin.js)
// Todo lo que CAMBIA algo (MVPs, configuración, alertas en pantalla, respaldo, cuenta Google) pide el PIN.
// La pantalla del LIVE (ver MVPs, fotos, animaciones, historial) sigue abierta. Sin PIN creado, todo funciona como antes.
// =========================================================================
const ENV_PIN_RECORD = envPinRecord(process.env.STUDIO_PIN);
appState.studioPin = sanitizePinRecord(appState.studioPin);
const pinLimiter = new PinAttemptLimiter();
let markBootReady = () => {};
const bootReady = new Promise((resolve) => {
  markBootReady = resolve;
});

function currentPinRecord() {
  return ENV_PIN_RECORD || sanitizePinRecord(appState.studioPin);
}

/** true si este dispositivo puede hacer cambios: no hay PIN, o trae la cookie del PIN actual. */
function isStudioAuthed(headers) {
  const rec = currentPinRecord();
  if (!isPinActive(rec)) return true;
  return tokenMatches(readPinCookie(headers?.cookie), rec);
}

// Tras un reinicio de Render el PIN llega con el respaldo de la nube: hasta entonces no se acepta ningún cambio
function waitBootReady() {
  return Promise.race([bootReady, new Promise((resolve) => setTimeout(resolve, 20000))]);
}

function requestIsHttps(req) {
  return String(req.headers['x-forwarded-proto'] || req.protocol || '').split(',')[0].trim() === 'https';
}

function rejectWithoutPin(req, res) {
  if (req.path.toLowerCase().startsWith('/auth/')) return res.redirect('/?studio_pin=required');
  res.setHeader('X-Studio-Pin', 'required');
  return res.status(401).json({ ok: false, pinRequired: true, error: 'Pon el PIN del Studio para hacer cambios.' });
}

async function requireStudio(req, res, next) {
  await waitBootReady();
  if (isStudioAuthed(req.headers)) return next();
  return rejectWithoutPin(req, res);
}

// Todo pedido que CAMBIA algo (POST, PATCH, DELETE…) pide el PIN, menos los de poner / crear el PIN
app.use((req, res, next) => {
  const method = req.method;
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  const p = req.path.toLowerCase();
  if (p.startsWith('/api/studio/pin') || p.startsWith('/socket.io/')) return next();
  return requireStudio(req, res, next);
});

/** Estado de la cuenta Google: sin PIN puesto no se muestra el correo ni la foto de la cuenta. */
function redactGoogleStatus(st) {
  return { ...st, profile: st.profile ? { id: '', email: '', name: 'Cuenta vinculada', picture: '' } : null };
}

function googleStatusFor(headers, baseUrl = '') {
  const st = googleSync.getPublicStatus(baseUrl);
  return isStudioAuthed(headers) ? st : redactGoogleStatus(st);
}

/** Las pantallas con el PIN puesto están en la sala 'studio' (reciben los datos de la cuenta). */
function refreshStudioSockets() {
  for (const s of io.of('/').sockets.values()) {
    if (isStudioAuthed(s.handshake.headers)) s.join('studio');
    else s.leave('studio');
  }
}

function checkPinOrRespond(req, res, pin) {
  const ip = clientIp(req.headers, req.socket?.remoteAddress);
  const gate = pinLimiter.check(ip);
  if (!gate.ok) {
    res.status(429).json({ ok: false, error: `Demasiados intentos. Espera ${Math.max(1, Math.ceil(gate.retryAfterS / 60))} min y vuelve a probar.` });
    return false;
  }
  if (!verifyPin(pin, currentPinRecord())) {
    pinLimiter.fail(ip);
    res.status(403).json({ ok: false, error: 'PIN incorrecto.' });
    return false;
  }
  pinLimiter.success(ip);
  return true;
}

app.get('/api/studio/pin', async (req, res) => {
  await waitBootReady();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    pinSet: isPinActive(currentPinRecord()),
    unlocked: isStudioAuthed(req.headers),
    managedByServer: Boolean(ENV_PIN_RECORD)
  });
});

app.post('/api/studio/pin/unlock', async (req, res) => {
  await waitBootReady();
  const rec = currentPinRecord();
  if (!isPinActive(rec)) return res.json({ ok: true, pinSet: false, unlocked: true });
  if (!checkPinOrRespond(req, res, String(req.body?.pin || ''))) return;
  res.setHeader('Set-Cookie', pinCookieHeader(rec, requestIsHttps(req)));
  res.json({ ok: true, pinSet: true, unlocked: true });
});

app.post('/api/studio/pin/setup', async (req, res) => {
  await waitBootReady();
  if (ENV_PIN_RECORD) {
    return res.status(409).json({ ok: false, error: 'Este PIN está fijado en el servidor (variable STUDIO_PIN del alojamiento); se cambia desde ahí.' });
  }
  const pin = String(req.body?.pin || '');
  if (!PIN_RE.test(pin)) return res.status(400).json({ ok: false, error: 'El PIN debe tener de 6 a 8 números.' });
  if (isPinActive(currentPinRecord())) {
    // Cambiar un PIN que ya existe: solo desde un dispositivo que ya lo tiene puesto y sabiendo el actual
    if (!isStudioAuthed(req.headers)) return rejectWithoutPin(req, res);
    if (!checkPinOrRespond(req, res, String(req.body?.currentPin || ''))) return;
  }
  appState.studioPin = createPinRecord(pin);
  persistAndSync();
  res.setHeader('Set-Cookie', pinCookieHeader(appState.studioPin, requestIsHttps(req)));
  refreshStudioSockets();
  console.log('[PIN] PIN del Studio creado o cambiado');
  res.json({ ok: true, pinSet: true, unlocked: true });
});

app.post('/api/studio/pin/remove', async (req, res) => {
  await waitBootReady();
  if (ENV_PIN_RECORD) {
    return res.status(409).json({ ok: false, error: 'Este PIN está fijado en el servidor (variable STUDIO_PIN del alojamiento); se quita desde ahí.' });
  }
  if (!isPinActive(currentPinRecord())) return res.json({ ok: true, pinSet: false });
  if (!isStudioAuthed(req.headers)) return rejectWithoutPin(req, res);
  if (!checkPinOrRespond(req, res, String(req.body?.currentPin || ''))) return;
  appState.studioPin = disabledPinRecord();
  persistAndSync();
  res.setHeader('Set-Cookie', clearPinCookieHeader(requestIsHttps(req)));
  refreshStudioSockets();
  console.log('[PIN] PIN del Studio quitado');
  res.json({ ok: true, pinSet: false });
});

// "Bloquear este dispositivo": borra el PIN guardado en este navegador
app.post('/api/studio/pin/lock', (req, res) => {
  res.setHeader('Set-Cookie', clearPinCookieHeader(requestIsHttps(req)));
  res.json({ ok: true });
});

// =========================================================================
// FICHAS DIARIAS: un respaldo por día en la base de datos (ver lib/dailyBackups.js). Todo con PIN.
// =========================================================================
const dailyBackups = new DailyBackups({
  getPayload: () => buildBackupPayload(appState),
  getTimeZone: () => appState.config.timeZone,
  cloud: googleSync,
  dataDir: path.join(__dirname, 'data')
});

app.get('/api/backups/daily', requireStudio, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const items = await dailyBackups.list();
    res.json({ ok: true, ...dailyBackups.status(), items });
  } catch (err) {
    res.status(502).json({ ok: false, ...dailyBackups.status(), items: [], error: `No se pudieron leer las fichas: ${err.message}` });
  }
});

app.post('/api/backups/daily/save', async (_req, res) => {
  try {
    const item = await dailyBackups.saveToday();
    res.json({ ok: true, item });
  } catch (err) {
    res.status(502).json({ ok: false, error: `No se pudo guardar la ficha: ${err.message}` });
  }
});

app.get('/api/backups/daily/:id/download', requireStudio, async (req, res) => {
  const id = String(req.params.id || '');
  if (!FICHA_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Ficha no válida.' });
  try {
    const payload = await dailyBackups.get(id);
    if (!payload) return res.status(404).json({ ok: false, error: 'Esa ficha ya no existe.' });
    delete payload.studioPin;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ficha-${id}.json"`);
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    return res.status(502).json({ ok: false, error: `No se pudo leer la ficha: ${err.message}` });
  }
});

app.post('/api/backups/daily/:id/restore', async (req, res) => {
  const id = String(req.params.id || '');
  if (!FICHA_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Ficha no válida.' });
  const parts = (Array.isArray(req.body?.parts) ? req.body.parts : []).filter((p) => RESTORE_PARTS.includes(p));
  if (!parts.length) return res.status(400).json({ ok: false, error: 'Elige qué quieres recuperar.' });
  try {
    const payload = await dailyBackups.get(id);
    if (!payload) return res.status(404).json({ ok: false, error: 'Esa ficha ya no existe.' });
    // Primero una copia de cómo está todo ahora (para poder deshacerlo); si no se puede guardar, no se toca nada
    const undo = await dailyBackups.saveBeforeRestore();
    applyBackupToState(appState, pickBackupParts(payload, parts, appState.config));
    persistAndSync();
    broadcastAllState();
    console.log(`[Fichas] Recuperada ${id} (${parts.join(', ')}); copia previa: ${undo?.id}`);
    return res.json({ ok: true, restored: parts, undo });
  } catch (err) {
    return res.status(502).json({ ok: false, error: `No se pudo recuperar: ${err.message}` });
  }
});

const recentLogs = [];
const detector = new TikTokFanClubDetector({ debug: DEBUG_EVENTS });

// =========================================================================
// HISTORIAL DE CADA LIVE: tops completos (de todo el LIVE) + lo que pasó, guardado en la cuenta
// =========================================================================
const liveHistory = new LiveHistory(() => appState, () => appState.config.timeZone);
// Tres "pendientes" separados: copiar los contadores al historial (en memoria, barato), avisar a la pestaña
// abierta (cada 2 s, casi en tiempo real) y guardar en disco + nube (cada 15 s, para no saturar Supabase).
let historyStale = false; // los contadores cambiaron y el historial en memoria aún no lo tiene
let historyUnsaved = false; // el historial cambió y aún no se guardó (disco + nube)
let historyUnshown = false; // el historial cambió y la pestaña Historial aún no se enteró
const HISTORY_SHOW_MS = 2000;
const HISTORY_SAVE_MS = 15000;
let historyOwnedId = ''; // LIVE que este servidor ya tiene en sus contadores (para no sumarlo dos veces)

function historyAccount() {
  return sanitizeHandle(detector.currentUsername || appState.config.tiktokUsername || '').toLowerCase();
}

/** Al conectar con el LIVE: continuar el mismo LIVE (reconexión o reinicio de Render) o empezar uno nuevo. */
function onLiveConnectedForHistory() {
  const account = historyAccount();
  if (!account) return;
  const now = Date.now();
  const latest = liveHistory.latestFor(account);
  if (latest && liveHistory.isOpen(latest, now)) {
    if (historyOwnedId !== latest.id) {
      // El servidor arrancó de cero (p. ej. Render reinició): recuperar los tops que ya llevaba este LIVE
      detector.seedLiveStats(latest);
      historyOwnedId = latest.id;
      console.log(`[Historial] Continuando el LIVE de @${account} del ${latest.date} (tops recuperados)`);
    }
  } else {
    // Pasaron más de 3 h desde el último LIVE: empieza uno nuevo con los tops en cero
    if (historyOwnedId) detector.resetLiveStats();
    const { record } = liveHistory.ensureSession(account, now);
    historyOwnedId = record.id;
    console.log(`[Historial] Nuevo LIVE de @${account} (${record.date})`);
  }
  historyUnsaved = true;
  historyUnshown = true;
}

function markHistoryActivity() {
  historyStale = true;
  historyUnsaved = true;
  historyUnshown = true;
}

/** LIVE en curso que este servidor está contando (o null si no hay ninguno). */
function currentHistoryRecord() {
  const latest = liveHistory.latestFor(historyAccount());
  return latest && latest.id === historyOwnedId && liveHistory.isOpen(latest) ? latest : null;
}

function addHistoryEvent(type, data) {
  try {
    if (String(data?.userId || '').startsWith('test-')) return; // pruebas del Studio: no van al historial
    const record = currentHistoryRecord();
    if (!record) return;
    const { userId, ...rest } = data || {};
    liveHistory.addEvent(record, type, rest);
    markHistoryActivity();
  } catch (err) {
    console.warn('[Historial] No se pudo anotar el evento:', err?.message || err);
  }
}

/** Copia los tops completos del LIVE al historial (solo en memoria). Devuelve el LIVE en curso o null. */
function syncHistorySnapshot() {
  const record = currentHistoryRecord();
  if (!record || !historyStale) return record;
  historyStale = false;
  const full = detector.getFullStats(100);
  if (full.totals.totalLikes || full.totals.totalCoins || full.totals.totalMessages) {
    liveHistory.snapshotStats(record, full);
  }
  return record;
}

/** Guarda el historial en disco y en la nube (cada 15 s, y al instante tras una batalla, un reinicio o un cambio de cuenta). */
function saveHistory() {
  if (!historyUnsaved) return;
  historyUnsaved = false;
  const record = syncHistorySnapshot();
  if (!record) return;
  const t = record.totals;
  if (!(t.likes || t.coins || t.messages || record.events.length)) return;
  persistAndSync();
}

/** Avisa a las pestañas Historial abiertas (cada 2 s si hubo algo nuevo): así el LIVE en curso se ve casi en tiempo real. */
function announceHistory() {
  if (!historyUnshown) return;
  historyUnshown = false;
  const record = syncHistorySnapshot();
  if (record) io.emit('history:changed', { id: record.id });
}
setInterval(saveHistory, HISTORY_SAVE_MS).unref?.();
setInterval(announceHistory, HISTORY_SHOW_MS).unref?.();

// =========================================================================
// SUPER FANS DEL CLUB: detectados por TikTok en el LIVE o agregados a mano (pestaña 💜 Super Fans)
// =========================================================================
function superFansList() {
  if (!Array.isArray(appState.superFans)) appState.superFans = [];
  return appState.superFans;
}

function emitSuperFans() {
  io.emit('superfans:update', superFansList());
}

/** Datos de la placa de un Super Fan para mostrarlo en pantalla (misma alerta que un Super Fan nuevo). */
async function superFanShowPayload(f) {
  const base = {
    userId: f.userId || '',
    username: f.username || '',
    nickname: f.nickname || f.username || 'SUPER FAN',
    avatarUrl: f.username ? `/api/avatar/${encodeURIComponent(f.username)}` : ''
  };
  return {
    id: `sf-show-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...base,
    avatarUrl: await resolveSafeLiveAvatar(base),
    kind: 'superfan',
    months: 1,
    level: 50,
    badgeText: 'VIP',
    label: 'SUPER FAN DEL CLUB',
    subtitle: 'SUPER FAN DEL CLUB',
    bannerText: '✦ SUPER FAN DEL CLUB ✦',
    tierLabel: 'SUPER FAN EXCLUSIVO · LIVE',
    footerText: '💜 ¡GRACIAS POR SER SUPER FAN! 💜'
  };
}

function pushLog(entry) {
  recentLogs.unshift(entry);
  if (recentLogs.length > 60) recentLogs.pop();
  io.emit('log', entry);
}

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

function getPublicConfig() {
  const { eulerApiKey, ...rest } = appState.config;
  return {
    ...DEFAULT_CONFIG,
    ...rest,
    hasEulerApiKey: Boolean(eulerApiKey)
  };
}

function emitGoogleStatus(baseUrl = '') {
  const st = googleSync.getPublicStatus(baseUrl);
  io.to('studio').emit('google:status', st);
  io.except('studio').emit('google:status', redactGoogleStatus(st));
}

function persistAndSync() {
  saveState(appState);
  dailyBackups.markDirty(); // la ficha de hoy se actualiza sola (cada 30 min si hubo cambios)
  if (googleSync.isLinked()) {
    googleSync.scheduleAutoPush(
      () => buildBackupPayload(appState),
      () => emitGoogleStatus()
    );
  }
}

function broadcastAllState() {
  refreshStudioSockets(); // un respaldo restaurado puede traer otro PIN
  io.emit('config:update', getPublicConfig());
  io.emit('mvps:update', appState.mvps);
  io.emit('excluded:update', appState.excludedHandles || []);
  io.emit('history:update', appState.history.slice(0, 20));
  io.emit('superfans:update', superFansList());
  emitGoogleStatus();
}

function removeDemoSamplesIfNeeded() {
  const hasRealAlready = appState.mvps.some((m) => !SAMPLE_MVP_IDS.has(m.id));
  if (!hasRealAlready) {
    appState.mvps = appState.mvps.filter((m) => !SAMPLE_MVP_IDS.has(m.id));
  }
}

function isExcludedHandle(handle) {
  const clean = sanitizeHandle(handle).toLowerCase();
  if (!clean) return false;
  return (appState.excludedHandles || []).includes(clean);
}

function findMvpIndexForFan(fan, cleanHandle) {
  const key = (cleanHandle || fan.nickname || '').toLowerCase();
  return appState.mvps.findIndex(
    (m) =>
      (cleanHandle && sanitizeHandle(m.username).toLowerCase() === cleanHandle.toLowerCase()) ||
      (m.username || '').toLowerCase() === key ||
      (fan.userId && m.id === `live-${fan.userId}`)
  );
}

// FOTO PERSONALIZADA: la streamer la sube con 📷 y se queda fija (aunque el LIVE, el botón 🔄 o un respaldo
// traigan otra) hasta que ella la quite con ↩; recién ahí vuelve a usarse la foto de TikTok.
const CUSTOM_PHOTO_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const CUSTOM_PHOTO_MAX_CHARS = 220000;

function hasCustomPhoto(m) {
  return Boolean(m) && m.customPhoto !== false && CUSTOM_PHOTO_RE.test(String(m.avatarUrl || ''));
}

// Foto de TikTok a la que se vuelve al quitar la personalizada (/api/avatar/<usuario> se recupera sola de TikTok)
function tiktokPhotoFallback(m) {
  if (SAMPLE_MVP_IDS.has(m?.id)) return ''; // los MVP de ejemplo no tienen cuenta real: vuelven a la inicial
  const handle = sanitizeHandle(m?.username || '').toLowerCase();
  if (handle) return `/api/avatar/${encodeURIComponent(handle)}`;
  return String(m?.tiktokAvatarUrl || '');
}

// Alertas de nivel, rankings y Top 3 de batalla: si la persona es un MVP con foto propia, se muestra esa
// (como dirección corta /api/mvp-photo/<id>, para no copiar la imagen entera en el historial)
function customPhotoUrlForUser(user) {
  if (!user) return '';
  const handle = sanitizeHandle(user.username || '').toLowerCase();
  const uid = user.userId ? String(user.userId) : '';
  const m = appState.mvps.find(
    (x) =>
      hasCustomPhoto(x) &&
      ((handle && sanitizeHandle(x.username).toLowerCase() === handle) || (uid && x.id === `live-${uid}`))
  );
  if (!m) return '';
  return `/api/mvp-photo/${encodeURIComponent(m.id)}?v=${encodeURIComponent(m.customPhotoAt || '1')}`;
}

// Cada chat/like/regalo de un fan Nv.30+ llega aquí. Sin este límite, cada evento descargaba su foto,
// escribía state.json y reiniciaba el carrusel del iPad (que se quedaba congelado en un solo MVP).
// Un MVP que ya está en la lista solo se refresca si subió de nivel o una vez cada 10 minutos (foto/nombre).
const LIVE_MVP_REFRESH_MS = 10 * 60 * 1000;
const liveMvpLastSync = new Map(); // handle/userId -> último refresco (ms)
const liveMvpInFlight = new Map(); // handle/userId -> nivel que se está guardando ahora mismo (descargando foto)
const liveMvpPhotoKey = new Map(); // handle/userId -> foto de TikTok que se guardó la última vez

/** Identifica la foto dentro de la dirección de TikTok (lo demás —servidor, tamaño, firma— cambia en cada evento). */
function livePhotoKey(url) {
  try {
    return new URL(url).pathname.split('/').pop().split('~')[0].replace(/\.(jpe?g|webp|png|image)$/i, '');
  } catch {
    return '';
  }
}

function liveMvpSyncKey(fan, cleanHandle) {
  return (cleanHandle || (fan.userId ? `id:${fan.userId}` : '') || fan.nickname || '').toLowerCase();
}

async function upsertMvpFromLive(fan) {
  const minLevel = Number(appState.config.autoPromoteMvpLevel || 30);
  if (!fan || fan.level < minLevel) return;

  const cleanHandle = sanitizeHandle(fan.username || '');
  // Si la streamer eliminó/bloqueó a esta persona, NO volver a meterla automáticamente!
  if (cleanHandle && isExcludedHandle(cleanHandle)) {
    return;
  }

  const syncKey = liveMvpSyncKey(fan, cleanHandle);
  const fanLevel = Number(fan.level);
  // Ya se está guardando a este fan (p. ej. descargando su foto) con este nivel o uno mayor -> ignorar el evento repetido
  const inFlightLevel = liveMvpInFlight.get(syncKey);
  if (inFlightLevel !== undefined && fanLevel <= inFlightLevel) return;

  const knownIdx = findMvpIndexForFan(fan, cleanHandle);
  if (knownIdx >= 0) {
    const leveledUp = fanLevel > Number(appState.mvps[knownIdx].level || 0);
    const lastSync = liveMvpLastSync.get(syncKey) || 0;
    // Si todavía no tiene su foto del LIVE guardada, se intenta cada minuto (no cada 10) mientras siga en el LIVE
    const missingPhoto = cleanHandle && fan.avatarUrl && !hasCustomPhoto(appState.mvps[knownIdx]) && !hasLivePhoto(cleanHandle);
    // Cambió su foto en TikTok: se actualiza ya, sin esperar los 10 min ni a que quede en un top
    const photoKey = livePhotoKey(fan.avatarUrl);
    const changedPhoto = Boolean(photoKey && liveMvpPhotoKey.has(syncKey) && liveMvpPhotoKey.get(syncKey) !== photoKey);
    const waitMs = missingPhoto || changedPhoto ? LIVE_PHOTO_MISSING_RETRY_MS : LIVE_MVP_REFRESH_MS;
    if (!leveledUp && Date.now() - lastSync < waitMs) return;
  }

  liveMvpLastSync.set(syncKey, Date.now());
  if (liveMvpLastSync.size > 500) {
    const oldestKey = liveMvpLastSync.keys().next().value;
    if (oldestKey !== undefined) {
      liveMvpLastSync.delete(oldestKey);
      liveMvpPhotoKey.delete(oldestKey);
    }
  }
  if (livePhotoKey(fan.avatarUrl)) liveMvpPhotoKey.set(syncKey, livePhotoKey(fan.avatarUrl));

  liveMvpInFlight.set(syncKey, fanLevel);
  try {
    await applyLiveMvpUpsert(fan, cleanHandle);
  } finally {
    if (liveMvpInFlight.get(syncKey) === fanLevel) liveMvpInFlight.delete(syncKey);
  }
}

// =========================================================================
// FOTOS DEL LIVE QUE NO SE PIERDEN
// La foto que llega en el LIVE se guarda en disco, pero Render borra el disco en cada reinicio y hay perfiles
// que TikTok no deja ver sin iniciar sesión (ej. @lex_sempiternal con "limitación de espectadores"): ahí la foto
// no se podía volver a bajar. Ahora se guarda también una copia chica en el estado y en el respaldo de la cuenta.
// =========================================================================
const LIVE_PHOTO_MAX_BYTES = 64 * 1024;
const LIVE_PHOTO_MISSING_RETRY_MS = 60 * 1000;

function livePhotosMap() {
  if (!appState.livePhotos || typeof appState.livePhotos !== 'object') appState.livePhotos = {};
  return appState.livePhotos;
}

/**
 * Guarda (o actualiza) la copia de la foto de este @: la que ya quedó en disco o, si esa es muy pesada
 * (la grande de 720 px), la mediana del mismo evento del LIVE. true si cambió algo.
 */
async function rememberLivePhoto(handle, smallRemoteUrl = '') {
  const key = sanitizeHandle(handle).toLowerCase();
  if (!key) return false;
  let dataUrl = readCachedAvatarDataUrl(key, LIVE_PHOTO_MAX_BYTES);
  if (!dataUrl && smallRemoteUrl) dataUrl = await fetchAvatarDataUrl(smallRemoteUrl, LIVE_PHOTO_MAX_BYTES);
  if (!dataUrl) return false;
  const map = livePhotosMap();
  if (map[key]?.dataUrl === dataUrl) return false;
  map[key] = { dataUrl, at: Date.now() };
  // Solo se guardan las de los MVP que siguen en la lista (y como mucho 120)
  const mvpHandles = new Set(appState.mvps.map((m) => sanitizeHandle(m.username || '').toLowerCase()).filter(Boolean));
  mvpHandles.add(key);
  for (const k of Object.keys(map)) if (!mvpHandles.has(k)) delete map[k];
  appState.livePhotos = sanitizeLivePhotos(map);
  return true;
}

function hasLivePhoto(handle) {
  const key = sanitizeHandle(handle || '').toLowerCase();
  return Boolean(key && livePhotosMap()[key]?.dataUrl);
}

/** Si la foto de este @ no está en disco pero sí guardada del LIVE, la vuelve a escribir. Devuelve la ruta o null. */
function restoreLivePhoto(handle) {
  const key = sanitizeHandle(handle || '').toLowerCase();
  const saved = key ? livePhotosMap()[key] : null;
  if (!saved?.dataUrl) return null;
  return restoreCachedAvatar(key, saved.dataUrl);
}

async function applyLiveMvpUpsert(fan, cleanHandle) {
  removeDemoSamplesIfNeeded();

  // Cachear la foto real del LIVE en disco para que funcione CORS-free y offline
  let resolvedAvatar = '';
  if (cleanHandle && fan.avatarUrl && fan.avatarUrl.startsWith('http')) {
    resolvedAvatar = await cacheAvatarImage(cleanHandle, fan.avatarUrl);
    if (resolvedAvatar) await rememberLivePhoto(cleanHandle, fan.avatarSmallUrl || '');
  }
  if (!resolvedAvatar && cleanHandle) {
    resolvedAvatar = `/api/avatar/${encodeURIComponent(cleanHandle.toLowerCase())}`;
  } else if (!resolvedAvatar && fan.avatarUrl && fan.avatarUrl.startsWith('http')) {
    resolvedAvatar = `/api/avatar-proxy?url=${encodeURIComponent(fan.avatarUrl)}`;
  }

  const existingIdx = findMvpIndexForFan(fan, cleanHandle);

  const existingMvp = existingIdx >= 0 ? appState.mvps[existingIdx] : null;
  const keepCustomPhoto = hasCustomPhoto(existingMvp);

  const nextLevel = Math.min(50, Math.max(1, Number(fan.level)));
  const entry = {
    id: existingIdx >= 0 ? appState.mvps[existingIdx].id : (fan.userId ? `live-${fan.userId}` : `live-${Date.now()}`),
    nickname: fan.nickname || cleanHandle || 'MVP Fan',
    username: cleanHandle || fan.username || '',
    level: existingIdx >= 0 ? Math.max(appState.mvps[existingIdx].level || 0, nextLevel) : nextLevel,
    avatarUrl: keepCustomPhoto
      ? existingMvp.avatarUrl
      : resolvedAvatar || (existingIdx >= 0 ? appState.mvps[existingIdx].avatarUrl : ''),
    ...(keepCustomPhoto ? { tiktokAvatarUrl: resolvedAvatar || existingMvp.tiktokAvatarUrl || '' } : {}),
    clubName: fan.clubName || appState.config.clubTitle || 'CLUB DE FANS',
    source: existingIdx >= 0 && appState.mvps[existingIdx].source === 'manual' ? 'hybrid' : 'live',
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    appState.mvps[existingIdx] = { ...appState.mvps[existingIdx], ...entry };
  } else {
    appState.mvps.unshift(entry);
    addHistoryEvent('mvp', { nickname: entry.nickname, username: entry.username, level: entry.level });
  }

  appState.mvps.sort((a, b) => b.level - a.level);
  if (appState.mvps.length > 60) appState.mvps = appState.mvps.slice(0, 60);
  persistAndSync();
  io.emit('mvps:update', appState.mvps);
}

detector.on('status', (status) => {
  io.emit('tiktok:status', status);
  if (status?.status === 'connected') onLiveConnectedForHistory();
});

detector.on('log', (entry) => {
  pushLog(entry);
});

detector.on('highLevelFan', (fan) => {
  upsertMvpFromLive(fan).catch(() => {});
});

detector.on('levelUp', async (event) => {
  if (!event.isTest) addHistoryEvent('levelup', { userId: event.userId, nickname: event.nickname, username: event.username, level: event.level });
  // Asegurar foto CORS-safe también en alertas en tiempo real
  const cleanHandle = sanitizeHandle(event.username || '');
  let safeAvatar = event.avatarUrl || '';
  const ownPhoto = customPhotoUrlForUser(event);
  if (ownPhoto) {
    safeAvatar = ownPhoto;
  } else if (safeAvatar && safeAvatar.startsWith('http')) {
    if (cleanHandle) {
      const cached = await cacheAvatarImage(cleanHandle, safeAvatar);
      safeAvatar = cached || `/api/avatar-proxy?url=${encodeURIComponent(safeAvatar)}`;
    } else {
      safeAvatar = `/api/avatar-proxy?url=${encodeURIComponent(safeAvatar)}`;
    }
  }
  const enrichedEvent = { ...event, avatarUrl: safeAvatar };

  appState.history.unshift(enrichedEvent);
  if (appState.history.length > 50) appState.history.pop();
  persistAndSync();

  if (!event.isTest && event.level >= Number(appState.config.autoPromoteMvpLevel || 30)) {
    await upsertMvpFromLive(event);
  }

  io.emit('fanclub:levelup', enrichedEvent);
  io.emit('history:update', appState.history.slice(0, 20));
});

async function resolveSafeLiveAvatar(user) {
  const ownPhoto = customPhotoUrlForUser(user);
  if (ownPhoto) return ownPhoto;
  const cleanHandle = sanitizeHandle(user?.username || '');
  const rawUrl = String(user?.avatarUrl || '');
  if (rawUrl.startsWith('/api/avatar')) return rawUrl;
  if (rawUrl && rawUrl.startsWith('http')) {
    if (cleanHandle) {
      const cached = await cacheAvatarImage(cleanHandle, rawUrl);
      if (cached) return cached;
    }
    return `/api/avatar-proxy?url=${encodeURIComponent(rawUrl)}`;
  }
  return '';
}

// La batalla a veces solo trae el apodo. Si esa persona ya está en la lista de MVP o de Super Fans se usa su @ real:
// así salen su foto propia y su Ascenso, y no los de alguien «desconocido».
function withKnownHandle(u) {
  const low = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();
  const handle = low(u?.username);
  if (!u || appState.mvps.some((m) => low(m.username) === handle) || appState.config.levelScenes?.[handle]) return u;
  const uid = String(u.userId || '');
  let known = uid ? appState.mvps.find((m) => m.id === `live-${uid}`) || superFansList().find((f) => String(f.userId || '') === uid) : null;
  if (!known && handle === low(u.nickname)) {
    const same = appState.mvps.filter((m) => low(m.nickname) === handle);
    if (same.length === 1) known = same[0]; // con dos apodos iguales no se adivina
  }
  return known?.username ? { ...u, username: known.username } : u;
}

function formatMetricNumber(n) {
  return Number(n || 0).toLocaleString('es-MX');
}

function buildShowcaseItems(category, rawList, count = 3) {
  const take = Math.max(1, Math.min(3, Number(count) || 3));
  const sliced = (rawList || []).slice(0, take).map((u, idx) => ({
    ...u,
    rank: idx + 1
  }));
  // Orden ascendente de suspenso: #3 -> #2 -> #1 (o solo #1 si count === 1)
  const ordered = sliced.slice().reverse();

  const metaByCat = {
    battle: {
      unit: 'PTS',
      bannerFor: (r) => (r === 1 ? '👑 MVP #1 DE LA BATALLA 👑' : r === 2 ? '🥈 TOP #2 DE LA BATALLA' : '🥉 TOP #3 DE LA BATALLA'),
      tierLabel: 'BATALLA PK · TOP MVP'
    },
    donors: {
      unit: 'MONEDAS',
      bannerFor: (r) => (r === 1 ? '💎 TOP #1 DONADOR DEL LIVE 💎' : r === 2 ? '💎 TOP #2 DONADOR DEL LIVE' : '💎 TOP #3 DONADOR DEL LIVE'),
      tierLabel: 'TOP DONADORES DEL MOMENTO'
    },
    taptap: {
      unit: 'TAPS',
      bannerFor: (r) => (r === 1 ? '❤️ TOP #1 TAP TAP DEL LIVE ❤️' : r === 2 ? '❤️ TOP #2 TAP TAP DEL LIVE' : '❤️ TOP #3 TAP TAP DEL LIVE'),
      tierLabel: 'RANKING TAP TAP EN VIVO'
    },
    chat: {
      unit: 'MSJS',
      bannerFor: (r) => (r === 1 ? '💬 TOP #1 MÁS ACTIVO DEL CHAT 💬' : r === 2 ? '💬 TOP #2 MÁS ACTIVO DEL CHAT' : '💬 TOP #3 MÁS ACTIVO DEL CHAT'),
      tierLabel: 'MÁS ACTIVOS DEL CHAT'
    }
  };
  const meta = metaByCat[category] || metaByCat.donors;

  return ordered.map((u) => {
    const rank = u.rank;
    // Escalado progresivo de calidad 3D + animaciones más épicas del #3 al #1!
    const visualLevel = rank === 1 ? 50 : rank === 2 ? 42 : 34;
    return {
      id: `${category}-${rank}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category,
      rank,
      totalInSequence: ordered.length,
      nickname: u.nickname || u.username || `TOP #${rank}`,
      username: u.username || '',
      avatarUrl: u.avatarUrl || '',
      score: Number(u.score || 0),
      level: visualLevel,
      badgeText: `#${rank}`,
      subtitle: `${formatMetricNumber(u.score)} ${meta.unit}`,
      bannerText: meta.bannerFor(rank),
      tierLabel: meta.tierLabel,
      footerText: `${rank === 1 ? '👑 #1' : rank === 2 ? '🥈 #2' : '🥉 #3'}  ·  ${formatMetricNumber(u.score)} ${meta.unit}`
    };
  });
}

function getDemoRankingList(category) {
  if (category === 'battle') {
    return [
      { nickname: 'VALERIA MOON', username: 'valeriamoon', score: 24800, avatarUrl: '' },
      { nickname: 'MATEO REX', username: 'mateorex_live', score: 15300, avatarUrl: '' },
      { nickname: 'SOFIA NOVA', username: 'sofianova', score: 9450, avatarUrl: '' }
    ];
  }
  if (category === 'donors') {
    return [
      { nickname: 'ALEXANDER VIP', username: 'alexandervip', score: 18500, avatarUrl: '' },
      { nickname: 'CAMILA STAR', username: 'camilastar', score: 9200, avatarUrl: '' },
      { nickname: 'LUCAS GOLD', username: 'lucasgold', score: 4800, avatarUrl: '' }
    ];
  }
  if (category === 'taptap') {
    return [
      { nickname: 'LUNA TURBO', username: 'lunaturbo', score: 19420, avatarUrl: '' },
      { nickname: 'DIEGO FLASH', username: 'diegoflash', score: 12850, avatarUrl: '' },
      { nickname: 'MIA SPARK', username: 'miaspark', score: 8340, avatarUrl: '' }
    ];
  }
  return [
    { nickname: 'SANTI CHAT', username: 'santichat', score: 214, avatarUrl: '' },
    { nickname: 'ELENA LIVE', username: 'elenalive', score: 168, avatarUrl: '' },
    { nickname: 'MARCO HYPE', username: 'marcohype', score: 119, avatarUrl: '' }
  ];
}

async function emitLiveRankingSequence(category, { count = 3, simulate = false, source = 'studio', battleScores = null } = {}) {
  const stats = detector.getLiveStats();
  let raw = [];
  if (simulate) {
    raw = getDemoRankingList(category);
  } else if (category === 'battle') {
    raw = stats.battle.active && stats.battle.currentTop3.length > 0
      ? stats.battle.currentTop3
      : stats.battle.lastTop3;
  } else if (category === 'donors') {
    raw = stats.topDonors;
  } else if (category === 'taptap') {
    raw = stats.topTappers;
  } else if (category === 'chat') {
    raw = stats.topChatters;
  }

  if (!raw || raw.length === 0) {
    const labelMap = {
      battle: 'batalla PK',
      donors: 'donadores',
      taptap: 'Tap Tap',
      chat: 'chat activo'
    };
    const msg = `Aún no hay datos reales de ${labelMap[category] || category} en este LIVE.`;
    if (source === 'voice') {
      io.emit('voice:feedback', { ok: false, message: msg });
    }
    return { ok: false, empty: true, error: msg };
  }

  const enriched = await Promise.all(
    raw.slice(0, Math.max(1, Math.min(3, Number(count) || 3))).map(withKnownHandle).map(async (u) => ({
      ...u,
      avatarUrl: await resolveSafeLiveAvatar(u)
    }))
  );

  const items = buildShowcaseItems(category, enriched, count);
  const payload = {
    id: `seq-${category}-${Date.now()}`,
    category,
    count: items.length,
    simulate: Boolean(simulate),
    source,
    battleScores,
    items,
    timestamp: new Date().toISOString()
  };

  io.emit('showcase:sequence', payload);
  if (!simulate) {
    addHistoryEvent('show', { category, source, names: items.slice().reverse().map((it) => it.nickname || it.username) });
  }
  return { ok: true, payload };
}

detector.on('liveStats', (stats) => {
  io.emit('live:stats', stats);
  markHistoryActivity();
});

// Se va a leer OTRA cuenta: guardar antes lo que llevaba el LIVE anterior
detector.on('liveStatsWillReset', () => {
  historyStale = true;
  historyUnsaved = true;
  saveHistory();
});

// Límite de espera por foto al armar el Top 3: si una foto tarda, se muestra igual con la foto por proxy
const BATTLE_AVATAR_WAIT_MS = 3500;

async function resolveBattleAvatarQuick(u) {
  const fallback = String(u?.avatarUrl || '').startsWith('http')
    ? `/api/avatar-proxy?url=${encodeURIComponent(u.avatarUrl)}`
    : String(u?.avatarUrl || '');
  try {
    return await Promise.race([
      resolveSafeLiveAvatar(u),
      new Promise((resolve) => setTimeout(() => resolve(fallback), BATTLE_AVATAR_WAIT_MS))
    ]);
  } catch {
    return fallback;
  }
}

detector.on('battleFinished', async (battlePayload) => {
  // Este manejador es async: cualquier error aquí sin capturar tumbaría el servidor entero en pleno LIVE
  try {
    if (appState.config.autoBattleTop3 === false) {
      detector.logDebug('[PK] Top 3 automático desactivado en el Studio: no se envía a la pantalla');
      return;
    }
    if (battlePayload?.top3?.length) {
      addHistoryEvent('battle', {
        hostScore: battlePayload.hostScore,
        rivalScore: battlePayload.rivalScore,
        top3: battlePayload.top3
      });
      saveHistory();
    }
    if (!battlePayload?.top3?.length) return;
    await emitBattleTop3(battlePayload);
  } catch (err) {
    detector.logDebug(`⚠️ No se pudo enviar el Top 3 de la batalla: ${err?.message || err}`);
  }
});

async function emitBattleTop3(battlePayload) {
  const enriched = await Promise.all(
    battlePayload.top3.slice(0, 3).map(withKnownHandle).map(async (u) => ({
      ...u,
      avatarUrl: await resolveBattleAvatarQuick(u)
    }))
  );
  const items = buildShowcaseItems('battle', enriched, 3);
  const clients = io.engine?.clientsCount ?? 0;
  detector.logDebug(`[PK] Top 3 de la batalla enviado a ${clients} pantalla(s): ${items.map((it) => it.nickname || it.username).join(' · ')}`);
  io.emit('showcase:sequence', {
    id: `battle-auto-${Date.now()}`,
    category: 'battle',
    count: items.length,
    simulate: false,
    source: 'auto-battle',
    battleScores: {
      hostScore: battlePayload.hostScore || 0,
      rivalScore: battlePayload.rivalScore || 0
    },
    items,
    timestamp: battlePayload.timestamp || new Date().toISOString()
  });
}

detector.on('subscriberAlert', async (subEvent) => {
  addHistoryEvent('sub', { userId: subEvent.userId, kind: subEvent.kind, nickname: subEvent.nickname, username: subEvent.username });
  if (subEvent.kind === 'superfan') {
    const { created } = upsertSuperFan(superFansList(), subEvent, 'nuevo');
    if (created) console.log(`[Super Fans] Guardado @${subEvent.username || subEvent.userId} (detectado en el LIVE)`);
    persistAndSync();
    emitSuperFans();
  }
  if (!appState.config.enableSubscriberAlerts) return;
  const safeAvatar = await resolveSafeLiveAvatar(subEvent);
  const isSuper = subEvent.kind === 'superfan';
  const enriched = {
    ...subEvent,
    avatarUrl: safeAvatar,
    level: isSuper ? 50 : 45,
    badgeText: isSuper ? 'VIP' : 'SUB',
    subtitle: subEvent.label || (isSuper ? 'NUEVO SUPER FAN' : 'NUEVO SUSCRIPTOR'),
    bannerText: isSuper ? '✦ ¡NUEVO SUPER FAN! ✦' : '★ ¡NUEVO SUSCRIPTOR! ★',
    tierLabel: isSuper ? 'SUPER FAN EXCLUSIVO · LIVE' : 'SUSCRIPCIÓN DEL CANAL · LIVE',
    footerText: subEvent.months > 1 ? `★ ${subEvent.months} MESES APOYANDO ★` : '★ ¡BIENVENIDO AL EQUIPO VIP! ★'
  };
  io.emit('fanclub:subscriber', enriched);
});

// =========================================================================
// HEALTHCHECK, VERSIÓN Y AUTO-ACTUALIZACIÓN
// =========================================================================
app.get('/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy', buildId: versionInfo.buildId });
});

// Super Fans (pestaña 💜 Super Fans del Studio)
app.get('/api/superfans', (_req, res) => {
  res.json({ ok: true, superFans: superFansList() });
});

app.post('/api/superfans', async (req, res) => {
  const handle = sanitizeHandle(req.body?.username || '').toLowerCase();
  if (!handle) return res.status(400).json({ ok: false, error: 'Escribe el @usuario de TikTok del Super Fan.' });
  const customNick = String(req.body?.nickname || '').trim();
  const profile = await lookupTikTokProfile(handle).catch(() => ({ found: false }));
  const nickname = Array.from(customNick || profile?.nickname || handle).slice(0, 40).join('');
  const { entry, created } = upsertSuperFan(superFansList(), { username: handle, nickname }, 'manual');
  persistAndSync();
  emitSuperFans();
  res.json({ ok: true, created, entry, profileFound: Boolean(profile?.found), superFans: superFansList() });
});

app.delete('/api/superfans/:id', (req, res) => {
  const list = superFansList();
  const idx = list.findIndex((f) => f.id === req.params.id);
  if (idx < 0) return res.status(404).json({ ok: false, error: 'Ese Super Fan ya no está en la lista.' });
  list.splice(idx, 1);
  persistAndSync();
  emitSuperFans();
  res.json({ ok: true, superFans: list });
});

// Mostrar en pantalla un Super Fan (id) o todos (all: true, los 10 más recientes)
app.post('/api/superfans/show', async (req, res) => {
  const list = superFansList();
  const picked = req.body?.all ? list.slice(0, 10) : list.filter((f) => f.id === req.body?.id);
  if (picked.length === 0) {
    return res.status(404).json({ ok: false, error: req.body?.all ? 'Todavía no hay Super Fans guardados.' : 'Ese Super Fan ya no está en la lista.' });
  }
  for (const f of picked) io.emit('fanclub:subscriber', await superFanShowPayload(f));
  addHistoryEvent('show', { category: 'superfan', source: 'studio', names: picked.slice(0, 3).map((f) => f.nickname) });
  res.json({ ok: true, count: picked.length });
});

// Mostrar AHORA la placa de un MVP en todas las pantallas (botón 📺 de la pestaña MVPs)
app.post('/api/mvps/:id/show', (req, res) => {
  const m = appState.mvps.find((x) => x.id === req.params.id);
  if (!m) return res.status(404).json({ ok: false, error: 'Ese MVP ya no está en la lista.' });
  if (appState.config.isPoweredOn === false) {
    return res.status(409).json({ ok: false, error: 'La pantalla está apagada. Enciéndela primero.' });
  }
  if (appState.config.showMvpDefault === false) {
    return res.status(409).json({ ok: false, error: 'Los MVP están ocultos. Activa "Mostrar MVPs" en la pestaña 3D.' });
  }
  io.emit('showcase:show-mvp', { id: m.id });
  res.json({ ok: true, nickname: m.nickname });
});

// Mostrar AHORA el Ascenso Legendario de un MVP (o una Placa de Estudio, si no tiene) en todas las pantallas: pestaña «MVP» de la pantalla
app.post('/api/mvps/:id/ascenso', (req, res) => {
  const m = appState.mvps.find((x) => x.id === req.params.id);
  if (!m) return res.status(404).json({ ok: false, error: 'Ese MVP ya no está en la lista.' });
  if (appState.config.isPoweredOn === false) {
    return res.status(409).json({ ok: false, error: 'La pantalla está apagada. Enciéndela primero.' });
  }
  const scene = String(req.body?.scene || ''), plate = String(req.body?.plate || '');
  io.emit('showcase:show-ascenso', { id: m.id, sceneId: SCENE_IDS.includes(scene) ? scene : '', plateId: PLATE_IDS.includes(plate) ? plate : '' });
  res.json({ ok: true, nickname: m.nickname });
});

// Historial de LIVES (pestaña 📅 Historial del Studio)
app.get('/api/history', (_req, res) => {
  syncHistorySnapshot();
  res.json({ ok: true, account: historyAccount(), currentId: currentHistoryRecord()?.id || '', sessions: liveHistory.summaries() });
});

app.get('/api/history/:id', (req, res) => {
  if (currentHistoryRecord()?.id === req.params.id) syncHistorySnapshot();
  const record = liveHistory.get(req.params.id);
  if (!record) return res.status(404).json({ ok: false, error: 'Ese LIVE no está en el historial.' });
  res.json({ ok: true, record: { ...record, isOpen: liveHistory.isOpen(record) } });
});

app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({ ok: true, ...versionInfo });
});

app.get('/api/status', (req, res) => {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const baseUrl = `${proto}://${req.headers['x-forwarded-host'] || req.get('host')}`;
  res.json({
    ok: true,
    version: versionInfo,
    tiktok: detector.getState(),
    config: getPublicConfig(),
    mvps: appState.mvps,
    excludedHandles: appState.excludedHandles || [],
    customPlaques: appState.customPlaques || {},
    history: appState.history.slice(0, 20),
    logs: recentLogs.slice(0, 30),
    liveStats: detector.getLiveStats(),
    google: googleStatusFor(req.headers, baseUrl),
    localUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`)
  });
});

// =========================================================================
// AVATARES DE TIKTOK AUTOMÁTICOS Y CORS-FREE (AUTO-RECUPERABLES)
// =========================================================================
app.get('/api/tiktok/profile', requireStudio, async (req, res) => {
  const handle = sanitizeHandle(req.query.username || '');
  if (!handle) {
    return res.status(400).json({ ok: false, error: 'Escribe un @usuario de TikTok válido.' });
  }
  const profile = await lookupTikTokProfile(handle);
  res.json({ ok: true, profile });
});

app.get('/api/avatar/:handle', async (req, res) => {
  const handle = sanitizeHandle(req.params.handle || '').toLowerCase();
  if (!handle) return res.status(404).end();

  let filePath = getCachedAvatarPath(handle);
  // Tras un reinicio de Render: la copia de la foto que llegó en el LIVE (no hace falta pedírsela a TikTok)
  if (!filePath) filePath = restoreLivePhoto(handle);
  // ?cache=1 (listas largas como el Historial): solo fotos ya guardadas, sin pedirle cientos de perfiles a TikTok
  if (!filePath && req.query.cache === '1') return res.status(404).end();
  // Si no está en caché local (ej. tras restaurar desde Google Drive o reiniciar Render), la recupera sola de TikTok!
  if (!filePath) {
    await lookupTikTokProfile(handle);
    filePath = getCachedAvatarPath(handle);
  }
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).end();
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  return res.sendFile(filePath);
});

app.get('/api/mvp-photo/:id', (req, res) => {
  const m = appState.mvps.find((x) => x.id === req.params.id);
  if (!hasCustomPhoto(m)) return res.status(404).end();
  const match = String(m.avatarUrl).match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/);
  if (!match) return res.status(404).end();
  res.setHeader('Content-Type', `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Access-Control-Allow-Origin', '*');
  return res.send(Buffer.from(match[2], 'base64'));
});

app.get('/api/avatar-proxy', async (req, res) => {
  const url = String(req.query.url || '');
  return proxyAvatarRequest(url, res);
});

// =========================================================================
// PLACAS PERSONALIZADAS, ENCENDIDO Y CONFIGURACIÓN
// =========================================================================
app.post('/api/plaques/:slot', (req, res) => {
  const slot = String(req.params.slot || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const dataUrl = req.body?.dataUrl;
  if (!slot || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return res.status(400).json({ ok: false, error: 'Imagen inválida. Sube un PNG o JPG.' });
  }
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);
  if (!match) {
    return res.status(400).json({ ok: false, error: 'Formato de imagen no soportado.' });
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const fileName = `plaque-tier-${slot}.${ext}`;
  const fullPath = path.join(PLAQUES_DIR, fileName);

  for (const oldExt of ['png', 'jpg', 'webp']) {
    const p = path.join(PLAQUES_DIR, `plaque-tier-${slot}.${oldExt}`);
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch { /* noop */ }
    }
  }

  fs.writeFileSync(fullPath, Buffer.from(match[2], 'base64'));
  appState.customPlaques = appState.customPlaques || {};
  appState.customPlaques[slot] = `/plaques/${fileName}?v=${Date.now()}`;
  persistAndSync();
  io.emit('plaques:update', appState.customPlaques);
  res.json({ ok: true, customPlaques: appState.customPlaques });
});

app.delete('/api/plaques/:slot', (req, res) => {
  const slot = String(req.params.slot || '').replace(/[^a-zA-Z0-9_-]/g, '');
  for (const oldExt of ['png', 'jpg', 'webp']) {
    const p = path.join(PLAQUES_DIR, `plaque-tier-${slot}.${oldExt}`);
    if (fs.existsSync(p)) {
      try { fs.unlinkSync(p); } catch { /* noop */ }
    }
  }
  if (appState.customPlaques) delete appState.customPlaques[slot];
  persistAndSync();
  io.emit('plaques:update', appState.customPlaques || {});
  res.json({ ok: true, customPlaques: appState.customPlaques || {} });
});

app.post('/api/power', async (req, res) => {
  const on = Boolean(req.body?.on);
  appState.config.isPoweredOn = on;
  persistAndSync();
  io.emit('config:update', getPublicConfig());

  if (on) {
    if (appState.config.autoConnect && appState.config.tiktokUsername) {
      try {
        await detector.connect(appState.config.tiktokUsername, appState.config.eulerApiKey, {
          autoRetry: true
        });
      } catch {
        // Estado de error / waiting_live ya emitido
      }
    }
  } else {
    await detector.disconnect();
  }

  res.json({ ok: true, config: getPublicConfig(), tiktok: detector.getState() });
});

const VALID_ANIMATIONS = new Set([
  'random',
  'favorites-random',
  'capsule-tarot-reveal',
  'capsule-assembly',
  'capsule-vault-flip',
  'capsule-wing-bloom',
  'capsule-prism-orbit',
  'capsule-lunar-eclipse',
  'capsule-card-deal',
  'capsule-laser-scan',
  'holo-flip',
  'double-coin-spin',
  'eclipse-reveal',
  'meteor-slam',
  'royal-ascend',
  'vortex-summon',
  'tumble-flip',
  'dimensional-warp',
  'pendulum-hero',
  'divine-drop',
  'prism-impact',
  'portal-reveal',
  'curtain-sweep'
]);
const VALID_MVP_TRANSITIONS = new Set([
  'auto-variety',
  'favorites-variety',
  'tarot-flip',
  'coin-swap',
  'orbit-swap',
  'tumble-tarot',
  'vault-slide',
  'pendulum-flip',
  'zoom-tarot',
  'spiral-vortex',
  'curtain-flip',
  'royal-levitate',
  'portal-reveal'
]);
const VALID_COLLECTIONS = new Set(['plaques', 'capsules']);
// Configuración exclusiva por modelo (animaciones, favoritas, estilos 3D). MVPs, cuenta TikTok y Google Drive SIEMPRE son compartidos!
const PRESET_KEYS = [
  'fontFamily',
  'textFinish',
  'nameColor',
  'animationStyle',
  'mvpTransitionStyle',
  'favoriteAnimations',
  'favoriteMvpTransitions',
  'accentOverride',
  'smokeColor',
  'plaqueScale',
  'textDepth',
  'textScale',
  'vfxIntensity',
  'motionSpeed'
];
const VALID_FONTS = new Set(['Cinzel', 'Orbitron', 'BebasNeue', 'Montserrat', 'PlayfairDisplay', 'Bebas Neue', 'Playfair Display', 'Syne']);
const SCENE_IDS = SCENES.map((x) => x.id);
const MAX_PERSONAL_DESIGNS = 300;

function setPersonalDesign(key, entry, allowed) {
  const user = String(entry?.user || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._-]{1,64}$/.test(user) || user === '__proto__') return;
  const map = { ...(appState.config[key] || {}) };
  delete map[user];
  if (allowed.includes(entry.design)) map[user] = entry.design;
  const names = Object.keys(map);
  for (const old of names.slice(0, Math.max(0, names.length - MAX_PERSONAL_DESIGNS))) delete map[old];
  appState.config[key] = map;
}
const VALID_FINISHES = new Set(['auto', 'gold', 'chrome', 'holo', 'neon', 'custom']);

app.post('/api/config', (req, res) => {
  const body = req.body || {};

  // Cambio de colección visual con memoria independiente por colección!
  if (typeof body.activeCollection === 'string' && VALID_COLLECTIONS.has(body.activeCollection)) {
    const prevCol = appState.config.activeCollection || 'plaques';
    const nextCol = body.activeCollection;
    if (prevCol !== nextCol) {
      appState.config.collectionPresets = appState.config.collectionPresets || structuredClone(DEFAULT_CONFIG.collectionPresets);
      // Guardar configuración actual de la colección que dejamos
      appState.config.collectionPresets[prevCol] = appState.config.collectionPresets[prevCol] || {};
      for (const k of PRESET_KEYS) {
        appState.config.collectionPresets[prevCol][k] = appState.config[k];
      }
      // Cargar configuración guardada de la nueva colección
      const targetPreset = {
        ...DEFAULT_CONFIG.collectionPresets[nextCol],
        ...(appState.config.collectionPresets[nextCol] || {})
      };
      for (const k of PRESET_KEYS) {
        if (targetPreset[k] !== undefined && body[k] === undefined) {
          appState.config[k] = targetPreset[k];
        }
      }
      appState.config.activeCollection = nextCol;
    }
  }

  if (typeof body.tiktokUsername === 'string') {
    appState.config.tiktokUsername = body.tiktokUsername.trim().replace(/^@/, '');
  }
  if (typeof body.eulerApiKey === 'string' && body.eulerApiKey.trim() !== '') {
    appState.config.eulerApiKey = body.eulerApiKey.trim();
  }
  if (typeof body.clubTitle === 'string' && body.clubTitle.trim() !== '') {
    appState.config.clubTitle = body.clubTitle.trim().slice(0, 40);
  }
  if (typeof body.animationStyle === 'string' && VALID_ANIMATIONS.has(body.animationStyle)) {
    appState.config.animationStyle = body.animationStyle;
  }
  if (typeof body.mvpTransitionStyle === 'string' && VALID_MVP_TRANSITIONS.has(body.mvpTransitionStyle)) {
    appState.config.mvpTransitionStyle = body.mvpTransitionStyle;
  }
  if (Array.isArray(body.favoriteAnimations)) {
    appState.config.favoriteAnimations = [...new Set(
      body.favoriteAnimations.filter((x) => typeof x === 'string' && VALID_ANIMATIONS.has(x) && x !== 'random' && x !== 'favorites-random')
    )];
  }
  if (Array.isArray(body.favoriteMvpTransitions)) {
    appState.config.favoriteMvpTransitions = [...new Set(
      body.favoriteMvpTransitions.filter((x) => typeof x === 'string' && VALID_MVP_TRANSITIONS.has(x) && x !== 'auto-variety' && x !== 'favorites-variety')
    )];
  }
  if (typeof body.fontFamily === 'string' && VALID_FONTS.has(body.fontFamily)) {
    appState.config.fontFamily = body.fontFamily;
  }
  if (typeof body.textFinish === 'string' && VALID_FINISHES.has(body.textFinish)) {
    appState.config.textFinish = body.textFinish;
  }
  if (typeof body.textDepth === 'number' && body.textDepth >= 0.01 && body.textDepth <= 0.12) {
    appState.config.textDepth = Number(body.textDepth.toFixed(3));
  }
  if (typeof body.textScale === 'number' && body.textScale >= 0.7 && body.textScale <= 1.35) {
    appState.config.textScale = Number(body.textScale.toFixed(2));
  }
  if (typeof body.vfxIntensity === 'number' && body.vfxIntensity >= 0.2 && body.vfxIntensity <= 1.8) {
    appState.config.vfxIntensity = Number(body.vfxIntensity.toFixed(2));
  }
  if (typeof body.nameColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.nameColor)) {
    appState.config.nameColor = body.nameColor;
  }
  if (typeof body.accentOverride === 'string' && (body.accentOverride === '' || /^#[0-9a-fA-F]{6}$/.test(body.accentOverride))) {
    appState.config.accentOverride = body.accentOverride;
  }
  if (typeof body.levelColorOverride === 'string' && (body.levelColorOverride === '' || /^#[0-9a-fA-F]{6}$/.test(body.levelColorOverride))) {
    appState.config.levelColorOverride = body.levelColorOverride;
  }
  if (typeof body.smokeColor === 'string' && (body.smokeColor === '' || /^#[0-9a-fA-F]{6}$/.test(body.smokeColor))) {
    appState.config.smokeColor = body.smokeColor;
  }
  if (typeof body.capsuleNeonColor === 'string' && (body.capsuleNeonColor === '' || /^#[0-9a-fA-F]{6}$/.test(body.capsuleNeonColor))) {
    appState.config.capsuleNeonColor = body.capsuleNeonColor;
  }
  if (typeof body.capsuleBackHolo === 'number' && body.capsuleBackHolo >= 0.0 && body.capsuleBackHolo <= 1.8) {
    appState.config.capsuleBackHolo = Number(body.capsuleBackHolo.toFixed(2));
  }
  if (typeof body.alertDurationMs === 'number' && body.alertDurationMs >= 2500 && body.alertDurationMs <= 20000) {
    appState.config.alertDurationMs = Math.round(body.alertDurationMs);
  }
  if (typeof body.mvpSlideDurationMs === 'number' && body.mvpSlideDurationMs >= 3000 && body.mvpSlideDurationMs <= 30000) {
    appState.config.mvpSlideDurationMs = Math.round(body.mvpSlideDurationMs);
  }
  if (body.mvpShowcaseStyle === 'plaques' || body.mvpShowcaseStyle === 'studio') {
    appState.config.mvpShowcaseStyle = body.mvpShowcaseStyle;
  }
  if (Array.isArray(body.mvpPlateIds)) {
    appState.config.mvpPlateIds = [...new Set(body.mvpPlateIds.filter((x) => PLATE_IDS.includes(x)))];
  }
  // Diseño propio de una persona: { user, design } (design vacío = quitarlo). Se guarda de una en una para que dos
  // pantallas abiertas a la vez no se borren los cambios entre ellas.
  if (body.setMvpPlate) setPersonalDesign('mvpPlates', body.setMvpPlate, PLATE_IDS);
  if (body.setLevelScene) setPersonalDesign('levelScenes', body.setLevelScene, SCENE_IDS);
  if (typeof body.motionSpeed === 'number' && body.motionSpeed >= 0.5 && body.motionSpeed <= 1.8) {
    appState.config.motionSpeed = Number(body.motionSpeed.toFixed(2));
  }
  if (typeof body.autoPromoteMvpLevel === 'number' && body.autoPromoteMvpLevel >= 1 && body.autoPromoteMvpLevel <= 50) {
    appState.config.autoPromoteMvpLevel = Math.round(body.autoPromoteMvpLevel);
  }
  if (typeof body.avatarTopPct === 'number' && body.avatarTopPct >= 5 && body.avatarTopPct <= 85) {
    appState.config.avatarTopPct = Math.round(body.avatarTopPct);
  }
  if (typeof body.nameTopPct === 'number' && body.nameTopPct >= 10 && body.nameTopPct <= 90) {
    appState.config.nameTopPct = Math.round(body.nameTopPct);
  }
  if (typeof body.levelTopPct === 'number' && body.levelTopPct >= 15 && body.levelTopPct <= 95) {
    appState.config.levelTopPct = Math.round(body.levelTopPct);
  }
  if (typeof body.plaqueScale === 'number' && body.plaqueScale >= 0.6 && body.plaqueScale <= 1.4) {
    appState.config.plaqueScale = Number(body.plaqueScale.toFixed(2));
  }
  if (typeof body.liveShowcaseDurationMs === 'number' && body.liveShowcaseDurationMs >= 3000 && body.liveShowcaseDurationMs <= 15000) {
    appState.config.liveShowcaseDurationMs = Math.round(body.liveShowcaseDurationMs);
  }
  if (typeof body.voiceWakeWord === 'string') {
    const cleanWake = body.voiceWakeWord.trim().toLowerCase().slice(0, 24);
    appState.config.voiceWakeWord = cleanWake || 'lays';
  }
  if (typeof body.voiceAliases === 'string') {
    appState.config.voiceAliases = body.voiceAliases.trim().toLowerCase().slice(0, 120);
  }
  if (body.voiceDefaultCount === 1 || body.voiceDefaultCount === 3) {
    appState.config.voiceDefaultCount = body.voiceDefaultCount;
  }
  if (['podium', 'sequence', 'scenes'].includes(body.top3DisplayStyle)) {
    appState.config.top3DisplayStyle = body.top3DisplayStyle;
  }
  if (typeof body.technoVolume === 'number' && body.technoVolume >= 0 && body.technoVolume <= 1) {
    appState.config.technoVolume = Number(body.technoVolume.toFixed(2));
  }

  const boolKeys = [
    'autoConnect',
    'showMvpDefault',
    'showAvatar',
    'showHandle',
    'showTierLabel',
    'showPrevLevel',
    'showParticles',
    'showSmoke',
    'showStarGlints',
    'showHoloFoil',
    'cleanCameraMode',
    'mirrorPlates',
    'mvpPlateSound',
    'topSceneLend',
    'soundEnabled',
    'autoReloadOnUpdate',
    'capsulePartAnim',
    'capsuleAnimatedTex',
    'capsuleScanner',
    'capsuleAutoFlip',
    'autoBattleTop3',
    'enableDonorsRanking',
    'enableTapTapRanking',
    'enableChatRanking',
    'enableSubscriberAlerts',
    'technoMode',
    'voiceFeedbackHud'
  ];
  for (const key of boolKeys) {
    if (typeof body[key] === 'boolean') {
      appState.config[key] = body[key];
    }
  }

  // Sincronizar también el preset de la colección activa para que recuerde sus cambios!
  const currCol = appState.config.activeCollection || 'plaques';
  appState.config.collectionPresets = appState.config.collectionPresets || structuredClone(DEFAULT_CONFIG.collectionPresets);
  appState.config.collectionPresets[currCol] = appState.config.collectionPresets[currCol] || {};
  for (const k of PRESET_KEYS) {
    appState.config.collectionPresets[currCol][k] = appState.config[k];
  }

  persistAndSync();
  const publicCfg = getPublicConfig();
  io.emit('config:update', publicCfg);
  res.json({ ok: true, config: publicCfg });
});

// =========================================================================
// GESTIÓN HÍBRIDA DE MVPs (@usuario + nivel con foto automática + LIVE + bloqueo)
// =========================================================================
async function addOrUpdateManualMvp({ username, level, nickname = '', clubName = '' }) {
  const cleanHandle = sanitizeHandle(username);
  const customNick = String(nickname || '').trim().slice(0, 32);
  if (!cleanHandle && !customNick) {
    throw new Error('Escribe el @usuario de TikTok del MVP.');
  }
  const lvl = Math.max(1, Math.min(50, parseInt(level, 10) || 35));

  // Si la streamer vuelve a agregar manualmente a alguien excluido, quitarlo de la lista de excluidos
  if (cleanHandle) {
    appState.excludedHandles = (appState.excludedHandles || []).filter(
      (h) => h !== cleanHandle.toLowerCase()
    );
  }

  // Consultar foto de perfil real y nombre automáticamente en TikTok
  let profile = { found: false, nickname: '', avatarUrl: '' };
  if (cleanHandle) {
    profile = await lookupTikTokProfile(cleanHandle);
  }

  removeDemoSamplesIfNeeded();

  const existingIdx = cleanHandle
    ? appState.mvps.findIndex((m) => sanitizeHandle(m.username).toLowerCase() === cleanHandle.toLowerCase())
    : -1;

  const keepCustomPhoto = existingIdx >= 0 && hasCustomPhoto(appState.mvps[existingIdx]);
  const finalNickname = Array.from(customNick || profile.nickname || cleanHandle).slice(0, 40).join('');
  const entry = {
    id: existingIdx >= 0 ? appState.mvps[existingIdx].id : `mvp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nickname: finalNickname,
    username: cleanHandle,
    level: lvl,
    avatarUrl: keepCustomPhoto
      ? appState.mvps[existingIdx].avatarUrl
      : profile.avatarUrl || (existingIdx >= 0 ? appState.mvps[existingIdx].avatarUrl : ''),
    ...(keepCustomPhoto ? { tiktokAvatarUrl: profile.avatarUrl || appState.mvps[existingIdx].tiktokAvatarUrl || '' } : {}),
    clubName: String(clubName).trim() || appState.config.clubTitle || 'CLUB DE FANS',
    source: existingIdx >= 0 && appState.mvps[existingIdx].source === 'live' ? 'hybrid' : 'manual',
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    appState.mvps[existingIdx] = { ...appState.mvps[existingIdx], ...entry };
  } else {
    appState.mvps.push(entry);
  }
  appState.mvps.sort((a, b) => b.level - a.level);
  if (appState.mvps.length > 60) appState.mvps = appState.mvps.slice(0, 60);
  return { entry, profileFound: profile.found, hasPhoto: Boolean(entry.avatarUrl) };
}

app.post('/api/mvps', async (req, res) => {
  try {
    const { username = '', level = 35, nickname = '', clubName = '' } = req.body || {};
    const result = await addOrUpdateManualMvp({ username, level, nickname, clubName });
    persistAndSync();
    io.emit('mvps:update', appState.mvps);
    io.emit('excluded:update', appState.excludedHandles || []);
    res.json({
      ok: true,
      entry: result.entry,
      profileFound: result.profileFound,
      hasPhoto: result.hasPhoto,
      mvps: appState.mvps,
      excludedHandles: appState.excludedHandles || []
    });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Importación rápida por lote: una línea por MVP, ej: "@usuario 45" o "@usuario, 42, Apodo"
app.post('/api/mvps/bulk', async (req, res) => {
  const rawText = String(req.body?.text || '').trim();
  if (!rawText) {
    return res.status(400).json({ ok: false, error: 'Pega al menos una línea con @usuario y nivel.' });
  }

  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 40);
  const parsed = [];
  for (const line of lines) {
    // Soporta "@user 45", "@user, 45", "@user - 45", "@user 45 Apodo Opcional"
    const m = line.match(/^@?([a-zA-Z0-9._-]+)[\s,;|:-]+(?:nv\.?|lv\.?|nivel)?\s*(\d{1,2})(?:[\s,;|:-]+(.+))?$/i);
    if (m) {
      parsed.push({
        username: m[1],
        level: parseInt(m[2], 10),
        nickname: (m[3] || '').trim()
      });
    }
  }

  if (parsed.length === 0) {
    return res.status(400).json({
      ok: false,
      error: 'No se reconoció ninguna línea. Usa el formato: @usuario 45 (uno por línea).'
    });
  }

  const added = [];
  // Procesar en bloques de 2 con pausa suave de 250ms para que TikTok no rechace ráfagas
  for (let i = 0; i < parsed.length; i += 2) {
    const chunk = parsed.slice(i, i + 2);
    const results = await Promise.all(
      chunk.map((item) => addOrUpdateManualMvp(item).catch(() => null))
    );
    for (const r of results) {
      if (r) added.push(r);
    }
    if (i + 2 < parsed.length) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  persistAndSync();
  io.emit('mvps:update', appState.mvps);
  io.emit('excluded:update', appState.excludedHandles || []);
  res.json({
    ok: true,
    importedCount: added.length,
    withPhotoCount: added.filter((a) => a.hasPhoto).length,
    mvps: appState.mvps,
    excludedHandles: appState.excludedHandles || []
  });
});

app.patch('/api/mvps/:id', async (req, res) => {
  const idx = appState.mvps.findIndex((m) => m.id === req.params.id);
  if (idx < 0) return res.status(404).json({ ok: false, error: 'MVP no encontrado.' });

  const target = appState.mvps[idx];
  const { level, nickname, username, refreshAvatar, avatarDataUrl, removeCustomPhoto } = req.body || {};
  let refreshInfo = null;

  if (level !== undefined) {
    target.level = Math.max(1, Math.min(50, parseInt(level, 10) || target.level));
  }
  if (typeof nickname === 'string' && nickname.trim()) {
    target.nickname = Array.from(nickname.trim()).slice(0, 40).join('');
  }
  if (typeof username === 'string' && username.trim()) {
    target.username = sanitizeHandle(username);
  }
  if (typeof avatarDataUrl === 'string' && avatarDataUrl.startsWith('data:image/')) {
    if (CUSTOM_PHOTO_RE.test(avatarDataUrl) && avatarDataUrl.length < CUSTOM_PHOTO_MAX_CHARS) {
      // Guardar la foto de TikTok actual para volver a ella cuando quite la personalizada
      if (!hasCustomPhoto(target) && target.avatarUrl && !String(target.avatarUrl).startsWith('data:')) {
        target.tiktokAvatarUrl = target.avatarUrl;
      }
      target.avatarUrl = avatarDataUrl;
      target.customPhoto = true;
      target.customPhotoAt = new Date().toISOString();
    } else {
      return res.status(400).json({ ok: false, error: 'Foto demasiado pesada o formato inválido.' });
    }
  }
  if (removeCustomPhoto === true && hasCustomPhoto(target)) {
    target.avatarUrl = tiktokPhotoFallback(target);
    target.customPhoto = false;
    delete target.customPhotoAt;
    delete target.tiktokAvatarUrl;
  }
  if (refreshAvatar && target.username) {
    const profile = await lookupTikTokProfile(target.username);
    refreshInfo = { found: profile.found, hasPhoto: Boolean(profile.avatarUrl), reason: profile.reason || '' };
    if (profile.avatarUrl) {
      if (hasCustomPhoto(target)) target.tiktokAvatarUrl = profile.avatarUrl;
      else target.avatarUrl = profile.avatarUrl;
    }
    if (!nickname && profile.found && profile.nickname && target.nickname === target.username) {
      target.nickname = Array.from(profile.nickname).slice(0, 40).join('');
    }
  }
  target.updatedAt = new Date().toISOString();

  appState.mvps.sort((a, b) => b.level - a.level);
  persistAndSync();
  io.emit('mvps:update', appState.mvps);
  res.json({ ok: true, entry: target, refreshInfo, mvps: appState.mvps });
});

app.delete('/api/mvps/:id', (req, res) => {
  const target = appState.mvps.find((m) => m.id === req.params.id);
  appState.mvps = appState.mvps.filter((m) => m.id !== req.params.id);

  // Si elimina a un MVP real (no ejemplo), guardarlo en excluidos para que el LIVE no lo vuelva a meter!
  if (target && !SAMPLE_MVP_IDS.has(target.id) && req.query.keepAuto !== '1') {
    const clean = sanitizeHandle(target.username).toLowerCase();
    if (clean) {
      appState.excludedHandles = appState.excludedHandles || [];
      if (!appState.excludedHandles.includes(clean)) {
        appState.excludedHandles.push(clean);
      }
    }
  }

  persistAndSync();
  io.emit('mvps:update', appState.mvps);
  io.emit('excluded:update', appState.excludedHandles || []);
  res.json({ ok: true, mvps: appState.mvps, excludedHandles: appState.excludedHandles || [] });
});

app.post('/api/mvps/unblock', (req, res) => {
  const clean = sanitizeHandle(req.body?.username || '').toLowerCase();
  if (clean) {
    appState.excludedHandles = (appState.excludedHandles || []).filter((h) => h !== clean);
    persistAndSync();
    io.emit('excluded:update', appState.excludedHandles);
  }
  res.json({ ok: true, excludedHandles: appState.excludedHandles || [] });
});

app.post('/api/mvps/reset', (_req, res) => {
  appState.mvps = structuredClone(DEFAULT_MVPS);
  appState.excludedHandles = [];
  persistAndSync();
  io.emit('mvps:update', appState.mvps);
  io.emit('excluded:update', appState.excludedHandles);
  res.json({ ok: true, mvps: appState.mvps, excludedHandles: [] });
});

// =========================================================================
// CUENTA DE GOOGLE + BASE DE DATOS EN LA NUBE (SUPABASE POSTGRESQL) + JSON
// =========================================================================
async function tryAutoRestoreFromCookie(req) {
  if (googleSync.isLinked() || !googleSync.isDbConfigured()) return false;
  const cookieProfile = googleSync.readProfileFromCookie(req);
  if (!cookieProfile?.id) return false;
  try {
    const pulled = await googleSync.pullBackup(cookieProfile.id);
    if (pulled.found && pulled.backup) {
      applyBackupToState(appState, pulled.backup);
      broadcastAllState();
      return true;
    }
  } catch { /* noop */ }
  return false;
}

app.get('/api/google/status', async (req, res) => {
  await tryAutoRestoreFromCookie(req);
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const baseUrl = `${proto}://${req.headers['x-forwarded-host'] || req.get('host')}`;
  res.json({ ok: true, google: googleStatusFor(req.headers, baseUrl) });
});

app.get('/auth/google', requireStudio, (req, res) => {
  try {
    const url = googleSync.createAuthUrl(req);
    return res.redirect(url);
  } catch (err) {
    return res.redirect(`/?google_error=${encodeURIComponent(err.message)}`);
  }
});

app.get('/auth/google/callback', requireStudio, async (req, res) => {
  const { code, state, error } = req.query;
  if (error) {
    return res.redirect(`/?google_error=${encodeURIComponent(String(error))}`);
  }
  try {
    const saved = await googleSync.handleCallback(code, state);
    googleSync.setSessionCookie(res, saved.profile);
    // Al iniciar sesión con Google: si ya existen datos guardados en la base de datos PostgreSQL, restaurarlos; si no, guardar los actuales!
    const pulled = await googleSync.pullBackup();
    if (pulled.found && pulled.backup) {
      applyBackupToState(appState, pulled.backup);
      broadcastAllState();
      return res.redirect('/?google=restored');
    } else {
      const pushed = await googleSync.pushBackup(buildBackupPayload(appState), () => emitGoogleStatus());
      if (!pushed.ok && !pushed.skipped) {
        return res.redirect(`/?google_error=${encodeURIComponent(pushed.error || 'No se pudo guardar en la base de datos')}`);
      }
      emitGoogleStatus();
      return res.redirect('/?google=linked');
    }
  } catch (err) {
    return res.redirect(`/?google_error=${encodeURIComponent(err.message || 'Error al vincular cuenta de Google')}`);
  }
});

app.post('/api/google/sync', async (req, res) => {
  const mode = req.body?.mode === 'pull' ? 'pull' : 'push';
  try {
    if (mode === 'pull') {
      const pulled = await googleSync.pullBackup();
      if (!pulled.found || !pulled.backup) {
        return res.status(404).json({ ok: false, error: 'Aún no hay datos guardados en la base de datos para esta cuenta.' });
      }
      applyBackupToState(appState, pulled.backup);
      broadcastAllState();
      return res.json({ ok: true, mode: 'pull', google: googleSync.getPublicStatus() });
    } else {
      const result = await googleSync.pushBackup(buildBackupPayload(appState), () => emitGoogleStatus());
      if (!result.ok) {
        return res.status(500).json({ ok: false, error: result.error || 'Error guardando en la base de datos.' });
      }
      return res.json({ ok: true, mode: 'push', google: googleSync.getPublicStatus() });
    }
  } catch (err) {
    emitGoogleStatus();
    return res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/google/unlink', (_req, res) => {
  googleSync.unlink();
  googleSync.clearSessionCookie(res);
  emitGoogleStatus();
  res.json({ ok: true, google: googleSync.getPublicStatus() });
});

app.get('/api/backup/export', requireStudio, (_req, res) => {
  const { studioPin: _pin, ...payload } = buildBackupPayload(appState); // el PIN nunca sale en el archivo
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="respaldo-mvp-club-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

app.post('/api/backup/import', (req, res) => {
  try {
    const raw = req.body?.backup || req.body;
    // Un archivo de respaldo nunca cambia el PIN
    const backup = raw && typeof raw === 'object' ? { ...raw, studioPin: undefined } : raw;
    applyBackupToState(appState, backup);
    if (googleSync.isLinked()) {
      googleSync.scheduleAutoPush(() => buildBackupPayload(appState), () => emitGoogleStatus(), 1500);
    }
    broadcastAllState();
    res.json({ ok: true, mvpsCount: appState.mvps.length, historyCount: appState.history.length });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// =========================================================================
// CONEXIÓN TIKTOK LIVE, SIMULADOR E HISTORIAL
// =========================================================================
app.post('/api/connect', async (req, res) => {
  const username = (req.body?.username || appState.config.tiktokUsername || '').trim().replace(/^@/, '');
  const apiKey = (req.body?.eulerApiKey || appState.config.eulerApiKey || '').trim();
  const autoRetry = req.body?.autoConnect !== undefined ? Boolean(req.body.autoConnect) : Boolean(appState.config.autoConnect);

  if (!username) {
    return res.status(400).json({ ok: false, error: 'Escribe un nombre de usuario de TikTok (sin @).' });
  }

  appState.config.tiktokUsername = username;
  appState.config.autoConnect = autoRetry;
  if (req.body?.eulerApiKey !== undefined && req.body.eulerApiKey.trim() !== '') {
    appState.config.eulerApiKey = apiKey;
  }
  persistAndSync();
  io.emit('config:update', getPublicConfig());

  try {
    const state = await detector.connect(username, appState.config.eulerApiKey, { autoRetry });
    res.json({ ok: true, tiktok: state });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message, tiktok: detector.getState() });
  }
});

app.post('/api/disconnect', async (_req, res) => {
  await detector.disconnect();
  res.json({ ok: true, tiktok: detector.getState() });
});

app.post('/api/test-levelup', (req, res) => {
  const {
    nickname = 'VALERIA MOON',
    username = 'valeriamoon',
    level = 50,
    avatarUrl = '',
    animationStyle = ''
  } = req.body || {};

  const parsedLevel = Math.max(1, Math.min(50, parseInt(level, 10) || 50));

  detector.triggerLevelUp({
    identity: {
      userId: `test-${Date.now()}`,
      username: String(username).replace(/^@/, ''),
      nickname: String(nickname),
      avatarUrl: String(avatarUrl)
    },
    newLevel: parsedLevel,
    previousLevel: Math.max(0, parsedLevel - 1),
    clubName: appState.config.clubTitle,
    source: animationStyle ? `simulador:${animationStyle}` : 'simulador',
    isTest: true
  });

  res.json({ ok: true });
});

app.post('/api/history/clear', (_req, res) => {
  appState.history = [];
  persistAndSync();
  io.emit('history:update', []);
  res.json({ ok: true });
});

// =========================================================================
// SECCIÓN EN VIVO: BATALLAS TOP 3, TOP DONADORES, TAP TAP, CHAT, SUPER FANS Y VOZ ("LAYS")
// =========================================================================
app.get('/api/live/stats', (_req, res) => {
  res.json({ ok: true, liveStats: detector.getLiveStats() });
});

app.post('/api/live/reset', (_req, res) => {
  // Lo que llevaba el LIVE se queda en el Historial; desde ahora se cuenta como un LIVE nuevo
  historyStale = true;
  historyUnsaved = true;
  saveHistory();
  const open = liveHistory.latestFor(historyAccount());
  if (open && liveHistory.isOpen(open)) open.closed = true;
  detector.resetLiveStats();
  historyOwnedId = '';
  if (detector.status === 'connected') onLiveConnectedForHistory();
  persistAndSync();
  io.emit('history:changed', { id: '' });
  res.json({ ok: true, liveStats: detector.getLiveStats() });
});

function setTechnoModeState(active, { source = 'studio' } = {}) {
  const on = Boolean(active);
  // Evitar disparos repetidos desde voz si el Modo Tecno YA está encendido (no reiniciar canción!)
  if (on && appState.config.technoMode === true && source === 'voice') {
    return { active: true, skippedDuplicate: true };
  }
  if (!on && appState.config.technoMode === false && source === 'voice') {
    return { active: false, skippedDuplicate: true };
  }

  appState.config.technoMode = on;
  persistAndSync();
  io.emit('config:update', getPublicConfig());

  // Mantiene los MVPs / animación actual en pantalla sin interrumpir ni reemplazar el nombre!
  const payload = {
    active: on,
    source,
    triggerHeroCard: false,
    person: null,
    timestamp: new Date().toISOString()
  };

  io.emit('showcase:techno', payload);
  if (source === 'voice') {
    io.emit('voice:feedback', {
      ok: true,
      message: on ? '⚡ ¡MODO TECNO / RAVE ACTIVADO!' : 'Modo Tecno desactivado'
    });
  }
  return payload;
}

app.post('/api/live/techno', (req, res) => {
  const active = Boolean(req.body?.active);
  const source = String(req.body?.source || 'studio');
  const payload = setTechnoModeState(active, { source });
  res.json({ ok: true, techno: payload });
});

app.post('/api/live/trigger', async (req, res) => {
  const category = String(req.body?.category || '').trim().toLowerCase();
  const count = req.body?.count === 1 ? 1 : 3;
  const simulate = Boolean(req.body?.simulate);
  const source = String(req.body?.source || 'studio');

  if (category === 'techno-on' || category === 'techno') {
    const payload = setTechnoModeState(true, { source, triggerHeroCard: true });
    return res.json({ ok: true, category: 'techno-on', techno: payload });
  }
  if (category === 'techno-off') {
    const payload = setTechnoModeState(false, { source, triggerHeroCard: false });
    return res.json({ ok: true, category: 'techno-off', techno: payload });
  }

  if (category === 'club' || category === 'normal' || category === 'mvp') {
    io.emit('showcase:return-club', { source });
    if (source === 'voice') {
      io.emit('voice:feedback', { ok: true, message: 'Volviendo al Club de Fans MVP' });
    }
    return res.json({ ok: true, category: 'club' });
  }

  if (category === 'next') {
    io.emit('showcase:next', { source });
    return res.json({ ok: true, category: 'next' });
  }

  if (category === 'subscriber' || category === 'superfan') {
    if (!simulate && appState.config.enableSubscriberAlerts === false) {
      const msg = 'Suscriptores y Super Fans está desactivado manualmente.';
      if (source === 'voice') io.emit('voice:feedback', { ok: false, message: msg });
      return res.status(403).json({ ok: false, error: msg });
    }
    const isSuper = category === 'superfan';
    const recent = detector.getLiveStats().recentSubscribers.find((s) => (isSuper ? s.kind === 'superfan' : true));
    if (isSuper && !simulate && !recent) {
      const saved = superFansList()[0];
      if (!saved) {
        const msg = 'Todavía no hay Super Fans guardados. Agrégalos en Studio › 💜 Super Fans.';
        if (source === 'voice') io.emit('voice:feedback', { ok: false, message: msg });
        return res.status(404).json({ ok: false, error: msg });
      }
      io.emit('fanclub:subscriber', await superFanShowPayload(saved));
      return res.json({ ok: true, category });
    }
    const base = (!simulate && recent) ? recent : {
      id: `sub-sim-${Date.now()}`,
      nickname: isSuper ? 'ASTRID GALAXY' : 'SOFIA ROYAL',
      username: isSuper ? 'astridgalaxy' : 'sofiaroyal',
      avatarUrl: '',
      kind: isSuper ? 'superfan' : 'subscriber',
      months: isSuper ? 1 : 3,
      label: isSuper ? 'NUEVO SUPER FAN' : 'SUSCRIPTOR · 3 MESES'
    };
    const safeAvatar = await resolveSafeLiveAvatar(base);
    io.emit('fanclub:subscriber', {
      ...base,
      avatarUrl: safeAvatar,
      level: isSuper ? 50 : 45,
      badgeText: isSuper ? 'VIP' : 'SUB',
      subtitle: base.label,
      bannerText: isSuper ? '✦ ¡NUEVO SUPER FAN! ✦' : '★ ¡NUEVO SUSCRIPTOR! ★',
      tierLabel: isSuper ? 'SUPER FAN EXCLUSIVO · LIVE' : 'SUSCRIPCIÓN DEL CANAL · LIVE',
      footerText: base.months > 1 ? `★ ${base.months} MESES APOYANDO ★` : '★ ¡BIENVENIDO AL EQUIPO VIP! ★',
      isTest: simulate
    });
    return res.json({ ok: true, category });
  }

  if (['battle', 'donors', 'taptap', 'chat'].includes(category)) {
    const enabledCheck = {
      battle: appState.config.autoBattleTop3 !== false,
      donors: appState.config.enableDonorsRanking !== false,
      taptap: appState.config.enableTapTapRanking !== false,
      chat: appState.config.enableChatRanking !== false
    };
    if (!simulate && !enabledCheck[category]) {
      const namesOff = {
        battle: 'Batalla PK',
        donors: 'Top Donadores',
        taptap: 'Top Tap Tap',
        chat: 'Top Chat'
      };
      const msg = `${namesOff[category]} está desactivado manualmente. Actívalo primero en Studio.`;
      if (source === 'voice') io.emit('voice:feedback', { ok: false, message: msg });
      return res.status(403).json({ ok: false, error: msg });
    }
    const result = await emitLiveRankingSequence(category, { count, simulate, source });
    if (!result.ok) {
      return res.status(404).json(result);
    }
    if (source === 'voice') {
      const names = {
        battle: count === 1 ? 'MVP #1 de la Batalla' : 'Top 3 de la Batalla (3 → 2 → 1)',
        donors: count === 1 ? 'Top #1 Donador' : 'Top 3 Donadores (3 → 2 → 1)',
        taptap: count === 1 ? 'Top #1 Tap Tap' : 'Top 3 Tap Tap (3 → 2 → 1)',
        chat: count === 1 ? 'Top #1 del Chat' : 'Top 3 Más Activos del Chat'
      };
      io.emit('voice:feedback', { ok: true, message: `Mostrando ${names[category]}` });
    }
    return res.json(result);
  }

  return res.status(400).json({ ok: false, error: 'Categoría no válida.' });
});

app.get('/control', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

// Cámara iPhone: /camara es la ventana de la PC (la captura TikTok LIVE Studio) y /celular la abre el teléfono.
// El video va directo entre los dos por WebRTC; el servidor solo los presenta (ver lib/cameraLink.js).
for (const [route, file] of [['/camara', 'camara.html'], ['/celular', 'celular.html']]) {
  app.get(route, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.sendFile(path.join(__dirname, 'public', file));
  });
}
attachCameraLink(io, {
  iceServers: parseIceServers(process.env.CAMERA_ICE_SERVERS),
  baseUrl: process.env.PUBLIC_BASE_URL || ''
});

// Mientras se espera a que empiece un LIVE (el servidor está despierto todo el día): con alguna pantalla abierta
// se revisa cada 45 s; sin ninguna, cada 5 min. Al abrir una pantalla se revisa enseguida (nudgeRetry). Los primeros
// 10 min tras un corte o tras tocar Conectar se reintenta cada 25 s (ver tiktokDetector).
const WAITING_LIVE_RETRY_MS = 45 * 1000;
const IDLE_LIVE_RETRY_MS = 5 * 60 * 1000;
detector.retryDelay = () => (io.of('/').sockets.size > 0 ? WAITING_LIVE_RETRY_MS : IDLE_LIVE_RETRY_MS);

io.on('connection', async (socket) => {
  detector.nudgeRetry();
  if (isStudioAuthed(socket.handshake.headers)) socket.join('studio');
  // Diagnóstico de la voz "Lays" de cada pantalla (aparece en Render › Logs como [Voz]); máximo 40 líneas por minuto
  let voiceDiagWindowAt = Date.now();
  let voiceDiagCount = 0;
  socket.on('client:timezone', (tz) => {
    if (!appState.config.timeZone && isValidTimeZone(tz)) {
      appState.config.timeZone = tz;
      persistAndSync();
    }
  });

  socket.on('voice:diag', (d) => {
    const now = Date.now();
    if (now - voiceDiagWindowAt > 60000) {
      voiceDiagWindowAt = now;
      voiceDiagCount = 0;
    }
    if (++voiceDiagCount > 40) return;
    const clean = (v, max) => String(v || '').replace(/[\r\n\t]+/g, ' ').slice(0, max);
    console.log(`[Voz] ${clean(d?.device, 24)} ${clean(d?.kind, 16)}: ${clean(d?.text, 140)}`);
  });

  // Una pantalla no pudo mostrar el Ascenso o la placa que tocaba: queda en el registro para saber por qué
  let problemCount = 0;
  socket.on('showcase:problem', (d) => {
    if (++problemCount > 30) return;
    const design = String(d?.design || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
    const secs = Math.min(99, Math.max(0, Number(d?.ms) || 0) / 1000).toFixed(1);
    if (design) detector.logDebug(`⚠️ Una pantalla no mostró «${design}» (${d?.late ? 'tardó demasiado en cargar' : 'falló al cargar'}: ${secs} s)`);
  });

  const host = socket.handshake.headers.host || `localhost:${PORT}`;
  const proto = String(socket.handshake.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const baseUrl = `${proto}://${host}`;
  if (!googleSync.isLinked() && googleSync.isDbConfigured()) {
    await tryAutoRestoreFromCookie({ headers: socket.handshake.headers });
  }
  socket.emit('app:version', versionInfo);
  socket.emit('init', {
    version: versionInfo,
    tiktok: detector.getState(),
    config: getPublicConfig(),
    mvps: appState.mvps,
    excludedHandles: appState.excludedHandles || [],
    customPlaques: appState.customPlaques || {},
    history: appState.history.slice(0, 20),
    logs: recentLogs.slice(0, 30),
    liveStats: detector.getLiveStats(),
    superFans: superFansList(),
    google: googleStatusFor(socket.handshake.headers, baseUrl),
    localUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`)
  });

  // Permite que el asistente de voz "Lays" en /control (PC o celular) dispare comandos en el iPad al instante!
  socket.on('voice:command', async (cmd) => {
    if (!isStudioAuthed(socket.handshake.headers)) {
      socket.emit('studio:pin-required');
      return;
    }
    const action = String(cmd?.action || '').trim().toLowerCase();
    const count = cmd?.count === 1 ? 1 : 3;
    const simulate = Boolean(cmd?.simulate);
    if (action === 'power-on' || action === 'power-off') {
      const on = action === 'power-on';
      appState.config.isPoweredOn = on;
      persistAndSync();
      io.emit('config:update', getPublicConfig());
      io.emit('voice:feedback', { ok: true, message: on ? 'Pantalla encendida' : 'Pantalla en espera' });
      return;
    }
    if (action === 'techno-on') {
      setTechnoModeState(true, { source: 'voice', triggerHeroCard: true });
      return;
    }
    if (action === 'techno-off') {
      setTechnoModeState(false, { source: 'voice', triggerHeroCard: false });
      return;
    }
    if (action === 'club' || action === 'normal') {
      io.emit('showcase:return-club', { source: 'voice' });
      io.emit('voice:feedback', { ok: true, message: 'Volviendo al Club de Fans MVP' });
      return;
    }
    if (action === 'next') {
      io.emit('showcase:next', { source: 'voice' });
      io.emit('voice:feedback', { ok: true, message: 'Siguiente MVP' });
      return;
    }
    if (['battle', 'donors', 'taptap', 'chat'].includes(action)) {
      const res = await emitLiveRankingSequence(action, { count, simulate, source: 'voice' });
      if (res.ok) {
        const names = {
          battle: count === 1 ? 'MVP #1 de la Batalla' : 'Top 3 de la Batalla',
          donors: count === 1 ? 'Top #1 Donador' : 'Top 3 Donadores',
          taptap: count === 1 ? 'Top #1 Tap Tap' : 'Top 3 Tap Tap',
          chat: count === 1 ? 'Top #1 del Chat' : 'Top 3 del Chat'
        };
        io.emit('voice:feedback', { ok: true, message: `Mostrando ${names[action]}` });
      }
    }
  });
});

server.listen(PORT, '0.0.0.0', async () => {
  startKeepAwake();
  // Si el servidor arrancó limpio (ej. tras dormir Render Free) y hay base de datos conectada, restaurar la cuenta guardada!
  try {
    if (!googleSync.isLinked() && googleSync.isDbConfigured()) {
      const restored = await googleSync.pullLatestAccountOnBoot();
      if (restored.found && restored.backup) {
        applyBackupToState(appState, restored.backup);
        broadcastAllState();
        console.log(`[CloudDB] Datos restaurados automáticamente desde Supabase PostgreSQL (${restored.profile?.email || restored.profile?.id})`);
      }
    }
  } catch (err) {
    console.warn('[CloudDB] No se pudo restaurar al arrancar:', err.message);
  } finally {
    markBootReady();
    dailyBackups.start();
  }
  if (isPinActive(currentPinRecord())) console.log(`[PIN] Studio protegido con PIN${ENV_PIN_RECORD ? ' (variable STUDIO_PIN)' : ''}`);
  else console.log('[PIN] El Studio todavía NO tiene PIN: créalo en Studio › ☁️ Nube');

  const ips = getLocalIPs();
  console.log('\n============================================================');
  console.log(`  TIKTOK CLUB DE FANS MVP v${versionInfo.appVersion} (Build ${versionInfo.assetHash})`);
  console.log('============================================================');
  console.log(`  Web / iPad:        http://localhost:${PORT}`);
  console.log(`  Control remoto:    http://localhost:${PORT}/control`);
  console.log(`  Base de Datos:     ${googleSync.isDbConfigured() ? 'Supabase PostgreSQL CONECTADA' : 'Pendiente (falta SUPABASE_URL)'}`);
  console.log(`  Cuenta Google:     ${googleSync.isGoogleConfigured() ? (googleSync.isLinked() ? `ACTIVA (${googleSync.auth?.profile?.email || 'vinculada'})` : 'LISTA PARA INICIAR SESIÓN') : 'Pendiente (falta GOOGLE_CLIENT_ID)'}`);
  if (ips.length > 0) {
    console.log('');
    for (const ip of ips) {
      console.log(`  -> Red Wi-Fi iPad: http://${ip}:${PORT}`);
    }
  }
  console.log('============================================================\n');

  if (appState.config.isPoweredOn && appState.config.autoConnect && appState.config.tiktokUsername) {
    try {
      await detector.connect(appState.config.tiktokUsername, appState.config.eulerApiKey, {
        autoRetry: true,
        silentOffline: true
      });
    } catch {
      // Estado ya reportado
    }
  }
});
