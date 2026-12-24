import { FanClubSound } from './animations.js';
import { BlenderPlaqueEngine } from './plaque3d.js';
import { freeAssets } from './assets.js';
import { LaysVoiceAssistant } from './voiceAssistant.js';
import { TechnoRavePlayer } from './raveAudio.js';
import { initPlates, initLevelScenes } from './mvpScenes.js';
import { initMvpTray } from './mvpTray.js';
import { createLiveStage, plateRotation } from './studio/live.js';
import { PLATE_IDS } from './studio/catalog.js';
import { personKey } from './studio/handles.js';
import { SCENES, sceneSeconds } from './scenes/catalog.js';
import { topName } from './scenes/topInfo.js';
import { unlockSceneAudio } from './scenes/audio.js';

const socket = io();
window.StudioPin?.attachSocket(socket); // PIN del Studio: rehace la conexión al ponerlo
const sound = new FanClubSound();
const ravePlayer = new TechnoRavePlayer('/audio/tecno-rave.mp3');
const engine = new BlenderPlaqueEngine(document.getElementById('three-canvas'));
const $ = (id) => document.getElementById(id);

const PLAQUE_TIERS = [
  { idx: 1, min: 1, max: 9, name: 'FORJA ACERO RUBÍ', short: 'Acero Rubí', range: 'Nv. 1–9' },
  { idx: 2, min: 10, max: 19, name: 'ESCUDO CRISTAL ZAFIRO', short: 'Cristal Zafiro', range: 'Nv. 10–19' },
  { idx: 3, min: 20, max: 29, name: 'ORO IMPERIAL 24K', short: 'Oro 24K', range: 'Nv. 20–29' },
  { idx: 4, min: 30, max: 39, name: 'MVP DIAMANTE CRISTAL', short: 'MVP Diamante', range: 'Nv. 30–39' },
  { idx: 5, min: 40, max: 44, name: 'MVP ESPECTRO CÓSMICO', short: 'MVP Cósmico', range: 'Nv. 40–44' },
  { idx: 6, min: 45, max: 50, name: 'HOLOGRÁFICO SUPREMO', short: '✦ HOLO SUPREMO', range: 'Nv. 45–50' }
];

const CAPSULE_TIERS = [
  { idx: 1, min: 1, max: 9, name: 'BÓVEDA CARBONO RUBÍ', short: 'Carbono Rubí', range: 'Nv. 1–9' },
  { idx: 2, min: 10, max: 19, name: 'CÁPSULA TITANIO ZAFIRO', short: 'Titanio Zafiro', range: 'Nv. 10–19' },
  { idx: 3, min: 20, max: 29, name: 'RELIQUIA ORO 24K', short: 'Reliquia Oro', range: 'Nv. 20–29' },
  { idx: 4, min: 30, max: 39, name: 'MVP DIAMANTE CUÁNTICO', short: 'Diamante Alas', range: 'Nv. 30–39' },
  { idx: 5, min: 40, max: 44, name: 'MVP NÚCLEO CÓSMICO', short: 'Núcleo Cósmico', range: 'Nv. 40–44' },
  { idx: 6, min: 45, max: 50, name: 'RELIQUIA SUPREMA HOLO', short: '✦ SUPREMA HOLO', range: 'Nv. 45–50' }
];

function getActiveTierList() {
  return config.activeCollection === 'capsules' ? CAPSULE_TIERS : PLAQUE_TIERS;
}

function getPlaqueTier(level) {
  const n = Math.max(1, Math.min(50, Number(level) || 1));
  const list = getActiveTierList();
  return list.find((t) => n >= t.min && n <= t.max) || list[5];
}

let config = {
  activeCollection: 'plaques',
  tiktokUsername: '',
  autoConnect: true,
  isPoweredOn: false,
  clubTitle: 'CLUB DE FANS',
  animationStyle: 'holo-flip',
  mvpTransitionStyle: 'auto-variety',
  favoriteAnimations: [],
  favoriteMvpTransitions: [],
  alertDurationMs: 7000,
  mvpSlideDurationMs: 6500,
  motionSpeed: 1.0,
  fontFamily: 'Cinzel',
  nameColor: '#ffffff',
  textFinish: 'auto',
  textDepth: 0.042,
  textScale: 1.0,
  vfxIntensity: 1.0,
  accentOverride: '',
  levelColorOverride: '',
  smokeColor: '',
  capsulePartAnim: true,
  capsuleAnimatedTex: true,
  capsuleScanner: true,
  capsuleNeonColor: '',
  capsuleBackHolo: 1.0,
  capsuleAutoFlip: true,
  showMvpDefault: true,
  showAvatar: true,
  showHandle: true,
  showTierLabel: true,
  showPrevLevel: true,
  showParticles: true,
  showSmoke: true,
  showStarGlints: true,
  showHoloFoil: true,
  cleanCameraMode: false,
  mirrorPlates: false,
  soundEnabled: true,
  autoPromoteMvpLevel: 30,
  autoReloadOnUpdate: false,
  autoBattleTop3: true,
  top3DisplayStyle: 'podium',
  topSceneLend: true,
  enableDonorsRanking: true,
  enableTapTapRanking: true,
  enableChatRanking: true,
  enableSubscriberAlerts: true,
  technoMode: false,
  technoVolume: 0.75,
  liveShowcaseDurationMs: 5500,
  voiceWakeWord: 'lays',
  voiceAliases: '',
  voiceDefaultCount: 3,
  voiceFeedbackHud: true,
  plaqueScale: 1.0
};

let lastLiveStats = null;
let voiceToastTimer = null;
let laysVoice = null;
// Estado que pinta el indicador del micrófono (abajo a la izquierda)
const voiceUi = { state: 'idle', detail: '', problem: null, heard: '', heardEngaged: false, heardAt: 0, soundUntil: 0 };
let micIndicatorTimer = null;
let raveRafId = null;
let raveStartTs = 0;

let manualBackView = false;

let mvps = [];
let excludedHandles = [];
let mvpIndex = 0;
let mvpTimer = null;
let currentPerson = null;
let currentMode = 'mvp';
let lastTikTokStatus = { status: 'disconnected', username: '' };
let clientBuildId = '';
let pendingBuildId = '';

const levelUpQueue = [];
let isInterrupting = false;
// Cada animación/podio recibe un turno: si otra toma la pantalla mientras la anterior carga, la anterior se descarta
let showcasePlayToken = 0;
// Máximo de espera para cargar una placa o el podio 3D antes de pasar al respaldo
const SHOWCASE_LOAD_TIMEOUT_MS = 10000;
const SCENE_LOAD_TIMEOUT_MS = 18000; // un Ascenso pesa más que una placa: mejor esperarlo un poco que cambiarlo por otra cosa
// El Top 3 de cada batalla PK se queda 20s en pantalla y luego vuelve sola a la pantalla normal
const BATTLE_TOP3_DURATION_MS = 20000;
// Si el podio 3D no carga, las 3 placas de respaldo suman lo mismo (#3 → #2 → #1)
const BATTLE_TOP3_PLATE_MS = { 3: 5500, 2: 6500, 1: 8000 };
let interruptTimer = null;
let wakeLock = null;
let localUnlocked = false;

// Galerías del Studio: Placas MVP y Ascensos Legendarios (se crean más abajo, cuando la página está lista)
const galleries = [];
const galleryOpen = () => galleries.some((g) => g.isOpen);
const closeGalleries = () => galleries.forEach((g) => g.close());
let mvpTray = null; // lista de MVP que se abre desde la pantalla (no se cierra sola cuando pasa algo en el LIVE)
const refreshGalleries = () => { galleries.forEach((g) => g.refresh()); mvpTray?.refresh(); };

async function applyCleanUpdate(nextBuildId = '') {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch { /* noop */ }
  const url = new URL(window.location.href);
  url.searchParams.set('v', nextBuildId || String(Date.now()));
  window.location.replace(url.toString());
}

function handleServerVersion(vInfo) {
  if (!vInfo || !vInfo.buildId) return;
  const pill = $('version-pill');
  if (!clientBuildId) {
    clientBuildId = vInfo.buildId;
    engine.setAssetVersion(vInfo.buildId);
    if (pill) pill.textContent = `Versión v${vInfo.appVersion} · Build ${vInfo.assetHash} (Al día)`;
    return;
  }
  if (vInfo.buildId !== clientBuildId) {
    pendingBuildId = vInfo.buildId;
    const banner = $('update-banner');
    const txt = $('update-banner-text');
    if (txt) txt.textContent = `✨ Nueva actualización v${vInfo.appVersion} lista (modelos/animaciones)`;
    if (banner) banner.hidden = false;
    if (pill) pill.textContent = `⚠ Nueva versión v${vInfo.appVersion} (${vInfo.assetHash}) disponible`;
    if (config.autoReloadOnUpdate && !isInterrupting) {
      applyCleanUpdate(vInfo.buildId);
    }
  }
}

async function checkUpdatesManual(silent = false) {
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    handleServerVersion(data);
    if (!silent) {
      $('update-msg').textContent =
        pendingBuildId && pendingBuildId !== clientBuildId
          ? `✨ Hay una nueva versión (${data.buildId}). Pulsa "Actualizar ahora".`
          : `✅ Tienes la última versión instalada (v${data.appVersion} · ${data.assetHash}).`;
    }
  } catch {
    if (!silent) $('update-msg').textContent = 'No se pudo comprobar actualizaciones en este momento.';
  }
}

setInterval(() => checkUpdatesManual(true), 60000);

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch { /* noop */ }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && localUnlocked) requestWakeLock();
});

function renderMvpDots() {
  const box = $('mvp-dots');
  if (isInterrupting || !config.showMvpDefault || mvps.length <= 1) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = mvps.map((_, idx) => `<span class="mvp-dot ${idx === mvpIndex ? 'active' : ''}"></span>`).join('');
}

function updateStageBanners(person, mode) {
  const lvl = Math.max(1, Math.min(50, Number(person.level) || 1));
  const tier = getPlaqueTier(lvl);
  const banner = $('stage-mode-banner');
  const badge = $('stage-tier-badge');
  const prev = $('stage-prev-level');
  prev.classList.toggle('is-top', mode === 'ranking'); // el puesto y los puntos, en grande

  if (mode === 'techno') {
    banner.textContent = person.bannerText || '⚡ MODO TECNO ACTIVADO · @drive:o ⚡';
    banner.classList.add('is-levelup');
    $('mode-chip').textContent = '🎧 MODO TECNO';
    $('mode-chip').classList.add('is-interrupt');
    prev.hidden = false;
    prev.textContent = person.footerText || '🎧 @drive:o · RAVE ACTIVO EN TODAS LAS ANIMACIONES 🎧';
    badge.textContent = person.tierLabel || 'RAVE MODE · SINCRONIZADO AL BEAT';
    badge.hidden = !config.showTierLabel;
    return;
  }

  if (mode === 'podium') {
    banner.textContent = person.bannerText || '👑 PODIO TOP 3 EN VIVO 👑';
    banner.classList.add('is-levelup');
    $('mode-chip').textContent = `🏛️ PODIO TOP 3 · ${topName(person.category)}`;
    $('mode-chip').classList.add('is-interrupt');
    if (person.footerText) {
      prev.hidden = false;
      prev.textContent = person.footerText;
    } else {
      prev.hidden = true;
    }
    badge.textContent = person.tierLabel || 'PODIO IMPERIAL 3D · EN VIVO';
    badge.hidden = !config.showTierLabel;
    return;
  }

  if (mode === 'ranking') {
    banner.textContent = person.bannerText || `👑 TOP ${person.badgeText || '#1'} EN VIVO 👑`;
    banner.classList.add('is-levelup');
    $('mode-chip').textContent = `${person.badgeText || '#1'} · ${topName(person.category)}`;
    $('mode-chip').classList.add('is-interrupt');
    if (person.footerText) {
      prev.hidden = false;
      prev.textContent = person.footerText;
    } else {
      prev.hidden = true;
    }
    badge.textContent = person.tierLabel || `${tier.name} · LIVE`;
    badge.hidden = !config.showTierLabel;
    return;
  }

  if (mode === 'subscriber') {
    banner.textContent = person.bannerText || '✦ ¡NUEVO SUPER FAN! ✦';
    banner.classList.add('is-levelup');
    $('mode-chip').textContent = person.kind === 'superfan' ? '✦ SUPER FAN' : '★ SUSCRIPTOR';
    $('mode-chip').classList.add('is-interrupt');
    if (person.footerText) {
      prev.hidden = false;
      prev.textContent = person.footerText;
    } else {
      prev.hidden = true;
    }
    badge.textContent = person.tierLabel || 'SUPER FAN · LIVE';
    badge.hidden = !config.showTierLabel;
    return;
  }

  if (mode === 'levelup') {
    banner.textContent = lvl >= 50 ? '✦ NIVEL MÁXIMO ALCANZADO ✦' : '★ ¡SUBIÓ DE NIVEL! ★';
    banner.classList.add('is-levelup');
    $('mode-chip').textContent = `★ SUBIDA NV.${lvl}`;
    $('mode-chip').classList.add('is-interrupt');
    if (config.showPrevLevel) {
      prev.hidden = false;
      prev.textContent =
        person.previousLevel > 0
          ? `NV. ${person.previousLevel}  ➔  NV. ${lvl}`
          : `¡NUEVO MIEMBRO NIVEL ${lvl}!`;
    } else {
      prev.hidden = true;
    }
  } else {
    banner.textContent = lvl >= 50 ? '✦ LEYENDA MVP · NIVEL 50 ✦' : `◆ MVP DEL CLUB · NIVEL ${lvl} ◆`;
    banner.classList.remove('is-levelup');
    $('mode-chip').textContent = mode === 'ascenso' ? `✨ ASCENSO · NV.${lvl}` : `MVP · NV.${lvl}`;
    $('mode-chip').classList.remove('is-interrupt');
    prev.hidden = true;
  }

  badge.textContent = `${tier.name} · ${(config.clubTitle || 'CLUB DE FANS').toUpperCase()}`;
  badge.hidden = !config.showTierLabel;
}

// Con Placas de Estudio en el mostrador las clásicas solo salen en avisos sueltos: esas se bajan al momento
function preloadPlates() {
  engine.preloadPlates(config.activeCollection || 'plaques', studioPlatesOn() ? [] : mvps.map((m) => m.level));
}

// Placas de Estudio en el mostrador (en Modo Tecno manda el escenario 3D, que es el que late con la música)
const studioPlatesOn = () => config.mvpShowcaseStyle === 'studio' && !config.technoMode;
const STUDIO_WATCHDOG_MS = 60000; // si una placa nunca avisa que terminó, se pasa a la siguiente
const SOLO_PLATE_SECONDS = 10; // placa pedida desde la pestaña «MVP»
// En un Top 3 los puestos #3 y #2 pasan un poco antes para que el conjunto no se haga largo
const TOP_EMBLEM_MS = 8000;
const topPlateSeconds = (rank) => (Number(rank) === 1 ? 12 : 10);
// Podio de trofeos, placas una por una o Ascensos (en Modo Tecno manda el escenario 3D, como en el mostrador)
const topStyle = () => (config.top3DisplayStyle === 'scenes' && !config.technoMode ? 'scenes' : config.top3DisplayStyle === 'sequence' ? 'sequence' : 'podium');

// Ascenso Legendario propio de una persona ('' si no tiene)
const ownScene = (person) => {
  const id = (config.levelScenes || {})[personKey(person)];
  return SCENES.some((s) => s.id === id) ? id : '';
};
// Placa de Estudio que la streamer le fijó a una persona ('' si le toca la que siga)
const ownPlate = (person) => {
  const id = (config.mvpPlates || {})[personKey(person)];
  return PLATE_IDS.includes(id) ? id : '';
};
// Quien tiene Ascenso sale siempre con el suyo. A quien no, le toca una Placa de Estudio: la que tenga fijada, o una al azar
// entre las que se turnan en el mostrador, sin repetir en ese top (o su emblema clásico, si en el Studio se apaga esa opción)
let topPlateBag = [];
const shuffled = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
function assignTopDesigns(items) {
  const lend = config.topSceneLend !== false, pool = plateRotation(config), free = (it) => lend && !ownScene(it);
  const used = new Set(items.filter(free).map(ownPlate).filter(Boolean));
  return items.map((it) => {
    let plateId = free(it) ? ownPlate(it) : '';
    if (free(it) && !plateId) {
      const fits = (id) => pool.includes(id) && !used.has(id);
      if (!topPlateBag.some(fits)) topPlateBag = shuffled(pool);
      plateId = topPlateBag.find(fits) || topPlateBag[0];
      topPlateBag = topPlateBag.filter((id) => id !== plateId);
      used.add(plateId);
    }
    return { ...it, sceneId: ownScene(it), plateId };
  });
}

const liveStage = createLiveStage({
  getConfig: () => config,
  isSoundOn: () => Boolean(config.soundEnabled) && !config.technoMode, // en Modo Tecno ya suena la música del rave
  onPlateDone: () => { if (!isInterrupting && config.isPoweredOn && config.showMvpDefault && mvps.length) showMvpAt(mvpIndex + 1, true); },
  onPrepareNext: () => (mvps.length ? mvps[(mvpIndex + 1) % mvps.length] : null)
});
// El iPad solo permite sonido después de un toque
document.addEventListener('pointerdown', unlockSceneAudio, { passive: true });

function showClassicStage() {
  liveStage.hide();
  if (engine.paused && !galleryOpen()) { engine.paused = false; engine.resize(); }
}

