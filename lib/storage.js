import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sanitizeHistory, mergeHistory } from './liveHistory.js';
import { sanitizeSuperFans, mergeSuperFans } from './superFans.js';
import { sanitizePinRecord, newerPinRecord } from './studioPin.js';

// FOTOS DEL LIVE: copia chica de la foto de cada MVP tal como llegó en el LIVE (@ -> { dataUrl, at }).
// El disco de Render se borra en cada reinicio y hay perfiles que TikTok no deja ver sin iniciar sesión
// (p. ej. "limitación de espectadores"): sin esta copia esas fotos se perdían para siempre.
const LIVE_PHOTO_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const LIVE_PHOTO_MAX_CHARS = 90000; // ~64 KB de imagen
const LIVE_PHOTOS_MAX = 120;

export function sanitizeLivePhotos(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw)
    .map(([k, v]) => [String(k || '').toLowerCase().replace(/^@+/, ''), v])
    .filter(([k, v]) => /^[a-z0-9._]{1,40}$/.test(k) && v && typeof v.dataUrl === 'string' &&
      v.dataUrl.length <= LIVE_PHOTO_MAX_CHARS && LIVE_PHOTO_RE.test(v.dataUrl))
    .sort((a, b) => (Number(b[1].at) || 0) - (Number(a[1].at) || 0))
    .slice(0, LIVE_PHOTOS_MAX);
  for (const [k, v] of entries) out[k] = { dataUrl: v.dataUrl, at: Number(v.at) || 0 };
  return out;
}

