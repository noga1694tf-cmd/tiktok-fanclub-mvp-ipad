import { EventEmitter } from 'events';
import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  SignatureRateLimitError,
  UserOfflineError,
  SignConfig
} from 'tiktok-live-connector';

// La librería arma sus clientes de EulerStream una sola vez (la primera conexión) y después ya no vuelve a leer la
// API Key: una clave pegada en Configuración con el servidor encendido no se usaba hasta reiniciarlo. Si la clave
// cambió, se descartan esos clientes para que se armen de nuevo con la clave actual.
function syncEulerApiKey(key) {
  const wanted = key || process.env.SIGN_API_KEY || undefined;
  if (SignConfig.apiKey === wanted) return;
  SignConfig.apiKey = wanted;
  SignConfig.cachedInstances = undefined;
}

// Reintentos con EulerStream (el servicio que firma la conexión con TikTok). Sin cuenta su límite es por día,
// así que cuando avisa "límite" no se vuelve a insistir hasta que se libere (mínimo 30 min, máximo 6 h).
const RATE_LIMIT_MIN_WAIT_MS = 30 * 60 * 1000;
const RATE_LIMIT_MAX_WAIT_MS = 6 * 60 * 60 * 1000;
// Recién cortada la conexión (o recién tocado Conectar) se reintenta rápido durante este rato
const FAST_RETRY_WINDOW_MS = 10 * 60 * 1000;
// Una pantalla que se abre adelanta el siguiente intento, pero como mucho una vez por minuto
const NUDGE_COOLDOWN_MS = 60 * 1000;

function formatWait(ms) {
  return ms < 90 * 60 * 1000 ? `${Math.max(1, Math.round(ms / 60000))} minutos` : `${Math.round(ms / 3600000)} horas`;
}

// Valores exactos del protobuf v3 de TikTok Live (tiktok-live-proto/v3)
const BARRAGE_TYPE_FANS_LEVEL_UPGRADE = 10;
const BARRAGE_TYPE_FANS_LEVEL_ENTRANCE = 11;
const BADGE_SCENE_TYPE_FANS = 10;

// LinkMicBattleBattleAction enum de tiktok-live-proto/v3
const BATTLE_ACTION_UNKNOWN = 0;
const BATTLE_ACTION_OPEN = 4;
const BATTLE_ACTION_FINISH = 5;
const BATTLE_ACTION_CUT_SHORT = 6;
const BATTLE_ACTION_ACCEPT = 7;
// BattleSettingsBattleStatus enum de tiktok-live-proto/v3 (viene en battleSettings.status)
const BATTLE_STATUS_NOT_STARTED = 0;
const BATTLE_STATUS_STARTED = 1;
const BATTLE_STATUS_FINISHED = 2;
const BATTLE_STATUS_PUNISH_STARTED = 3;
const BATTLE_STATUS_PUNISH_FINISHED = 4;
// LinkMicArmiesTriggerReason enum de tiktok-live-proto/v3 (viene en linkMicArmies.triggerReason)
const ARMIES_TRIGGER_BATTLE_END = 2;
// Espera corta tras la señal de fin para recibir el último marcador de puntos antes de armar el Top 3
const BATTLE_FINISH_GRACE_MS = 1500;
const BATTLE_DEFAULT_DURATION_SEC = 300;
// Tras cerrar una batalla, ignorar señales ambiguas un rato (marcadores tardíos) salvo un inicio claro (revancha)
const BATTLE_REMATCH_MIN_GAP_MS = 20000;

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// roomInfo de tiktok-live-connector 2.x es la respuesta cruda de webcast room/info: { data: { owner: { id_str } } }
function extractHostUserId(roomInfo) {
  const ri = roomInfo || {};
  const data = ri.data && typeof ri.data === 'object' ? ri.data : ri;
  const owner = data.owner || data.owner_user || ri.owner || {};
  return String(
    owner.id_str ||
    owner.idStr ||
    data.owner_user_id_str ||
    data.owner_user_id ||
    owner.id ||
    ''
  );
}

function extractImageUrl(img) {
  if (!img) return '';
  if (typeof img === 'string') return img;
  return img.urlList?.[0] || img.url_list?.[0] || img.urls?.[0] || '';
}

function extractAvatarUrl(user) {
  if (!user) return '';
  return (
    extractImageUrl(user.avatarLarge) ||
    extractImageUrl(user.avatarMedium) ||
    extractImageUrl(user.avatarThumb) ||
    user.profilePictureUrl ||
    ''
  );
}

function extractUserIdentity(user) {
  if (!user) return null;
  const userId = String(user.idStr || user.id || user.userId || user.displayId || user.uniqueId || '');
  const username = String(user.displayId || user.uniqueId || '').replace(/^@/, '');
  const nickname = String(user.nickname || username || 'Fan');
  if (!userId && !username && !nickname) return null;

  return {
    userId: userId || username || nickname,
    username: username || nickname,
    nickname,
    avatarUrl: extractAvatarUrl(user),
    // Versión mediana/chica de la misma foto: la que se guarda en el respaldo para que no se pierda
    avatarSmallUrl: extractImageUrl(user.avatarMedium) || extractImageUrl(user.avatarThumb) || ''
  };
}

function parseLevelNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/\d+/);
    if (match) return parseInt(match[0], 10);
  }
  return 0;
}

/** Nivel escrito en el texto de una insignia: «33», «Nv. 33»… pero no los números del nombre de un club («Team 50»). */
function parseBadgeLevelText(value) {
  const m = String(value ?? '').match(/^\s*(?:lv|lvl|nv|nivel|level)?\.?\s*(\d{1,3})\s*$/i);
  return m ? parseInt(m[1], 10) : 0;
}

function extractFanClubFromUser(user) {
  if (!user) return { level: 0, clubName: '' };

  const fcData = user.fansClub?.data;
  if (fcData && typeof fcData.level === 'number' && fcData.level > 0) {
    return {
      level: fcData.level,
      clubName: fcData.clubName || ''
    };
  }

  if (user.fansClubInfo) {
    const lvl = parseLevelNumber(user.fansClubInfo.fansLevel);
    if (lvl > 0) {
      return {
        level: lvl,
        clubName: user.fansClubInfo.fansClubName || ''
      };
    }
  }

  const badges = user.badgeList || user.badges || [];
  if (Array.isArray(badges)) {
    for (const badge of badges) {
      if (badge?.sceneType === BADGE_SCENE_TYPE_FANS) {
        const combineStr = badge.combine?.str || '';
        const textPattern = badge.combine?.text?.defaultPattern || badge.text?.defaultPattern || '';
        const strVal = badge.str?.str || '';
        // TikTok ya no escribe el nivel en la insignia: ahí viene el NOMBRE del club y el número va aparte, en
        // privilegeLogExtra.level. Leyendo solo el texto, todos los que comentaban salían como nivel 0 (visto el
        // 2026-12-23): no se agregaban MVP nuevos ni se les actualizaba la foto. El texto queda de respaldo.
        const lvl =
          parseBadgeLevelText(badge.privilegeLogExtra?.level) ||
          parseBadgeLevelText(combineStr) ||
          parseBadgeLevelText(strVal) ||
          parseBadgeLevelText(textPattern);

        if (lvl > 0) {
          return {
            level: lvl,
            clubName: badge.combine?.text?.pieces?.[0] || ''
          };
        }
      }
    }
  }

  return { level: 0, clubName: '' };
}

