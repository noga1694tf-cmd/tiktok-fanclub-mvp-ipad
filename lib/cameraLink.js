// =========================================================================
// CÁMARA iPHONE (páginas /camara en la PC y /celular en el teléfono)
// El celular envía su cámara a una ventana de la PC por WebRTC: el video viaja DIRECTO por la red de la casa.
// Este servidor solo presenta a los dos equipos (señalización): nunca ve, toca ni guarda el video.
//
// Seguridad:
// - Vincular un celular necesita una invitación que solo muestra la PC (código QR o código de 6 letras).
//   Sirve UNA sola vez y vence a los 10 minutos.
// - Al vincularse, el celular recibe su propia llave (token) y la PC guarda solo la huella de esa llave (hash).
//   Con la huella se puede VER la cámara; con la llave se puede ENVIARLA. Ninguna sirve para la otra cosa.
// - Cada ventana de la PC tiene UN celular: vincular otro deja fuera al anterior.
// - El servidor no guarda nada en disco: tras un reinicio, cada lado vuelve a presentarse con lo suyo.
//   El video que ya está conectado sigue funcionando aunque el servidor se reinicie.
// =========================================================================
import crypto from 'crypto';
import QRCode from 'qrcode';

export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const INVITE_RE = /^[A-Za-z0-9_-]{22}$/;
export const INSTANCE_RE = /^[A-Za-z0-9_-]{6,32}$/;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I para que no se confundan
export const CODE_LENGTH = 6;
export const INVITE_TTL_MS = 10 * 60 * 1000;
export const MAX_ROOMS = 500;

const SIGNAL_TYPES = new Set(['offer', 'answer', 'candidate', 'need-offer', 'control', 'bye']);
// Quién puede mandar cada mensaje: solo el celular ofrece video; solo la PC responde, pide video o controla el celular
const SIGNAL_FROM = { offer: 'tx', answer: 'rx', 'need-offer': 'rx', control: 'rx' };
const MAX_SIGNAL_CHARS = 48 * 1024;
const MAX_STATUS_CHARS = 4 * 1024;
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export const DEFAULT_ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: ['stun:stun.cloudflare.com:3478'] }
];

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function newToken() {
  return b64url(crypto.randomBytes(32));
}

export function newInvite() {
  return b64url(crypto.randomBytes(16));
}

export function tokenHash(token) {
  return b64url(crypto.createHash('sha256').update(`camlink-token:${token}`).digest());
}

export function roomIdFor(pairHash) {
  return b64url(crypto.createHash('sha256').update(`camlink-room:${pairHash}`).digest()).slice(0, 32);
}

export function newCode(random = crypto.randomBytes) {
  const bytes = random(CODE_LENGTH);
  let out = '';
  // 256 es múltiplo de 32: cada letra sale con la misma probabilidad
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function normalizeCode(input) {
  const code = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  return CODE_RE.test(code) ? code : null;
}

export function formatCode(code) {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

// CAMERA_ICE_SERVERS (opcional, en Render): lista JSON de servidores STUN/TURN, por ejemplo
// [{"urls":"turn:turn.ejemplo.com:3478","username":"u","credential":"c"}]. Sin ella se usan STUN públicos.
export function parseIceServers(raw) {
  if (!raw) return DEFAULT_ICE_SERVERS;
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return DEFAULT_ICE_SERVERS;
    const clean = [];
    for (const server of list) {
      const urls = (Array.isArray(server?.urls) ? server.urls : [server?.urls])
        .filter((u) => typeof u === 'string' && /^(stun|turn|turns):/i.test(u));
      if (!urls.length) continue;
      const entry = { urls };
      if (typeof server.username === 'string') entry.username = server.username;
      if (typeof server.credential === 'string') entry.credential = server.credential;
      clean.push(entry);
    }
    return clean.length ? clean : DEFAULT_ICE_SERVERS;
  } catch {
    return DEFAULT_ICE_SERVERS;
  }
}

export function cleanName(value, fallback) {
  const name = String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24);
  return name || fallback;
}