async function showStudioPlate(idx) {
  const person = mvps[idx];
  mvpIndex = idx;
  currentPerson = person;
  currentMode = 'mvp';
  updateStageBanners(person, 'mvp');
  renderMvpDots();
  scheduleNextMvp();
  const ok = await liveStage.showPlate(person);
  if (ok === null) return true; // otra cosa tomó la pantalla mientras cargaba
  if (!ok) return false;
  engine.paused = true;
  $('stage-overlay').style.opacity = '0';
  return true;
}

let studioShown = false; // tipo de placa que se mostró por última vez
async function showMvpAt(idx, animateSwap = true) {
  studioShown = studioPlatesOn();
  if (config.isPoweredOn && config.showMvpDefault && mvps.length > 0 && studioPlatesOn()) {
    if (await showStudioPlate(((idx % mvps.length) + mvps.length) % mvps.length)) return;
    animateSwap = false; // no se pudo cargar: se muestra la placa clásica de ese MVP
    scheduleNextMvp(true);
  }
  showClassicStage();
  if (!config.showMvpDefault || mvps.length === 0) {
    engine.plaquePivot.visible = false;
    $('stage-overlay').style.opacity = '0';
    renderMvpDots();
    return;
  }

  engine.plaquePivot.visible = true;
  $('stage-overlay').style.opacity = '1';
  const nextIdx = ((idx % mvps.length) + mvps.length) % mvps.length;
  const nextPerson = mvps[nextIdx];

  // Si ya hay un MVP en pantalla y se pide transición animada -> girar al REVERSO (@insommnia__), cambiar detrás y revelar!
  if (animateSwap && currentPerson) {
    const transStyle = config.mvpTransitionStyle || 'auto-variety';
    engine.triggerMvpTransition(() => {
      mvpIndex = nextIdx;
      currentPerson = nextPerson;
      currentMode = 'mvp';
      updateStageBanners(currentPerson, 'mvp');
      renderMvpDots();
      engine.updatePlaque({ person: currentPerson, config, isLevelUp: false });
    }, transStyle, config.favoriteMvpTransitions || []);
    return;
  }

  mvpIndex = nextIdx;
  currentPerson = nextPerson;
  currentMode = 'mvp';
  updateStageBanners(currentPerson, 'mvp');
  renderMvpDots();

  await engine.updatePlaque({ person: currentPerson, config, isLevelUp: false });
  if (animateSwap) {
    engine.entrance = { active: true, style: 'portal-reveal', elapsed: 0, duration: 0.72, delayedAssemblyDone: true };
  }
}

function stopMvpCarousel() {
  if (mvpTimer) { clearTimeout(mvpTimer); mvpTimer = null; }
}

function scheduleNextMvp(classic = !studioPlatesOn()) {
  stopMvpCarousel();
  if (isInterrupting || !config.isPoweredOn || !config.showMvpDefault || (classic && mvps.length <= 1 && !studioPlatesOn())) return;
  mvpTimer = setTimeout(() => {
    mvpTimer = null;
    if (!isInterrupting && config.isPoweredOn) {
      showMvpAt(mvpIndex + 1, true);
      if (!studioPlatesOn()) scheduleNextMvp();
    }
  }, classic ? config.mvpSlideDurationMs || 6500 : STUDIO_WATCHDOG_MS); // cada Placa de Estudio avisa sola cuando termina
}

function resumeMvpShowcase() {
  isInterrupting = false;
  updateQueueChip();
  if (config.isPoweredOn && config.showMvpDefault && mvps.length > 0) {
    showMvpAt(mvpIndex, true);
    scheduleNextMvp();
  } else {
    showClassicStage();
    engine.plaquePivot.visible = false;
  }
}

function updateQueueChip() {
  const chip = $('queue-chip');
  if (levelUpQueue.length > 0) {
    chip.hidden = false;
    chip.textContent = `Cola: ${levelUpQueue.length}`;
  } else {
    chip.hidden = true;
  }
}

function pickEscalatingAnimation(event) {
  const isCap = config.activeCollection === 'capsules';
  if (event.isTechnoHero) {
    return isCap ? 'capsule-prism-orbit' : 'double-coin-spin';
  }
  if (event.isSubscriberAlert) {
    return isCap ? 'capsule-tarot-reveal' : 'eclipse-reveal';
  }
  if (event.isRankingItem) {
    const r = Number(event.rank) || 1;
    // Cada puesto sube la épica de la animación (#3 -> #2 -> #1 Campeón Supremo!)
    if (r >= 3) return isCap ? 'capsule-card-deal' : 'pendulum-hero';
    if (r === 2) return isCap ? 'capsule-wing-bloom' : 'vortex-summon';
    return isCap ? 'capsule-assembly' : 'meteor-slam';
  }
  const overrideAnim =
    typeof event.source === 'string' && event.source.startsWith('simulador:')
      ? event.source.split(':')[1]
      : '';
  return overrideAnim || config.animationStyle || 'holo-flip';
}

function getEventDisplayDuration(event) {
  if (event.isTechnoHero) {
    return 8500;
  }
  if (event.isRankingItem) {
    if (event.rankingCategory === 'battle') {
      return BATTLE_TOP3_PLATE_MS[Number(event.rank) || 1] || BATTLE_TOP3_PLATE_MS[1];
    }
    const base = Number(config.liveShowcaseDurationMs || 5500);
    const r = Number(event.rank) || 1;
    if (r === 1) return Math.round(base * 1.35);
    if (r === 2) return Math.round(base * 1.05);
    return Math.round(base * 0.90);
  }
  return Number(config.alertDurationMs || 7000);
}

async function playNextLevelUp() {
  if (levelUpQueue.length === 0) {
    resumeMvpShowcase();
    return;
  }

  closeGalleries(); // lo que pasa en el LIVE manda sobre la muestra de diseños
  stopMvpCarousel();
  engine.hideRoyalPodium();
  isInterrupting = true;

  const event = levelUpQueue.shift();
  const token = ++showcasePlayToken;
  updateQueueChip();
  renderMvpDots();

  currentPerson = event;
  currentMode = event.isTechnoHero ? 'techno' : event.isRankingItem ? 'ranking' : event.isSubscriberAlert ? 'subscriber' : event.isAscenso ? 'ascenso' : 'levelup';
  // Entre Ascensos, el emblema clásico se queda un poco más para que dé tiempo a leer el puesto y los puntos
  const displayMs = event.withCard ? Math.max(TOP_EMBLEM_MS, getEventDisplayDuration(event)) : getEventDisplayDuration(event);

  // Red de seguridad: programar el siguiente paso ANTES de cargar la placa 3D.
  // Si la carga falla o se cuelga (memoria del iPad, red), la pantalla nunca se queda congelada.
  if (interruptTimer) clearTimeout(interruptTimer);
  interruptTimer = setTimeout(() => playNextLevelUp(), displayMs + SHOWCASE_LOAD_TIMEOUT_MS);

  // Ascenso Legendario: si esta persona tiene su propia escena 3D, sale esa en vez de la animación normal.
  // En un top (o pedida desde la pestaña «MVP»), quien no tiene Ascenso sale con una Placa de Estudio
  const isTop = currentMode === 'ranking';
  const sceneId = isTop || event.isAscenso ? event.sceneId
    : currentMode === 'levelup' && !config.technoMode && !String(event.source || '').startsWith('simulador:') ? ownScene(event) : '';
  const plateId = !sceneId && (isTop || event.isAscenso) ? event.plateId : '';
  if (sceneId || plateId) {
    const seconds = sceneId ? sceneSeconds(sceneId, isTop ? Number(event.rank) || 1 : 0) : isTop ? topPlateSeconds(event.rank) : SOLO_PLATE_SECONDS;
    const patience = sceneId ? SCENE_LOAD_TIMEOUT_MS : SHOWCASE_LOAD_TIMEOUT_MS, askedAt = performance.now();
    clearTimeout(interruptTimer);
    interruptTimer = setTimeout(() => playNextLevelUp(), seconds * 1000 + patience);
    updateStageBanners(event, currentMode);
    if (isTop) { engine.paused = true; $('stage-overlay').style.opacity = '0'; } // el cartel del puesto ya tapa la pantalla
    const shown = sceneId ? liveStage.playScene(sceneId, event, { hold: seconds }) : liveStage.playPlate(plateId, event, { hold: seconds });
    const ok = await Promise.race([shown, new Promise((r) => setTimeout(() => r('late'), patience))]).then((r) => {
      if (r !== true && token === showcasePlayToken) socket.emit('showcase:problem', { design: sceneId || plateId, late: r === 'late', ms: Math.round(performance.now() - askedAt) });
      return r === true;
    });
    if (token !== showcasePlayToken) return;
    if (ok) {
      engine.paused = true;
      $('stage-overlay').style.opacity = '0';
      clearTimeout(interruptTimer);
      const bye = liveStage.bye;
      interruptTimer = setTimeout(() => (bye ? sayGoodbye(token, bye) : playNextLevelUp()), (seconds - bye) * 1000);
      preloadNextTop(token);
      return;
    }
  }
  showClassicStage();
  // En un top con Ascensos, quien sale con su emblema clásico se presenta con el mismo cartel
  const card = event.withCard && !sceneId && !plateId ? liveStage.playCard(event) : null;

  try {
    engine.plaquePivot.visible = true;
    $('stage-overlay').style.opacity = '1';
    updateStageBanners(event, currentMode);
    if (card) {
      await new Promise((r) => setTimeout(r, 60)); // que el cartel se vea antes de armar el emblema, que ocupa al iPad un momento
      if (token !== showcasePlayToken) return;
    }
    await Promise.all([engine.updatePlaque({ person: event, config, isLevelUp: true }), card]);
    if (token !== showcasePlayToken) return; // otra animación tomó la pantalla mientras cargaba
    if (card) liveStage.hide();

    const animName = pickEscalatingAnimation(event);
    engine.triggerLevelUpVfx(event.level, animName, config.accentOverride, config.favoriteAnimations || []);
    sound.playLevelUp(event.level);
  } catch (err) {
    console.warn('[Showcase] No se pudo mostrar la animación, se continúa con la siguiente', err);
    if (token !== showcasePlayToken) return;
    if (card) liveStage.hide();
  }
  preloadNextTop(token);

  // Ya se mostró: darle su duración completa desde este momento
  if (interruptTimer) clearTimeout(interruptTimer);
  interruptTimer = setTimeout(() => playNextLevelUp(), displayMs);
}

// El Ascenso sigue vivo hasta que toca cambiar: entonces se despide y entra lo siguiente
function sayGoodbye(token, bye) {
  const next = () => { if (token !== showcasePlayToken) return; clearTimeout(interruptTimer); showcasePlayToken++; playNextLevelUp(); };
  interruptTimer = setTimeout(next, (bye + 2.5) * 1000); // si el aparato va muy lento no se queda esperando
  liveStage.leave().then(next);
}

// Los Ascensos asignados se van bajando de a uno, sin prisa, mientras no hay nada especial en pantalla: así salen al momento
// cuando su dueño sube de nivel o queda en un top. Cada aparato los baja una sola vez (quedan guardados en el navegador).
const warmedScenes = new Set();
let warmingScenes = false;
async function warmScenes() {
  if (warmingScenes) return;
  warmingScenes = true;
  try {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), tries = new Map();
    const calm = async () => { while (isInterrupting) await wait(1000); };
    for (;;) {
      await calm();
      // Primero los de quienes van arriba ahora mismo (son los que pueden salir en el próximo top)
      const b = lastLiveStats?.battle || {}, up = [b.currentTop3, lastLiveStats?.topDonors, lastLiveStats?.topTappers, lastLiveStats?.topChatters].flatMap((l) => (l || []).slice(0, 3));
      const id = [...up.map(ownScene), ...Object.values(config.levelScenes || {})].find((s) => SCENES.some((x) => x.id === s) && !warmedScenes.has(s) && (tries.get(s) || 0) < 2);
      if (!id || !config.isPoweredOn) return;
      tries.set(id, (tries.get(id) || 0) + 1);
      if (await liveStage.preloadScene(id, null, calm)) warmedScenes.add(id);
      await wait(1000);
    }
  } finally { warmingScenes = false; }
}

// Mientras se ve un puesto del top se va bajando el Ascenso o la placa del siguiente
function preloadNextTop(token) {
  const next = levelUpQueue[0];
  if (!next?.isRankingItem || !(next.sceneId || next.plateId)) return;
  setTimeout(() => {
    if (token !== showcasePlayToken) return;
    if (next.sceneId) liveStage.preloadScene(next.sceneId, next); else liveStage.preloadPlate(next.plateId, next);
  }, 2500);
}

function enqueueLevelUp(event) {
  levelUpQueue.push(event);
  updateQueueChip();
  if (!isInterrupting) playNextLevelUp();
}

async function playRoyalPodiumSequence(seqPayload) {
  closeGalleries();
  showClassicStage();
  stopMvpCarousel();
  engine.hideRoyalPodium();
  isInterrupting = true;
  const token = ++showcasePlayToken;
  const cat = String(seqPayload.category || 'battle').toLowerCase();
  const basePerItem = Number(config.liveShowcaseDurationMs || 5500);
  const totalPodiumMs = cat === 'battle'
    ? BATTLE_TOP3_DURATION_MS
    : Math.max(12500, Math.round(basePerItem * 2.5));

  // Red de seguridad: pase lo que pase con el podio 3D, la pantalla vuelve al club y sigue la cola
  if (interruptTimer) clearTimeout(interruptTimer);
  interruptTimer = setTimeout(() => {
    engine.hideRoyalPodium();
    playNextLevelUp();
  }, totalPodiumMs + SHOWCASE_LOAD_TIMEOUT_MS);

  const titles = {
    battle: {
      banner: '⚔️ PODIO TOP 3 · BATALLA PK ⚔️',
      tier: 'RESULTADO OFICIAL · BATALLA EN VIVO'
    },
    donors: {
      banner: '💎 PODIO TOP 3 · DONADORES LIVE 💎',
      tier: 'MÁXIMOS REGALADORES DEL DIRECTO'
    },
    taptap: {
      banner: '❤️ PODIO TOP 3 · TAP TAP LIVE ❤️',
      tier: 'REYES DEL TAP TAP EN VIVO'
    },
    chat: {
      banner: '💬 PODIO TOP 3 · CHAT ACTIVO 💬',
      tier: 'LOS MÁS ACTIVOS DEL CHAT'
    }
  };
  const meta = titles[cat] || {
    banner: '👑 PODIO TOP 3 EN VIVO 👑',
    tier: 'PODIO IMPERIAL 3D · EN VIVO'
  };

  const firstItem = seqPayload.items.find((it) => Number(it.rank) === 1) || seqPayload.items[0];
  currentPerson = {
    ...firstItem,
    category: cat,
    bannerText: meta.banner,
    tierLabel: meta.tier,
    footerText: '🏛️ Revelando Top 3…'
  };
  currentMode = 'podium';
  $('stage-overlay').style.opacity = '1';
  renderMvpDots();
  updateStageBanners(currentPerson, 'podium');

  const showPromise = Promise.resolve().then(() => engine.showRoyalPodium(seqPayload.items, config, {
    onRankReveal: (rank, p = {}) => {
      if (!engine.podiumMode) return;
      const lvlSound = rank === 1 ? 50 : rank === 2 ? 38 : 28;
      sound.playLevelUp(lvlSound);
      const medal = rank === 1 ? '👑 #1 CAMPEÓN' : rank === 2 ? '🥈 #2 PLATA' : '🥉 #3 BRONCE';
      const who = p?.nickname || p?.username || 'MVP';
      const scoreTxt = p?.subtitle || p?.scoreText || p?.footerText || '';
      const prevEl = $('stage-prev-level');
      if (prevEl) {
        prevEl.hidden = false;
        prevEl.textContent = scoreTxt ? `${medal}: ${who} · ${scoreTxt}` : `${medal}: ${who}`;
      }
    }
  }));

  let ok = false;
  try {
    ok = await Promise.race([
      showPromise,
      new Promise((resolve) => setTimeout(() => resolve('timeout'), SHOWCASE_LOAD_TIMEOUT_MS))
    ]);
  } catch (err) {
    console.warn('[Podio] Falló la carga del podio 3D, se muestra el Top 3 placa por placa', err);
    ok = false;
  }
  if (ok === 'timeout') {
    console.warn('[Podio] El podio 3D tardó demasiado, se muestra el Top 3 placa por placa');
    ok = false;
    // Si el podio termina de cargar tarde, que no se encime sobre las placas de respaldo
    showPromise
      .then((late) => { if (late && currentMode !== 'podium') engine.hideRoyalPodium(); })
      .catch(() => {});
  }
  if (token !== showcasePlayToken) {
    // Otra secuencia tomó la pantalla mientras el podio cargaba
    if (ok === true && currentMode !== 'podium') engine.hideRoyalPodium();
    return;
  }

  if (!ok) {
    // Fallback si falló la carga del GLB -> secuencia placa por placa
    engine.hideRoyalPodium();
    const tagged = seqPayload.items.map((item) => ({ ...item, isRankingItem: true, rankingCategory: cat }));
    levelUpQueue.unshift(...tagged);
    updateQueueChip();
    playNextLevelUp();
    return;
  }

  if (interruptTimer) clearTimeout(interruptTimer);
  interruptTimer = setTimeout(() => {
    engine.hideRoyalPodium();
    playNextLevelUp();
  }, totalPodiumMs);
}