function extractLevelFromBarrageText(msg) {
  const pieces = [
    ...(msg?.content?.pieces || []),
    ...(msg?.commonBarrageContent?.pieces || [])
  ];
  for (const piece of pieces) {
    if (piece?.stringValue) {
      const n = parseLevelNumber(piece.stringValue);
      if (n > 0 && n <= 100) return n;
    }
  }
  const patterns = [
    msg?.content?.defaultPattern || '',
    msg?.commonBarrageContent?.defaultPattern || ''
  ].join(' ');
  const m = patterns.match(/(?:level|nivel|lv\.?)\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}

export class TikTokFanClubDetector extends EventEmitter {
  constructor({ debug = false } = {}) {
    super();
    this.debug = debug;
    this.connection = null;
    this.currentUsername = '';
    this.eulerApiKey = '';
    this.status = 'disconnected'; // disconnected | waiting_live | connecting | connected | error
    this.lastError = '';
    this.roomId = '';
    this.hostUserId = '';
    this.viewerCount = 0;

    this.autoRetryEnabled = false;
    this.retryTimer = null;
    // Ritmo rápido: justo después de un corte o de tocar Conectar (ver FAST_RETRY_WINDOW_MS)
    this.retryIntervalMs = 25000;
    // Ritmo mientras se espera a que empiece un LIVE (el servidor lo ajusta con retryDelay)
    this.waitingRetryMs = 45000;
    this.retryDueAt = 0;
    this.fastRetryUntil = 0;
    this.rateLimitedUntil = 0;
    this.lastNudgeAt = 0;
    // Opcional: función que devuelve cada cuánto reintentar mientras se espera un LIVE (el servidor espacia
    // los intentos si no hay pantallas abiertas)
    this.retryDelay = null;

    this.knownLevels = new Map();
    this.triggeredLevels = new Map();

    // Rankings en vivo de la transmisión actual (Batalla PK, Donadores, Tap Tap, Chat y Suscriptores/Super Fans)
    this.donors = new Map();      // userId -> { userId, username, nickname, avatarUrl, score }
    this.tappers = new Map();     // userId -> { userId, username, nickname, avatarUrl, score }
    this.chatters = new Map();    // userId -> { userId, username, nickname, avatarUrl, score }
    this.recentSubscribers = [];  // últimos 25 nuevos suscriptores / super fans
    this.giftStreakSeen = new Map(); // groupId/key -> lastRepeatCount para no duplicar combos
    this.totalCoins = 0;
    this.totalLikes = 0;
    this.totalMessages = 0;

    this.battle = {
      active: false,
      battleId: '',
      startedAt: 0,
      startTimeMs: 0,
      hostScore: 0,
      rivalScore: 0,
      currentTop3: [],
      lastTop3: [],
      lastEndedAt: ''
    };
    this.finishedBattleIds = new Map(); // battleId -> { finishedAt, startTimeMs } (para ignorar marcadores tardíos y aceptar revanchas)
    this.lastBattleFinishedAt = 0;
    this.battleFallbackTimer = null;
    this.battleFinishTimer = null;
    this.battleDonors = new Map(); // regalos recibidos en NUESTRA sala durante la batalla actual (respaldo del Top 3)
    this.statsEmitTimer = null;
  }

  resetLiveStats() {
    this.donors.clear();
    this.tappers.clear();
    this.chatters.clear();
    this.recentSubscribers = [];
    this.giftStreakSeen.clear();
    this.totalCoins = 0;
    this.totalLikes = 0;
    this.totalMessages = 0;
    if (this.battleFallbackTimer) {
      clearTimeout(this.battleFallbackTimer);
      this.battleFallbackTimer = null;
    }
    if (this.battleFinishTimer) {
      clearTimeout(this.battleFinishTimer);
      this.battleFinishTimer = null;
    }
    this.battleDonors.clear();
    this.battle = {
      active: false,
      battleId: '',
      startedAt: 0,
      startTimeMs: 0,
      hostScore: 0,
      rivalScore: 0,
      currentTop3: [],
      lastTop3: [],
      lastEndedAt: ''
    };
    this.emitLiveStatsNow();
  }

  /** Tops completos para guardar en el historial. */
  getFullStats(limit = 100) {
    return {
      donors: this.getTopFromMap(this.donors, limit),
      tappers: this.getTopFromMap(this.tappers, limit),
      chatters: this.getTopFromMap(this.chatters, limit),
      totals: { totalCoins: this.totalCoins, totalLikes: this.totalLikes, totalMessages: this.totalMessages }
    };
  }

  /**
   * Recupera los tops guardados del LIVE en curso (p. ej. después de que Render reinició el servidor):
   * se SUMAN a lo que ya se haya contado desde que el servidor volvió.
   */
  seedLiveStats(record) {
    if (!record) return;
    const seedMap = (map, list) => {
      for (const u of Array.isArray(list) ? list : []) {
        const userId = String(u?.userId || '');
        const score = Math.max(0, Number(u?.score) || 0);
        if (!userId || score <= 0) continue;
        const prev = map.get(userId);
        map.set(userId, {
          userId,
          username: prev?.username || u.username || '',
          nickname: prev?.nickname || u.nickname || u.username || 'Fan',
          avatarUrl: prev?.avatarUrl || '',
          score: (prev?.score || 0) + score
        });
      }
    };
    seedMap(this.donors, record.donors);
    seedMap(this.tappers, record.tappers);
    seedMap(this.chatters, record.chatters);
    this.totalCoins += Math.max(0, Number(record.totals?.coins) || 0);
    this.totalLikes += Math.max(0, Number(record.totals?.likes) || 0);
    this.totalMessages += Math.max(0, Number(record.totals?.messages) || 0);
    this.emitLiveStatsNow();
  }

  getTopFromMap(map, limit = 10) {
    return Array.from(map.values())
      .filter((u) => Number(u.score) > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((u, idx) => ({ ...u, rank: idx + 1 }));
  }

  getLiveStats() {
    return {
      battle: {
        active: this.battle.active,
        battleId: this.battle.battleId,
        hostScore: this.battle.hostScore,
        rivalScore: this.battle.rivalScore,
        currentTop3: this.battle.currentTop3.slice(0, 3),
        lastTop3: this.battle.lastTop3.slice(0, 3),
        lastEndedAt: this.battle.lastEndedAt
      },
      topDonors: this.getTopFromMap(this.donors, 10),
      topTappers: this.getTopFromMap(this.tappers, 10),
      topChatters: this.getTopFromMap(this.chatters, 10),
      recentSubscribers: this.recentSubscribers.slice(0, 12),
      totals: {
        totalCoins: this.totalCoins,
        totalLikes: this.totalLikes,
        totalMessages: this.totalMessages,
        totalSubs: this.recentSubscribers.length
      }
    };
  }

  emitLiveStatsNow() {
    if (this.statsEmitTimer) {
      clearTimeout(this.statsEmitTimer);
      this.statsEmitTimer = null;
    }
    this.emit('liveStats', this.getLiveStats());
  }

  scheduleLiveStatsEmit(delayMs = 900) {
    if (this.statsEmitTimer) return;
    this.statsEmitTimer = setTimeout(() => {
      this.statsEmitTimer = null;
      this.emit('liveStats', this.getLiveStats());
    }, delayMs);
  }

  upsertRankedUser(map, identity, value, mode = 'add') {
    if (!identity || !identity.userId) return;
    const val = Math.max(0, Number(value) || 0);
    if (val <= 0) return;
    const prev = map.get(identity.userId);
    const nextScore = mode === 'max'
      ? Math.max(prev?.score || 0, val)
      : (prev?.score || 0) + val;
    map.set(identity.userId, {
      userId: identity.userId,
      username: identity.username || prev?.username || '',
      nickname: identity.nickname || prev?.nickname || identity.username || 'Fan',
      avatarUrl: identity.avatarUrl || prev?.avatarUrl || '',
      score: nextScore
    });
    if (map.size > 400) {
      const top250 = this.getTopFromMap(map, 250);
      map.clear();
      for (const item of top250) map.set(item.userId, item);
    }
  }

  getState() {
    return {
      status: this.status,
      username: this.currentUsername,
      roomId: this.roomId,
      viewerCount: this.viewerCount,
      lastError: this.lastError,
      trackedFans: this.knownLevels.size,
      autoRetryEnabled: this.autoRetryEnabled,
      nextRetryAt: this.retryDueAt || 0,
      rateLimitedUntil: this.rateLimitedUntil > Date.now() ? this.rateLimitedUntil : 0
    };
  }

  setStatus(status, lastError = '') {
    this.status = status;
    this.lastError = lastError;
    this.emit('status', this.getState());
  }

  clearRetryTimer() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.retryDueAt = 0;
  }

  nextRetryDelay() {
    if (Date.now() < this.fastRetryUntil) return this.retryIntervalMs;
    const custom = typeof this.retryDelay === 'function' ? Number(this.retryDelay()) : NaN;
    return Number.isFinite(custom) && custom > 0 ? custom : this.waitingRetryMs;
  }

  // Se abrió una pantalla mientras se esperaba con el intervalo largo: volver a preguntar pronto.
  // No adelanta nada si EulerStream pidió esperar, y como mucho una vez por minuto (las pantallas se reconectan a menudo).
  nudgeRetry() {
    if (!this.retryTimer || !this.autoRetryEnabled) return;
    const now = Date.now();
    if (now < this.rateLimitedUntil) return;
    if (now - this.lastNudgeAt < NUDGE_COOLDOWN_MS) return;
    if (this.retryDueAt - now <= this.retryIntervalMs) return;
    this.lastNudgeAt = now;
    this.scheduleAutoRetry(5000);
  }

  // Cuánto esperar después de que EulerStream respondió "límite": hasta la hora que indica, entre 30 min y 6 h
  rateLimitWaitMs(err) {
    const now = Date.now();
    const reset = Number(err?.resetTime);
    const retryAfter = Number(err?.retryAfter);
    let wait = 0;
    if (Number.isFinite(reset) && reset > now) wait = reset - now;
    else if (Number.isFinite(retryAfter) && retryAfter > 0) wait = retryAfter;
    return Math.min(Math.max(wait, RATE_LIMIT_MIN_WAIT_MS), RATE_LIMIT_MAX_WAIT_MS);
  }

  enterWaitingLive(username, silentOffline) {
    this.setStatus('waiting_live', `Esperando a que @${username} inicie LIVE (reintentando automáticamente)…`);
    if (!silentOffline) {
      this.logDebug(`@${username} aún no está en LIVE. Se revisará cada ${Math.round(this.nextRetryDelay() / 1000)} s…`);
    }
    this.scheduleAutoRetry();
    return this.getState();
  }

  scheduleAutoRetry(delayMs) {
    this.clearRetryTimer();
    if (!this.autoRetryEnabled || !this.currentUsername) return;
    const wait = Number.isFinite(delayMs) && delayMs >= 0 ? delayMs : this.nextRetryDelay();
    this.retryDueAt = Date.now() + wait;
    this.retryTimer = setTimeout(async () => {
      this.retryTimer = null;
      this.retryDueAt = 0;
      if (!this.autoRetryEnabled || this.status === 'connected' || this.status === 'connecting') return;
      try {
        await this.connect(this.currentUsername, this.eulerApiKey, { autoRetry: true, silentOffline: true, retrying: true });
      } catch {
        // scheduleAutoRetry ya se vuelve a programar dentro de connect
      }
    }, wait);
  }

  async disconnect() {
    this.autoRetryEnabled = false;
    this.clearRetryTimer();
    if (this.connection) {
      try {
        this.connection.removeAllListeners();
        await this.connection.disconnect();
      } catch {
        // Ignorar errores al desconectar una conexión ya cerrada
      }
      this.connection = null;
    }
    this.roomId = '';
    this.viewerCount = 0;
    this.setStatus('disconnected', '');
  }

  async connect(username, eulerApiKey = '', { autoRetry = false, silentOffline = false, retrying = false } = {}) {
    // TikTok responde user_not_found si el @usuario lleva mayúsculas (ej. "Villerlie") -> siempre en minúsculas
    const cleanUsername = String(username || '').trim().replace(/^@/, '').toLowerCase();
    if (!cleanUsername) {
      throw new Error('Debes escribir un usuario de TikTok válido (sin @).');
    }

    this.clearRetryTimer();
    if (this.connection) {
      try {
        this.connection.removeAllListeners();
        await this.connection.disconnect();
      } catch {
        // noop
      }
      this.connection = null;
    }

    const switchingAccount = this.statsAccount !== cleanUsername;
    // Avisar ANTES de cambiar de cuenta: el servidor guarda en el historial lo que llevaba el LIVE anterior
    if (switchingAccount) this.emit('liveStatsWillReset');
    this.currentUsername = cleanUsername;
    this.eulerApiKey = String(eulerApiKey || '').trim();
    this.autoRetryEnabled = Boolean(autoRetry);
    if (!retrying) {
      // Alguien tocó Conectar (o el servidor recién arrancó): intento inmediato y reintentos rápidos un rato
      this.rateLimitedUntil = 0;
      this.fastRetryUntil = Date.now() + FAST_RETRY_WINDOW_MS;
    }
    this.knownLevels.clear();
    this.triggeredLevels.clear();
    this.hostUserId = '';
    // Los tops (Tap Tap, donadores, chat) son de TODO el LIVE: TikTok corta la conexión varias veces y antes
    // cada reconexión los ponía en cero. Solo se reinician al leer otra cuenta (o cuando el servidor decide
    // que empezó un LIVE nuevo, ver liveHistory).
    if (switchingAccount) {
      this.resetLiveStats();
      this.statsAccount = cleanUsername;
    }
    this.setStatus('connecting', '');

    const options = {
      processInitialData: false,
      fetchRoomInfoOnConnect: true,
      enableExtendedGiftInfo: false
    };

    if (this.eulerApiKey) {
      options.signApiKey = this.eulerApiKey;
    }
    syncEulerApiKey(this.eulerApiKey);

    const conn = new TikTokLiveConnection(cleanUsername, options);
    this.connection = conn;

    this.bindEvents(conn);

    // En los reintentos automáticos primero se pregunta si está en LIVE (TikTok responde eso sin gastar el
    // límite de EulerStream). Solo si lo está —o si no se pudo saber— se pide la conexión firmada, que es lo que
    // EulerStream cuenta como "conexión iniciada".
    if (retrying) {
      let isLive = null;
      try {
        isLive = await conn.fetchIsLive();
      } catch {
        isLive = null;
      }
      if (this.connection !== conn) return this.getState(); // llegó un Conectar/Desconectar mientras tanto
      if (isLive === false) {
        conn.removeAllListeners();
        this.connection = null;
        return this.enterWaitingLive(cleanUsername, silentOffline);
      }
    }

    try {
      const state = await conn.connect();
      this.roomId = String(state?.roomId || '');
      this.hostUserId = extractHostUserId(state?.roomInfo || conn.roomInfo);
      this.setStatus('connected', '');
      this.logDebug(
        `Conectado al LIVE de @${cleanUsername} (Room ${this.roomId || 'N/A'} · ID anfitrión ${this.hostUserId || 'pendiente: se detectará en la batalla'})`
      );
      return this.getState();
    } catch (err) {
      const { friendly, isOffline, isRateLimited } = this.formatError(err, cleanUsername);
      this.connection = null;

      if (this.autoRetryEnabled && isOffline) {
        return this.enterWaitingLive(cleanUsername, silentOffline);
      }

      if (isRateLimited) {
        const wait = this.rateLimitWaitMs(err);
        let message = friendly;
        if (this.autoRetryEnabled) {
          this.rateLimitedUntil = Date.now() + wait;
          message = `${friendly} Para no gastar más el límite, el próximo intento automático será en ${formatWait(wait)}.`;
          this.logDebug(`EulerStream llegó al límite de conexiones: próximo intento automático en ${formatWait(wait)}.`);
        }
        this.setStatus('error', message);
        if (this.autoRetryEnabled) this.scheduleAutoRetry(wait);
        throw new Error(message);
      }

      this.setStatus('error', friendly);
      if (this.autoRetryEnabled) {
        this.scheduleAutoRetry();
      }
      throw new Error(friendly);
    }
  }

  formatError(err, username) {
    const raw = err?.message || String(err || 'Error desconocido');
    const lower = raw.toLowerCase();

    if (
      err instanceof SignatureRateLimitError ||
      lower.includes('rate limit') ||
      lower.includes('too many connections') ||
      lower.includes('429')
    ) {
      const label = raw.match(/\((rate_limit[^)]*)\)/i)?.[1] || '';
      return {
        isOffline: false,
        isRateLimited: true,
        friendly: this.eulerApiKey
          ? `Tu API Key de EulerStream llegó a su límite de conexiones${label ? ` (${label})` : ''}. Revisa tu plan en eulerstream.com.`
          : `EulerStream (el servicio gratis que lee el LIVE de TikTok) llegó a su límite de conexiones de hoy${label ? ` (${label})` : ''}. Crea una cuenta gratis en eulerstream.com y pega tu API Key en Configuración.`
      };
    }
    if (
      err instanceof UserOfflineError ||
      lower.includes("isn't online") ||
      lower.includes('offline') ||
      lower.includes('not live') ||
      lower.includes('user_not_found') ||
      lower.includes('roomid')
    ) {
      return {
        isOffline: true,
        friendly: `@${username} no está en LIVE en este momento (o el usuario no existe).`
      };
    }
    if (lower.includes('rate limit') || lower.includes('429') || lower.includes('sign') || lower.includes('api key')) {
      return {
        isOffline: false,
        friendly: `TikTok/EulerStream pidió autenticación o llegó al límite gratuito. Agrega tu API Key gratuita de eulerstream.com en Configuración. (${raw})`
      };
    }
    return {
      isOffline: false,
      friendly: `No se pudo conectar a @${username}: ${raw}`
    };
  }

  bindEvents(conn) {
    conn.on(ControlEvent.DISCONNECTED, () => {
      if (this.connection === conn) {
        this.roomId = '';
        this.connection = null;
        if (this.autoRetryEnabled) {
          this.setStatus('waiting_live', `Conexión cerrada. Esperando próximo LIVE de @${this.currentUsername}…`);
          // TikTok corta la conexión varias veces por LIVE: reconectar rápido un rato
          this.fastRetryUntil = Date.now() + FAST_RETRY_WINDOW_MS;
          this.scheduleAutoRetry();
        } else {
          this.setStatus('disconnected', 'La conexión con el LIVE se cerró.');
        }
      }
    });

    conn.on(ControlEvent.ERROR, (err) => {
      // Además del paso que falló, la primera línea del motivo (antes solo decía "Error while connecting")
      const info = String(err?.info || '');
      const cause = String(err?.exception?.message || err?.message || '').split('\n')[0].trim().slice(0, 160);
      const msg = info && cause && cause !== info ? `${info} (${cause})` : info || cause || String(err);
      this.logDebug(`Error de conexión: ${msg}`);
    });

    conn.on(WebcastEvent.STREAM_END, () => {
      this.logDebug('El LIVE ha terminado.');
      this.connection = null;
      if (this.autoRetryEnabled) {
        this.setStatus('waiting_live', `LIVE finalizado. En espera automática para el siguiente LIVE de @${this.currentUsername}…`);
        this.fastRetryUntil = Date.now() + FAST_RETRY_WINDOW_MS;
        this.scheduleAutoRetry();
      } else {
        this.setStatus('disconnected', 'El LIVE finalizó.');
      }
    });

    conn.on(WebcastEvent.ROOM_USER, (data) => {
      if (typeof data?.viewerCount === 'number') {
        this.viewerCount = data.viewerCount;
        this.emit('status', this.getState());
      }
      // Escanear automáticamente la lista de espectadores top de la sala para detectar MVPs (Nv. 30-50) y Top Donadores
      const ranks = data?.ranks || data?.ranksList || data?.topViewers || [];
      let updatedDonors = false;
      if (Array.isArray(ranks)) {
        for (const item of ranks) {
          const rawUser = item?.user || item;
          if (!rawUser) continue;
          const identity = extractUserIdentity(rawUser);
          if (!identity) continue;
          const { level, clubName } = extractFanClubFromUser(rawUser);
          if (level > 0) {
            this.observeUserLevel(identity, level, clubName, 'room-user');
          }
          const coinScore = Number(item?.score || item?.coinCount || 0);
          if (coinScore > 0) {
            this.upsertRankedUser(this.donors, identity, coinScore, 'max');
            updatedDonors = true;
          }
        }
      }
      if (updatedDonors) this.scheduleLiveStatsEmit(1200);
    });

    // CAPA 1 (PRINCIPAL): Evento oficial de subida de nivel del Club de Fans
    conn.on(WebcastEvent.BARRAGE, (msg) => {
      const contentKey = (msg?.content?.key || msg?.commonBarrageContent?.key || '').toLowerCase();
      const isFansUpgradeByType = msg?.msgType === BARRAGE_TYPE_FANS_LEVEL_UPGRADE;
      const isFansEntrance = msg?.msgType === BARRAGE_TYPE_FANS_LEVEL_ENTRANCE;
      const isFansUpgradeByKey =
        contentKey.includes('fans_level_upgrade') ||
        contentKey.includes('fansclub_upgrade') ||
        contentKey.includes('fan_club_level') ||
        contentKey.includes('fans_club_level') ||
        (contentKey.includes('fans') && contentKey.includes('upgrade'));

      const rawUser = msg?.fansLevelParam?.user || msg?.user;
      const identity = extractUserIdentity(rawUser);

      if (isFansEntrance && identity) {
        const grade = msg?.fansLevelParam?.currentGrade || extractFanClubFromUser(rawUser).level;
        this.observeUserLevel(identity, grade, extractFanClubFromUser(rawUser).clubName, 'barrage-entrance');
        return;
      }

      // Detectar también Super Fan / Suscripción enviados vía BARRAGE
      if (
        identity &&
        (contentKey.includes('super_fan') ||
          contentKey.includes('superfan') ||
          contentKey.includes('subscribe_join') ||
          contentKey.includes('sub_notify'))
      ) {
        this.recordSubscriberEvent({
          identity,
          kind: contentKey.includes('super') ? 'superfan' : 'subscriber',
          months: 1,
          source: 'tiktok-barrage-sub'
        });
      }

      if (isFansUpgradeByType || isFansUpgradeByKey || (msg?.fansLevelParam?.currentGrade > 0 && !isFansEntrance)) {
        if (!identity) return;

        const userClub = extractFanClubFromUser(rawUser);
        const newLevel =
          msg?.fansLevelParam?.currentGrade ||
          userClub.level ||
          extractLevelFromBarrageText(msg) ||
          1;

        const prevLevel = this.knownLevels.get(identity.userId) || Math.max(0, newLevel - 1);
        this.triggerLevelUp({
          identity,
          newLevel,
          previousLevel: prevLevel,
          clubName: userClub.clubName,
          source: 'tiktok-barrage-upgrade'
        });
      }
    });

    // CAPA 2 (RESPALDO): Seguimiento de cambios de nivel del Club de Fans + Rankings en tiempo real
    const observeEventUser = (sourceName) => (data) => {
      const rawUser = data?.user;
      if (!rawUser) return null;
      const identity = extractUserIdentity(rawUser);
      if (!identity) return null;

      const { level, clubName } = extractFanClubFromUser(rawUser);
      this.observeUserLevel(identity, level, clubName, sourceName);
      return identity;
    };

    // 1) REGALOS -> Top Donadores del LIVE (con deduplicación de combos/streaks)
    conn.on(WebcastEvent.GIFT, (data) => {
      const identity = observeEventUser('gift')(data);
      if (!identity) return;
      const diamondUnit = Number(data?.gift?.diamondCount || data?.diamondCount || 0);
      const repeatCount = Math.max(1, Number(data?.repeatCount || 1));
      const isStreakable = Number(data?.gift?.type) === 1 || Boolean(data?.gift?.combo);
      const streakKey = String(data?.groupId || `${identity.userId}:${data?.giftId || data?.gift?.id || 'g'}`);

      let deltaRepeat = repeatCount;
      if (isStreakable) {
        const prevCount = this.giftStreakSeen.get(streakKey) || 0;
        deltaRepeat = Math.max(0, repeatCount - prevCount);
        if (Number(data?.repeatEnd) === 1) {
          this.giftStreakSeen.delete(streakKey);
        } else {
          this.giftStreakSeen.set(streakKey, Math.max(prevCount, repeatCount));
          if (this.giftStreakSeen.size > 500) {
            const firstKey = this.giftStreakSeen.keys().next().value;
            if (firstKey) this.giftStreakSeen.delete(firstKey);
          }
        }
      }

      const addedCoins = diamondUnit * deltaRepeat;
      if (addedCoins > 0) {
        this.totalCoins += addedCoins;
        this.upsertRankedUser(this.donors, identity, addedCoins, 'add');
        if (this.battle.active) {
          this.upsertRankedUser(this.battleDonors, identity, addedCoins, 'add');
        }
        this.scheduleLiveStatsEmit(700);
      }
    });

    // 2) CHAT -> Top Más Activo del Chat
    conn.on(WebcastEvent.CHAT, (data) => {
      const identity = observeEventUser('chat')(data);
      if (!identity) return;
      this.totalMessages += 1;
      this.upsertRankedUser(this.chatters, identity, 1, 'add');
      this.scheduleLiveStatsEmit(900);
    });

    // 3) LIKES -> Top Tap Tap (Me gusta)
    conn.on(WebcastEvent.LIKE, (data) => {
      const identity = observeEventUser('like')(data);
      if (!identity) return;
      const likes = Math.max(1, Number(data?.count || data?.likeCount || 1));
      this.totalLikes += likes;
      this.upsertRankedUser(this.tappers, identity, likes, 'add');
      this.scheduleLiveStatsEmit(900);
    });

    conn.on(WebcastEvent.MEMBER, observeEventUser('member'));
    conn.on(WebcastEvent.SOCIAL, observeEventUser('social'));

    // 4) NUEVOS SUSCRIPTORES Y SUPER FANS
    conn.on(WebcastEvent.SUB_NOTIFY, (data) => {
      const identity = extractUserIdentity(data?.user);
      if (!identity) return;
      const months = Math.max(1, parseInt(data?.subMonth || '1', 10) || 1);
      this.recordSubscriberEvent({
        identity,
        kind: 'subscriber',
        months,
        source: 'tiktok-sub-notify'
      });
    });

    const handleSuperFan = (sourceName) => (data) => {
      const rawUser = data?.user || data?.fansLevelParam?.user;
      const identity = extractUserIdentity(rawUser);
      if (!identity) return;
      this.recordSubscriberEvent({
        identity,
        kind: 'superfan',
        months: 1,
        source: sourceName
      });
    };
    conn.on(WebcastEvent.SUPER_FAN, handleSuperFan('tiktok-super-fan'));
    conn.on(WebcastEvent.SUPER_FAN_JOIN, handleSuperFan('tiktok-super-fan-join'));

    // 5) BATALLAS PK -> Captura en vivo de Top 3 MVPs y disparo AUTOMÁTICO al terminar la batalla!
    conn.on(WebcastEvent.LINK_MIC_ARMIES, (data) => {
      try {
        this.handleBattleArmiesUpdate(data);
      } catch (err) {
        this.logDebug(`⚠️ Error procesando marcador de batalla: ${err?.message || err}`);
      }
    });

    conn.on(WebcastEvent.LINK_MIC_BATTLE, (data) => {
      try {
        this.handleBattleEvent(data);
      } catch (err) {
        this.logDebug(`⚠️ Error procesando evento de batalla: ${err?.message || err}`);
      }
    });

    conn.on(WebcastEvent.LINK_MIC_BATTLE_PUNISH_FINISH, (data) => {
      const bId = String(data?.battleId || data?.battleSettings?.battleId || '');
      this.logBattleSignal('linkMicBattlePunishFinish', data);
      this.requestBattleFinish(bId, 'punish-finish', 0);
    });
  }

  // Registro breve de cada señal de batalla para poder diagnosticar en los logs del servidor (Render)
  logBattleSignal(kind, data, force = true) {
    if (!force) return;
    const bs = data?.battleSettings || {};
    const parts = [
      `id=${data?.battleId || bs.battleId || '?'}`,
      data?.action !== undefined ? `action=${data.action}` : '',
      bs.status !== undefined ? `status=${bs.status}` : '',
      bs.duration ? `dur=${bs.duration}s` : '',
      data?.triggerReason !== undefined ? `trigger=${data.triggerReason}` : '',
      data?.reason !== undefined ? `reason=${data.reason}` : '',
      `activa=${this.battle.active ? 'sí' : 'no'}`
    ].filter(Boolean);
    this.logDebug(`[PK] ${kind} ${parts.join(' ')}`);
  }

  recordSubscriberEvent({ identity, kind = 'subscriber', months = 1, source = 'tiktok' }) {
    if (!identity) return;
    const isSuper = kind === 'superfan';
    const label = isSuper
      ? 'NUEVO SUPER FAN'
      : (months > 1 ? `SUSCRIPTOR · ${months} MESES` : 'NUEVO SUSCRIPTOR');
    const payload = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: identity.userId,
      username: identity.username,
      nickname: identity.nickname,
      avatarUrl: identity.avatarUrl || '',
      kind,
      months,
      label,
      source,
      timestamp: new Date().toISOString()
    };

    // Evitar duplicados en una ventana de 12 segundos para el mismo usuario y tipo
    const recentDup = this.recentSubscribers.find(
      (s) => s.userId === payload.userId && s.kind === payload.kind && Date.now() - new Date(s.timestamp).getTime() < 12000
    );
    if (recentDup) return;

    this.recentSubscribers.unshift(payload);
    if (this.recentSubscribers.length > 25) this.recentSubscribers.pop();
    this.logDebug(`[${isSuper ? 'SUPER FAN' : 'SUSCRIPTOR'}] ${payload.nickname} (@${payload.username}) — ${label}`);
    this.emit('subscriberAlert', payload);
    this.emitLiveStatsNow();
  }

  extractBattleHostSideArmies(data) {
    // Soporta tanto batallas 1v1 (armies map/array) como 2v2 (teamArmies)
    const candidates = [];

    if (Array.isArray(data?.teamArmies) && data.teamArmies.length > 0) {
      for (const team of data.teamArmies) {
        const teamUsers = team?.teamUser || [];
        const hasHost = this.hostUserId && teamUsers.some((u) => String(u?.userId || u?.userIdStr || '') === this.hostUserId);
        const list = team?.userArmies?.userArmies || [];
        candidates.push({
          anchorId: String(team?.teamId || ''),
          isHost: Boolean(hasHost),
          hostScore: Number(team?.teamTotalScore || team?.userArmies?.hostscore || 0),
          users: list
        });
      }
    }

    if (candidates.length === 0 && data?.armies) {
      if (Array.isArray(data.armies)) {
        for (const entry of data.armies) {
          const val = entry?.value || entry;
          const anchorId = String(entry?.key || val?.anchorIdStr || '');
          candidates.push({
            anchorId,
            isHost: Boolean(this.hostUserId && anchorId === this.hostUserId),
            hostScore: Number(val?.hostscore || 0),
            users: val?.userArmies || []
          });
        }
      } else if (typeof data.armies === 'object') {
        for (const [key, val] of Object.entries(data.armies)) {
          const anchorId = String(val?.anchorIdStr || key || '');
          candidates.push({
            anchorId,
            isHost: Boolean(this.hostUserId && anchorId === this.hostUserId),
            hostScore: Number(val?.hostscore || 0),
            users: val?.userArmies || []
          });
        }
      }
    }

    if (candidates.length === 0) return null;

    // 1. Preferencia exacta por hostUserId
    let hostSide = candidates.find((c) => c.isHost);
    // 2. Respaldo: lado que contiene donadores conocidos de nuestra sala
    if (!hostSide && this.donors.size > 0) {
      let bestOverlap = -1;
      for (const c of candidates) {
        const overlap = (c.users || []).filter((u) => this.donors.has(String(u.userIdStr || u.userId || ''))).length;
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          hostSide = c;
        }
      }
    }
    if (!hostSide) hostSide = candidates[0];

    const rivalSide = candidates.find((c) => c !== hostSide);
    const parsedTop3 = (hostSide.users || [])
      .filter((u) => !u?.isEnigma && (u?.nickname || u?.userIdStr || u?.userId))
      .map((u) => ({
        userId: String(u.userIdStr || u.userId || ''),
        // La batalla solo trae el apodo: si ya se vio a esta persona en el LIVE, usar su @ real (foto propia, historial)
        username: this.knownHandleFor(String(u.userIdStr || u.userId || '')) || String(u.nickname || '').replace(/^@/, ''),
        nickname: String(u.nickname || 'MVP Batalla'),
        avatarUrl: extractImageUrl(u.avatarThumb),
        score: Math.max(Number(u.score || 0), Number(u.diamondScore || 0))
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((u, idx) => ({ ...u, rank: idx + 1 }));

    return {
      hostScore: hostSide.hostScore || 0,
      rivalScore: rivalSide?.hostScore || 0,
      top3: parsedTop3
    };
  }

  /** El @ real de alguien ya visto en este LIVE (regalos, tap tap o chat), por su id de TikTok. */
  knownHandleFor(userId) {
    if (!userId) return '';
    for (const map of [this.donors, this.tappers, this.chatters]) {
      const u = map.get(userId);
      if (u?.username) return u.username;
    }
    return '';
  }

  isBattleEndStatus(status) {
    return status === BATTLE_STATUS_FINISHED ||
      status === BATTLE_STATUS_PUNISH_STARTED ||
      status === BATTLE_STATUS_PUNISH_FINISHED;
  }

  applyParsedArmies(data) {
    const parsed = this.extractBattleHostSideArmies(data);
    if (!parsed) return false;
    this.battle.hostScore = parsed.hostScore;
    this.battle.rivalScore = parsed.rivalScore;
    if (parsed.top3.length > 0) {
      this.battle.currentTop3 = parsed.top3;
    }
    return true;
  }

  /**
   * Marca el inicio de una batalla (idempotente: los mensajes repetidos de la misma batalla no reinician el marcador).
   */
  startBattle(rawBattleId, settings, source, explicitStart = false) {
    const realId = String(rawBattleId || '');
    if (realId && this.finishedBattleIds.has(realId)) {
      if (!this.isRematchOfFinished(realId, settings, explicitStart)) return false;
      this.finishedBattleIds.delete(realId);
      this.logDebug(`[PK] Revancha detectada con el mismo ID de batalla (${realId})`);
    }
    if (!realId && !explicitStart && Date.now() - this.lastBattleFinishedAt < BATTLE_REMATCH_MIN_GAP_MS) return false;

    if (this.battle.active) {
      const currentId = this.battle.battleId || '';
      if (!realId || realId === currentId) {
        if (!this.battle.startTimeMs) this.battle.startTimeMs = toNum(settings?.startTimeMs);
        this.armBattleFallback(settings);
        return false;
      }
      if (currentId.startsWith('battle-')) {
        // Habíamos empezado con un ID provisional: adoptar el ID real de TikTok sin perder el marcador
        this.battle.battleId = realId;
        this.armBattleFallback(settings);
        return false;
      }
      // Empezó una batalla nueva sin que llegara el fin de la anterior -> cerrar la anterior primero
      this.finalizeBattle(currentId, 'replaced-by-new-battle');
    }

    if (this.battleFinishTimer) {
      clearTimeout(this.battleFinishTimer);
      this.battleFinishTimer = null;
    }
    this.battle.active = true;
    this.battle.battleId = realId || `battle-${Date.now()}`;
    this.battle.startedAt = Date.now();
    this.battle.startTimeMs = toNum(settings?.startTimeMs);
    this.battle.hostScore = 0;
    this.battle.rivalScore = 0;
    this.battle.currentTop3 = [];
    this.battleDonors.clear();
    this.logDebug(`⚔️ Batalla PK iniciada (ID ${this.battle.battleId} · señal: ${source})`);
    this.armBattleFallback(settings);
    this.emitLiveStatsNow();
    return true;
  }

  /**
   * ¿Una señal con el ID de una batalla ya cerrada es una REVANCHA? TikTok puede reutilizar el ID;
   * lo que cambia es la hora de inicio. Los marcadores tardíos de la batalla cerrada se siguen ignorando.
   */
  isRematchOfFinished(battleId, settings, explicitStart) {
    const meta = this.finishedBattleIds.get(battleId);
    if (!meta) return true;
    const startMs = toNum(settings?.startTimeMs);
    if (startMs && meta.startTimeMs && startMs > meta.startTimeMs + 1000) return true;
    if (startMs && !meta.startTimeMs && startMs > meta.finishedAt - 2000) return true;
    if (explicitStart && !startMs && Date.now() - meta.finishedAt > BATTLE_REMATCH_MIN_GAP_MS) return true;
    return false;
  }

  isFinishedBattle(battleId, settings, explicitStart) {
    return Boolean(battleId) && this.finishedBattleIds.has(battleId) && !this.isRematchOfFinished(battleId, settings, explicitStart);
  }

  /**
   * Temporizador de respaldo: si TikTok no manda ninguna señal de fin, cerrar la batalla al acabar su tiempo oficial.
   */
  armBattleFallback(settings) {
    if (!this.battle.active) return;
    const now = Date.now();
    const durSec = toNum(settings?.duration);
    const extraSec = toNum(settings?.extraDurationSecond);
    const startMs = toNum(settings?.startTimeMs);
    const endMs = toNum(settings?.endTimeMs);
    const plausible = (t) => t > now - 60 * 1000 && t < now + 20 * 60 * 1000;

    let dueAt = 0;
    if (endMs && plausible(endMs)) {
      dueAt = endMs;
    } else if (durSec > 0 && startMs && plausible(startMs + (durSec + extraSec) * 1000)) {
      dueAt = startMs + (durSec + extraSec) * 1000;
    } else if (durSec > 0) {
      dueAt = this.battle.startedAt + (durSec + extraSec) * 1000;
    } else if (!this.battleFallbackTimer) {
      dueAt = this.battle.startedAt + BATTLE_DEFAULT_DURATION_SEC * 1000;
    } else {
      return; // sin datos nuevos: conservar el temporizador actual
    }

    const delay = Math.max(5000, Math.min(16 * 60 * 1000, dueAt - now + 10000));
    if (this.battleFallbackTimer) clearTimeout(this.battleFallbackTimer);
    const expectedId = this.battle.battleId;
    this.battleFallbackTimer = setTimeout(() => {
      this.battleFallbackTimer = null;
      if (this.battle.active && this.battle.battleId === expectedId) {
        this.finalizeBattle(expectedId, 'duration-timeout');
      }
    }, delay);
  }

  /**
   * Pide cerrar la batalla tras una breve espera para recibir el último marcador (las señales de fin llegan en ráfaga).
   */
  requestBattleFinish(rawBattleId, reason, graceMs = BATTLE_FINISH_GRACE_MS) {
    if (!this.battle.active) return;
    const id = String(rawBattleId || '');
    const currentId = this.battle.battleId || '';
    if (id && currentId && id !== currentId && !currentId.startsWith('battle-')) return; // es de otra batalla
    if (this.battleFinishTimer) return;
    const expectedId = currentId;
    this.battleFinishTimer = setTimeout(() => {
      this.battleFinishTimer = null;
      if (this.battle.active && this.battle.battleId === expectedId) {
        this.finalizeBattle(expectedId, reason);
      }
    }, Math.max(0, graceMs));
  }

  handleBattleArmiesUpdate(data) {
    const bId = String(data?.battleId || data?.battleSettings?.battleId || '');
    const status = data?.battleSettings ? toNum(data.battleSettings.status) : -1;
    const trigger = toNum(data?.triggerReason);
    const isEnd = trigger === ARMIES_TRIGGER_BATTLE_END || this.isBattleEndStatus(status);

    const explicitStart = !isEnd && status === BATTLE_STATUS_STARTED;
    if (this.isFinishedBattle(bId, data?.battleSettings, explicitStart)) return; // marcador tardío de una batalla ya cerrada

    let started = false;
    if (!isEnd) {
      started = this.startBattle(bId, data?.battleSettings, 'marcador', explicitStart);
    }
    if (started || isEnd) this.logBattleSignal('linkMicArmies', data);

    if (this.battle.active) {
      this.applyParsedArmies(data);
      this.scheduleLiveStatsEmit(700);
    }
    if (isEnd) {
      this.requestBattleFinish(bId, trigger === ARMIES_TRIGGER_BATTLE_END ? 'armies-battle-end' : `status-${status}`);
    }
  }

  handleBattleEvent(data) {
    const action = toNum(data?.action);
    const bId = String(data?.battleId || data?.battleSettings?.battleId || '');
    const status = data?.battleSettings ? toNum(data.battleSettings.status) : -1;
    this.logBattleSignal('linkMicBattle', data);

    // Descubrir el ID del anfitrión desde anchorsInfo si aún no lo teníamos
    if (!this.hostUserId && Array.isArray(data?.anchorsInfo) && this.currentUsername) {
      const targetLower = this.currentUsername.toLowerCase();
      for (const a of data.anchorsInfo) {
        const info = a?.value?.user;
        const disp = String(info?.displayId || info?.uniqueId || '').toLowerCase();
        if (disp && disp === targetLower) {
          this.hostUserId = String(info?.userId || a?.key || info?.idStr || info?.id || '');
          this.logDebug(`[PK] ID del anfitrión detectado desde la batalla: ${this.hostUserId}`);
        }
      }
    }

    const isEnd =
      action === BATTLE_ACTION_FINISH ||
      action === BATTLE_ACTION_CUT_SHORT ||
      this.isBattleEndStatus(status);
    const isStart =
      !isEnd &&
      (action === BATTLE_ACTION_OPEN ||
        status === BATTLE_STATUS_STARTED ||
        (action === BATTLE_ACTION_ACCEPT && status !== BATTLE_STATUS_NOT_STARTED) ||
        (action === BATTLE_ACTION_UNKNOWN && status !== BATTLE_STATUS_NOT_STARTED && Boolean(bId)));

    const explicitStart =
      !isEnd &&
      (action === BATTLE_ACTION_OPEN ||
        status === BATTLE_STATUS_STARTED ||
        (action === BATTLE_ACTION_ACCEPT && status !== BATTLE_STATUS_NOT_STARTED));

    if (this.isFinishedBattle(bId, data?.battleSettings, explicitStart)) return;

    if (isStart) {
      this.startBattle(bId, data?.battleSettings, `linkMicBattle action=${action} status=${status}`, explicitStart);
    }
    if (this.battle.active) {
      this.applyParsedArmies(data);
      this.scheduleLiveStatsEmit(700);
    }
    if (isEnd) {
      const reason = action === BATTLE_ACTION_CUT_SHORT ? 'cut-short' : action === BATTLE_ACTION_FINISH ? 'finish' : `status-${status}`;
      this.requestBattleFinish(bId, reason);
    }
  }

  finalizeBattle(battleId, reason = 'finish') {
    const bId = String(battleId || this.battle.battleId || `battle-${Date.now()}`);
    if (this.finishedBattleIds.has(bId)) return;
    this.finishedBattleIds.set(bId, { finishedAt: Date.now(), startTimeMs: toNum(this.battle.startTimeMs) });
    this.lastBattleFinishedAt = Date.now();
    if (this.finishedBattleIds.size > 40) {
      const oldest = this.finishedBattleIds.keys().next().value;
      if (oldest) this.finishedBattleIds.delete(oldest);
    }

    if (this.battleFallbackTimer) {
      clearTimeout(this.battleFallbackTimer);
      this.battleFallbackTimer = null;
    }
    if (this.battleFinishTimer) {
      clearTimeout(this.battleFinishTimer);
      this.battleFinishTimer = null;
    }

    let finalTop3 = this.battle.currentTop3.slice(0, 3);
    let top3Source = 'marcador de TikTok';
    if (finalTop3.length === 0 && this.battleDonors.size > 0) {
      // Respaldo: si TikTok no mandó el Top del marcador, usar a quienes regalaron en NUESTRA sala durante la batalla
      finalTop3 = this.getTopFromMap(this.battleDonors, 3);
      top3Source = 'regalos durante la batalla';
    }
    this.battle.active = false;
    this.battle.lastEndedAt = new Date().toISOString();
    if (finalTop3.length > 0) {
      this.battle.lastTop3 = finalTop3;
    }

    this.logDebug(
      `🏆 Batalla PK finalizada (${reason}) · Marcador ${this.battle.hostScore} vs ${this.battle.rivalScore} · Top ${finalTop3.length} MVPs listos (${top3Source})` +
      (finalTop3.length === 0 ? ' · ⚠️ sin regalos registrados: no se muestra Top 3' : '')
    );

    if (finalTop3.length > 0) {
      this.emit('battleFinished', {
        battleId: bId,
        hostScore: this.battle.hostScore,
        rivalScore: this.battle.rivalScore,
        top3: finalTop3,
        reason,
        timestamp: this.battle.lastEndedAt
      });
    }
    this.emitLiveStatsNow();
  }

  observeUserLevel(identity, currentLevel, clubName, source) {
    const prev = this.knownLevels.get(identity.userId);

    // Sin insignia en este evento no se sabe su nivel. Se cuenta a la persona como vista, pero ese 0 no es un nivel:
    // si después llega con 33 no es que haya subido 33 niveles de golpe (sería un Ascenso falso en pantalla).
    if (!(currentLevel > 0)) {
      if (prev === undefined) this.knownLevels.set(identity.userId, 0);
      return;
    }

    if (currentLevel >= 30) {
      this.emit('highLevelFan', {
        ...identity,
        level: currentLevel,
        clubName: clubName || ''
      });
    }

    if (!prev) {
      this.knownLevels.set(identity.userId, currentLevel);
      return;
    }

    if (currentLevel > prev) {
      this.triggerLevelUp({
        identity,
        newLevel: currentLevel,
        previousLevel: prev,
        clubName,
        source: `level-diff-${source}`
      });
    }
  }

  triggerLevelUp({ identity, newLevel, previousLevel, clubName = '', source = 'tiktok', isTest = false }) {
    if (!isTest) {
      const lastTriggered = this.triggeredLevels.get(identity.userId) ?? 0;
      if (newLevel <= lastTriggered) {
        this.knownLevels.set(identity.userId, Math.max(this.knownLevels.get(identity.userId) ?? 0, newLevel));
        return;
      }
      this.triggeredLevels.set(identity.userId, newLevel);
      this.knownLevels.set(identity.userId, newLevel);
    }

    const payload = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: identity.userId,
      username: identity.username,
      nickname: identity.nickname,
      avatarUrl: identity.avatarUrl || '',
      level: Number(newLevel),
      previousLevel: Number(previousLevel ?? Math.max(0, newLevel - 1)),
      clubName: clubName || '',
      source,
      isTest,
      timestamp: new Date().toISOString()
    };

    this.logDebug(
      `[LEVEL UP${isTest ? ' TEST' : ''}] ${payload.nickname} (@${payload.username}) -> Nivel ${payload.level} (${source})`
    );
    this.emit('levelUp', payload);
  }

  logDebug(message) {
    const entry = {
      time: new Date().toLocaleTimeString('es-MX', { hour12: false }),
      message
    };
    console.log(`[TikTok] ${entry.time} ${message}`);
    this.emit('log', entry);
  }
}
