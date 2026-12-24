// Dirección de cada archivo pesado (modelos 3D, dibujos, música). Ver lib/assetMap.js.
// Con copia externa se baja de ahí y, si algo falla, del propio servidor: la página nunca depende de la copia.
import { BASE, HASHES, MISSING } from '/asset-map.js';

const missing = new Set(MISSING);
let outside = false; // ¿responde la copia desde este aparato?
let failures = 0;

const probe = BASE
  ? fetch(`${BASE}/asset-manifest.json`, { method: 'HEAD', signal: timeout(4000) }).then((r) => { outside = r.ok; }).catch(() => {})
  : Promise.resolve();

function timeout(ms) { // AbortSignal.timeout no existe en Safari antiguo
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

// Dirección en este mismo servidor
export const ownUrl = (file) => (HASHES[file] ? `${file}?v=${HASHES[file]}` : file);

export function assetUrl(file) {
  return outside && failures < 3 && HASHES[file] && !missing.has(file) ? BASE + ownUrl(file) : ownUrl(file);
}

// Imagen suelta: espera a saber si la copia responde y, si falla, usa este servidor
export function setImage(img, file) {
  img.onerror = () => { img.onerror = null; img.src = ownUrl(file); };
  probe.then(() => { img.src = assetUrl(file); });
  return img;
}

// load recibe la dirección y devuelve una promesa que falla si no se pudo bajar
export async function loadAsset(file, load) {
  await probe;
  const url = assetUrl(file);
  try {
    return await load(url);
  } catch (err) {
    if (url === ownUrl(file)) throw err;
    failures++;
    return load(ownUrl(file));
  }
}

export const fetchAsset = (file) => loadAsset(file, async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.arrayBuffer();
});

// ¿Los archivos pesados salen gratis de la copia? Entonces se puede adelantar todo sin gastar el tráfico del servidor
export const freeAssets = async () => { await probe; return outside && !MISSING.some((f) => f.startsWith('/models/')); };