function playLiveSequence(seqPayload) {
  if (!seqPayload || !Array.isArray(seqPayload.items) || seqPayload.items.length === 0) return;
  localUnlocked = true;
  $('power-overlay').classList.add('hidden');
  sound.unlock();

  // Reemplazar cualquier secuencia de ranking anterior para que los comandos de voz/botones respondan al instante
  for (let i = levelUpQueue.length - 1; i >= 0; i--) {
    if (levelUpQueue[i].isRankingItem) levelUpQueue.splice(i, 1);
  }

  // Por defecto para Top 2 / Top 3 -> Podio Real 3D de 3 pilares + corona flotante!
  const style = topStyle();
  if (seqPayload.items.length >= 2 && style === 'podium') {
    playRoyalPodiumSequence(seqPayload);
    return;
  }

  engine.hideRoyalPodium();
  const seqCategory = String(seqPayload.category || '').toLowerCase();
  let tagged = seqPayload.items.map((item) => ({ ...item, isRankingItem: true, rankingCategory: seqCategory }));
  if (style === 'scenes') tagged = assignTopDesigns(tagged).map((item) => ({ ...item, withCard: true }));
  // Insertar al frente de la cola para iniciar inmediatamente en orden #3 -> #2 -> #1
  levelUpQueue.unshift(...tagged);
  updateQueueChip();

  if (interruptTimer) {
    clearTimeout(interruptTimer);
    interruptTimer = null;
  }
  playNextLevelUp();
}

function enqueueSubscriberAlert(subEvent) {
  if (!subEvent) return;
  localUnlocked = true;
  $('power-overlay').classList.add('hidden');
  sound.unlock();
  levelUpQueue.push({ ...subEvent, isSubscriberAlert: true });
  updateQueueChip();
  if (!isInterrupting) playNextLevelUp();
}

function returnImmediatelyToClub() {
  showcasePlayToken++; // lo que todavía estuviera cargando ya no debe salir
  if (interruptTimer) {
    clearTimeout(interruptTimer);
    interruptTimer = null;
  }
  engine.hideRoyalPodium();
  levelUpQueue.length = 0;
  updateQueueChip();
  resumeMvpShowcase();
}

let refreshTimer = null;
function scheduleRefresh3D() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (!currentPerson || engine.podiumMode || currentMode === 'podium' || liveStage.mode) return;
    updateStageBanners(currentPerson, currentMode);
    engine.updatePlaque({ person: currentPerson, config, isLevelUp: currentMode === 'levelup' });
  }, 45);
}

function syncPowerUI() {
  const on = Boolean(config.isPoweredOn);
  $('btn-hud-power').textContent = on ? '⚡ Encendido' : '⚡ Encender';
  $('btn-hud-power').classList.toggle('power-on', on);
  $('btn-studio-power').textContent = on ? '⚡ ENCENDIDO (Clic para apagar)' : '⚡ ENCENDER PANTALLA';
  $('btn-studio-power').className = on ? 'btn btn-power' : 'btn btn-pink';

  if (on && localUnlocked) $('power-overlay').classList.add('hidden');
  else if (!on) $('power-overlay').classList.remove('hidden');
}

function applyTikTokStatus(st) {
  lastTikTokStatus = st || lastTikTokStatus;
  const dot = $('status-dot');
  const txt = $('status-text');
  dot.className = `dot ${lastTikTokStatus.status || ''}`;

  if (lastTikTokStatus.status === 'connected') {
    txt.textContent = `EN VIVO · @${lastTikTokStatus.username}`;
    $('connect-msg').textContent = '';
  } else if (lastTikTokStatus.status === 'waiting_live') {
    txt.textContent = `Esperando LIVE · @${lastTikTokStatus.username}`;
    $('connect-msg').textContent = lastTikTokStatus.lastError || 'Buscando LIVE automáticamente…';
  } else if (lastTikTokStatus.status === 'connecting') {
    txt.textContent = `Conectando @${lastTikTokStatus.username}…`;
  } else if (lastTikTokStatus.status === 'error') {
    txt.textContent = 'Error LIVE';
    $('connect-msg').textContent = lastTikTokStatus.lastError || 'No se pudo conectar.';
  } else if (config.isPoweredOn) {
    dot.className = 'dot ready';
    txt.textContent = 'Listo · Modo MVP';
  } else {
    txt.textContent = 'Apagado';
  }
}

function syncCollectionUI() {
  const isCap = config.activeCollection === 'capsules';
  if ($('btn-col-plaques')) $('btn-col-plaques').classList.toggle('active', !isCap);
  if ($('btn-col-capsules')) $('btn-col-capsules').classList.toggle('active', isCap);
  if ($('btn-hud-collection')) {
    $('btn-hud-collection').textContent = isCap ? '💎 Cápsulas' : '🛡 Placas';
  }
  if ($('capsule-controls-box')) {
    $('capsule-controls-box').hidden = !isCap;
  }
  if (!isCap && manualBackView) {
    manualBackView = false;
    engine.setManualBackFlip(false);
    if ($('btn-capsule-flip')) {
      $('btn-capsule-flip').textContent = '🔄 Ver Reverso (@insommnia__)';
      $('btn-capsule-flip').classList.remove('btn-flip-active');
    }
  }
  if ($('quick-model-title')) {
    $('quick-model-title').textContent = isCap
      ? 'Probar tus 6 Cápsulas Cyber-Luxury (1 a 6)'
      : 'Probar tus 6 Placas Aladas Blender (1 a 6)';
  }
  const list = getActiveTierList();
  document.querySelectorAll('.quick-lvl').forEach((btn) => {
    const idx = parseInt(btn.dataset.idx, 10) || 1;
    const lvl = btn.dataset.lvl || '50';
    const tier = list.find((t) => t.idx === idx) || list[0];
    if (tier) btn.textContent = `${idx} · Nv.${lvl} ${tier.short}`;
  });
  if ($('sim-level')) updateSimPreview(parseInt($('sim-level').value, 10) || 50);
}

function getOptionLabel(selectEl, value) {
  if (!selectEl) return value;
  const opt = Array.from(selectEl.options).find((o) => o.value === value);
  if (!opt) return value;
  return opt.textContent.replace(/\s*\(.*?\)\s*/g, '').trim();
}

function syncFavoritesUI() {
  const animSel = $('cfg-anim');
  const animHeart = $('btn-fav-anim');
  const animChips = $('fav-anim-chips');
  const favAnims = Array.isArray(config.favoriteAnimations) ? config.favoriteAnimations : [];
  if (animSel && animHeart) {
    const curA = animSel.value;
    const canFavA = curA && curA !== 'random' && curA !== 'favorites-random';
    const isFavA = canFavA && favAnims.includes(curA);
    animHeart.disabled = !canFavA;
    animHeart.textContent = isFavA ? '❤️' : '🤍';
    animHeart.classList.toggle('is-fav', isFavA);
    animHeart.title = canFavA
      ? (isFavA ? 'Quitar de tus animaciones favoritas' : 'Guardar esta animación en Favoritas ❤️')
      : 'Elige una animación específica para darle corazón';
  }
  if (animChips && animSel) {
    if (!favAnims.length) {
      animChips.hidden = true;
      animChips.innerHTML = '';
    } else {
      animChips.hidden = false;
      animChips.innerHTML = favAnims
        .map((id) => `<button type="button" class="fav-chip ${animSel.value === id ? 'active' : ''}" data-fav-anim="${escapeHtml(id)}">❤️ ${escapeHtml(getOptionLabel(animSel, id))}</button>`)
        .join('');
      animChips.querySelectorAll('[data-fav-anim]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const val = chip.dataset.favAnim;
          patchConfig({ animationStyle: val });
          sound.unlock();
          engine.triggerLevelUpVfx(currentPerson?.level || 50, val, config.accentOverride, favAnims);
        });
      });
    }
  }

  const transSel = $('cfg-mvp-transition');
  const transHeart = $('btn-fav-trans');
  const transChips = $('fav-trans-chips');
  const favTrans = Array.isArray(config.favoriteMvpTransitions) ? config.favoriteMvpTransitions : [];
  if (transSel && transHeart) {
    const curT = transSel.value;
    const canFavT = curT && curT !== 'auto-variety' && curT !== 'favorites-variety';
    const isFavT = canFavT && favTrans.includes(curT);
    transHeart.disabled = !canFavT;
    transHeart.textContent = isFavT ? '❤️' : '🤍';
    transHeart.classList.toggle('is-fav', isFavT);
    transHeart.title = canFavT
      ? (isFavT ? 'Quitar de tus transiciones favoritas' : 'Guardar esta transición en Favoritas ❤️')
      : 'Elige una transición específica para darle corazón';
  }
  if (transChips && transSel) {
    if (!favTrans.length) {
      transChips.hidden = true;
      transChips.innerHTML = '';
    } else {
      transChips.hidden = false;
      transChips.innerHTML = favTrans
        .map((id) => `<button type="button" class="fav-chip ${transSel.value === id ? 'active' : ''}" data-fav-trans="${escapeHtml(id)}">❤️ ${escapeHtml(getOptionLabel(transSel, id))}</button>`)
        .join('');
      transChips.querySelectorAll('[data-fav-trans]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const val = chip.dataset.favTrans;
          config.mvpTransitionStyle = val;
          patchConfig({ mvpTransitionStyle: val });
          triggerManualMvpTransitionTest();
        });
      });
    }
  }
}

