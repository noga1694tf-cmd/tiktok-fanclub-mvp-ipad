// Carga cada placa solo cuando se va a ver.
import { PLATE_IDS } from './catalog.js';
import { StudioStage } from './stage.js';
import { unlockSceneAudio } from '../scenes/audio.js';

const loaded = new Map();
export async function loadPlate(id) {
  if (!PLATE_IDS.includes(id)) throw new Error(`Placa desconocida: ${id}`);
  if (!loaded.has(id)) loaded.set(id, import(`./designs/${id}.js`).then((m) => m.default).catch((e) => { loaded.delete(id); throw e; }));
  return loaded.get(id);
}

export { StudioStage, unlockSceneAudio };
