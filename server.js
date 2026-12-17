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
import {
  sanitizeHandle,
  lookupTikTokProfile,
  cacheAvatarImage,
  getCachedAvatarPath,
  proxyAvatarRequest
} from './lib/tiktokProfile.js';
import { CloudAccountDB } from './lib/cloudDb.js';
import { getVersionInfo } from './lib/version.js';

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

app.use(express.json({ limit: '16mb' }));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three'), {
  maxAge: '7d'
}));

// Cabeceras anti-caché inteligente para evitar conflictos entre versiones viejas y nuevas de scripts/modelos!
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.html' || ext === '.js' || ext === '.css' || ext === '.json') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else if (ext === '.glb' || ext === '.png' || ext === '.jpg' || ext === '.webp' || ext === '.svg') {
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

const recentLogs = [];
const detector = new TikTokFanClubDetector({ debug: DEBUG_EVENTS });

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
  io.emit('google:status', googleSync.getPublicStatus(baseUrl));
}

function persistAndSync() {
  saveState(appState);
  if (googleSync.isLinked()) {
    googleSync.scheduleAutoPush(
      () => buildBackupPayload(appState),
      () => emitGoogleStatus()
    );
  }
}

function broadcastAllState() {
  io.emit('config:update', getPublicConfig());
  io.emit('mvps:update', appState.mvps);
  io.emit('excluded:update', appState.excludedHandles || []);
  io.emit('history:update', appState.history.slice(0, 20));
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

async function upsertMvpFromLive(fan) {
  const minLevel = Number(appState.config.autoPromoteMvpLevel || 30);
  if (!fan || fan.level < minLevel) return;

  const cleanHandle = sanitizeHandle(fan.username || '');
  // Si la streamer eliminó/bloqueó a esta persona, NO volver a meterla automáticamente!
  if (cleanHandle && isExcludedHandle(cleanHandle)) {
    return;
  }

  removeDemoSamplesIfNeeded();

  // Cachear la foto real del LIVE en disco para que funcione CORS-free y offline
  let resolvedAvatar = '';
  if (cleanHandle && fan.avatarUrl && fan.avatarUrl.startsWith('http')) {
    resolvedAvatar = await cacheAvatarImage(cleanHandle, fan.avatarUrl);
  }
  if (!resolvedAvatar && cleanHandle) {
    resolvedAvatar = `/api/avatar/${encodeURIComponent(cleanHandle.toLowerCase())}`;
  } else if (!resolvedAvatar && fan.avatarUrl && fan.avatarUrl.startsWith('http')) {
    resolvedAvatar = `/api/avatar-proxy?url=${encodeURIComponent(fan.avatarUrl)}`;
  }

  const key = (cleanHandle || fan.nickname || '').toLowerCase();
  const existingIdx = appState.mvps.findIndex(
    (m) =>
      (cleanHandle && sanitizeHandle(m.username).toLowerCase() === cleanHandle.toLowerCase()) ||
      (m.username || '').toLowerCase() === key ||
      (fan.userId && m.id === `live-${fan.userId}`)
  );

  const nextLevel = Math.min(50, Math.max(1, Number(fan.level)));
  const entry = {
    id: existingIdx >= 0 ? appState.mvps[existingIdx].id : (fan.userId ? `live-${fan.userId}` : `live-${Date.now()}`),
    nickname: fan.nickname || cleanHandle || 'MVP Fan',
    username: cleanHandle || fan.username || '',
    level: existingIdx >= 0 ? Math.max(appState.mvps[existingIdx].level || 0, nextLevel) : nextLevel,
    avatarUrl: resolvedAvatar || (existingIdx >= 0 ? appState.mvps[existingIdx].avatarUrl : ''),
    clubName: fan.clubName || appState.config.clubTitle || 'CLUB DE FANS',
    source: existingIdx >= 0 && appState.mvps[existingIdx].source === 'manual' ? 'hybrid' : 'live',
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    appState.mvps[existingIdx] = { ...appState.mvps[existingIdx], ...entry };
  } else {
    appState.mvps.unshift(entry);
  }

  appState.mvps.sort((a, b) => b.level - a.level);
  if (appState.mvps.length > 60) appState.mvps = appState.mvps.slice(0, 60);
  persistAndSync();
  io.emit('mvps:update', appState.mvps);
}

detector.on('status', (status) => {
  io.emit('tiktok:status', status);
});

detector.on('log', (entry) => {
  pushLog(entry);
});

detector.on('highLevelFan', (fan) => {
  upsertMvpFromLive(fan).catch(() => {});
});

detector.on('levelUp', async (event) => {
  // Asegurar foto CORS-safe también en alertas en tiempo real
  const cleanHandle = sanitizeHandle(event.username || '');
  let safeAvatar = event.avatarUrl || '';
  if (safeAvatar && safeAvatar.startsWith('http')) {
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

// =========================================================================
// HEALTHCHECK, VERSIÓN Y AUTO-ACTUALIZACIÓN
// =========================================================================
app.get('/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy', buildId: versionInfo.buildId });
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
    google: googleSync.getPublicStatus(baseUrl),
    localUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`)
  });
});

// =========================================================================
// AVATARES DE TIKTOK AUTOMÁTICOS Y CORS-FREE (AUTO-RECUPERABLES)
// =========================================================================
app.get('/api/tiktok/profile', async (req, res) => {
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
    'soundEnabled',
    'autoReloadOnUpdate',
    'capsulePartAnim',
    'capsuleAnimatedTex',
    'capsuleScanner',
    'capsuleAutoFlip'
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

  const finalNickname = (customNick || profile.nickname || cleanHandle).slice(0, 32);
  const entry = {
    id: existingIdx >= 0 ? appState.mvps[existingIdx].id : `mvp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nickname: finalNickname,
    username: cleanHandle,
    level: lvl,
    avatarUrl: profile.avatarUrl || (existingIdx >= 0 ? appState.mvps[existingIdx].avatarUrl : ''),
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
  // Procesar en bloques de 4 en paralelo para ser rápido sin saturar TikTok
  for (let i = 0; i < parsed.length; i += 4) {
    const chunk = parsed.slice(i, i + 4);
    const results = await Promise.all(
      chunk.map((item) => addOrUpdateManualMvp(item).catch(() => null))
    );
    for (const r of results) {
      if (r) added.push(r);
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
  const { level, nickname, refreshAvatar } = req.body || {};

  if (level !== undefined) {
    target.level = Math.max(1, Math.min(50, parseInt(level, 10) || target.level));
  }
  if (typeof nickname === 'string' && nickname.trim()) {
    target.nickname = nickname.trim().slice(0, 32);
  }
  if (refreshAvatar && target.username) {
    const profile = await lookupTikTokProfile(target.username);
    if (profile.avatarUrl) target.avatarUrl = profile.avatarUrl;
    if (!nickname && profile.found && profile.nickname && target.nickname === target.username) {
      target.nickname = profile.nickname.slice(0, 32);
    }
  }
  target.updatedAt = new Date().toISOString();

  appState.mvps.sort((a, b) => b.level - a.level);
  persistAndSync();
  io.emit('mvps:update', appState.mvps);
  res.json({ ok: true, entry: target, mvps: appState.mvps });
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
  res.json({ ok: true, google: googleSync.getPublicStatus(baseUrl) });
});

app.get('/auth/google', (req, res) => {
  try {
    const url = googleSync.createAuthUrl(req);
    return res.redirect(url);
  } catch (err) {
    return res.redirect(`/?google_error=${encodeURIComponent(err.message)}`);
  }
});

app.get('/auth/google/callback', async (req, res) => {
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

app.get('/api/backup/export', (_req, res) => {
  const payload = buildBackupPayload(appState);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="respaldo-mvp-club-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

app.post('/api/backup/import', (req, res) => {
  try {
    const backup = req.body?.backup || req.body;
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

app.get('/control', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

io.on('connection', async (socket) => {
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
    google: googleSync.getPublicStatus(baseUrl),
    localUrls: getLocalIPs().map((ip) => `http://${ip}:${PORT}`)
  });
});

server.listen(PORT, '0.0.0.0', async () => {
  // Si el servidor arrancó limpio (ej. tras dormir Render Free) y hay base de datos conectada, restaurar la cuenta guardada!
  if (!googleSync.isLinked() && googleSync.isDbConfigured()) {
    const restored = await googleSync.pullLatestAccountOnBoot();
    if (restored.found && restored.backup) {
      applyBackupToState(appState, restored.backup);
      broadcastAllState();
      console.log(`[CloudDB] Datos restaurados automáticamente desde Supabase PostgreSQL (${restored.profile?.email || restored.profile?.id})`);
    }
  }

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