function applyConfig(nextCfg) {
  const prevMvpDefault = config.showMvpDefault;
  const prevPower = config.isPoweredOn;
  const prevCollection = config.activeCollection;
  config = { ...config, ...nextCfg };
  const studioChanged = studioShown !== studioPlatesOn(); // se compara con lo que hay en pantalla: el Studio cambia la configuración antes de que responda el servidor
  if (!config.isPoweredOn) showClassicStage();
  else if (nextCfg?.levelScenes || nextCfg?.isPoweredOn) setTimeout(warmScenes, 4000); // se asignó un Ascenso nuevo
  refreshGalleries();

  sound.enabled = Boolean(config.soundEnabled);
  engine.setSpeed(config.motionSpeed);
  document.body.classList.toggle('clean-camera', Boolean(config.cleanCameraMode));
  // Modo Espejo: solo el lienzo 3D se voltea (HUD, Studio y textos quedan normales)
  document.body.classList.toggle('mirror-plates', Boolean(config.mirrorPlates));
  engine.setMirrored(Boolean(config.mirrorPlates));
  if ($('btn-hud-mirror')) $('btn-hud-mirror').classList.toggle('mirror-on', Boolean(config.mirrorPlates));

  if (config.tiktokUsername) {
    if (!$('cfg-username').value) $('cfg-username').value = config.tiktokUsername;
    if (!$('power-username').value) $('power-username').value = config.tiktokUsername;
  }

  $('cfg-autoconnect').checked = Boolean(config.autoConnect);
  $('cfg-anim').value = config.animationStyle || 'holo-flip';
  if ($('cfg-mvp-transition')) {
    $('cfg-mvp-transition').value = config.mvpTransitionStyle || 'auto-variety';
  }
  const normFont = (config.fontFamily || 'Cinzel').replace(/\s+/g, '');
  $('cfg-font').value = ['Cinzel', 'Orbitron', 'BebasNeue', 'Montserrat', 'PlayfairDisplay'].includes(normFont)
    ? normFont
    : 'Cinzel';
  $('cfg-text-finish').value = config.textFinish || 'auto';
  $('cfg-name-color').value = config.nameColor || '#ffffff';
  $('cfg-text-depth').value = Math.min(0.095, config.textDepth ?? 0.042);
  $('val-text-depth').textContent = Number(Math.min(0.095, config.textDepth ?? 0.042)).toFixed(3);
  $('cfg-text-scale').value = config.textScale ?? 1.0;
  $('val-text-scale').textContent = `${Number(config.textScale ?? 1.0).toFixed(2)}x`;
  $('cfg-vfx').value = config.vfxIntensity ?? 1.0;
  $('val-vfx').textContent = `${Number(config.vfxIntensity ?? 1.0).toFixed(2)}x`;

  if (config.accentOverride) {
    $('cfg-accent-color').value = config.accentOverride;
    $('accent-mode-txt').textContent = 'Color fijo';
  } else {
    $('accent-mode-txt').textContent = 'Auto por nivel';
  }
  if ($('cfg-smoke-color')) {
    if (config.smokeColor) {
      $('cfg-smoke-color').value = config.smokeColor;
      $('smoke-mode-txt').textContent = 'Color fijo';
    } else {
      $('smoke-mode-txt').textContent = 'Auto por nivel';
    }
  }
  // Controles exclusivos de Cápsulas Cyber-Luxury
  if ($('cfg-cap-part-anim')) $('cfg-cap-part-anim').checked = config.capsulePartAnim !== false;
  if ($('cfg-cap-anim-tex')) $('cfg-cap-anim-tex').checked = config.capsuleAnimatedTex !== false;
  if ($('cfg-cap-scanner')) $('cfg-cap-scanner').checked = config.capsuleScanner !== false;
  if ($('cfg-cap-auto-flip')) $('cfg-cap-auto-flip').checked = config.capsuleAutoFlip !== false;
  if ($('cfg-cap-neon-color')) {
    if (config.capsuleNeonColor) {
      $('cfg-cap-neon-color').value = config.capsuleNeonColor;
      $('cap-neon-mode-txt').textContent = 'Color fijo';
    } else {
      $('cap-neon-mode-txt').textContent = 'Auto por nivel';
    }
  }
  if ($('cfg-cap-back-holo')) {
    const bh = Number(config.capsuleBackHolo ?? 1.0);
    $('cfg-cap-back-holo').value = bh;
    $('val-cap-back-holo').textContent = `${bh.toFixed(2)}x`;
  }
  syncCollectionUI();
  syncFavoritesUI();
  if (prevCollection !== config.activeCollection) {
    renderMvpManagerList();
    setTimeout(preloadPlates, 350);
  }
  $('cfg-club-title').value = config.clubTitle || 'CLUB DE FANS';

  const alertSec = (config.alertDurationMs || 7000) / 1000;
  const mvpSec = (config.mvpSlideDurationMs || 6500) / 1000;
  $('cfg-alert-dur').value = alertSec;
  $('val-alert-dur').textContent = `${alertSec.toFixed(1)}s`;
  $('cfg-mvp-dur').value = mvpSec;
  $('val-mvp-dur').textContent = `${mvpSec.toFixed(1)}s`;
  $('cfg-speed').value = config.motionSpeed || 1.0;
  $('val-speed').textContent = `${Number(config.motionSpeed || 1).toFixed(1)}x`;
  $('cfg-scale').value = config.plaqueScale ?? 1.0;
  $('val-scale').textContent = `${Number(config.plaqueScale ?? 1).toFixed(2)}x`;

  $('cfg-show-mvp').checked = Boolean(config.showMvpDefault);
  $('cfg-show-avatar').checked = Boolean(config.showAvatar);
  $('cfg-show-handle').checked = Boolean(config.showHandle);
  $('cfg-show-tier').checked = Boolean(config.showTierLabel);
  $('cfg-show-prev').checked = Boolean(config.showPrevLevel);
  $('cfg-show-holo').checked = Boolean(config.showHoloFoil);
  $('cfg-show-glints').checked = Boolean(config.showStarGlints);
  $('cfg-show-particles').checked = Boolean(config.showParticles);
  if ($('cfg-show-smoke')) $('cfg-show-smoke').checked = Boolean(config.showSmoke);
  $('cfg-sound').checked = Boolean(config.soundEnabled);
  $('cfg-clean-cam').checked = Boolean(config.cleanCameraMode);
  if ($('cfg-mirror-plates')) $('cfg-mirror-plates').checked = Boolean(config.mirrorPlates);
  if ($('cfg-auto-reload')) $('cfg-auto-reload').checked = Boolean(config.autoReloadOnUpdate);
  if ($('cfg-auto-battle')) $('cfg-auto-battle').checked = config.autoBattleTop3 !== false;
  if ($('cfg-top3-style')) $('cfg-top3-style').value = ['sequence', 'scenes'].includes(config.top3DisplayStyle) ? config.top3DisplayStyle : 'podium';
  if ($('cfg-enable-donors')) $('cfg-enable-donors').checked = config.enableDonorsRanking !== false;
  if ($('cfg-enable-taptap')) $('cfg-enable-taptap').checked = config.enableTapTapRanking !== false;
  if ($('cfg-enable-chat')) $('cfg-enable-chat').checked = config.enableChatRanking !== false;
  if ($('card-live-donors')) $('card-live-donors').classList.toggle('is-disabled', config.enableDonorsRanking === false);
  if ($('card-live-taptap')) $('card-live-taptap').classList.toggle('is-disabled', config.enableTapTapRanking === false);
  if ($('card-live-chat')) $('card-live-chat').classList.toggle('is-disabled', config.enableChatRanking === false);
  if ($('cfg-sub-alerts')) $('cfg-sub-alerts').checked = config.enableSubscriberAlerts !== false;
  if ($('cfg-techno-vol')) {
    const tv = Math.round(Number(config.technoVolume ?? 0.75) * 100);
    $('cfg-techno-vol').value = tv;
    if ($('val-techno-vol')) $('val-techno-vol').textContent = `${tv}%`;
    ravePlayer.setVolume(tv / 100);
  }
  syncTechnoVisualState(Boolean(config.technoMode), false);
  if ($('cfg-voice-hud')) $('cfg-voice-hud').checked = config.voiceFeedbackHud !== false;
  if ($('cfg-voice-wake')) {
    const ww = config.voiceWakeWord || 'lays';
    if (document.activeElement !== $('cfg-voice-wake')) $('cfg-voice-wake').value = ww;
    if ($('btn-hud-voice') && !(laysVoice && laysVoice.active)) {
      $('btn-hud-voice').textContent = `🎙️ ${ww.charAt(0).toUpperCase() + ww.slice(1)}`;
    }
  }
  if ($('cfg-voice-aliases') && document.activeElement !== $('cfg-voice-aliases')) {
    $('cfg-voice-aliases').value = config.voiceAliases || '';
  }
  if ($('cfg-voice-count')) $('cfg-voice-count').value = String(config.voiceDefaultCount === 1 ? 1 : 3);
  if ($('cfg-live-dur')) {
    const ldSec = Number(config.liveShowcaseDurationMs || 5500) / 1000;
    $('cfg-live-dur').value = ldSec;
    if ($('val-live-dur')) $('val-live-dur').textContent = `${ldSec.toFixed(1)}s`;
  }
  if (laysVoice) {
    laysVoice.setConfig({
      wakeWord: config.voiceWakeWord || 'lays',
      extraAliases: config.voiceAliases || '',
      defaultCount: config.voiceDefaultCount === 1 ? 1 : 3
    });
    renderMicIndicator();
  }
  if ($('cfg-auto-min')) {
    const minL = Number(config.autoPromoteMvpLevel || 30);
    $('cfg-auto-min').value = minL;
    $('val-auto-min').textContent = `Nv. ${minL}`;
  }

  syncPowerUI();
  applyTikTokStatus(lastTikTokStatus);

  if (!isInterrupting) {
    if (config.isPoweredOn && (!prevPower || !prevMvpDefault || !currentPerson || studioChanged)) {
      showMvpAt(mvpIndex, false);
      scheduleNextMvp();
    } else if (!config.showMvpDefault) {
      stopMvpCarousel();
      showClassicStage();
      engine.plaquePivot.visible = false;
      $('stage-overlay').style.opacity = '0';
      renderMvpDots();
    } else if (liveStage.mode === 'plate') {
      liveStage.refresh();
    } else {
      scheduleRefresh3D();
      scheduleNextMvp();
    }
  } else {
    scheduleRefresh3D();
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderMvpManagerList() {
  const box = $('mvp-list');
  const statusEl = $('mvp-auto-status');
  const minLvl = Number(config.autoPromoteMvpLevel || 30);
  const realCount = mvps.filter((m) => !['mvp-50', 'mvp-42', 'mvp-36', 'mvp-31'].includes(m.id)).length;
  if (statusEl) {
    statusEl.textContent =
      realCount > 0
        ? `🤖 ${realCount} MVP(s) guardados · Auto-ingreso desde Nv. ${minLvl}`
        : `🤖 Auto-ingreso activo (Nv. ${minLvl}+) · Mostrando 4 ejemplos`;
  }
  if (!mvps.length) {
    box.innerHTML = `<div class="small-note">Lista vacía. Agrega un @usuario arriba o espera a que alguien suba a Nv. ${minLvl} en tu LIVE.</div>`;
    return;
  }
  box.innerHTML = mvps
    .map((m, idx) => {
      const firstChar = Array.from((m.nickname || m.username || 'M').trim())[0] || 'M';
      const initial = escapeHtml(firstChar.toUpperCase());
      const src = m.source || (String(m.id || '').startsWith('live-') ? 'live' : 'manual');
      const srcBadge =
        src === 'live'
          ? '<span class="mvp-src-tag is-live">LIVE</span>'
          : src === 'hybrid'
            ? '<span class="mvp-src-tag is-hybrid">Mixto</span>'
            : src === 'demo'
              ? '<span class="mvp-src-tag">Demo</span>'
              : '<span class="mvp-src-tag">Manual</span>';
      // Foto personalizada (subida con 📷): se queda fija hasta que la quite con ↩
      const hasOwnPhoto = m.customPhoto !== false && String(m.avatarUrl || '').startsWith('data:image/');
      const photoBadge = hasOwnPhoto ? '<b class="mvp-own-photo-tag" title="Foto personalizada fija">📷 Foto propia</b> · ' : '';
      const avatarHtml = m.avatarUrl
        ? `<img class="mvp-avatar-thumb${hasOwnPhoto ? ' has-own-photo' : ''}" src="${escapeHtml(m.avatarUrl)}" alt="${initial}" onerror="this.outerHTML='<div class=\\'mvp-avatar-thumb\\'>${initial}</div>'" />`
        : `<div class="mvp-avatar-thumb">${initial}</div>`;

      return `
      <div class="mvp-row">
        <div class="mvp-row-left">
          ${avatarHtml}
          <div class="mvp-row-info">
            <strong>${escapeHtml(m.nickname)}${srcBadge}</strong>
            <span class="mvp-row-sub">${photoBadge}${m.username ? '@' + escapeHtml(m.username) + ' · ' : ''}${escapeHtml(getPlaqueTier(m.level).name)}</span>
          </div>
        </div>
        <div class="btn-row" style="align-items:center; flex-wrap:nowrap; gap:4px;">
          <button class="mvp-lvl-tag mvp-lvl-edit" data-id="${escapeHtml(m.id)}" data-lvl="${m.level}" title="Cambiar nivel" style="border:none; cursor:pointer; color:#fff;">Nv.${m.level}</button>
          <button class="btn btn-ghost btn-sm mvp-view-btn" data-id="${escapeHtml(m.id)}" title="Mostrar su placa ahora en la pantalla del LIVE">📺</button>
          <button class="btn btn-ghost btn-sm mvp-photo-btn" data-id="${escapeHtml(m.id)}" title="${hasOwnPhoto ? 'Cambiar la foto personalizada' : 'Subir foto personalizada (se queda fija aunque el LIVE se actualice)'}">📷</button>
          ${hasOwnPhoto
            ? `<button class="btn btn-ghost btn-sm mvp-photo-reset-btn" data-id="${escapeHtml(m.id)}" data-name="${escapeHtml(m.nickname || m.username || '')}" title="Quitar la foto personalizada y volver a la de TikTok">↩</button>`
            : m.username ? `<button class="btn btn-ghost btn-sm mvp-refresh-btn" data-id="${escapeHtml(m.id)}" title="Reintentar leer foto desde TikTok">🔄</button>` : ''}
          <button class="btn btn-ghost btn-sm mvp-del-btn" data-id="${escapeHtml(m.id)}" title="Eliminar y excluir">✕</button>
        </div>
      </div>
    `;
    })
    .join('');

  box.querySelectorAll('.mvp-view-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const msgEl = $('mvp-add-msg');
      try {
        const res = await fetch(`/api/mvps/${encodeURIComponent(btn.dataset.id)}/show`, { method: 'POST' });
        const d = await res.json();
        if (msgEl) msgEl.textContent = res.ok ? `📺 Mostrando la placa de ${d.nickname} en la pantalla.` : `⚠ ${d.error || 'No se pudo mostrar.'}`;
      } catch {
        if (msgEl) msgEl.textContent = '❌ Sin conexión con el servidor.';
      }
    });
  });
  box.querySelectorAll('.mvp-photo-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mvpId = btn.dataset.id;
      document.querySelectorAll('input.mvp-photo-picker').forEach((old) => old.remove());
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = 'image/*';
      picker.className = 'mvp-photo-picker';
      picker.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0;';
      document.body.appendChild(picker);
      picker.onchange = async (ev) => {
        const file = ev.target.files?.[0];
        picker.remove();
        if (!file) return;
        const msgEl = $('mvp-add-msg');
        if (msgEl) msgEl.textContent = '⏳ Procesando y guardando foto en la base de datos…';
        try {
          const dataUrl = await compressAvatarFileToJpeg(file, 320);
          const res = await fetch(`/api/mvps/${encodeURIComponent(mvpId)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ avatarDataUrl: dataUrl })
          });
          const d = await res.json();
          if (msgEl) {
            msgEl.textContent = res.ok
              ? '✅ Foto personalizada guardada: se queda fija aunque el LIVE se actualice. Para volver a la de TikTok toca ↩.'
              : `⚠ ${d.error || 'No se pudo subir la foto.'}`;
          }
        } catch {
          if (msgEl) msgEl.textContent = '❌ No se pudo leer esa imagen.';
        }
      };
      picker.click();
    });
  });
  box.querySelectorAll('.mvp-photo-reset-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const who = btn.dataset.name || 'este MVP';
      if (!window.confirm(`¿Quitar la foto personalizada de ${who} y volver a usar su foto de TikTok?`)) return;
      const msgEl = $('mvp-add-msg');
      try {
        const res = await fetch(`/api/mvps/${encodeURIComponent(btn.dataset.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ removeCustomPhoto: true })
        });
        if (msgEl) msgEl.textContent = res.ok ? '↩ Foto personalizada quitada: vuelve a usar la foto de TikTok.' : '⚠ No se pudo quitar la foto.';
      } catch {
        if (msgEl) msgEl.textContent = '⚠ No se pudo quitar la foto (sin conexión).';
      }
    });
  });
  box.querySelectorAll('.mvp-lvl-edit').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const curr = Number(btn.dataset.lvl) || 35;
      const entered = window.prompt('Nuevo nivel para este MVP (1 a 50):', String(curr));
      if (entered === null) return;
      const lvl = Math.max(1, Math.min(50, parseInt(entered, 10) || curr));
      await fetch(`/api/mvps/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level: lvl })
      });
    });
  });
  box.querySelectorAll('.mvp-refresh-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.textContent = '…';
      const res = await fetch(`/api/mvps/${encodeURIComponent(btn.dataset.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshAvatar: true })
      });
      const d = await res.json().catch(() => ({}));
      const msgEl = $('mvp-add-msg');
      if (msgEl && d.refreshInfo) {
        msgEl.textContent = d.refreshInfo.hasPhoto
          ? '✅ Foto de TikTok actualizada.'
          : '⚠ TikTok no expuso foto pública (cuenta privada o @usuario distinto). Puedes subirla con 📷 o se actualizará sola al entrar al LIVE.';
      }
    });
  });
  box.querySelectorAll('.mvp-del-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch(`/api/mvps/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
    });
  });
}

function compressAvatarFileToJpeg(file, size = 320) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) * 0.5;
        const sy = (img.height - minSide) * 0.5;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderExcludedList() {
  const box = $('excluded-box');
  const list = $('excluded-list');
  if (!box || !list) return;
  if (!excludedHandles.length) {
    box.hidden = true;
    list.innerHTML = '';
    return;
  }
  box.hidden = false;
  list.innerHTML = excludedHandles
    .map(
      (handle) => `
      <div class="excluded-row">
        <span>@${escapeHtml(handle)}</span>
        <button class="btn btn-ghost btn-sm btn-unblock-mvp" data-handle="${escapeHtml(handle)}">Restaurar</button>
      </div>
    `
    )
    .join('');

  list.querySelectorAll('.btn-unblock-mvp').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fetch('/api/mvps/unblock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: btn.dataset.handle })
      });
    });
  });
}

function applyGoogleStatus(google) {
  if (!google) return;
  const linkedPanel = $('google-linked-panel');
  const unlinkedPanel = $('google-unlinked-panel');
  const setupHelp = $('google-setup-help');
  const callbackEl = $('google-callback-uri');
  const linkBtn = $('btn-google-link');

  if (callbackEl && google.callbackUrl) {
    callbackEl.textContent = google.callbackUrl;
  }

  if (google.linked && google.profile) {
    if (linkedPanel) linkedPanel.hidden = false;
    if (unlinkedPanel) unlinkedPanel.hidden = true;
    $('google-user-name').textContent = google.profile.name || 'Cuenta Google';
    $('google-user-email').textContent = google.profile.email || '';
    const pic = $('google-user-pic');
    if (google.profile.picture) {
      pic.src = google.profile.picture;
      pic.hidden = false;
    } else {
      pic.hidden = true;
    }
    const syncText = google.isSyncing
      ? '⏳ Guardando en Base de Datos…'
      : google.lastSyncAt
        ? `✅ Guardado en DB: ${new Date(google.lastSyncAt).toLocaleString()}`
        : '✅ Conectado a Base de Datos PostgreSQL';
    $('google-last-sync').textContent = syncText;
    if (google.lastSyncError) {
      $('google-msg').textContent = `⚠ ${google.lastSyncError}`;
    }
  } else {
    if (linkedPanel) linkedPanel.hidden = true;
    if (unlinkedPanel) unlinkedPanel.hidden = false;
    if (setupHelp) setupHelp.hidden = Boolean(google.configured);
    if ($('google-setup-detail')) {
      const dbOk = google.dbConfigured ? '✅ Base de datos conectada' : '⚠ Falta SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY';
      const gOk = google.googleConfigured ? '✅ Google Auth listo' : '⚠ Falta GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET';
      $('google-setup-detail').innerHTML = `${dbOk} · ${gOk}. URI de redirección autorizada en Google Cloud:`;
    }
    if (linkBtn) {
      linkBtn.style.opacity = google.configured ? '1' : '0.6';
      linkBtn.title = google.configured
        ? 'Iniciar sesión con Google y sincronizar tus datos en la Base de Datos'
        : 'Falta configurar Supabase / Google OAuth en el servidor';
    }
  }
}

async function patchConfig(partial) {
  await fetch('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial)
  });
}

async function setPower(on, optionalUsername = '') {
  localUnlocked = true;
  sound.unlock();
  if (on) await requestWakeLock();
  // PIN del Studio: en un dispositivo sin PIN, si el LIVE ya está encendido solo se enciende ESTA pantalla
  // (sin pedir PIN ni cambiar nada en el servidor); para cambiar algo se pide el PIN una sola vez.
  const pin = window.StudioPin?.state;
  const lockedHere = Boolean(pin && pin.pinSet && !pin.unlocked);
  const onlyThisScreen = on && lockedHere && config.isPoweredOn;
  if (!onlyThisScreen) {
    if (lockedHere && !(await window.StudioPin.ensureUnlocked())) return;
    if (optionalUsername && optionalUsername.trim()) {
      await patchConfig({ tiktokUsername: optionalUsername.trim(), autoConnect: true });
    }
    await fetch('/api/power', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ on })
    });
  }
  if (on) {
    $('power-overlay').classList.add('hidden');
    if (!isInterrupting && mvps.length > 0) {
      await showMvpAt(mvpIndex, true);
      scheduleNextMvp();
    }
  } else {
    stopMvpCarousel();
  }
}

socket.on('app:version', handleServerVersion);

socket.on('init', (data) => {
  if (data.version) handleServerVersion(data.version);
  if (Array.isArray(data.excludedHandles)) {
    excludedHandles = data.excludedHandles;
    renderExcludedList();
  }
  if (Array.isArray(data.mvps)) {
    mvps = data.mvps;
    renderMvpManagerList();
  }
  if (data.config) applyConfig(data.config);
  if (data.tiktok) applyTikTokStatus(data.tiktok);
  if (data.google) applyGoogleStatus(data.google);
  if (data.liveStats) renderLiveStats(data.liveStats);
  if (Array.isArray(data.superFans)) {
    superFans = data.superFans;
    renderSuperFans();
  }

  if (Array.isArray(data.localUrls) && data.localUrls.length) {
    $('remote-links').innerHTML = data.localUrls.map((u) => `<div>${u}/control</div>`).join('');
  } else {
    $('remote-links').innerHTML = `<div>${window.location.origin}/control</div>`;
  }
  if (!currentPerson && mvps.length > 0) showMvpAt(0, false);
  // Adelantar en segundo plano lo que va a salir: las placas de los MVP, las fuentes y el podio si los tops lo usan
  setTimeout(preloadPlates, 1200);
  setTimeout(warmScenes, 8000);
  setTimeout(async () => { if (topStyle() === 'podium' || (await freeAssets())) engine.preloadRoyalPodium(); }, 2400);
});

socket.on('config:update', applyConfig);
socket.on('tiktok:status', applyTikTokStatus);
socket.on('google:status', applyGoogleStatus);
socket.on('excluded:update', (nextExcl) => {
  excludedHandles = Array.isArray(nextExcl) ? nextExcl : [];
  renderExcludedList();
});
function mvpVisualSignature(m) {
  if (!m) return '';
  return [m.id, m.nickname, m.username, m.level, m.avatarUrl, m.clubName].join('|');
}

socket.on('mvps:update', (nextMvps) => {
  mvps = Array.isArray(nextMvps) ? nextMvps : [];
  renderMvpManagerList();
  mvpTray?.refresh();
  preloadPlates();
  if (isInterrupting || !config.isPoweredOn) return;

  // Seguir mostrando al MISMO MVP aunque la lista se reordene, y solo redibujar la placa 3D si cambió algo visible
  const shownId = currentMode === 'mvp' && currentPerson ? currentPerson.id : null;
  const sameIdx = shownId ? mvps.findIndex((m) => m.id === shownId) : -1;
  if (sameIdx >= 0) {
    mvpIndex = sameIdx;
    if (liveStage.mode === 'plate') {
      // La placa animada termina tranquila; el cambio de foto o nivel se ve en la siguiente vuelta
      liveStage.refresh();
      renderMvpDots();
    } else if (mvpVisualSignature(mvps[sameIdx]) !== mvpVisualSignature(currentPerson)) {
      showMvpAt(sameIdx, false);
    } else {
      renderMvpDots();
    }
  } else {
    showMvpAt(Math.min(mvpIndex, Math.max(0, mvps.length - 1)), false);
  }

  // No reiniciar el temporizador del carrusel en cada actualización (antes se quedaba congelado en un MVP)
  if (mvps.length <= 1) stopMvpCarousel();
  else if (!mvpTimer) scheduleNextMvp();
});
socket.on('fanclub:levelup', enqueueLevelUp);
socket.on('fanclub:subscriber', enqueueSubscriberAlert);
socket.on('showcase:sequence', playLiveSequence);
socket.on('showcase:techno', (payload) => {
  const on = Boolean(payload?.active);
  config.technoMode = on;
  syncTechnoVisualState(on, on);
  if (on && payload?.triggerHeroCard && payload?.person) {
    localUnlocked = true;
    $('power-overlay').classList.add('hidden');
    sound.unlock();
    levelUpQueue.unshift({ ...payload.person, isTechnoHero: true });
    updateQueueChip();
    if (interruptTimer) {
      clearTimeout(interruptTimer);
      interruptTimer = null;
    }
    playNextLevelUp();
  }
});
socket.on('showcase:return-club', returnImmediatelyToClub);
socket.on('showcase:show-mvp', ({ id } = {}) => {
  const idx = mvps.findIndex((m) => m.id === id);
  if (idx < 0 || !config.isPoweredOn || !config.showMvpDefault) return;
  if (isInterrupting) {
    // Hay una alerta/top en pantalla: no se corta; este MVP es el siguiente en salir
    mvpIndex = idx;
    return;
  }
  showMvpAt(idx, true);
  scheduleNextMvp();
});
// Ascenso pedido desde la pestaña «MVP» de la pantalla
socket.on('showcase:show-ascenso', ({ id, sceneId = '', plateId = '' } = {}) => {
  const m = mvps.find((x) => x.id === id);
  if (!m || !config.isPoweredOn) return;
  const event = { ...m, isAscenso: true, sceneId: SCENES.some((s) => s.id === sceneId) ? sceneId : '', plateId: PLATE_IDS.includes(plateId) ? plateId : '' };
  for (let i = levelUpQueue.length - 1; i >= 0; i--) if (levelUpQueue[i].isAscenso) levelUpQueue.splice(i, 1); // vale el último que se tocó
  // Un top o una subida de nivel del LIVE no se corta; otro Ascenso pedido a mano sí se cambia al momento
  if (isInterrupting && currentMode !== 'ascenso') { levelUpQueue.push(event); updateQueueChip(); return; }
  levelUpQueue.unshift(event);
  playNextLevelUp();
});
socket.on('showcase:next', () => {
  if (!isInterrupting && mvps.length > 0) {
    showMvpAt(mvpIndex + 1, true);
    scheduleNextMvp();
  }
});
socket.on('live:stats', renderLiveStats);
socket.on('voice:feedback', (fb) => {
  if (!fb?.message) return;
  showVoiceToast(fb.message, !fb.ok);
});

