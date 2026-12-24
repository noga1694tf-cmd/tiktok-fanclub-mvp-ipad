import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PLATE_IDS } from '../public/studio/catalog.js';
import { SCENES } from '../public/scenes/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');

const HASH_FILES = [
  'package.json',
  'public/index.html',
  'public/control.html',
  'public/styles.css',
  'public/app.js',
  'public/assets.js',
  'public/studioPin.js',
  'public/dailyBackups.js',
  'public/mvpScenes.js',
  'public/scenes/catalog.js',
  'public/scenes/index.js',
  'public/scenes/stage.js',
  'public/scenes/kit.js',
  'public/scenes/plumage.js',
  'public/scenes/audio.js',
  ...['fx2d', 'pixels', 'forms', 'plush', 'coche', 'sombrero', 'puppet', 'llamas', 'acetato', 'actriz', 'letras', 'top'].map((f) => `public/scenes/${f}.js`),
  ...SCENES.map((s) => `public/scenes/designs/${s.id}.js`),
  ...['catalog', 'index', 'handles', 'live', 'stage', 'kit2d', 'maga', 'acting'].map((f) => `public/studio/${f}.js`),
  ...PLATE_IDS.map((d) => `public/studio/designs/${d}.js`),
  'public/camara.html',
  'public/camara.js',
  'public/celular.html',
  'public/celular.js',
  'public/camlink-common.js',
  'public/camlink.css',
  'public/plaque3d.js',
  'public/animations.js',
  'public/models/plaques_meta.json',
  'public/models/capsules/capsules_meta.json'
];

const STAT_FILES = [
  'public/models/plaque_1.glb',
  'public/models/plaque_2.glb',
  'public/models/plaque_3.glb',
  'public/models/plaque_4.glb',
  'public/models/plaque_5.glb',
  'public/models/plaque_6.glb',
  'public/models/capsules/capsule_1.glb',
  'public/models/capsules/capsule_2.glb',
  'public/models/capsules/capsule_3.glb',
  'public/models/capsules/capsule_4.glb',
  'public/models/capsules/capsule_5.glb',
  'public/models/capsules/capsule_6.glb'
];

function computeVersionInfo() {
  let appVersion = '2.2.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    if (pkg?.version) appVersion = String(pkg.version);
  } catch { /* fallback */ }

  const hash = crypto.createHash('sha256');
  let tracked = 0;

  for (const rel of HASH_FILES) {
    const full = path.join(ROOT_DIR, rel);
    if (fs.existsSync(full)) {
      try {
        hash.update(rel);
        hash.update(fs.readFileSync(full));
        tracked++;
      } catch { /* noop */ }
    }
  }

  for (const rel of STAT_FILES) {
    const full = path.join(ROOT_DIR, rel);
    if (fs.existsSync(full)) {
      try {
        const st = fs.statSync(full);
        hash.update(`${rel}:${st.size}:${Math.floor(st.mtimeMs)}`);
        tracked++;
      } catch { /* noop */ }
    }
  }

  const shortHash = hash.digest('hex').slice(0, 10);
  return {
    appVersion,
    buildId: `${appVersion}-${shortHash}`,
    assetHash: shortHash,
    startedAt: new Date().toISOString(),
    trackedAssets: tracked
  };
}

let cachedVersion = computeVersionInfo();

export function getVersionInfo(refresh = false) {
  if (refresh) {
    cachedVersion = computeVersionInfo();
  }
  return cachedVersion;
}
