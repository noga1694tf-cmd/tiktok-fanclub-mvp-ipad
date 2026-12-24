// Carga cada diseño solo cuando se va a ver.
import { SCENES } from './catalog.js';
import { SceneStage } from './stage.js';
import { unlockSceneAudio } from './audio.js';
import { fetchAsset } from '../assets.js';

const loaded = new Map();
export async function loadScene(id) {
  if (!SCENES.some((s) => s.id === id)) throw new Error(`Diseño desconocido: ${id}`);
  if (!loaded.has(id)) loaded.set(id, import(`./designs/${id}.js`).then((m) => m.default).catch((e) => { loaded.delete(id); throw e; }));
  return loaded.get(id);
}

// Baja los archivos de un Ascenso sin mostrarlo ni gastar memoria gráfica: quedan guardados en el navegador.
// Con `calm` va de a un archivo y pide permiso antes de cada uno, para no quitarle internet a lo que está en pantalla.
export async function fetchScene(id, calm = null) {
  const def = await loadScene(id), files = Object.values(def.assets || {}).map((f) => `/scenes/assets/${[].concat(f)[0]}`);
  const fonts = [...new Set(['Montserrat', ...(def.fonts || [])])].map((f) => `/fonts/${f}.typeface.json`);
  const all = [...fonts, ...files, `/scenes/sound/${id}.mp3`];
  if (!calm) { await Promise.all(all.map((f) => fetchAsset(f))); return; }
  for (const f of all) { await calm(); await fetchAsset(f); }
}

export { SceneStage, unlockSceneAudio };