function cleanOrigin(value) {
  const origin = String(value ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/.test(origin) ? origin : '';
}

// Contador por ventana de tiempo: limit intentos cada windowMs por clave
export class WindowLimiter {
  constructor(limit, windowMs, now = () => Date.now()) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.buckets = new Map();
  }

  bucket(key) {
    const now = this.now();
    let b = this.buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, b);
    }
    return b;
  }

  allowed(key) {
    return this.bucket(key).count < this.limit;
  }

  add(key) {
    this.bucket(key).count += 1;
  }

  // Cuenta y responde si todavía estaba dentro del límite
  hit(key) {
    const b = this.bucket(key);
    if (b.count >= this.limit) return false;
    b.count += 1;
    return true;
  }

  retryAfterS(key) {
    return Math.max(1, Math.ceil((this.bucket(key).resetAt - this.now()) / 1000));
  }

  prune() {
    const now = this.now();
    for (const [key, b] of this.buckets) if (now >= b.resetAt) this.buckets.delete(key);
  }
}

export class CameraLinkHub {
  constructor({ now = () => Date.now(), random = crypto.randomBytes, maxRooms = MAX_ROOMS } = {}) {
    this.now = now;
    this.random = random;
    this.maxRooms = maxRooms;
    this.rooms = new Map(); // roomId -> { rx, tx, txStatus }
    this.invites = new Map(); // invite -> { invite, code, rxSocketId, expiresAt }
    this.codes = new Map(); // code -> invite
    this.redeemByIp = new WindowLimiter(10, 10 * 60 * 1000, now);
    this.redeemAll = new WindowLimiter(200, 10 * 60 * 1000, now);
  }

  room(roomId, create = false) {
    let room = this.rooms.get(roomId);
    if (!room && create) {
      if (this.rooms.size >= this.maxRooms) return null;
      room = { rx: null, tx: null, txStatus: null };
      this.rooms.set(roomId, room);
    }
    return room || null;
  }

  dropRoomIfEmpty(roomId) {
    const room = this.rooms.get(roomId);
    if (room && !room.rx && !room.tx) this.rooms.delete(roomId);
  }

  createInvite(rxSocketId) {
    this.revokeInvitesOf(rxSocketId);
    let code;
    do code = newCode(this.random); while (this.codes.has(code));
    const entry = { invite: newInvite(), code, rxSocketId, expiresAt: this.now() + INVITE_TTL_MS };
    this.invites.set(entry.invite, entry);
    this.codes.set(code, entry.invite);
    return entry;
  }

  revokeInvite(invite) {
    const entry = this.invites.get(invite);
    if (!entry) return;
    this.invites.delete(invite);
    if (this.codes.get(entry.code) === invite) this.codes.delete(entry.code);
  }

  revokeInvitesOf(rxSocketId) {
    for (const entry of [...this.invites.values()]) {
      if (entry.rxSocketId === rxSocketId) this.revokeInvite(entry.invite);
    }
  }

  findInvite({ invite, code }) {
    const id = invite || (code ? this.codes.get(code) : null);
    const entry = id ? this.invites.get(id) : null;
    if (!entry) return null;
    if (this.now() >= entry.expiresAt) {
      this.revokeInvite(entry.invite);
      return null;
    }
    return entry;
  }

  redeemGate(ip) {
    if (!this.redeemByIp.allowed(ip)) return { ok: false, retryAfterS: this.redeemByIp.retryAfterS(ip) };
    if (!this.redeemAll.allowed('*')) return { ok: false, retryAfterS: this.redeemAll.retryAfterS('*') };
    return { ok: true };
  }

  redeemFailed(ip) {
    this.redeemByIp.add(ip);
    this.redeemAll.add('*');
  }

  prune() {
    const now = this.now();
    for (const entry of [...this.invites.values()]) if (now >= entry.expiresAt) this.revokeInvite(entry.invite);
    this.redeemByIp.prune();
    this.redeemAll.prune();
  }
}

