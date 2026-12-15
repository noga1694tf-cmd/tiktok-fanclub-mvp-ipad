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

/**
 * Busca el perfil público de TikTok por @usuario (nombre visible + foto real de perfil)
 * usando el endpoint oficial JSON de perfiles de TikTok LIVE (funciona incluso si el usuario está offline!)
 * y guarda la imagen en caché local CORS-safe para el aro 3D de Three.js.
 */
export async function lookupTikTokProfile(rawHandle) {
  const handle = sanitizeHandle(rawHandle);
  if (!handle) {
    return { found: false, username: '', nickname: '', avatarUrl: '', remoteAvatarUrl: '' };
  }

  let nickname = '';
  let remoteAvatarUrl = '';
  let userId = '';

  try {
    const apiUrl = `https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=${encodeURIComponent(handle)}`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': DESKTOP_UA,
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(10000)
    });

    if (res.ok) {
      const json = await res.json();
      const user = json?.data?.user || null;
      if (user) {
        nickname = String(user.nickname || '').trim();
        userId = String(user.id || '').trim();
        remoteAvatarUrl =
          user.avatarMedium ||
          user.avatarLarger ||
          user.avatarThumb ||
          '';
      }
    }
  } catch {
    // Continuar con caché local si existe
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
    remoteAvatarUrl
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
