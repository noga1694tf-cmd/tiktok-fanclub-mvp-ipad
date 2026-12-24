// Huella de cada archivo pesado (modelos 3D, dibujos, música) según su CONTENIDO.
// La página pide cada uno con su huella (?v=…) y el aparato lo guarda para siempre: al publicar una versión nueva
// solo se vuelve a bajar lo que de verdad cambió. Antes la dirección llevaba el número de versión y se bajaba todo.
//
// Si ASSET_BASE_URL apunta a una copia de public/ (GitHub Pages), los pesados salen de ahí y no gastan el tráfico del
// servidor. Solo se usa para los archivos cuya copia es idéntica a la de aquí; lo demás lo sirve el propio servidor.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isHosted } from './hosting.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
export const MANIFEST_NAME = 'asset-manifest.json';
const DIRS = ['models', 'scenes/assets', 'scenes/sound', 'scenes/thumbs', 'studio/assets', 'studio/sound', 'studio/thumbs', 'audio', 'fonts'];
const EXTS = new Set(['.glb', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.mp3', '.json', '.woff2']);
const MODEL_METAS = ['models/plaques_meta.json', 'models/capsules/capsules_meta.json', 'models/podium/podium_meta.json'];
const DEFAULT_BASE = 'https://noga1694tf-cmd.github.io/tiktok-fanclub-mvp-ipad/public';
const CHECK_OK_MS = 30 * 60 * 1000;
const CHECK_PENDING_MS = 3 * 60 * 1000;

const slash = (p) => p.split(path.sep).join('/');

function walk(dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (EXTS.has(path.extname(e.name).toLowerCase())) out.push(full);
  }
  return out;
}

// En models/ hay cientos de texturas sueltas que solo usa Blender: cuentan las que la página pide de cada ficha
const MODEL_KEYS = new Set(['glbUrl', 'holoMaskUrl', 'energyMaskUrl', 'backMaskUrl', 'model']);
function usedModelFiles(publicDir) {
  const used = new Set();
  const visit = (o) => Object.entries(o || {}).forEach(([k, v]) => {
    if (v && typeof v === 'object') visit(v);
    else if (MODEL_KEYS.has(k) && String(v).startsWith('/models/')) used.add(v);
  });
  for (const rel of MODEL_METAS) {
    try { visit(JSON.parse(fs.readFileSync(path.join(publicDir, rel), 'utf8'))); } catch { /* sin ficha */ }
  }
  return used;
}

export function listAssets(publicDir = PUBLIC_DIR) {
  const used = usedModelFiles(publicDir);
  return DIRS.flatMap((d) => walk(path.join(publicDir, d)))
    .map((full) => ({ full, url: '/' + slash(path.relative(publicDir, full)) }))
    .filter((a) => !a.url.startsWith('/models/') || used.has(a.url))
    .sort((a, b) => (a.url < b.url ? -1 : 1));
}

// Los .json de letras son texto: Windows los guarda con otro fin de línea y eso no es un cambio de contenido
function fingerprint(url, buf) {
  const data = url.endsWith('.json') ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n')) : buf;
  return crypto.createHash('sha1').update(data).digest('hex').slice(0, 12);
}

// Escribe public/asset-manifest.json (lo hace «npm install», también en Render). Siempre renueva su fecha.
export function writeManifest(publicDir = PUBLIC_DIR) {
  const map = {};
  for (const a of listAssets(publicDir)) {
    const buf = fs.readFileSync(a.full);
    map[a.url] = [fingerprint(a.url, buf), a.url.endsWith('.json') ? 0 : buf.length];
  }
  const text = '{\n' + Object.entries(map).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n';
  fs.writeFileSync(path.join(publicDir, MANIFEST_NAME), text);
  return Object.keys(map).length;
}

export function parseBaseUrl(raw) {
  const s = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!s) return '';
  // http solo vale en la propia PC, para pruebas: una página https no puede cargar archivos por http
  try { const u = new URL(s); return u.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(u.hostname) ? s : ''; } catch { return ''; }
}

