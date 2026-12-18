import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AVATAR_DIR = path.join(__dirname, '..', 'data', 'avatars');

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ALLOWED_AVATAR_HOST_RE = /(?:^|\.)(?:tiktokcdn(?:-us|-eu)?\.com|tiktokv\.com|ibytedtos\.com|byteoversea\.com|muscdn\.com|googleusercontent\.com)$/i;

function ensureAvatarDir() {
  if (!fs.existsSync(AVATAR_DIR)) {
    fs.mkdirSync(AVATAR_DIR, { recursive: true });
  }
}

export function sanitizeHandle(raw) {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@/i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 32);
}

function unescapeJsonString(str) {
  if (!str) return '';
  try {
    return JSON.parse(`"${str.replace(/"/g, '\\"')}"`);
  } catch {
    return str.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
  }
}

function isAllowedAvatarUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return ALLOWED_AVATAR_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

export function getCachedAvatarPath(handle) {
  const clean = sanitizeHandle(handle).toLowerCase();
  if (!clean) return null;
  ensureAvatarDir();
  for (const ext of ['jpg', 'webp', 'png']) {
    const full = path.join(AVATAR_DIR, `${clean}.${ext}`);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

export async function cacheAvatarImage(handle, remoteUrl) {
  const clean = sanitizeHandle(handle).toLowerCase();
  if (!clean || !remoteUrl || !isAllowedAvatarUrl(remoteUrl)) return '';

  try {
    const res = await fetch(remoteUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://www.tiktok.com/'
      },
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return '';

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 256 || buf.length > 4 * 1024 * 1024) return '';

    ensureAvatarDir();
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
    for (const oldExt of ['jpg', 'webp', 'png']) {
      const oldPath = path.join(AVATAR_DIR, `${clean}.${oldExt}`);
      if (oldExt !== ext && fs.existsSync(oldPath)) {
        try { fs.unlinkSync(oldPath); } catch { /* noop */ }
      }
    }
    const targetPath = path.join(AVATAR_DIR, `${clean}.${ext}`);
    fs.writeFileSync(targetPath, buf);
    return `/api/avatar/${encodeURIComponent(clean)}?v=${Date.now()}`;
  } catch {
    return '';
  }
}

const PHOTO_DATA_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

/** La foto ya guardada en disco de este @, como texto (data URL) si no pasa de maxBytes. */
export function readCachedAvatarDataUrl(handle, maxBytes = 64 * 1024) {
  const filePath = getCachedAvatarPath(handle);
  if (!filePath) return '';
  try {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 256 || buf.length > maxBytes) return '';
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

/** Baja una foto de TikTok y la devuelve como texto (data URL) si no pasa de maxBytes. */
export async function fetchAvatarDataUrl(remoteUrl, maxBytes = 64 * 1024) {
  if (!remoteUrl || !isAllowedAvatarUrl(remoteUrl)) return '';
  try {
    const res = await fetch(remoteUrl, {
      headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.tiktok.com/' },
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return '';
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 256 || buf.length > maxBytes) return '';
    const mime = ct.includes('png') ? 'image/png' : ct.includes('webp') ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

/** Vuelve a escribir en disco una foto guardada como texto (después de un reinicio de Render). Devuelve la ruta. */
export function restoreCachedAvatar(handle, dataUrl) {
  const clean = sanitizeHandle(handle).toLowerCase();
  const m = String(dataUrl || '').match(PHOTO_DATA_RE);
  if (!clean || !m) return null;
  try {
    ensureAvatarDir();
    const ext = m[1] === 'png' ? 'png' : m[1] === 'webp' ? 'webp' : 'jpg';
    const targetPath = path.join(AVATAR_DIR, `${clean}.${ext}`);
    fs.writeFileSync(targetPath, Buffer.from(m[2], 'base64'));
    return targetPath;
  } catch {
    return null;
  }
}

async function fetchFromTikTokLiveApi(handle) {
  const apiUrl = `https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=${encodeURIComponent(handle)}`;
  const res = await fetch(apiUrl, {
    headers: {
      'User-Agent': DESKTOP_UA,
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) return { ok: false, reason: `http_${res.status}` };
  const json = await res.json();
  const user = json?.data?.user || null;
  if (!user) {
    return { ok: false, reason: String(json?.message || 'user_not_found') };
  }
  return {
    ok: true,
    nickname: String(user.nickname || '').trim(),
    userId: String(user.id || '').trim(),
    remoteAvatarUrl: user.avatarMedium || user.avatarLarger || user.avatarThumb || ''
  };
}

async function fetchFromPublicProfilePage(handle) {
  const res = await fetch(`https://www.tiktok.com/@${encodeURIComponent(handle)}`, {
    headers: {
      'User-Agent': DESKTOP_UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
    },
    signal: AbortSignal.timeout(9000)
  });
  if (!res.ok) return { ok: false };
  const html = await res.text();
  if (!html || html.length < 3000) return { ok: false };

  // 1) __UNIVERSAL_DATA_FOR_REHYDRATION__
  const uIdx = html.indexOf('__UNIVERSAL_DATA_FOR_REHYDRATION__');
  if (uIdx > 0) {
    try {
      const start = html.indexOf('>', uIdx) + 1;
      const end = html.indexOf('</script>', start);
      if (start > 0 && end > start) {
        const parsed = JSON.parse(html.slice(start, end));
        const ui = parsed?.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo?.user;
        if (ui) {
          return {
            ok: true,
            nickname: String(ui.nickname || '').trim(),
            userId: String(ui.id || '').trim(),
            remoteAvatarUrl: ui.avatarMedium || ui.avatarLarger || ui.avatarThumb || ''
          };
        }
      }
    } catch { /* seguir al siguiente parser */ }
  }

  // 2) Fallback regex para avatarMedium / avatarLarger en HTML embebido
  const avMatch = html.match(/"avatar(?:Medium|Larger|Thumb)"\s*:\s*"(https?:[^"]+)"/);
  const nickMatch = html.match(/"nickname"\s*:\s*"([^"]+)"/);
  if (avMatch) {
    return {
      ok: true,
      nickname: nickMatch ? unescapeJsonString(nickMatch[1]) : '',
      userId: '',
      remoteAvatarUrl: unescapeJsonString(avMatch[1])
    };
  }
  return { ok: false };
}

/**
 * Busca el perfil público de TikTok por @usuario (nombre visible + foto real de perfil).
 * Usa 2 fuentes públicas (API LIVE de TikTok + página pública de perfil) y guarda
 * la imagen en caché local CORS-safe para el aro 3D de Three.js.
 */
export async function lookupTikTokProfile(rawHandle) {
  const handle = sanitizeHandle(rawHandle);
  if (!handle) {
    return { found: false, username: '', nickname: '', avatarUrl: '', remoteAvatarUrl: '', reason: 'invalid_handle' };
  }

  let nickname = '';
  let remoteAvatarUrl = '';
  let userId = '';
  let reason = '';

  // Intento 1: API LIVE de perfiles de TikTok (con 1 reintento suave ante error temporal)
  try {
    let r = await fetchFromTikTokLiveApi(handle);
    if (!r.ok && r.reason && r.reason !== 'user_not_found') {
      await new Promise((resolve) => setTimeout(resolve, 400));
      r = await fetchFromTikTokLiveApi(handle);
    }
    if (r.ok) {
      nickname = r.nickname;
      userId = r.userId;
      remoteAvatarUrl = r.remoteAvatarUrl;
    } else {
      reason = r.reason || 'not_found';
    }
  } catch {
    reason = 'network_error';
  }

  // Intento 2: Página pública de perfil (cubre cuentas que no aparecen en api-live)
  if (!remoteAvatarUrl) {
    try {
      const r2 = await fetchFromPublicProfilePage(handle);
      if (r2.ok) {
        nickname = nickname || r2.nickname;
        userId = userId || r2.userId;
        remoteAvatarUrl = r2.remoteAvatarUrl;
        if (remoteAvatarUrl) reason = '';
      }
    } catch { /* ignore */ }
  }

  let localAvatarUrl = '';
  if (remoteAvatarUrl) {
    localAvatarUrl = await cacheAvatarImage(handle, remoteAvatarUrl);
  }
  if (!localAvatarUrl) {
    const existing = getCachedAvatarPath(handle);
    if (existing) {
      localAvatarUrl = `/api/avatar/${encodeURIComponent(handle.toLowerCase())}?v=${Date.now()}`;
    }
  }

  const finalAvatar =
    localAvatarUrl ||
    (remoteAvatarUrl && isAllowedAvatarUrl(remoteAvatarUrl)
      ? `/api/avatar-proxy?url=${encodeURIComponent(remoteAvatarUrl)}`
      : '');

  return {
    found: Boolean(nickname || finalAvatar),
    userId,
    username: handle,
    nickname: nickname || handle,
    avatarUrl: finalAvatar,
    remoteAvatarUrl,
    reason: finalAvatar ? '' : (reason || 'no_public_avatar')
  };
}

export async function proxyAvatarRequest(remoteUrl, res) {
  if (!remoteUrl || !isAllowedAvatarUrl(remoteUrl)) {
    return res.status(400).end('URL de avatar no permitida');
  }
  try {
    const upstream = await fetch(remoteUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://www.tiktok.com/'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!upstream.ok) return res.status(upstream.status).end();
    const ct = upstream.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.send(buf);
  } catch {
    return res.status(502).end();
  }
}