// Controles principales
$('btn-power-start').addEventListener('click', () => setPower(true, $('power-username').value));
$('btn-power-big').addEventListener('click', () => setPower(true, $('power-username').value));
$('btn-hud-power').addEventListener('click', () => setPower(!config.isPoweredOn));
$('btn-studio-power').addEventListener('click', () => setPower(!config.isPoweredOn));

$('btn-hud-test50').addEventListener('click', async () => {
  localUnlocked = true;
  sound.unlock();
  await fetch('/api/test-levelup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'VALERIA MOON', username: 'valeriamoon', level: 50 })
  });
});

const drawer = $('studio-drawer');
const openStudio = () => { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); };
const closeStudio = () => { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); };
$('btn-hud-studio').addEventListener('click', openStudio);
$('btn-close-studio').addEventListener('click', closeStudio);

// PANTALLA COMPLETA PURA (oculta TODO: HUD, textos arriba/abajo, Studio, avisos; al salir devuelve todas las opciones)
let isFullscreenPure = false;
let fsHintTimer = null;
let fsHintHideTimer = null;

function setPureFullscreenUI(active) {
  isFullscreenPure = Boolean(active);
  document.body.classList.toggle('fullscreen-pure', isFullscreenPure);
  if (isFullscreenPure) closeStudio();
  engine.setFullscreenPure(isFullscreenPure);
  engine.resize();
  setTimeout(() => engine.resize(), 150);

  const hint = $('fs-exit-hint');
  clearTimeout(fsHintTimer);
  clearTimeout(fsHintHideTimer);
  if (hint) {
    if (isFullscreenPure) {
      hint.classList.remove('fading');
      hint.hidden = false;
      fsHintTimer = setTimeout(() => hint.classList.add('fading'), 2000);
      fsHintHideTimer = setTimeout(() => { hint.hidden = true; hint.classList.remove('fading'); }, 2550);
    } else {
      hint.hidden = true;
      hint.classList.remove('fading');
    }
  }
}

async function enterPureFullscreen() {
  localUnlocked = true;
  sound.unlock();
  await requestWakeLock();
  setPureFullscreenUI(true);
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen();
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    }
  } catch {
    // En iPad/iPhone Safari PWA funciona igual con modo pantalla completa limpia por CSS!
  }
}

async function exitPureFullscreen() {
  setPureFullscreenUI(false);
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch { /* noop */ }
}

const syncNativeFullscreenChange = () => {
  const nativeActive = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  // Si el usuario salió con ESC o gesto nativo del navegador/iPad, devolver todas las opciones inmediatamente!
  if (!nativeActive && isFullscreenPure) {
    setPureFullscreenUI(false);
  } else {
    engine.resize();
  }
};
document.addEventListener('fullscreenchange', syncNativeFullscreenChange);
document.addEventListener('webkitfullscreenchange', syncNativeFullscreenChange);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isFullscreenPure) {
    exitPureFullscreen();
  }
});

if ($('btn-hud-mirror')) $('btn-hud-mirror').addEventListener('click', () => patchConfig({ mirrorPlates: !config.mirrorPlates }));
if ($('btn-hud-fullscreen')) $('btn-hud-fullscreen').addEventListener('click', () => (isFullscreenPure ? exitPureFullscreen() : enterPureFullscreen()));
if ($('btn-studio-fullscreen')) $('btn-studio-fullscreen').addEventListener('click', () => enterPureFullscreen());

let lastTap = 0;
document.getElementById('three-canvas').addEventListener('click', () => {
  const now = Date.now();
  if (now - lastTap < 360) {
    if (isFullscreenPure) exitPureFullscreen();
    else drawer.classList.contains('open') ? closeStudio() : openStudio();
  }
  lastTap = now;
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
  });
});

// Placas MVP (mostrador) y Ascensos Legendarios (subidas de nivel con escena propia)
const galleryOptions = {
  getMvps: () => mvps,
  getConfig: () => config,
  patchConfig,
  isSoundOn: () => Boolean(config.soundEnabled),
  tryTop: () => triggerLiveRanking('battle', { count: 3, simulate: true }),
  syncStudio: () => { if ($('cfg-top3-style')) $('cfg-top3-style').value = config.top3DisplayStyle; },
  onOpen: () => { localUnlocked = true; sound.unlock(); requestWakeLock(); engine.paused = true; liveStage.freeze(true); },
  onClose: () => { liveStage.freeze(false); if (!liveStage.mode) { engine.paused = false; engine.resize(); } }
};
galleries.push(initPlates({ ...galleryOptions, panel: $('mvp-plates-panel') }), initLevelScenes({ ...galleryOptions, panel: $('level-scenes-panel') }));
document.querySelectorAll('.tab-btn[data-tab="plates"], .tab-btn[data-tab="ascensos"]').forEach((b) => b.addEventListener('click', refreshGalleries));

// Pestaña «MVP» en el borde de la pantalla: tocar a alguien muestra su Ascenso (o una Placa de Estudio, si no tiene)
mvpTray = initMvpTray({
  getMvps: () => mvps,
  getConfig: () => config,
  onChange: () => { openStudio(); document.querySelector('.tab-btn[data-tab="ascensos"]')?.click(); },
  show: async (m) => {
    sound.unlock();
    const waiting = isInterrupting && currentMode !== 'ascenso';
    // El diseño se elige aquí y viaja con el pedido: así sale el mismo en todas las pantallas
    const { sceneId, plateId } = assignTopDesigns([m])[0];
    const res = await fetch(`/api/mvps/${encodeURIComponent(m.id)}/ascenso`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scene: sceneId, plate: plateId })
    });
    const d = await res.json().catch(() => ({}));
    return { ok: res.ok, message: res.ok ? (waiting ? 'Sale en cuanto termine lo que hay en pantalla.' : '') : d.error };
  }
});

// Conexión LIVE
$('btn-connect').addEventListener('click', async () => {
  $('connect-msg').textContent = 'Conectando…';
  const res = await fetch('/api/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: $('cfg-username').value.trim(),
      eulerApiKey: $('cfg-apikey').value.trim(),
      autoConnect: $('cfg-autoconnect').checked
    })
  });
  const d = await res.json();
  $('connect-msg').textContent = res.ok ? 'Listo.' : (d.error || 'Error');
});
$('btn-disconnect').addEventListener('click', async () => {
  await fetch('/api/disconnect', { method: 'POST' });
  $('connect-msg').textContent = 'Desconectado.';
});
$('cfg-autoconnect').addEventListener('change', (e) => patchConfig({ autoConnect: e.target.checked }));

// Selector independiente de Colección 3D (Placas Aladas vs Cápsulas Cyber-Luxury)
async function switchCollection(nextCol) {
  if (nextCol !== 'plaques' && nextCol !== 'capsules') return;
  await patchConfig({ activeCollection: nextCol });
}
if ($('btn-col-plaques')) $('btn-col-plaques').addEventListener('click', () => switchCollection('plaques'));
if ($('btn-col-capsules')) $('btn-col-capsules').addEventListener('click', () => switchCollection('capsules'));
if ($('btn-hud-collection')) {
  $('btn-hud-collection').addEventListener('click', () => {
    switchCollection(config.activeCollection === 'capsules' ? 'plaques' : 'capsules');
  });
}

// Controles exclusivos de Cápsulas Cyber-Luxury
if ($('btn-capsule-assemble')) {
  $('btn-capsule-assemble').addEventListener('click', () => {
    sound.unlock();
    manualBackView = false;
    engine.setManualBackFlip(false);
    if ($('btn-capsule-flip')) {
      $('btn-capsule-flip').textContent = '🔄 Ver Reverso (@insommnia__)';
      $('btn-capsule-flip').classList.remove('btn-flip-active');
    }
    engine.triggerLevelUpVfx(currentPerson?.level || 50, 'capsule-assembly', config.capsuleNeonColor || config.accentOverride);
    sound.playLevelUp(currentPerson?.level || 50);
  });
}
if ($('btn-capsule-flip')) {
  $('btn-capsule-flip').addEventListener('click', () => {
    manualBackView = !manualBackView;
    engine.setManualBackFlip(manualBackView);
    $('btn-capsule-flip').textContent = manualBackView
      ? '🔄 Volver al Frente 3D'
      : '🔄 Ver Reverso (@insommnia__)';
    $('btn-capsule-flip').classList.toggle('btn-flip-active', manualBackView);
  });
}
function triggerManualMvpTransitionTest() {
  sound.unlock();
  manualBackView = false;
  engine.setManualBackFlip(false);
  if ($('btn-capsule-flip')) {
    $('btn-capsule-flip').textContent = '🔄 Ver Reverso (@insommnia__)';
    $('btn-capsule-flip').classList.remove('btn-flip-active');
  }
  if (mvps.length > 0) {
    isInterrupting = false;
    if (interruptTimer) { clearTimeout(interruptTimer); interruptTimer = null; }
    const nextIdx = mvps.length > 1 ? mvpIndex + 1 : mvpIndex;
    showMvpAt(nextIdx, true);
    scheduleNextMvp();
  }
}
if ($('btn-capsule-mvp-trans')) {
  $('btn-capsule-mvp-trans').addEventListener('click', triggerManualMvpTransitionTest);
}
if ($('btn-test-mvp-trans')) {
  $('btn-test-mvp-trans').addEventListener('click', triggerManualMvpTransitionTest);
}
if ($('cfg-mvp-transition')) {
  $('cfg-mvp-transition').addEventListener('change', (e) => patchConfig({ mvpTransitionStyle: e.target.value }));
}
if ($('btn-fav-anim')) {
  $('btn-fav-anim').addEventListener('click', () => {
    const cur = $('cfg-anim').value;
    if (!cur || cur === 'random' || cur === 'favorites-random') return;
    const set = new Set(Array.isArray(config.favoriteAnimations) ? config.favoriteAnimations : []);
    if (set.has(cur)) set.delete(cur);
    else set.add(cur);
    patchConfig({ favoriteAnimations: Array.from(set) });
  });
}
if ($('btn-fav-trans')) {
  $('btn-fav-trans').addEventListener('click', () => {
    const cur = $('cfg-mvp-transition').value;
    if (!cur || cur === 'auto-variety' || cur === 'favorites-variety') return;
    const set = new Set(Array.isArray(config.favoriteMvpTransitions) ? config.favoriteMvpTransitions : []);
    if (set.has(cur)) set.delete(cur);
    else set.add(cur);
    patchConfig({ favoriteMvpTransitions: Array.from(set) });
  });
}
if ($('cfg-cap-neon-color')) {
  $('cfg-cap-neon-color').addEventListener('input', (e) => patchConfig({ capsuleNeonColor: e.target.value }));
}
if ($('btn-cap-neon-auto')) {
  $('btn-cap-neon-auto').addEventListener('click', () => patchConfig({ capsuleNeonColor: '' }));
}
if ($('cfg-cap-back-holo')) {
  $('cfg-cap-back-holo').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    $('val-cap-back-holo').textContent = `${v.toFixed(2)}x`;
    config.capsuleBackHolo = v;
    scheduleRefresh3D();
  });
  $('cfg-cap-back-holo').addEventListener('change', (e) => patchConfig({ capsuleBackHolo: parseFloat(e.target.value) }));
}

// Letras 3D y VFX en tiempo real
$('cfg-font').addEventListener('change', (e) => patchConfig({ fontFamily: e.target.value }));
$('cfg-text-finish').addEventListener('change', (e) => patchConfig({ textFinish: e.target.value }));
$('cfg-name-color').addEventListener('input', (e) => patchConfig({ nameColor: e.target.value }));
document.querySelectorAll('.swatch').forEach((sw) => {
  sw.addEventListener('click', () => {
    if (sw.dataset.target === 'name') patchConfig({ nameColor: sw.dataset.color });
    else if (sw.dataset.target === 'smoke') patchConfig({ smokeColor: sw.dataset.color });
    else if (sw.dataset.target === 'cap-neon') patchConfig({ capsuleNeonColor: sw.dataset.color });
  });
});

$('cfg-text-depth').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  $('val-text-depth').textContent = v.toFixed(3);
  config.textDepth = v;
  scheduleRefresh3D();
});
$('cfg-text-depth').addEventListener('change', (e) => patchConfig({ textDepth: parseFloat(e.target.value) }));

$('cfg-text-scale').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  $('val-text-scale').textContent = `${v.toFixed(2)}x`;
  config.textScale = v;
  scheduleRefresh3D();
});
$('cfg-text-scale').addEventListener('change', (e) => patchConfig({ textScale: parseFloat(e.target.value) }));

$('cfg-vfx').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  $('val-vfx').textContent = `${v.toFixed(2)}x`;
  config.vfxIntensity = v;
  scheduleRefresh3D();
});
$('cfg-vfx').addEventListener('change', (e) => patchConfig({ vfxIntensity: parseFloat(e.target.value) }));

$('cfg-anim').addEventListener('change', (e) => patchConfig({ animationStyle: e.target.value }));
$('btn-preview-anim').addEventListener('click', () => {
  sound.unlock();
  const lvl = currentPerson?.level || 50;
  engine.triggerLevelUpVfx(lvl, $('cfg-anim').value, config.accentOverride, config.favoriteAnimations || []);
  sound.playLevelUp(lvl);
});

$('cfg-accent-color').addEventListener('input', (e) => patchConfig({ accentOverride: e.target.value }));
$('btn-accent-auto').addEventListener('click', () => patchConfig({ accentOverride: '' }));
if ($('cfg-smoke-color')) {
  $('cfg-smoke-color').addEventListener('input', (e) => patchConfig({ smokeColor: e.target.value }));
}
if ($('btn-smoke-auto')) {
  $('btn-smoke-auto').addEventListener('click', () => patchConfig({ smokeColor: '' }));
}

let titleDebounce = null;
$('cfg-club-title').addEventListener('input', (e) => {
  clearTimeout(titleDebounce);
  titleDebounce = setTimeout(() => patchConfig({ clubTitle: e.target.value.trim() || 'CLUB DE FANS' }), 300);
});

$('cfg-alert-dur').addEventListener('input', (e) => { $('val-alert-dur').textContent = `${parseFloat(e.target.value).toFixed(1)}s`; });
$('cfg-alert-dur').addEventListener('change', (e) => patchConfig({ alertDurationMs: Math.round(parseFloat(e.target.value) * 1000) }));
$('cfg-mvp-dur').addEventListener('input', (e) => { $('val-mvp-dur').textContent = `${parseFloat(e.target.value).toFixed(1)}s`; });
$('cfg-mvp-dur').addEventListener('change', (e) => patchConfig({ mvpSlideDurationMs: Math.round(parseFloat(e.target.value) * 1000) }));
$('cfg-speed').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  $('val-speed').textContent = `${v.toFixed(1)}x`;
  engine.setSpeed(v);
});
$('cfg-speed').addEventListener('change', (e) => patchConfig({ motionSpeed: parseFloat(e.target.value) }));
$('cfg-scale').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  $('val-scale').textContent = `${v.toFixed(2)}x`;
  config.plaqueScale = v;
  scheduleRefresh3D();
});
$('cfg-scale').addEventListener('change', (e) => patchConfig({ plaqueScale: parseFloat(e.target.value) }));

[
  ['cfg-show-mvp', 'showMvpDefault'],
  ['cfg-show-avatar', 'showAvatar'],
  ['cfg-show-handle', 'showHandle'],
  ['cfg-show-tier', 'showTierLabel'],
  ['cfg-show-prev', 'showPrevLevel'],
  ['cfg-show-holo', 'showHoloFoil'],
  ['cfg-show-glints', 'showStarGlints'],
  ['cfg-show-particles', 'showParticles'],
  ['cfg-show-smoke', 'showSmoke'],
  ['cfg-cap-part-anim', 'capsulePartAnim'],
  ['cfg-cap-anim-tex', 'capsuleAnimatedTex'],
  ['cfg-cap-scanner', 'capsuleScanner'],
  ['cfg-cap-auto-flip', 'capsuleAutoFlip'],
  ['cfg-sound', 'soundEnabled'],
  ['cfg-clean-cam', 'cleanCameraMode'],
  ['cfg-mirror-plates', 'mirrorPlates'],
  ['cfg-auto-reload', 'autoReloadOnUpdate'],
  ['cfg-auto-battle', 'autoBattleTop3'],
  ['cfg-enable-donors', 'enableDonorsRanking'],
  ['cfg-enable-taptap', 'enableTapTapRanking'],
  ['cfg-enable-chat', 'enableChatRanking'],
  ['cfg-sub-alerts', 'enableSubscriberAlerts'],
  ['cfg-voice-hud', 'voiceFeedbackHud']
].forEach(([id, key]) => {
  if ($(id)) $(id).addEventListener('change', (e) => patchConfig({ [key]: e.target.checked }));
});

