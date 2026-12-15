import { EventEmitter } from 'events';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

// Valores exactos del protobuf v3 de TikTok Live (tiktok-live-proto/v3)
const BARRAGE_TYPE_FANS_LEVEL_UPGRADE = 10;
const BARRAGE_TYPE_FANS_LEVEL_ENTRANCE = 11;
const BADGE_SCENE_TYPE_FANS = 10;

function extractAvatarUrl(user) {
  if (!user) return '';
  return (
    user.avatarLarge?.urlList?.[0] ||
    user.avatarMedium?.urlList?.[0] ||
    user.avatarThumb?.urlList?.[0] ||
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
    avatarUrl: extractAvatarUrl(user)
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
        const lvl =
          parseLevelNumber(combineStr) ||
          parseLevelNumber(strVal) ||
          parseLevelNumber(textPattern);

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
    this.viewerCount = 0;

    this.autoRetryEnabled = false;
    this.retryTimer = null;
    this.retryIntervalMs = 25000;

    this.knownLevels = new Map();
    this.triggeredLevels = new Map();
  }

  getState() {
    return {
      status: this.status,
      username: this.currentUsername,
      roomId: this.roomId,
      viewerCount: this.viewerCount,
      lastError: this.lastError,
      trackedFans: this.knownLevels.size,
      autoRetryEnabled: this.autoRetryEnabled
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
  }

  scheduleAutoRetry() {
    this.clearRetryTimer();
    if (!this.autoRetryEnabled || !this.currentUsername) return;
    this.retryTimer = setTimeout(async () => {
      if (!this.autoRetryEnabled || this.status === 'connected' || this.status === 'connecting') return;
      try {
        await this.connect(this.currentUsername, this.eulerApiKey, { autoRetry: true, silentOffline: true });
      } catch {
        // scheduleAutoRetry ya se vuelve a programar dentro de connect
      }
    }, this.retryIntervalMs);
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

  async connect(username, eulerApiKey = '', { autoRetry = false, silentOffline = false } = {}) {
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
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

    this.currentUsername = cleanUsername;
    this.eulerApiKey = String(eulerApiKey || '').trim();
    this.autoRetryEnabled = Boolean(autoRetry);
    this.knownLevels.clear();
    this.triggeredLevels.clear();
    this.setStatus('connecting', '');

    const options = {
      processInitialData: false,
      fetchRoomInfoOnConnect: true,
      enableExtendedGiftInfo: false
    };

    if (this.eulerApiKey) {
      options.signApiKey = this.eulerApiKey;
    }

    const conn = new TikTokLiveConnection(cleanUsername, options);
    this.connection = conn;

    this.bindEvents(conn);

    try {
      const state = await conn.connect();
      this.roomId = String(state?.roomId || '');
      this.setStatus('connected', '');
      this.logDebug(`Conectado al LIVE de @${cleanUsername} (Room ${this.roomId || 'N/A'})`);
      return this.getState();
    } catch (err) {
      const { friendly, isOffline } = this.formatError(err, cleanUsername);
      this.connection = null;

      if (this.autoRetryEnabled && isOffline) {
        this.setStatus('waiting_live', `Esperando a que @${cleanUsername} inicie LIVE (reintentando automáticamente)…`);
        if (!silentOffline) {
          this.logDebug(`@${cleanUsername} aún no está en LIVE. Reintentando cada ${this.retryIntervalMs / 1000}s…`);
        }
        this.scheduleAutoRetry();
        return this.getState();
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

    if (lower.includes('offline') || lower.includes('not live') || lower.includes('user_not_found') || lower.includes('roomid')) {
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
          this.scheduleAutoRetry();
        } else {
          this.setStatus('disconnected', 'La conexión con el LIVE se cerró.');
        }
      }
    });

    conn.on(ControlEvent.ERROR, (err) => {
      const msg = err?.info || err?.message || String(err);
      this.logDebug(`Error de conexión: ${msg}`);
    });

    conn.on(WebcastEvent.STREAM_END, () => {
      this.logDebug('El LIVE ha terminado.');
      this.connection = null;
      if (this.autoRetryEnabled) {
        this.setStatus('waiting_live', `LIVE finalizado. En espera automática para el siguiente LIVE de @${this.currentUsername}…`);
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
      // Escanear automáticamente la lista de espectadores top de la sala para detectar MVPs (Nv. 30-50)
      const ranks = data?.ranksList || data?.topViewers || [];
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
        }
      }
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

      if (isFansUpgradeByType || isFansUpgradeByKey || (msg?.fansLevelParam?.currentGrade > 0 && !isFansEntrance)) {
        if (!identity) return;

        const userClub = extractFanClubFromUser(rawUser);
        const newLevel =
          msg?.fansLevelParam?.currentGrade ||
          userClub.level ||
          extractLevelFromBarrageText(msg) ||
          1;

        const prevLevel = this.knownLevels.get(identity.userId) ?? Math.max(0, newLevel - 1);
        this.triggerLevelUp({
          identity,
          newLevel,
          previousLevel: prevLevel,
          clubName: userClub.clubName,
          source: 'tiktok-barrage-upgrade'
        });
      }
    });

    // CAPA 2 (RESPALDO): Seguimiento de cambios de nivel del Club de Fans
    const observeEventUser = (sourceName) => (data) => {
      const rawUser = data?.user;
      if (!rawUser) return;
      const identity = extractUserIdentity(rawUser);
      if (!identity) return;

      const { level, clubName } = extractFanClubFromUser(rawUser);
      this.observeUserLevel(identity, level, clubName, sourceName);
    };

    conn.on(WebcastEvent.GIFT, observeEventUser('gift'));
    conn.on(WebcastEvent.CHAT, observeEventUser('chat'));
    conn.on(WebcastEvent.MEMBER, observeEventUser('member'));
    conn.on(WebcastEvent.LIKE, observeEventUser('like'));
    conn.on(WebcastEvent.SOCIAL, observeEventUser('social'));
  }

  observeUserLevel(identity, currentLevel, clubName, source) {
    const prev = this.knownLevels.get(identity.userId);

    if (currentLevel >= 30) {
      this.emit('highLevelFan', {
        ...identity,
        level: currentLevel,
        clubName: clubName || ''
      });
    }

    if (prev === undefined) {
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