/** Junta dos listas de fotos del LIVE: gana la más reciente de cada @. */
export function mergeLivePhotos(current, incoming) {
  const merged = { ...sanitizeLivePhotos(current) };
  for (const [k, v] of Object.entries(sanitizeLivePhotos(incoming))) {
    if (!merged[k] || (Number(v.at) || 0) > (Number(merged[k].at) || 0)) merged[k] = v;
  }
  return sanitizeLivePhotos(merged);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

export const SAMPLE_MVP_IDS = new Set(['mvp-50', 'mvp-42', 'mvp-36', 'mvp-31']);

export const DEFAULT_MVPS = [
  {
    id: 'mvp-50',
    nickname: 'VALERIA MOON',
    username: 'valeriamoon',
    level: 50,
    avatarUrl: '',
    clubName: 'CLUB DE FANS',
    source: 'demo'
  },
  {
    id: 'mvp-42',
    nickname: 'MATEO REX',
    username: 'mateorex_live',
    level: 42,
    avatarUrl: '',
    clubName: 'CLUB DE FANS',
    source: 'demo'
  },
  {
    id: 'mvp-36',
    nickname: 'SOFIA NOVA',
    username: 'sofianova',
    level: 36,
    avatarUrl: '',
    clubName: 'CLUB DE FANS',
    source: 'demo'
  },
  {
    id: 'mvp-31',
    nickname: 'DIEGO VORTEX',
    username: 'diegovortex',
    level: 31,
    avatarUrl: '',
    clubName: 'CLUB DE FANS',
    source: 'demo'
  }
];

export const DEFAULT_CONFIG = {
  tiktokUsername: '',
  eulerApiKey: '',
  autoConnect: true,
  isPoweredOn: false,
  clubTitle: 'CLUB DE FANS',

  // Colección visual activa ('plaques' = Placas Aladas | 'capsules' = Cápsulas Cyber-Luxury Multi-Pieza)
  activeCollection: 'plaques',

  // Animación y tiempos
  animationStyle: 'holo-flip',
  mvpTransitionStyle: 'auto-variety',
  favoriteAnimations: [],
  favoriteMvpTransitions: [],
  alertDurationMs: 7000,
  mvpSlideDurationMs: 6500,

  // Mostrador de MVP: 'plaques' = placas y cápsulas clásicas | 'studio' = Placas de Estudio animadas
  mvpShowcaseStyle: 'plaques',
  mvpPlateIds: [],             // Placas de Estudio que se turnan (vacío = todas)
  mvpPlates: {},               // Placa fija por persona: { usuario: placa }
  mvpPlateSound: false,        // Sonido de cada placa en el mostrador
  levelScenes: {},             // Ascenso Legendario por persona: { usuario: escena }
  topSceneLend: true,          // En los tops, dar una Placa de Estudio al azar a quien no tiene Ascenso propio
  motionSpeed: 1.0,

  // Controles exclusivos de Colección 2: Cápsulas Cyber-Luxury Multi-Pieza
  capsulePartAnim: true,       // Ensamblaje 3D + animaciones idle progresivas de piezas (corona, aro, alas, placa)
  capsuleAnimatedTex: true,    // Texturas animadas de energía/plasma/nebulosa/arcoíris por nivel
  capsuleScanner: true,        // Haz escáner láser holográfico periódico sobre el cristal
  capsuleNeonColor: '',        // Color personalizado de energía en tubos (vacío = automático por nivel)
  capsuleBackHolo: 1.0,        // Intensidad de animación y foil holográfico del reverso (@insommnia__)
  capsuleAutoFlip: true,       // Giro automático periódico al reverso durante el carrusel MVP

  // Presets independientes guardados por cada colección (animaciones y estilo propio por modelo; MVPs y cuentas SIEMPRE se comparten!)
  collectionPresets: {
    plaques: {
      fontFamily: 'Cinzel',
      textFinish: 'auto',
      nameColor: '#ffffff',
      animationStyle: 'eclipse-reveal',
      mvpTransitionStyle: 'tarot-flip',
      favoriteAnimations: [],
      favoriteMvpTransitions: [],
      accentOverride: '',
      smokeColor: '',
      plaqueScale: 1.0,
      textDepth: 0.042,
      textScale: 1.0,
      vfxIntensity: 1.0,
      motionSpeed: 1.0
    },
    capsules: {
      fontFamily: 'Orbitron',
      textFinish: 'holo',
      nameColor: '#ffffff',
      animationStyle: 'capsule-tarot-reveal',
      mvpTransitionStyle: 'auto-variety',
      favoriteAnimations: [],
      favoriteMvpTransitions: [],
      accentOverride: '',
      smokeColor: '',
      plaqueScale: 1.0,
      textDepth: 0.042,
      textScale: 1.0,
      vfxIntensity: 1.0,
      motionSpeed: 1.0
    }
  },

  // Tipografía y color 3D (modificable en vivo desde el Studio)
  fontFamily: 'Cinzel',
  nameColor: '#ffffff',
  textFinish: 'auto',
  textDepth: 0.042,
  textScale: 1.0,
  vfxIntensity: 1.0,
  accentOverride: '',
  levelColorOverride: '',
  smokeColor: '', // vacío = color automático animado del tier

  // Qué se muestra y qué no
  showMvpDefault: true,
  autoPromoteMvpLevel: 30,
  showAvatar: true,
  showHandle: true,
  showTierLabel: true,
  showPrevLevel: true,
  showParticles: true,
  showSmoke: true,
  showStarGlints: true,
  showHoloFoil: true,
  cleanCameraMode: false,
  timeZone: '', // zona horaria de la streamer (la manda su navegador) para separar el historial por fechas
  mirrorPlates: false, // Modo Espejo: voltea solo el lienzo 3D (placas/cápsulas/podio) para la cámara del directo
  soundEnabled: true,
  autoReloadOnUpdate: false,

  // Sección EN VIVO: Batalla Top 3, Rankings en tiempo real, Super Fans, Modo Tecno y Voz ("Lays" opcional)
  top3DisplayStyle: 'podium',   // 'podium' (trofeos) | 'sequence' (placas) | 'scenes' (Ascensos)
  autoBattleTop3: true,
  enableDonorsRanking: true,
  enableTapTapRanking: true,
  enableChatRanking: true,
  enableSubscriberAlerts: true,
  technoMode: false,
  technoVolume: 0.75,
  liveShowcaseDurationMs: 5500,
  voiceWakeWord: 'lays',
  voiceAliases: '',
  voiceDefaultCount: 3,
  voiceFeedbackHud: true,

  // Ajuste fino
  avatarTopPct: 33,
  nameTopPct: 60,
  levelTopPct: 78,
  plaqueScale: 1.0
};

const DEFAULT_STATE = {
  config: DEFAULT_CONFIG,
  mvps: DEFAULT_MVPS,
  excludedHandles: [],
  customPlaques: {},
  history: [],
  liveHistory: [], // historial de cada LIVE (tops completos + lo que pasó), ver lib/liveHistory.js
  superFans: [], // Super Fans detectados en el LIVE o agregados a mano, ver lib/superFans.js
  livePhotos: {}, // Fotos de los MVP tal como llegaron en el LIVE (ver sanitizeLivePhotos)
  studioPin: null // PIN del Studio (solo el hash, ver lib/studioPin.js)
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadState() {
  ensureDataDir();
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const mergedCfg = { ...DEFAULT_CONFIG, ...(parsed.config || {}) };
      mergedCfg.collectionPresets = {
        plaques: { ...DEFAULT_CONFIG.collectionPresets.plaques, ...(parsed.config?.collectionPresets?.plaques || {}) },
        capsules: { ...DEFAULT_CONFIG.collectionPresets.capsules, ...(parsed.config?.collectionPresets?.capsules || {}) }
      };
      return {
        config: mergedCfg,
        mvps: Array.isArray(parsed.mvps) ? parsed.mvps : structuredClone(DEFAULT_MVPS),
        excludedHandles: Array.isArray(parsed.excludedHandles)
          ? [...new Set(parsed.excludedHandles.map((h) => String(h || '').toLowerCase().replace(/^@/, '')).filter(Boolean))]
          : [],
        customPlaques: parsed.customPlaques && typeof parsed.customPlaques === 'object' ? parsed.customPlaques : {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 50) : [],
        liveHistory: sanitizeHistory(parsed.liveHistory),
        superFans: sanitizeSuperFans(parsed.superFans),
        livePhotos: sanitizeLivePhotos(parsed.livePhotos),
        studioPin: sanitizePinRecord(parsed.studioPin)
      };
    }
  } catch (err) {
    console.warn('[Storage] No se pudo leer state.json, usando valores por defecto:', err.message);
  }
  return structuredClone(DEFAULT_STATE);
}