// Umbral mínimo de nivel para entrar solo al MVP (default 30)
if ($('cfg-auto-min')) {
  $('cfg-auto-min').addEventListener('input', (e) => {
    $('val-auto-min').textContent = `Nv. ${e.target.value}`;
  });
  $('cfg-auto-min').addEventListener('change', (e) => {
    patchConfig({ autoPromoteMvpLevel: parseInt(e.target.value, 10) || 30 });
  });
}

// MVPs Híbridos: @usuario + nivel -> foto y nombre automáticos de TikTok!
$('btn-lookup-mvp').addEventListener('click', async () => {
  const handle = $('mvp-add-handle').value.trim();
  if (!handle) {
    $('mvp-add-msg').textContent = 'Escribe un @usuario de TikTok primero.';
    return;
  }
  $('mvp-add-msg').textContent = '🔍 Buscando foto de perfil en TikTok…';
  $('mvp-lookup-preview').hidden = true;
  try {
    const res = await fetch(`/api/tiktok/profile?username=${encodeURIComponent(handle)}`);
    const d = await res.json();
    if (d.ok && d.profile && d.profile.found) {
      $('mvp-preview-nick').textContent = d.profile.nickname;
      $('mvp-preview-sub').textContent = `@${d.profile.username} · Foto real lista`;
      if (d.profile.avatarUrl) {
        $('mvp-preview-img').src = d.profile.avatarUrl;
        $('mvp-preview-img').hidden = false;
      }
      $('mvp-lookup-preview').hidden = false;
      $('mvp-add-msg').textContent = '✅ Perfil encontrado en TikTok.';
    } else {
      $('mvp-add-msg').textContent = '⚠ No se encontró foto pública (puedes agregarlo igual y al entrar al LIVE se actualiza).';
    }
  } catch {
    $('mvp-add-msg').textContent = 'Error consultando TikTok.';
  }
});

$('btn-add-mvp').addEventListener('click', async () => {
  const username = $('mvp-add-handle').value.trim();
  const nickname = $('mvp-add-name').value.trim();
  if (!username && !nickname) {
    $('mvp-add-msg').textContent = 'Escribe al menos el @usuario de TikTok.';
    return;
  }
  $('btn-add-mvp').disabled = true;
  $('mvp-add-msg').textContent = '⏳ Buscando foto real de TikTok y guardando…';
  try {
    const res = await fetch('/api/mvps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        nickname,
        level: parseInt($('mvp-add-level').value, 10) || 35
      })
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      $('mvp-add-msg').textContent = d.hasPhoto
        ? `✅ ${d.entry.nickname} (Nv.${d.entry.level}) agregado con foto real de TikTok.`
        : `✅ ${d.entry.nickname} (Nv.${d.entry.level}) agregado (foto se actualizará en LIVE).`;
      $('mvp-add-handle').value = '';
      $('mvp-add-name').value = '';
      $('mvp-lookup-preview').hidden = true;
    } else {
      $('mvp-add-msg').textContent = d.error || 'No se pudo agregar.';
    }
  } finally {
    $('btn-add-mvp').disabled = false;
  }
});

$('btn-bulk-mvp').addEventListener('click', async () => {
  const text = $('mvp-bulk-text').value.trim();
  if (!text) return;
  $('btn-bulk-mvp').disabled = true;
  $('mvp-add-msg').textContent = '⏳ Importando lista y descargando fotos de TikTok…';
  try {
    const res = await fetch('/api/mvps/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    const d = await res.json();
    if (res.ok && d.ok) {
      $('mvp-add-msg').textContent = `✅ ${d.importedCount} MVP(s) importados (${d.withPhotoCount} con foto real de TikTok).`;
      $('mvp-bulk-text').value = '';
    } else {
      $('mvp-add-msg').textContent = d.error || 'Error importando lista.';
    }
  } finally {
    $('btn-bulk-mvp').disabled = false;
  }
});

$('btn-reset-mvps').addEventListener('click', () => fetch('/api/mvps/reset', { method: 'POST' }));

// Cuenta Google + Base de Datos PostgreSQL + Respaldo JSON + Actualizaciones
$('btn-google-push').addEventListener('click', async () => {
  $('google-msg').textContent = '⏳ Guardando en la base de datos…';
  const res = await fetch('/api/google/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'push' })
  });
  const d = await res.json();
  $('google-msg').textContent = res.ok ? '✅ Todos tus MVPs, favoritas y ajustes guardados en la base de datos.' : (d.error || 'Error al guardar.');
});

$('btn-google-pull').addEventListener('click', async () => {
  $('google-msg').textContent = '⏳ Cargando desde la base de datos…';
  const res = await fetch('/api/google/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'pull' })
  });
  const d = await res.json();
  $('google-msg').textContent = res.ok ? '✅ Datos restaurados desde la base de datos.' : (d.error || 'Error al cargar.');
});

$('btn-google-unlink').addEventListener('click', async () => {
  if (!window.confirm('¿Cerrar sesión de tu cuenta de Google? (Tus datos siguen guardados en la base de datos para cuando vuelvas a entrar)')) return;
  await fetch('/api/google/unlink', { method: 'POST' });
  $('google-msg').textContent = 'Sesión cerrada. Tus datos siguen seguros en la base de datos.';
});

$('btn-export-json').addEventListener('click', async () => {
  if (window.StudioPin && !(await window.StudioPin.ensureUnlocked())) return;
  window.location.href = '/api/backup/export';
  $('backup-msg').textContent = '✅ Descargando archivo de respaldo (.json)…';
});

$('btn-import-json').addEventListener('click', () => $('input-import-json').click());
$('input-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const res = await fetch('/api/backup/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ backup: parsed })
    });
    const d = await res.json();
    $('backup-msg').textContent = res.ok
      ? `✅ Respaldo restaurado (${d.mvpsCount} MVPs, ${d.historyCount} eventos).`
      : (d.error || 'Archivo inválido.');
  } catch {
    $('backup-msg').textContent = '❌ El archivo no es un respaldo JSON válido.';
  }
  e.target.value = '';
});

$('btn-apply-update').addEventListener('click', () => applyCleanUpdate(pendingBuildId));
$('btn-check-update').addEventListener('click', () => checkUpdatesManual(false));
$('btn-hard-reload').addEventListener('click', () => applyCleanUpdate(String(Date.now())));

// Procesar retorno de Google OAuth (?google=linked | restored | google_error=...)
(() => {
  const params = new URLSearchParams(window.location.search);
  const gStatus = params.get('google');
  const gErr = params.get('google_error');
  if (gStatus || gErr) {
    openStudio();
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'cloud'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === 'cloud'));
    if (gStatus === 'linked') $('google-msg').textContent = '✅ ¡Sesión iniciada con Google y datos guardados en la Base de Datos!';
    else if (gStatus === 'restored') $('google-msg').textContent = '✅ ¡Bienvenido de nuevo! Tus MVPs, favoritas y configuraciones se restauraron de la Base de Datos.';
    else if (gErr) $('google-msg').textContent = `⚠ Google: ${gErr}`;
    params.delete('google');
    params.delete('google_error');
    const cleanUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
    window.history.replaceState({}, '', cleanUrl);
  }
})();

// Simulador de los 6 modelos
function updateSimPreview(lvl) {
  const t = getPlaqueTier(lvl);
  const label = config.activeCollection === 'capsules' ? 'Cápsula' : 'Placa';
  $('sim-lvl-val').textContent = String(lvl);
  $('sim-tier-pill').textContent = `${label} ${t.idx} · ${t.name} (${t.range})`;
}
updateSimPreview(50);
$('sim-level').addEventListener('input', (e) => updateSimPreview(parseInt(e.target.value, 10)));

async function fireSimulatedLevel(level, customName = '') {
  localUnlocked = true;
  sound.unlock();
  const name = customName || $('sim-name').value.trim() || 'ALEXANDRA';
  await fetch('/api/test-levelup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: name, username: name.toLowerCase().replace(/[^a-z0-9]+/g, '_'), level })
  });
}

$('btn-sim-fire').addEventListener('click', () => fireSimulatedLevel(parseInt($('sim-level').value, 10) || 50));
$('btn-sim-burst').addEventListener('click', async () => {
  await fireSimulatedLevel(25, 'MATEO ORO');
  await fireSimulatedLevel(35, 'SOFÍA DIAMANTE');
  await fireSimulatedLevel(50, 'VALERIA MOON');
});
document.querySelectorAll('.quick-lvl').forEach((btn) => {
  btn.addEventListener('click', () => {
    const lvl = parseInt(btn.dataset.lvl, 10);
    $('sim-level').value = String(lvl);
    updateSimPreview(lvl);
    fireSimulatedLevel(lvl);
  });
});

// =========================================================================
// SECCIÓN EN VIVO (BATALLAS TOP 3, DONADORES, TAP TAP, CHAT, SUPER FANS) + VOZ "LAYS"
// =========================================================================
function showVoiceToast(message, isError = false) {
  if (config.voiceFeedbackHud === false && !isError) return;
  const toast = $('voice-toast');
  if (!toast) return;
  const ww = config.voiceWakeWord || 'Lays';
  const label = ww.charAt(0).toUpperCase() + ww.slice(1);
  toast.textContent = `${isError ? '⚠' : '🎙️'} ${label}: ${message}`;
  toast.classList.toggle('is-error', Boolean(isError));
  toast.hidden = false;
  clearTimeout(voiceToastTimer);
  voiceToastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 3200);
}

function renderMiniRankRows(containerId, list, unitLabel, emptyText) {
  const el = $(containerId);
  if (!el) return;
  if (!Array.isArray(list) || list.length === 0) {
    el.innerHTML = `<div class="live-empty-note">${escapeHtml(emptyText)}</div>`;
    return;
  }
  const medals = ['👑', '🥈', '🥉'];
  el.innerHTML = list.slice(0, 3).map((u, idx) => `
    <div class="live-rank-row">
      <span class="rk-num">${medals[idx] || '#' + (idx + 1)}</span>
      <span class="rk-name">${escapeHtml(u.nickname || u.username || 'Fan')}</span>
      <span class="rk-val">${Number(u.score || 0).toLocaleString('es-MX')} ${escapeHtml(unitLabel)}</span>
    </div>
  `).join('');
}

function renderLiveStats(stats) {
  if (!stats) return;
  lastLiveStats = stats;

  const b = stats.battle || {};
  const bStatus = $('battle-live-status');
  if (bStatus) {
    if (b.active) {
      bStatus.textContent = `⚔️ BATALLA EN VIVO · ${Number(b.hostScore || 0).toLocaleString('es-MX')} vs ${Number(b.rivalScore || 0).toLocaleString('es-MX')} pts`;
    } else if (b.lastTop3 && b.lastTop3.length > 0) {
      bStatus.textContent = `🏆 Última batalla guardada (${b.lastTop3.length} MVPs listos)`;
    } else {
      bStatus.textContent = '⚔️ Sin batalla activa en este momento';
    }
  }
  const battleList = b.active && b.currentTop3?.length ? b.currentTop3 : (b.lastTop3 || []);
  renderMiniRankRows('battle-top3-list', battleList, 'pts', 'Al iniciar una batalla PK aquí aparecerá tu Top 3 en vivo.');

  if ($('live-total-coins')) $('live-total-coins').textContent = `${Number(stats.totals?.totalCoins || 0).toLocaleString('es-MX')} monedas`;
  if ($('live-total-likes')) $('live-total-likes').textContent = `${Number(stats.totals?.totalLikes || 0).toLocaleString('es-MX')} taps`;
  if ($('live-total-msgs')) $('live-total-msgs').textContent = `${Number(stats.totals?.totalMessages || 0).toLocaleString('es-MX')} msjs`;

  renderMiniRankRows('live-donors-list', stats.topDonors || [], 'mon.', 'Aún sin regalos registrados en este LIVE.');
  renderMiniRankRows('live-taptap-list', stats.topTappers || [], 'taps', 'Aún sin Tap Tap registrados en este LIVE.');
  renderMiniRankRows('live-chat-list', stats.topChatters || [], 'msjs', 'Aún sin mensajes registrados en este LIVE.');

  const subsEl = $('recent-subs-list');
  if (subsEl) {
    const subs = stats.recentSubscribers || [];
    if (!subs.length) {
      subsEl.innerHTML = '<div class="live-empty-note">Aún sin nuevos Suscriptores o Super Fans en este LIVE.</div>';
    } else {
      subsEl.innerHTML = subs.slice(0, 4).map((s) => `
        <div class="live-rank-row">
          <span class="rk-num">${s.kind === 'superfan' ? '✦' : '★'}</span>
          <span class="rk-name">${escapeHtml(s.nickname || s.username)}</span>
          <span class="rk-val">${escapeHtml(s.label || 'VIP')}</span>
        </div>
      `).join('');
    }
  }
}

async function triggerLiveRanking(category, { count = 3, simulate = false, source = 'studio' } = {}) {
  localUnlocked = true;
  sound.unlock();
  const msgEl = $('live-rank-msg');
  try {
    const res = await fetch('/api/live/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, count, simulate, source })
    });
    const d = await res.json();
    if (!res.ok) {
      if (msgEl) msgEl.textContent = `⚠ ${d.error || 'Sin datos aún.'}`;
      if (source === 'voice') showVoiceToast(d.error || 'Aún no hay datos en este LIVE', true);
      return false;
    }
    if (msgEl) msgEl.textContent = '';
    return true;
  } catch {
    if (msgEl) msgEl.textContent = 'Error enviando comando al servidor.';
    return false;
  }
}

laysVoice = new LaysVoiceAssistant({
  wakeWord: config.voiceWakeWord || 'lays',
  extraAliases: config.voiceAliases || '',
  defaultCount: config.voiceDefaultCount || 3,
  onArmed: (armed) => {
    // En iPad, un sonido justo después de "Lays" deja sordo al reconocimiento de Safari y se pierde el comando:
    // ahí solo se avisa en pantalla ("Lays activada")
    if (armed && !laysVoice?.env?.isIOS) sound.playVoiceWake();
  },
  onActivity: (kind) => {
    // 'sound' = el micrófono oye algo ahora mismo; 'quiet' = volvió el silencio
    voiceUi.soundUntil = kind === 'sound' ? Date.now() + 2500 : Date.now() + 400;
    renderMicIndicator();
  },
  onStatus: ({ state, detail, active, wakeWord, problem }) => {
    if (state !== voiceUi.state || problem) sendVoiceDiag('estado', `${state}${problem ? ' · ' + problem.title : ''} · ${detail}`);
    voiceUi.state = state;
    voiceUi.detail = detail;
    voiceUi.problem = problem || null;
    renderMicIndicator();
    const pill = $('voice-status-pill');
    const btn = $('btn-voice-toggle');
    const hudBtn = $('btn-hud-voice');
    const capWake = (wakeWord || 'lays').charAt(0).toUpperCase() + (wakeWord || 'lays').slice(1);
    if (pill) pill.textContent = `${state === 'armed' ? '✨' : state === 'triggered' ? '⚡' : active ? '🟢' : problem ? '⚠️' : '🎙️'} ${detail}`;
    if (problem && $('voice-last-heard')) {
      $('voice-last-heard').textContent = problem.help;
      $('voice-last-heard').style.color = '#fecdd3';
    }
    if (btn) {
      btn.textContent = active ? `🔴 Desactivar "${capWake}"` : `🎙️ Activar micrófono ("${capWake}")`;
      btn.className = active ? 'btn btn-pink' : 'btn btn-primary';
    }
    if (hudBtn) {
      hudBtn.textContent = state === 'armed' ? `✨ ${capWake}…` : active ? `🎙️ ${capWake} ON` : `🎙️ ${capWake}`;
      hudBtn.classList.toggle('voice-listening', active && state !== 'armed');
      hudBtn.classList.toggle('voice-armed', state === 'armed');
    }
    if (state === 'armed') showVoiceToast('Te escucho… di tu comando', false);
    if (state === 'error' || state === 'unsupported') showVoiceToast(detail, true);
  },
  onTranscript: (text, isFinal, engaged) => {
    // Lo que el micrófono entendió (como mucho una línea cada 2.5 s, salvo cuando detecta "Lays")
    if (engaged || isFinal || Date.now() - voiceDiagHeardAt > 2500) {
      voiceDiagHeardAt = Date.now();
      sendVoiceDiag(engaged ? 'oyó-lays' : 'oyó', text);
    }
    voiceUi.heard = String(text || '');
    voiceUi.heardEngaged = Boolean(engaged);
    voiceUi.heardAt = Date.now();
    renderMicIndicator();
    const el = $('voice-last-heard');
    if (!el) return;
    el.textContent = engaged
      ? `✨ Comando detectado: "${text}"`
      : `En espera (ignorado): "${text}"`;
    el.style.color = engaged ? '#6ee7b7' : '#94a3b8';
  },
  onCommand: (cmd) => {
    localUnlocked = true;
    sound.unlock();
    if (cmd.action === 'techno-on') {
      if (config.technoMode) {
        showVoiceToast('Modo Tecno ya está encendido');
        return;
      }
      sound.playVoiceConfirm();
      setTechnoModeRemote(true, 'voice');
      return;
    }
    if (cmd.action === 'techno-off') {
      if (!config.technoMode) return;
      sound.playVoiceConfirm();
      setTechnoModeRemote(false, 'voice');
      return;
    }
    sound.playVoiceConfirm();
    if (cmd.action === 'power-on') {
      setPower(true);
      showVoiceToast('Pantalla encendida');
      return;
    }
    if (cmd.action === 'power-off') {
      setPower(false);
      showVoiceToast('Pantalla en espera');
      return;
    }
    if (cmd.action === 'club') {
      triggerLiveRanking('club', { source: 'voice' });
      return;
    }
    if (cmd.action === 'next') {
      triggerLiveRanking('next', { source: 'voice' });
      return;
    }
    if (cmd.action === 'superfan' || cmd.action === 'subscriber') {
      triggerLiveRanking(cmd.action, { simulate: cmd.simulate, source: 'voice' });
      showVoiceToast(`Mostrando ${cmd.label}`);
      return;
    }
    triggerLiveRanking(cmd.action, { count: cmd.count, simulate: cmd.simulate, source: 'voice' });
  }
});

