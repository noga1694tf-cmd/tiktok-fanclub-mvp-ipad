// SUPER FANS DEL CLUB
// Lista guardada (en el estado y en el respaldo de la cuenta) con los Super Fans que TikTok avisa en el LIVE
// y los que la streamer agrega a mano. Desde el Studio se pueden mostrar en pantalla uno por uno o todos.

const MAX_SUPER_FANS = 300;
const SOURCES = new Set(['nuevo', 'manual']);

const text = (v, max = 40) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
// @usuario de TikTok: solo letras, números, punto y guion bajo
const handleOf = (v) => text(v, 40).replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '');
const num = (v) => Math.max(0, Math.round(Number(v) || 0));

export function superFanId(user) {
  const handle = handleOf(user?.username);
  if (handle) return `sf-${handle}`;
  const uid = text(user?.userId, 40);
  return uid ? `sf-id-${uid}` : '';
}

function sanitizeOne(f) {
  if (!f || typeof f !== 'object') return null;
  const username = handleOf(f.username);
  const userId = text(f.userId, 40);
  const id = superFanId({ username, userId });
  if (!id) return null;
  return {
    id,
    userId,
    username,
    nickname: text(f.nickname || username || 'Super Fan'),
    source: SOURCES.has(f.source) ? f.source : 'manual',
    addedAt: num(f.addedAt) || Date.now(),
    lastSeenAt: num(f.lastSeenAt) || num(f.addedAt) || Date.now(),
    timesSeen: num(f.timesSeen)
  };
}

/** Limpia lo que llega de un respaldo o del disco. */
export function sanitizeSuperFans(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const f = sanitizeOne(raw);
    if (!f || seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(f);
    if (out.length >= MAX_SUPER_FANS) break;
  }
  return out;
}

/** Junta la lista actual con la de un respaldo (por id; gana la que se vio más recientemente). */
export function mergeSuperFans(current, incoming) {
  const byId = new Map();
  for (const f of [...sanitizeSuperFans(current), ...sanitizeSuperFans(incoming)]) {
    const prev = byId.get(f.id);
    if (!prev || f.lastSeenAt > prev.lastSeenAt) byId.set(f.id, f);
  }
  return Array.from(byId.values())
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .slice(0, MAX_SUPER_FANS);
}

/**
 * Agrega o actualiza un Super Fan. Busca por @usuario o por id de TikTok, para no duplicar a quien
 * primero se agregó a mano y después TikTok lo detectó (o al revés).
 * @returns {{ entry: object|null, created: boolean }}
 */
export function upsertSuperFan(list, user, source = 'nuevo', now = Date.now()) {
  const username = handleOf(user?.username);
  const userId = text(user?.userId, 40);
  if (!username && !userId) return { entry: null, created: false };
  const idx = list.findIndex(
    (f) => (username && f.username === username) || (userId && f.userId && f.userId === userId)
  );
  if (idx >= 0) {
    const f = list[idx];
    if (!f.userId && userId) f.userId = userId;
    if (!f.username && username) {
      f.username = username;
      f.id = superFanId(f);
    }
    // Un apodo escrito a mano se respeta; si lo detectó TikTok, se actualiza con el apodo actual
    if (source !== 'manual' && f.source !== 'manual' && user?.nickname) f.nickname = text(user.nickname);
    if (source === 'manual' && user?.nickname) f.nickname = text(user.nickname);
    f.lastSeenAt = now;
    if (source !== 'manual') f.timesSeen = num(f.timesSeen) + 1;
    list.splice(idx, 1);
    list.unshift(f);
    return { entry: f, created: false };
  }
  const entry = sanitizeOne({
    username,
    userId,
    nickname: user?.nickname || username,
    source,
    addedAt: now,
    lastSeenAt: now,
    timesSeen: source === 'manual' ? 0 : 1
  });
  list.unshift(entry);
  if (list.length > MAX_SUPER_FANS) list.length = MAX_SUPER_FANS;
  return { entry, created: true };
}