export function saveState(state) {
  ensureDataDir();
  try {
    const safeState = {
      config: state.config,
      mvps: (state.mvps || []).slice(0, 60),
      excludedHandles: [...new Set((state.excludedHandles || []).map((h) => String(h || '').toLowerCase().replace(/^@/, '')).filter(Boolean))].slice(0, 200),
      customPlaques: state.customPlaques || {},
      history: (state.history || []).slice(0, 50),
      liveHistory: state.liveHistory || [],
      superFans: state.superFans || [],
      livePhotos: state.livePhotos || {},
      studioPin: state.studioPin || null
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(safeState, null, 2), 'utf8');
  } catch (err) {
    console.error('[Storage] Error guardando state.json:', err.message);
  }
}

/**
 * Construye el respaldo portátil para Google Drive y Exportar/Importar JSON
 * (excluye claves secretas como eulerApiKey si se desea o las conserva según privacidad).
 */
export function buildBackupPayload(state) {
  const { eulerApiKey, ...safeConfig } = state.config || {};
  return {
    schemaVersion: 2,
    app: 'tiktok-fanclub-ipad-mvp',
    updatedAt: new Date().toISOString(),
    config: safeConfig,
    mvps: (state.mvps || []).slice(0, 60),
    excludedHandles: (state.excludedHandles || []).slice(0, 200),
    history: (state.history || []).slice(0, 50),
    liveHistory: state.liveHistory || [],
    superFans: state.superFans || [],
    livePhotos: state.livePhotos || {},
    // Solo el hash del PIN (para que sobreviva a los reinicios de Render); nunca sale en el archivo descargado
    studioPin: state.studioPin || null
  };
}

