// Carga cada diseño solo cuando se va a ver.
import { SCENES } from './catalog.js';
import { SceneStage } from './stage.js';
import { unlockSceneAudio } from './audio.js';

const loaded = new Map();
export async function loadScene(id) {
  if (!SCENES.some((s) => s.id === id)) throw new Error(`Diseño desconocido: ${id}`);
  if (!loaded.has(id)) loaded.set(id, import(`./designs/${id}.js`).then((m) => m.default).catch((e) => { loaded.delete(id); throw e; }));
  return loaded.get(id);
}

export { SceneStage, unlockSceneAudio };