// Cada sonido de la página puede dejar sordo al reconocimiento de Safari (iPad): avisarle para que se reconecte si hace falta
['playLevelUp', 'playVoiceConfirm', 'playVoiceWake'].forEach((name) => {
  const original = typeof sound[name] === 'function' ? sound[name].bind(sound) : null;
  if (!original) return;
  sound[name] = (...args) => {
    if (laysVoice) laysVoice.noteAudioPlayback();
    return original(...args);
  };
});

// Diagnóstico de la voz: el servidor anota en sus registros (Render › Logs) qué pasa con "Lays" en cada pantalla
let voiceDiagHeardAt = 0;
function sendVoiceDiag(kind, text) {
  try {
    const env = laysVoice?.env || {};
    const device = env.isIOS ? (env.isIOSHomeScreen ? 'iPad-icono' : env.isOtherIOSBrowser ? 'iPad-otro-navegador' : 'iPad-Safari') : 'PC';
    // Safari junta todo en una frase larga: el comando está al FINAL, así que se anota la última parte
    const full = String(text || '');
    socket.emit('voice:diag', { kind, device, text: full.length > 140 ? `…${full.slice(-139)}` : full });
  } catch { /* noop */ }
}
if (laysVoice) laysVoice.onDiag = (text) => sendVoiceDiag('evento', text);

function isVoiceManuallyOff() {
  try {
    return localStorage.getItem('lays_manual_off') === '1';
  } catch {
    return false;
  }
}

function capWakeWord() {
  const ww = config.voiceWakeWord || 'lays';
  return ww.charAt(0).toUpperCase() + ww.slice(1);
}

function applyVoiceConfig() {
  laysVoice.setConfig({
    wakeWord: config.voiceWakeWord || 'lays',
    extraAliases: config.voiceAliases || '',
    defaultCount: config.voiceDefaultCount === 1 ? 1 : 3
  });
}

// Enciende la voz desde un toque. En iPad no puede haber ningún `await` antes de laysVoice.start().
function connectVoiceFromTap() {
  try { localStorage.removeItem('lays_manual_off'); } catch { /* noop */ }
  applyVoiceConfig();
  return laysVoice.start({ fromGesture: true });
}

async function toggleVoiceListening() {
  if (laysVoice.active) {
    try { localStorage.setItem('lays_manual_off', '1'); } catch { /* noop */ }
    laysVoice.stop();
    localUnlocked = true;
    sound.unlock();
    return;
  }
  const starting = connectVoiceFromTap(); // primero la voz, dentro del toque
  localUnlocked = true;
  sound.unlock();
  await starting;
}

// ===== Indicador del micrófono (abajo a la izquierda): ¿el asistente te está oyendo? =====
function shortHeard(text, max = 44) {
  const t = String(text || '').trim();
  return t.length > max ? `…${t.slice(-max)}` : t;
}

function renderMicIndicator() {
  const el = $('mic-indicator');
  if (!el || !laysVoice) return;
  const now = Date.now();
  const cap = capWakeWord();
  const st = voiceUi.state;
  const recentHeard = Boolean(voiceUi.heard) && now - voiceUi.heardAt < 6000;
  const hearing = laysVoice.active && (now < voiceUi.soundUntil || now - voiceUi.heardAt < 1400);

  let cls = 'is-off';
  let label = '🎙️ Micrófono apagado';
  let hint = 'Toca aquí para conectar';
  if (st === 'connecting') {
    cls = 'is-connecting';
    label = '🎙️ Conectando micrófono…';
    hint = 'Si aparece un aviso, toca "Permitir"';
  } else if (st === 'needs-tap') {
    cls = 'is-needs-tap';
    label = `👆 ${voiceUi.problem?.title || 'Toca aquí para conectar el micrófono'}`;
    hint = voiceUi.problem?.help || '';
  } else if (st === 'error' || st === 'unsupported') {
    cls = 'is-error';
    label = `⚠️ ${voiceUi.problem?.title || voiceUi.detail || 'El micrófono falló'}`;
    hint = `${voiceUi.problem?.help || ''}${st === 'error' ? ' · Toca aquí para reintentar' : ''}`;
  } else if (st === 'armed' && laysVoice.active) {
    cls = 'is-armed';
    label = `✨ "${cap}" activada`;
    hint = 'Di tu comando…';
  } else if (st === 'triggered' && laysVoice.active) {
    cls = 'is-triggered';
    label = voiceUi.detail || '⚡ Comando ejecutado';
    hint = '';
  } else if (laysVoice.active) {
    cls = hearing ? 'is-listening is-hearing' : 'is-listening';
    label = hearing ? '🎙️ Te estoy oyendo…' : `🎙️ Escuchando · di "${cap}"`;
    if (recentHeard) {
      hint = voiceUi.heardEngaged ? `✨ "${shortHeard(voiceUi.heard)}"` : `Oí: "${shortHeard(voiceUi.heard)}" (sin "${cap}")`;
    } else {
      hint = laysVoice.env.isIOSHomeScreen ? 'Si no te oye, abre la página en Safari (no desde el ícono de inicio)' : '';
    }
  }

  el.className = `mic-indicator ${cls}`;
  $('mic-ind-label').textContent = label;
  $('mic-ind-hint').textContent = hint;

  // Volver a dibujar cuando caduque el "te estoy oyendo" o el último texto escuchado
  clearTimeout(micIndicatorTimer);
  if (laysVoice.active && (hearing || recentHeard)) micIndicatorTimer = setTimeout(renderMicIndicator, 500);
}

if ($('mic-indicator')) {
  $('mic-indicator').addEventListener('click', () => {
    if (laysVoice.active) {
      showVoiceToast(`Micrófono conectado. Di "${capWakeWord()}" y tu comando, por ejemplo "${capWakeWord()} top batalla"`);
      return;
    }
    connectVoiceFromTap();
    localUnlocked = true;
    sound.unlock();
  });
}

// En iPad la voz solo enciende con un toque: el primer toque en cualquier parte (p. ej. "ENCENDER PANTALLA") la conecta
function connectVoiceOnAnyTap(e) {
  if (!laysVoice || laysVoice.active || voiceUi.state !== 'needs-tap' || isVoiceManuallyOff()) return;
  if (e.target?.closest?.('#mic-indicator, #btn-hud-voice, #btn-voice-toggle')) return; // esos botones lo hacen solos
  connectVoiceFromTap();
}
document.addEventListener('click', connectVoiceOnAnyTap, true);
document.addEventListener('touchend', connectVoiceOnAnyTap, true);

// Activar "Lays" al entrar. En PC arranca solo; en iPad Safari exige un toque, así que el indicador lo pide.
let voiceAutoInitTried = false;
async function tryAutoStartLaysOnEntry() {
  if (voiceAutoInitTried || !laysVoice || laysVoice.active) return;
  voiceAutoInitTried = true;
  if (isVoiceManuallyOff()) {
    renderMicIndicator();
    return;
  }
  if (!laysVoice.canAutoStartWithoutTap()) {
    laysVoice.markNeedsTap();
    return;
  }
  await laysVoice.start();
}
renderMicIndicator();
setTimeout(() => { tryAutoStartLaysOnEntry(); }, 450);

if ($('btn-voice-toggle')) $('btn-voice-toggle').addEventListener('click', toggleVoiceListening);
if ($('btn-hud-voice')) $('btn-hud-voice').addEventListener('click', toggleVoiceListening);

if ($('cfg-voice-wake')) {
  $('cfg-voice-wake').addEventListener('change', (e) => {
    const w = e.target.value.trim().toLowerCase() || 'lays';
    e.target.value = w;
    laysVoice.setConfig({ wakeWord: w });
    patchConfig({ voiceWakeWord: w });
  });
}
if ($('cfg-voice-aliases')) {
  $('cfg-voice-aliases').addEventListener('change', (e) => {
    const a = e.target.value.trim().toLowerCase();
    laysVoice.setConfig({ extraAliases: a });
    patchConfig({ voiceAliases: a });
  });
}
if ($('cfg-voice-count')) {
  $('cfg-voice-count').addEventListener('change', (e) => {
    const c = parseInt(e.target.value, 10) === 1 ? 1 : 3;
    laysVoice.setConfig({ defaultCount: c });
    patchConfig({ voiceDefaultCount: c });
  });
}
if ($('cfg-live-dur')) {
  $('cfg-live-dur').addEventListener('input', (e) => {
    if ($('val-live-dur')) $('val-live-dur').textContent = `${Number(e.target.value).toFixed(1)}s`;
  });
  $('cfg-live-dur').addEventListener('change', (e) => {
    patchConfig({ liveShowcaseDurationMs: Math.round(Number(e.target.value) * 1000) });
  });
}
if ($('cfg-top3-style')) {
  $('cfg-top3-style').addEventListener('change', (e) => {
    config.top3DisplayStyle = e.target.value;
    patchConfig({ top3DisplayStyle: e.target.value });
    refreshGalleries();
  });
}

if ($('btn-live-battle')) $('btn-live-battle').addEventListener('click', () => triggerLiveRanking('battle', { count: 3, simulate: false }));
if ($('btn-sim-battle')) $('btn-sim-battle').addEventListener('click', () => triggerLiveRanking('battle', { count: 3, simulate: true }));

document.querySelectorAll('.live-trig').forEach((btn) => {
  btn.addEventListener('click', () => {
    triggerLiveRanking(btn.dataset.cat, {
      count: parseInt(btn.dataset.count, 10) === 1 ? 1 : 3,
      simulate: false
    });
  });
});
document.querySelectorAll('.live-sim').forEach((btn) => {
  btn.addEventListener('click', () => {
    triggerLiveRanking(btn.dataset.cat, { count: 3, simulate: true });
  });
});

if ($('btn-live-return-club')) {
  $('btn-live-return-club').addEventListener('click', () => triggerLiveRanking('club'));
}
if ($('btn-live-reset')) {
  $('btn-live-reset').addEventListener('click', async () => {
    if (!window.confirm('¿Reiniciar los contadores de Donadores, Tap Tap, Chat y Batalla de este LIVE?\n\nLo que llevas se queda guardado en 📅 Historial y desde ahora se cuenta como un LIVE nuevo.')) return;
    await fetch('/api/live/reset', { method: 'POST' });
    if ($('live-rank-msg')) $('live-rank-msg').textContent = '✅ Contadores del LIVE reiniciados.';
  });
}
if ($('btn-sim-superfan')) {
  $('btn-sim-superfan').addEventListener('click', () => triggerLiveRanking('superfan', { simulate: true }));
}
if ($('btn-sim-sub')) {
  $('btn-sim-sub').addEventListener('click', () => triggerLiveRanking('subscriber', { simulate: true }));
}

// =========================================================================
// MODO TECNO / RAVE (@drive:o + MP3 + LÁSERES 3D REACTIVOS AL BEAT)
// =========================================================================
function startRaveEnergyLoop() {
  if (raveRafId) return;
  raveStartTs = performance.now();
  const tick = (now) => {
    if (!config.technoMode) {
      raveRafId = null;
      return;
    }
    const elapsed = (now - raveStartTs) / 1000;
    engine.setRaveEnergy(ravePlayer.sample(elapsed));
    raveRafId = requestAnimationFrame(tick);
  };
  raveRafId = requestAnimationFrame(tick);
}

function stopRaveEnergyLoop() {
  if (raveRafId) {
    cancelAnimationFrame(raveRafId);
    raveRafId = null;
  }
}

function syncTechnoVisualState(active, restartAudio = false) {
  const on = Boolean(active);
  engine.setTechnoMode(on);
  if (laysVoice) {
    laysVoice.setMusicPlaying(on);
    laysVoice.noteAudioPlayback();
  }

  if ($('cfg-techno-mode')) $('cfg-techno-mode').checked = on;
  if ($('btn-techno-toggle')) {
    $('btn-techno-toggle').textContent = on ? '🛑 APAGAR MODO TECNO' : '⚡ ACTIVAR MODO TECNO / RAVE';
    $('btn-techno-toggle').className = on ? 'btn btn-power' : 'btn btn-pink';
  }
  if ($('btn-hud-techno')) {
    $('btn-hud-techno').textContent = on ? '🎧 TECNO ON' : '🎧 Tecno';
    $('btn-hud-techno').classList.toggle('techno-on', on);
  }

  if (on) {
    ravePlayer.setVolume(Number(config.technoVolume ?? 0.75));
    ravePlayer.play(restartAudio);
    startRaveEnergyLoop();
  } else {
    stopRaveEnergyLoop();
    ravePlayer.stop();
  }
}

let technoToggleLock = false;
async function setTechnoModeRemote(active, source = 'studio') {
  if (technoToggleLock) return;
  technoToggleLock = true;
  localUnlocked = true;
  sound.unlock();
  const next = Boolean(active);
  config.technoMode = next;
  syncTechnoVisualState(next, next);
  try {
    await fetch('/api/live/techno', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: next, source, triggerHeroCard: false })
    });
  } finally {
    setTimeout(() => { technoToggleLock = false; }, 350);
  }
}

if ($('btn-techno-toggle')) {
  $('btn-techno-toggle').addEventListener('click', () => setTechnoModeRemote(!config.technoMode, 'studio'));
}
if ($('btn-hud-techno')) {
  $('btn-hud-techno').addEventListener('click', () => setTechnoModeRemote(!config.technoMode, 'hud'));
}
if ($('cfg-techno-mode')) {
  $('cfg-techno-mode').addEventListener('change', (e) => setTechnoModeRemote(e.target.checked, 'studio'));
}
if ($('cfg-techno-vol')) {
  $('cfg-techno-vol').addEventListener('input', (e) => {
    const pct = parseInt(e.target.value, 10) || 0;
    if ($('val-techno-vol')) $('val-techno-vol').textContent = `${pct}%`;
    ravePlayer.setVolume(pct / 100);
  });
  $('cfg-techno-vol').addEventListener('change', (e) => {
    const pct = parseInt(e.target.value, 10) || 0;
    patchConfig({ technoVolume: pct / 100 });
  });
}

// Si el modo tecno se activó desde remoto antes de tocar el iPad, el primer toque desbloquea el audio MP3!
window.addEventListener('pointerdown', () => {
  if (config.technoMode && (!ravePlayer.audio || ravePlayer.audio.paused)) {
    ravePlayer.play(false);
  }
}, { passive: true });


// =========================================================================
// HISTORIAL DE LIVES (pestaña 📅 Historial del Studio): por fecha y con filtros
// =========================================================================
// Zona horaria de este dispositivo: el servidor la usa para separar el historial por fechas
function sendClientTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) socket.emit('client:timezone', tz);
  } catch { /* noop */ }
}
sendClientTimeZone();
socket.on('connect', sendClientTimeZone);

const historyUi = { sessions: [], currentId: '', selectedId: '', record: null, sig: '', filter: 'summary', search: '', lastReloadAt: 0 };
const HIST_TOPS = {
  taptap: { key: 'tappers', unit: 'taps', title: '❤️ Top Tap Tap · todo el LIVE' },
  donors: { key: 'donors', unit: 'monedas', title: '💎 Top Donadores · todo el LIVE' },
  chat: { key: 'chatters', unit: 'mensajes', title: '💬 Más activos del chat · todo el LIVE' }
};
const HIST_EVENT_TITLES = {
  battle: '⚔️ Batallas PK',
  levelup: '⬆️ Subidas de nivel',
  sub: '⭐ Suscriptores y Super Fans',
  mvp: '🏆 Nuevos MVP',
  show: '📺 Tops mostrados en pantalla'
};
const HIST_SHOW_NAMES = { battle: 'Top Batalla', donors: 'Top Donadores', taptap: 'Top Tap Tap', chat: 'Top Chat', superfan: 'Super Fan', subscriber: 'Suscriptor' };
const HIST_SOURCE_NAMES = { voice: 'por voz (Lays)', studio: 'desde el Studio', control: 'desde el control remoto' };
const MEDALS = ['👑', '🥈', '🥉'];