/**
 * Aplica un respaldo descargado de Google Drive o importado de JSON sobre appState.
 */
export function applyBackupToState(state, backup) {
  if (!backup || typeof backup !== 'object') {
    throw new Error('El archivo de respaldo no tiene un formato JSON válido.');
  }
  if (backup.config && typeof backup.config === 'object') {
    const { eulerApiKey: _ignore, ...incomingCfg } = backup.config;
    state.config = {
      ...DEFAULT_CONFIG,
      ...state.config,
      ...incomingCfg
    };
  }
  if (Array.isArray(backup.mvps)) {
    state.mvps = backup.mvps
      .filter((m) => m && (m.username || m.nickname))
      .map((m) => {
        const cleanUser = String(m.username || '').trim().replace(/^@/, '');
        // Foto personalizada subida por la streamer: se conserva tal cual (no se cambia por la de TikTok)
        const ownPhoto = String(m.avatarUrl || '');
        const keepCustomPhoto =
          m.customPhoto !== false &&
          ownPhoto.length < 220000 &&
          /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ownPhoto);
        return {
          id: String(m.id || `mvp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
          nickname: String(m.nickname || cleanUser || 'MVP Fan').trim().slice(0, 32),
          username: cleanUser.slice(0, 32),
          level: Math.max(1, Math.min(50, parseInt(m.level, 10) || 30)),
          // Si tiene usuario real, apuntar al endpoint auto-recuperable /api/avatar/<user> para que nunca se rompa al restaurar!
          avatarUrl: keepCustomPhoto
            ? ownPhoto
            : cleanUser && !SAMPLE_MVP_IDS.has(m.id) ? `/api/avatar/${encodeURIComponent(cleanUser.toLowerCase())}` : String(m.avatarUrl || ''),
          ...(keepCustomPhoto ? { customPhoto: true, customPhotoAt: String(m.customPhotoAt || '') } : {}),
          clubName: String(m.clubName || state.config.clubTitle || 'CLUB DE FANS').trim(),
          source: m.source || (String(m.id || '').startsWith('live-') ? 'live' : 'manual')
        };
      })
      .sort((a, b) => b.level - a.level)
      .slice(0, 60);
  }
  if (Array.isArray(backup.excludedHandles)) {
    state.excludedHandles = [
      ...new Set(backup.excludedHandles.map((h) => String(h || '').toLowerCase().replace(/^@/, '')).filter(Boolean))
    ].slice(0, 200);
  }
  if (Array.isArray(backup.history)) {
    state.history = backup.history.slice(0, 50);
  }
  // Historial de LIVES de la cuenta: se JUNTA con el que ya había (no se pierde el LIVE en curso)
  if (Array.isArray(backup.liveHistory)) {
    state.liveHistory = mergeHistory(state.liveHistory, sanitizeHistory(backup.liveHistory));
  }
  // PIN del Studio: gana el más nuevo (un respaldo viejo no revive un PIN cambiado o quitado)
  if (backup.studioPin) {
    state.studioPin = newerPinRecord(state.studioPin, backup.studioPin);
  }
  if (backup.livePhotos && typeof backup.livePhotos === 'object') {
    state.livePhotos = mergeLivePhotos(state.livePhotos, backup.livePhotos);
  }
  // Super Fans: también se juntan (no se pierde ninguno agregado o detectado después del respaldo)
  if (Array.isArray(backup.superFans)) {
    state.superFans = mergeSuperFans(state.superFans, backup.superFans);
  }
  saveState(state);
  return state;
}