export class AssetMap {
  constructor({
    publicDir = PUBLIC_DIR,
    // En Render y Railway se usa solo, si la copia existe; en una PC hay que pedirlo. ASSET_BASE_URL=0 lo apaga
    baseUrl = process.env.ASSET_BASE_URL || (isHosted() ? DEFAULT_BASE : ''),
    fetchImpl = globalThis.fetch,
    log = () => {}
  } = {}) {
    this.publicDir = publicDir;
    this.base = parseBaseUrl(baseUrl);
    this.fetch = fetchImpl;
    this.log = log;
    this.hashes = new Map();
    this.outside = new Set(); // archivos con copia idéntica fuera
    this.ready = this.load();
  }

  // Lo que ya está en el manifiesto se da por bueno; lo que cambió después se vuelve a calcular sin parar el servidor
  async load() {
    let saved = {}, savedAt = 0;
    try {
      const f = path.join(this.publicDir, MANIFEST_NAME);
      saved = JSON.parse(fs.readFileSync(f, 'utf8'));
      savedAt = fs.statSync(f).mtimeMs;
    } catch { /* se calcula todo */ }
    const pending = [];
    for (const a of listAssets(this.publicDir)) {
      const s = saved[a.url];
      let st;
      try { st = fs.statSync(a.full); } catch { continue; }
      if (Array.isArray(s) && st.size === s[1] && st.mtimeMs <= savedAt + 2000) this.hashes.set(a.url, s[0]);
      else pending.push(a);
    }
    for (const a of pending) {
      try { this.hashes.set(a.url, fingerprint(a.url, await fs.promises.readFile(a.full))); } catch { /* se sirve sin huella */ }
    }
    return this;
  }

  hash(url) { return this.hashes.get(url) || ''; }

  // Cabeceras de express.static para un archivo de public/. Devuelve true si es uno de los pesados
  setHeaders(res, filePath) {
    const h = this.hash('/' + slash(path.relative(this.publicDir, filePath)));
    if (!h) return false;
    // La fecha del archivo cambia en cada publicación aunque sea el mismo: se compara solo por contenido
    res.setHeader('ETag', `"${h}"`);
    res.setHeader('Last-Modified', 'Thu, 01 Jan 2026 00:00:00 GMT');
    res.setHeader('Cache-Control', res.req?.query?.v === h ? 'public, max-age=31536000, immutable' : 'no-cache');
    return true;
  }

  // Módulo que carga la página: dirección de la copia, huellas y, si la copia está incompleta, qué falta en ella
  toModule() {
    const base = this.outside.size ? this.base : '';
    const missing = base ? [...this.hashes.keys()].filter((u) => !this.outside.has(u)) : [];
    return `export const BASE = ${JSON.stringify(base)};\nexport const HASHES = ${JSON.stringify(Object.fromEntries(this.hashes))};\nexport const MISSING = ${JSON.stringify(missing)};\n`;
  }

  async checkOutside() {
    if (!this.base) return 0;
    await this.ready;
    const next = new Set();
    try {
      const r = await this.fetch(`${this.base}/${MANIFEST_NAME}?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      const remote = await r.json();
      for (const [url, h] of this.hashes) if (Array.isArray(remote[url]) && remote[url][0] === h) next.add(url);
    } catch (err) {
      if (this.outside.size || !this.warned) this.log(`Archivos pesados: sin copia externa (${err?.message || err}); los sirve este servidor.`);
      this.warned = true;
    }
    if (next.size !== this.outside.size) this.log(`Archivos pesados: ${next.size} de ${this.hashes.size} salen de la copia externa.`);
    this.outside = next;
    return next.size;
  }

  start() {
    if (!this.base) return () => {};
    let timer = null, stopped = false;
    const loop = async () => {
      await this.checkOutside();
      if (stopped) return;
      timer = setTimeout(loop, this.outside.size === this.hashes.size ? CHECK_OK_MS : CHECK_PENDING_MS);
      timer.unref?.();
    };
    loop();
    return () => { stopped = true; clearTimeout(timer); };
  }
}