const histNum = (n) => Number(n || 0).toLocaleString('es-MX');
const histTime = (ms) => new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
function histDateLabel(dateKey) {
  const [y, m, d] = String(dateKey || '').split('-').map(Number);
  if (!y) return String(dateKey || '');
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
const histNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Inicial siempre visible; la foto (si ya está guardada) se pone encima. Las que no existen no se vuelven a pedir.
const histNoPhoto = new Set();
function histAvatar(u) {
  const initial = (Array.from(String(u.nickname || u.username || '?').trim())[0] || '?').toUpperCase();
  const handle = String(u.username || '').replace(/^@/, '').toLowerCase();
  const img = handle && !histNoPhoto.has(handle)
    ? `<img loading="lazy" alt="" data-h="${escapeHtml(handle)}" src="/api/avatar/${encodeURIComponent(handle)}?cache=1" />`
    : '';
  return `<span class="hist-avatar">${escapeHtml(initial)}${img}</span>`;
}
$('hist-body')?.addEventListener('error', (e) => {
  if (e.target?.tagName !== 'IMG') return;
  histNoPhoto.add(e.target.dataset.h);
  e.target.remove();
}, true);

function histUserRow(u, idx, unit) {
  return `<div class="hist-row">
    <span class="hist-rank">${MEDALS[idx] || '#' + (idx + 1)}</span>${histAvatar(u)}
    <span class="hist-who"><strong>${escapeHtml(u.nickname || u.username || 'Fan')}</strong><span>${u.username ? '@' + escapeHtml(u.username) : ''}</span></span>
    <span class="hist-val">${histNum(u.score)} ${escapeHtml(Number(u.score) === 1 ? unit.replace(/s$/, '') : unit)}</span>
  </div>`;
}

function histEventText(e) {
  switch (e.type) {
    case 'battle': {
      const result = e.hostScore > e.rivalScore ? 'ganada' : e.hostScore < e.rivalScore ? 'perdida' : 'empate';
      return {
        icon: '⚔️',
        main: `Batalla ${result}: ${histNum(e.hostScore)} vs ${histNum(e.rivalScore)}`,
        sub: (e.top3 || []).map((u, i) => `${MEDALS[i]} ${u.nickname} (${histNum(u.score)})`).join(' · ')
      };
    }
    case 'levelup':
      return { icon: '⬆️', main: `${e.nickname} subió a Nv. ${e.level}`, sub: e.username ? '@' + e.username : '' };
    case 'sub':
      return { icon: e.kind === 'superfan' ? '💜' : '⭐', main: `${e.nickname} · ${e.kind === 'superfan' ? 'nuevo Super Fan' : 'nuevo suscriptor'}`, sub: e.username ? '@' + e.username : '' };
    case 'mvp':
      return { icon: '🏆', main: `${e.nickname} entró a los MVP (Nv. ${e.level})`, sub: e.username ? '@' + e.username : '' };
    case 'show':
      return { icon: '📺', main: `${HIST_SHOW_NAMES[e.category] || e.category} ${HIST_SOURCE_NAMES[e.source] || ''}`.trim(), sub: (e.names || []).join(' · ') };
    default:
      return { icon: '•', main: e.type, sub: '' };
  }
}

function histEventRow(e) {
  const { icon, main, sub } = histEventText(e);
  return `<div class="hist-row">
    <span class="hist-time">${histTime(e.t)}</span><span class="hist-rank">${icon}</span>
    <span class="hist-who"><strong>${escapeHtml(main)}</strong>${sub ? `<span>${escapeHtml(sub)}</span>` : ''}</span>
  </div>`;
}

function histMatchesSearch(...fields) {
  const q = histNorm(historyUi.search.trim());
  return !q || fields.some((f) => histNorm(f).includes(q));
}

function renderHistoryChips() {
  const r = historyUi.record;
  const counts = r
    ? {
        taptap: r.tappers.length,
        donors: r.donors.length,
        chat: r.chatters.length,
        battle: r.totals.battles,
        levelup: r.totals.levelUps,
        sub: r.totals.subs,
        mvp: r.totals.mvps,
        show: r.totals.shows
      }
    : {};
  document.querySelectorAll('#hist-filters .hist-chip').forEach((chip) => {
    if (!chip.dataset.label) chip.dataset.label = chip.textContent;
    const c = counts[chip.dataset.filter];
    chip.innerHTML = `${escapeHtml(chip.dataset.label)}${c ? `<span class="hist-count">${c}</span>` : ''}`;
    chip.classList.toggle('active', chip.dataset.filter === historyUi.filter);
  });
}

function renderHistoryBody() {
  const body = $('hist-body');
  if (!body) return;
  renderHistoryChips();
  const r = historyUi.record;
  const searchEl = $('hist-search');
  if (searchEl) searchEl.style.display = historyUi.filter === 'summary' ? 'none' : '';
  if (!r) {
    body.innerHTML = historyUi.sessions.length
      ? '<div class="hist-empty">Elige una fecha.</div>'
      : `<div class="hist-empty">Todavía no hay LIVES guardados. El historial empieza solo cuando la página se conecta al LIVE${config.tiktokUsername ? ' de @' + escapeHtml(config.tiktokUsername) : ''}.</div>`;
    return;
  }

  const f = historyUi.filter;
  if (f === 'summary') {
    const t = r.totals;
    const tiles = [
      ['❤️', 'Tap Tap', t.likes], ['💎', 'Monedas', t.coins], ['💬', 'Mensajes', t.messages], ['⚔️', 'Batallas', t.battles],
      ['⬆️', 'Subidas de nivel', t.levelUps], ['⭐', 'Suscriptores', t.subs], ['🏆', 'MVP nuevos', t.mvps], ['📺', 'Tops mostrados', t.shows]
    ];
    const tops = Object.entries(HIST_TOPS)
      .map(([cat, meta]) => {
        const list = r[meta.key].slice(0, 3);
        return `<div class="hist-sub-title">${meta.title}</div>${list.length ? list.map((u, i) => histUserRow(u, i, meta.unit)).join('') : '<div class="hist-empty">Sin datos.</div>'}`;
      })
      .join('');
    const lastEvents = r.events.slice(-6).reverse();
    body.innerHTML = `<div class="hist-totals">${tiles.map(([ic, label, v]) => `<div class="hist-total">${ic} ${label}<strong>${histNum(v)}</strong></div>`).join('')}</div>
      ${tops}
      <div class="hist-sub-title">🕒 Últimos momentos</div>
      ${lastEvents.length ? lastEvents.map(histEventRow).join('') : '<div class="hist-empty">Todavía no pasó nada especial.</div>'}`;
    return;
  }

  if (HIST_TOPS[f]) {
    const meta = HIST_TOPS[f];
    const all = r[meta.key];
    const rows = all
      .map((u, i) => ({ u, i }))
      .filter(({ u }) => histMatchesSearch(u.nickname, u.username));
    body.innerHTML = `<div class="hist-sub-title">${meta.title}</div>${
      rows.length ? rows.map(({ u, i }) => histUserRow(u, i, meta.unit)).join('') : '<div class="hist-empty">Nadie con ese nombre en este top.</div>'
    }`;
    if (!all.length) body.innerHTML = `<div class="hist-sub-title">${meta.title}</div><div class="hist-empty">Sin datos en este LIVE.</div>`;
    return;
  }

  const events = r.events
    .filter((e) => e.type === f)
    .filter((e) => {
      const { main, sub } = histEventText(e);
      return histMatchesSearch(main, sub, e.username);
    })
    .reverse();
  body.innerHTML = `<div class="hist-sub-title">${HIST_EVENT_TITLES[f] || ''}</div>${
    events.length ? events.map(histEventRow).join('') : '<div class="hist-empty">Nada de esto en este LIVE.</div>'
  }`;
}

function renderHistorySelect() {
  const sel = $('hist-date');
  if (!sel) return;
  const byDate = new Map();
  for (const sess of historyUi.sessions) {
    if (!byDate.has(sess.date)) byDate.set(sess.date, []);
    byDate.get(sess.date).push(sess);
  }
  sel.innerHTML = Array.from(byDate.entries())
    .map(([date, list]) => `<optgroup label="${escapeHtml(histDateLabel(date))}">${list
      .map((sess) => {
        const span = `${histTime(sess.startedAt)} – ${sess.isOpen ? 'ahora' : histTime(sess.lastActivityAt)}`;
        return `<option value="${escapeHtml(sess.id)}">${escapeHtml(`${span} · @${sess.account}${sess.isOpen ? ' · 🔴 EN VIVO' : ''}`)}</option>`;
      })
      .join('')}</optgroup>`)
    .join('');
  if (!historyUi.sessions.length) sel.innerHTML = '<option value="">Sin LIVES guardados</option>';
  sel.value = historyUi.selectedId;
}

function renderHistoryInfo() {
  const el = $('hist-session-info');
  if (!el) return;
  const r = historyUi.record;
  if (!r) {
    el.textContent = '';
    return;
  }
  el.textContent = `@${r.account} · ${histDateLabel(r.date)} · ${histTime(r.startedAt)} → ${r.isOpen ? 'en vivo ahora (se actualiza solo)' : histTime(r.lastActivityAt)}`;
}

async function loadHistoryRecord(id) {
  if (!id) {
    historyUi.record = null;
    renderHistoryInfo();
    renderHistoryBody();
    return;
  }
  try {
    const res = await fetch(`/api/history/${encodeURIComponent(id)}`);
    const d = await res.json();
    if (historyUi.selectedId !== id) return; // eligió otra fecha mientras cargaba
    historyUi.lastReloadAt = Date.now();
    const record = d.ok ? d.record : null;
    const sig = JSON.stringify(record);
    if (record && sig === historyUi.sig) return; // nada nuevo: no redibujar (sin parpadeos)
    historyUi.sig = sig;
    historyUi.record = record;
  } catch {
    historyUi.record = null;
    historyUi.sig = '';
  }
  historyUi.lastReloadAt = Date.now();
  renderHistoryInfo();
  renderHistoryBody();
}

async function loadHistoryList() {
  try {
    const res = await fetch('/api/history');
    const d = await res.json();
    historyUi.sessions = Array.isArray(d.sessions) ? d.sessions : [];
    historyUi.currentId = d.currentId || '';
  } catch {
    historyUi.sessions = [];
  }
  if (!historyUi.sessions.some((sess) => sess.id === historyUi.selectedId)) {
    historyUi.selectedId = historyUi.currentId || historyUi.sessions[0]?.id || '';
  }
  renderHistorySelect();
  await loadHistoryRecord(historyUi.selectedId);
}

function isHistoryTabVisible() {
  const panel = document.querySelector('.tab-panel[data-panel="history"]');
  return Boolean(panel?.classList.contains('active')) && Boolean($('studio-drawer')?.classList.contains('open'));
}

document.querySelector('.tab-btn[data-tab="history"]')?.addEventListener('click', () => loadHistoryList());
$('hist-refresh')?.addEventListener('click', () => loadHistoryList());
$('hist-date')?.addEventListener('change', (e) => {
  historyUi.selectedId = e.target.value;
  loadHistoryRecord(historyUi.selectedId);
});
$('hist-filters')?.addEventListener('click', (e) => {
  const chip = e.target.closest('.hist-chip');
  if (!chip) return;
  historyUi.filter = chip.dataset.filter;
  renderHistoryBody();
});
$('hist-search')?.addEventListener('input', (e) => {
  historyUi.search = e.target.value;
  renderHistoryBody();
});
// LIVE en curso: el servidor avisa cada ~2 s si hubo algo nuevo y la pestaña abierta se actualiza sola
// (como mucho una vez cada 1,5 s; el último aviso nunca se pierde)
let histReloadTimer = null;
socket.on('history:changed', ({ id } = {}) => {
  if (!isHistoryTabVisible()) return;
  const known = historyUi.sessions.some((sess) => sess.id === id);
  if (id && known && id !== historyUi.selectedId) return; // está mirando otro LIVE
  clearTimeout(histReloadTimer);
  const wait = Math.max(0, 1500 - (Date.now() - historyUi.lastReloadAt));
  histReloadTimer = setTimeout(() => {
    if (!isHistoryTabVisible()) return;
    if (known) loadHistoryRecord(historyUi.selectedId);
    else loadHistoryList();
  }, wait);
});


// =========================================================================
// SUPER FANS DEL CLUB (pestaña 💜 Super Fans del Studio)
// =========================================================================
let superFans = [];
const sfNoPhoto = new Set();

function sfAvatar(f) {
  const initial = (Array.from(String(f.nickname || f.username || '?').trim())[0] || '?').toUpperCase();
  const handle = String(f.username || '').toLowerCase();
  const img = handle && !sfNoPhoto.has(handle)
    ? `<img loading="lazy" alt="" data-h="${escapeHtml(handle)}" src="/api/avatar/${encodeURIComponent(handle)}" />`
    : '';
  return `<span class="hist-avatar sf-avatar">${escapeHtml(initial)}${img}</span>`;
}

function renderSuperFans() {
  const box = $('sf-list');
  if (!box) return;
  const countEl = $('sf-count');
  if (countEl) {
    countEl.textContent = superFans.length
      ? `${superFans.length} Super Fan${superFans.length === 1 ? '' : 's'} guardado${superFans.length === 1 ? '' : 's'}${superFans.length > 10 ? ' · "Mostrar a todos" muestra los 10 más recientes' : ''}`
      : '';
  }
  if (!superFans.length) {
    box.innerHTML = '<div class="small-note">Todavía no hay Super Fans. Se guardan solos cuando TikTok los avisa en tu LIVE, o agrégalos arriba.</div>';
    return;
  }
  box.innerHTML = superFans
    .map((f) => {
      const tag = f.source === 'manual'
        ? '<span class="mvp-src-tag">Agregado</span>'
        : '<span class="mvp-src-tag is-live">LIVE</span>';
      const since = new Date(f.addedAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
      const seen = f.timesSeen > 1 ? ` · visto ${f.timesSeen} veces` : '';
      return `<div class="mvp-row">
        <div class="mvp-row-left">${sfAvatar(f)}
          <div class="mvp-row-info">
            <strong>${escapeHtml(f.nickname)}${tag}</strong>
            <span class="mvp-row-sub">${f.username ? '@' + escapeHtml(f.username) + ' · ' : ''}desde ${escapeHtml(since)}${seen}</span>
          </div>
        </div>
        <div class="btn-row" style="align-items:center; flex-wrap:nowrap; gap:4px;">
          <button class="btn btn-ghost btn-sm sf-show-btn" data-id="${escapeHtml(f.id)}" title="Mostrar su placa ahora en la pantalla del LIVE">📺</button>
          <button class="btn btn-ghost btn-sm sf-del-btn" data-id="${escapeHtml(f.id)}" data-name="${escapeHtml(f.nickname)}" title="Quitar de la lista">✕</button>
        </div>
      </div>`;
    })
    .join('');
}

function sfMsg(text) {
  const el = $('sf-msg');
  if (el) el.textContent = text;
}

async function sfShow(body) {
  try {
    const res = await fetch('/api/superfans/show', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const d = await res.json();
    sfMsg(res.ok ? (d.count > 1 ? `📺 Mostrando ${d.count} Super Fans en pantalla, uno tras otro.` : '📺 Mostrando su placa en pantalla.') : `⚠ ${d.error || 'No se pudo mostrar.'}`);
  } catch {
    sfMsg('❌ Sin conexión con el servidor.');
  }
}

async function sfAdd() {
  const input = $('sf-add-handle');
  const handle = String(input?.value || '').trim();
  if (!handle) return sfMsg('Escribe el @usuario de TikTok del Super Fan.');
  sfMsg('⏳ Buscando en TikTok…');
  try {
    const res = await fetch('/api/superfans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: handle })
    });
    const d = await res.json();
    if (!res.ok) return sfMsg(`⚠ ${d.error || 'No se pudo agregar.'}`);
    if (input) input.value = '';
    sfMsg(d.created ? `✅ ${d.entry.nickname} agregado a tus Super Fans.` : `✅ ${d.entry.nickname} ya estaba en la lista.`);
  } catch {
    sfMsg('❌ Sin conexión con el servidor.');
  }
}

$('btn-sf-add')?.addEventListener('click', sfAdd);
$('sf-add-handle')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sfAdd();
});
$('btn-sf-show-all')?.addEventListener('click', () => sfShow({ all: true }));
$('sf-list')?.addEventListener('click', async (e) => {
  const showBtn = e.target.closest('.sf-show-btn');
  if (showBtn) return sfShow({ id: showBtn.dataset.id });
  const delBtn = e.target.closest('.sf-del-btn');
  if (!delBtn) return;
  if (!window.confirm(`¿Quitar a ${delBtn.dataset.name} de tus Super Fans?`)) return;
  try {
    const res = await fetch(`/api/superfans/${encodeURIComponent(delBtn.dataset.id)}`, { method: 'DELETE' });
    sfMsg(res.ok ? `🗑 ${delBtn.dataset.name} quitado de la lista.` : '⚠ No se pudo quitar.');
  } catch {
    sfMsg('❌ Sin conexión con el servidor.');
  }
});
$('sf-list')?.addEventListener('error', (e) => {
  if (e.target?.tagName !== 'IMG') return;
  sfNoPhoto.add(e.target.dataset.h);
  e.target.remove();
}, true);
socket.on('superfans:update', (list) => {
  superFans = Array.isArray(list) ? list : [];
  renderSuperFans();
});

// ===== Cámara iPhone para TikTok LIVE Studio (ventana /camara en la PC, página /celular en el teléfono) =====
$('btn-camlink-open')?.addEventListener('click', () => {
  const win = window.open('/camara', 'camlink-capture', 'popup=yes,width=540,height=960,left=60,top=40');
  const msg = $('camlink-msg');
  if (msg) msg.textContent = win ? '✅ Ventana abierta: escanea el código con el iPhone.' : '⚠ El navegador bloqueó la ventana. Abre ' + location.host + '/camara';
});
$('btn-camlink-copy')?.addEventListener('click', async () => {
  const url = location.origin + '/celular';
  const msg = $('camlink-msg');
  try {
    await navigator.clipboard.writeText(url);
    if (msg) msg.textContent = '📋 Copiado: ' + url;
  } catch {
    if (msg) msg.textContent = 'Enlace del celular: ' + url;
  }
});