function clientIp(socket) {
  // Render agrega la IP real al FINAL de x-forwarded-for (igual que Express con "trust proxy" 1)
  const xff = String(socket.handshake.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return xff.length ? xff[xff.length - 1] : String(socket.handshake.address || 'desconocida');
}

export function attachCameraLink(io, { iceServers = DEFAULT_ICE_SERVERS, baseUrl = '', log = console } = {}) {
  const hub = new CameraLinkHub();
  const nsp = io.of('/camlink');
  const helloLimiter = new WindowLimiter(60, 60 * 1000);
  const inviteLimiter = new WindowLimiter(40, 10 * 60 * 1000);
  const fixedBase = cleanOrigin(baseUrl);

  const pruneTimer = setInterval(() => {
    hub.prune();
    helloLimiter.prune();
    inviteLimiter.prune();
  }, 60 * 1000);
  pruneTimer.unref?.();

  const memberInfo = (m) => (m ? { instance: m.instance, name: m.name } : null);

  function baseFor(socket, requested) {
    if (fixedBase) return fixedBase;
    const fromPage = cleanOrigin(requested);
    if (fromPage) return fromPage;
    const h = socket.handshake.headers;
    const proto = String(h['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' || socket.handshake.secure ? 'https' : 'http';
    const host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim();
    return /^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host) ? `${proto}://${host}` : '';
  }

  function leaveRoom(socket, { notify = true } = {}) {
    const { roomId, role } = socket.data;
    socket.data.roomId = null;
    if (!roomId || !role) return;
    const room = hub.rooms.get(roomId);
    if (!room) return;
    const me = room[role];
    if (!me || me.socketId !== socket.id) return;
    room[role] = null;
    if (role === 'tx') room.txStatus = null;
    const other = room[role === 'rx' ? 'tx' : 'rx'];
    if (notify && other) nsp.to(other.socketId).emit('peer:offline', { role, instance: me.instance });
    hub.dropRoomIfEmpty(roomId);
  }

  function joinRoom(socket, role, roomId) {
    const room = hub.room(roomId, true);
    if (!room) return { ok: false, error: 'busy' };
    const prev = room[role];
    if (prev && prev.socketId !== socket.id) {
      const prevSocket = nsp.sockets.get(prev.socketId);
      if (prevSocket) {
        prevSocket.data.roomId = null;
        prevSocket.emit('replaced');
      }
    }
    room[role] = { socketId: socket.id, instance: socket.data.instance, name: socket.data.name };
    if (role === 'tx') room.txStatus = null;
    socket.data.role = role;
    socket.data.roomId = roomId;
    const otherRole = role === 'rx' ? 'tx' : 'rx';
    const other = room[otherRole];
    if (other) {
      nsp.to(other.socketId).emit('peer:online', { role, ...memberInfo(room[role]), status: null });
    }
    return {
      ok: true,
      peer: other ? { ...memberInfo(other), status: otherRole === 'tx' ? room.txStatus : null } : null
    };
  }

  nsp.on('connection', (socket) => {
    const ip = clientIp(socket);
    socket.data.role = null;
    socket.data.roomId = null;
    const signalLimiter = new WindowLimiter(400, 10 * 1000);
    const ackOf = (ack) => (typeof ack === 'function' ? ack : () => {});

    // ---------- PC (ventana que recibe la cámara) ----------
    socket.on('rx:hello', (payload, ack) => {
      const reply = ackOf(ack);
      if (!helloLimiter.hit(ip)) return reply({ ok: false, error: 'rate' });
      const instance = String(payload?.instance || '');
      if (!INSTANCE_RE.test(instance)) return reply({ ok: false, error: 'bad-request' });
      leaveRoom(socket);
      hub.revokeInvitesOf(socket.id);
      socket.data.instance = instance;
      socket.data.name = cleanName(payload?.name, 'PC');
      socket.data.role = 'rx';
      const pair = typeof payload?.pair === 'string' && TOKEN_RE.test(payload.pair) ? payload.pair : null;
      if (!pair) return reply({ ok: true, paired: false, iceServers });
      const joined = joinRoom(socket, 'rx', roomIdFor(pair));
      if (!joined.ok) return reply(joined);
      return reply({ ok: true, paired: true, iceServers, peer: joined.peer });
    });

    socket.on('rx:invite', async (payload, ack) => {
      const reply = ackOf(ack);
      if (socket.data.role !== 'rx') return reply({ ok: false, error: 'bad-request' });
      if (!inviteLimiter.hit(ip)) return reply({ ok: false, error: 'rate', retryAfterS: inviteLimiter.retryAfterS(ip) });
      const entry = hub.createInvite(socket.id);
      const base = baseFor(socket, payload?.origin);
      const url = `${base}/celular#i=${entry.invite}`;
      let qrSvg = '';
      try {
        qrSvg = await QRCode.toString(url, {
          type: 'svg',
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0b1020', light: '#ffffff' }
        });
      } catch (err) {
        log.warn?.(`[Cámara] No se pudo dibujar el código QR: ${err?.message || err}`);
      }
      return reply({
        ok: true,
        url,
        phoneUrl: `${base}/celular`,
        code: formatCode(entry.code),
        qrSvg,
        expiresInMs: Math.max(0, entry.expiresAt - hub.now())
      });
    });

    socket.on('rx:invite-cancel', () => hub.revokeInvitesOf(socket.id));

    // ---------- Celular (envía la cámara) ----------
    socket.on('tx:redeem', (payload, ack) => {
      const reply = ackOf(ack);
      const gate = hub.redeemGate(ip);
      if (!gate.ok) return reply({ ok: false, error: 'rate', retryAfterS: gate.retryAfterS });
      const invite = typeof payload?.invite === 'string' && INVITE_RE.test(payload.invite) ? payload.invite : null;
      const code = invite ? null : normalizeCode(payload?.code);
      const entry = invite || code ? hub.findInvite({ invite, code }) : null;
      if (!entry) {
        hub.redeemFailed(ip);
        return reply({ ok: false, error: 'invalid' });
      }
      hub.revokeInvite(entry.invite); // una sola vez
      const rxSocket = nsp.sockets.get(entry.rxSocketId);
      if (!rxSocket || rxSocket.data.role !== 'rx') return reply({ ok: false, error: 'pc-offline' });

      const token = newToken();
      const pair = tokenHash(token);
      const phoneName = cleanName(payload?.name, 'Celular');

      // La PC deja al celular que tenía (si había uno) y pasa a la sala nueva
      const oldRoomId = rxSocket.data.roomId;
      if (oldRoomId) {
        const oldRoom = hub.rooms.get(oldRoomId);
        if (oldRoom?.tx) {
          const oldTx = nsp.sockets.get(oldRoom.tx.socketId);
          oldRoom.tx = null;
          oldRoom.txStatus = null;
          if (oldTx) {
            oldTx.data.roomId = null;
            oldTx.emit('unpaired');
          }
        }
        leaveRoom(rxSocket, { notify: false });
      }
      const joined = joinRoom(rxSocket, 'rx', roomIdFor(pair));
      if (!joined.ok) return reply({ ok: false, error: 'busy' });
      rxSocket.emit('paired', { pair, name: phoneName });
      log.log?.(`[Cámara] Celular vinculado (${phoneName}) por ${invite ? 'código QR' : 'código escrito'}`);
      return reply({ ok: true, token });
    });

    socket.on('tx:hello', (payload, ack) => {
      const reply = ackOf(ack);
      if (!helloLimiter.hit(ip)) return reply({ ok: false, error: 'rate' });
      const instance = String(payload?.instance || '');
      if (!INSTANCE_RE.test(instance)) return reply({ ok: false, error: 'bad-request' });
      const token = typeof payload?.token === 'string' && TOKEN_RE.test(payload.token) ? payload.token : null;
      if (!token) return reply({ ok: false, error: 'unpaired' });
      leaveRoom(socket);
      socket.data.instance = instance;
      socket.data.name = cleanName(payload?.name, 'Celular');
      const joined = joinRoom(socket, 'tx', roomIdFor(tokenHash(token)));
      if (!joined.ok) return reply(joined);
      return reply({ ok: true, iceServers, peer: joined.peer });
    });

    socket.on('tx:leave', () => {
      if (socket.data.role === 'tx') leaveRoom(socket);
      socket.data.role = null;
    });

    socket.on('status', (status) => {
      const { roomId, role } = socket.data;
      if (role !== 'tx' || !roomId || !status || typeof status !== 'object') return;
      let json;
      try {
        json = JSON.stringify(status);
      } catch {
        return;
      }
      if (!json || json.length > MAX_STATUS_CHARS) return;
      const room = hub.rooms.get(roomId);
      if (!room || room.tx?.socketId !== socket.id) return;
      room.txStatus = status;
      if (room.rx) nsp.to(room.rx.socketId).emit('peer:status', status);
    });

    // ---------- Mensajes entre los dos (oferta, respuesta, rutas de red, controles) ----------
    socket.on('signal', (msg) => {
      const { roomId, role } = socket.data;
      if (!roomId || !role || !msg || typeof msg !== 'object' || !SIGNAL_TYPES.has(msg.type)) return;
      if (SIGNAL_FROM[msg.type] && SIGNAL_FROM[msg.type] !== role) return;
      if (!signalLimiter.hit('s')) return;
      let size;
      try {
        size = JSON.stringify(msg).length;
      } catch {
        return;
      }
      if (size > MAX_SIGNAL_CHARS) return;
      const room = hub.rooms.get(roomId);
      if (!room || room[role]?.socketId !== socket.id) return;
      const other = room[role === 'rx' ? 'tx' : 'rx'];
      if (other) nsp.to(other.socketId).emit('signal', { ...msg, from: role });
    });

    socket.on('disconnect', () => {
      leaveRoom(socket);
      hub.revokeInvitesOf(socket.id);
    });
  });

  return hub;
}
