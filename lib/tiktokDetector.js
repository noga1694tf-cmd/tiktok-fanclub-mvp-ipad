import { EventEmitter } from 'events';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

// Valores exactos del protobuf v3 de TikTok Live (tiktok-live-proto/v3)
const BARRAGE_TYPE_FANS_LEVEL_UPGRADE = 10;
const BARRAGE_TYPE_FANS_LEVEL_ENTRANCE = 11;
const BADGE_SCENE_TYPE_FANS = 10;

// LinkMicBattleBattleAction enum de tiktok-live-proto/v3
const BATTLE_ACTION_OPEN = 4;
const BATTLE_ACTION_FINISH = 5;
const BATTLE_ACTION_CUT_SHORT = 6;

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
    this.hostUserId = '';
    this.viewerCount = 0;

    this.autoRetryEnabled = false;
    this.retryTimer = null;
    this.retryIntervalMs = 25000;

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
      hostScore: 0,
      rivalScore: 0,
      currentTop3: [],
      lastTop3: [],
      lastEndedAt: ''
    };
    this.finishedBattleIds = new Set();
    this.battleFallbackTimer = null;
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
    this.battle = {
      active: false,
      battleId: '',
      startedAt: 0,
      hostScore: 0,
      rivalScore: 0,
      currentTop3: [],
      lastTop3: [],
      lastEndedAt: ''
    };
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
    this.hostUserId = '';
    this.resetLiveStats();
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
      const owner = state?.roomInfo?.owner || state?.roomInfo?.owner_user || {};
      this.hostUserId = String(owner.idStr || owner.id || state?.roomInfo?.owner_user_id || '');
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
      this.handleBattleArmiesUpdate(data);
    });

    conn.on(WebcastEvent.LINK_MIC_BATTLE, (data) => {
      this.handleBattleEvent(data);
    });

    conn.on(WebcastEvent.LINK_MIC_BATTLE_PUNISH_FINISH, (data) => {
      const bId = String(data?.battleId || this.battle.battleId || '');
      if (this.battle.active) {
        this.finalizeBattle(bId, 'punish-finish');
      }
    });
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
        username: String(u.nickname || '').replace(/^@/, ''),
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

  handleBattleArmiesUpdate(data) {
    const bId = String(data?.battleId || this.battle.battleId || '');
    if (bId && !this.finishedBattleIds.has(bId) && !this.battle.active) {
      this.battle.active = true;
      this.battle.battleId = bId;
      this.battle.startedAt = Date.now();
    }
    const parsed = this.extractBattleHostSideArmies(data);
    if (!parsed) return;

    this.battle.hostScore = parsed.hostScore;
    this.battle.rivalScore = parsed.rivalScore;
    if (parsed.top3.length > 0) {
      this.battle.currentTop3 = parsed.top3;
    }
    this.scheduleLiveStatsEmit(700);
  }

  handleBattleEvent(data) {
    const action = Number(data?.action || 0);
    const bId = String(data?.battleId || data?.battleSettings?.battleId || this.battle.battleId || '');

    // Intentar descubrir hostUserId desde anchorsInfo si aún no lo teníamos
    if (!this.hostUserId && Array.isArray(data?.anchorsInfo) && this.currentUsername) {
      const targetLower = this.currentUsername.toLowerCase();
      for (const a of data.anchorsInfo) {
        const info = a?.value?.user;
        const disp = String(info?.displayId || info?.uniqueId || '').toLowerCase();
        if (disp && disp === targetLower) {
          this.hostUserId = String(a?.key || info?.idStr || info?.id || '');
        }
      }
    }

    const parsed = this.extractBattleHostSideArmies(data);
    if (parsed) {
      this.battle.hostScore = parsed.hostScore;
      this.battle.rivalScore = parsed.rivalScore;
      if (parsed.top3.length > 0) {
        this.battle.currentTop3 = parsed.top3;
      }
    }

    if (action === BATTLE_ACTION_OPEN) {
      this.battle.active = true;
      this.battle.battleId = bId || `battle-${Date.now()}`;
      this.battle.startedAt = Date.now();
      this.battle.hostScore = 0;
      this.battle.rivalScore = 0;
      this.battle.currentTop3 = [];
      this.logDebug(`⚔️ Batalla PK iniciada (ID ${this.battle.battleId})`);
      this.emitLiveStatsNow();

      // Temporizador de respaldo si TikTok no envía el paquete FINISH al acabar el tiempo oficial
      if (this.battleFallbackTimer) clearTimeout(this.battleFallbackTimer);
      const durSec = Math.max(60, Math.min(900, Number(data?.battleSettings?.duration || 300)));
      const expectedId = this.battle.battleId;
      this.battleFallbackTimer = setTimeout(() => {
        if (this.battle.active && this.battle.battleId === expectedId) {
          this.finalizeBattle(expectedId, 'duration-timeout');
        }
      }, (durSec + 12) * 1000);
      return;
    }

    if (action === BATTLE_ACTION_FINISH || action === BATTLE_ACTION_CUT_SHORT) {
      this.finalizeBattle(bId, action === BATTLE_ACTION_CUT_SHORT ? 'cut-short' : 'finish');
    }
  }

  finalizeBattle(battleId, reason = 'finish') {
    const bId = String(battleId || this.battle.battleId || `battle-${Date.now()}`);
    if (this.finishedBattleIds.has(bId)) return;
    this.finishedBattleIds.add(bId);
    if (this.finishedBattleIds.size > 40) {
      const oldest = this.finishedBattleIds.values().next().value;
      if (oldest) this.finishedBattleIds.delete(oldest);
    }

    if (this.battleFallbackTimer) {
      clearTimeout(this.battleFallbackTimer);
      this.battleFallbackTimer = null;
    }

    const finalTop3 = this.battle.currentTop3.slice(0, 3);
    this.battle.active = false;
    this.battle.lastEndedAt = new Date().toISOString();
    if (finalTop3.length > 0) {
      this.battle.lastTop3 = finalTop3;
    }

    this.logDebug(
      `🏆 Batalla PK finalizada (${reason}) · Marcador ${this.battle.hostScore} vs ${this.battle.rivalScore} · Top ${finalTop3.length} MVPs listos`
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
