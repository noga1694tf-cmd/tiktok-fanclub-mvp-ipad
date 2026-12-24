// Pantalla del LIVE: pone las Placas de Estudio en el mostrador, y los Ascensos Legendarios (o una placa suelta) cuando alguien sube de nivel o sale en un top.
// Va encima del lienzo 3D de siempre. Si algo falla devuelve false y la página sigue con la placa clásica.
import { PLATE_IDS } from './catalog.js';
import { personKey } from './handles.js';
import { topInfo } from '../scenes/topInfo.js';

const PREPARE_AT = 4.6;        // segundo en el que se prepara la siguiente (la imagen ya está tranquila)
const RELEASE_MS = 15000;
const CARD_MS = 1300;          // cartel «TOP 3» entre un puesto y otro: da suspenso y tapa la carga
const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });

// Diseños que se turnan: los elegidos en el Studio, o todos si no se eligió ninguno
export const plateRotation = (config) => {
  const list = (config.mvpPlateIds || []).filter((id) => PLATE_IDS.includes(id));
  return list.length ? list : PLATE_IDS;
};

export function createLiveStage({ getConfig, isSoundOn, onPlateDone, onPrepareNext }) {
  const box = el('div', 'live-stage');
  box.hidden = true;
  document.body.append(box);
  const card = el('div', 'top-card'), cardIn = el('div', 'top-card-in'), cardTop = el('span'), cardNum = el('strong'), cardWhat = el('em');
  card.hidden = true;
  cardIn.append(cardTop, cardNum, cardWhat);
  card.append(cardIn);
  box.append(card);

  let plates = null, plateMod = null, scenes = null, sceneMod = null;
  let mode = null;          // 'plate' (mostrador) | 'solo' (una placa suelta: top o pedida a mano) | 'scene' | null
  let ticket = 0, bag = [], lastId = '', upcoming = null, prepTimer = null, releaseTimer = null, plateTimer = null, frozen = false;

  // ---- qué diseño le toca a cada persona
  function pick(person) {
    const cfg = getConfig(), fixed = (cfg.mvpPlates || {})[personKey(person)];
    if (PLATE_IDS.includes(fixed)) return fixed;
    const pool = plateRotation(cfg);
    bag = bag.filter((id) => pool.includes(id));
    if (!bag.length) {
      // Baraja nueva: salen todos una vez antes de repetir, y nunca dos iguales seguidos
      bag = [...pool];
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag.length > 1 && bag[0] === lastId) bag.push(bag.shift());
    }
    return bag.shift();
  }

  function canvas(onLost) {
    const c = el('canvas', 'scene-canvas');
    c.style.visibility = 'hidden';
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (c.isConnected) onLost(); });
    box.append(c);
    return c;
  }
  // Con un Ascenso o un top en pantalla el aviso del micrófono se encoge para no tapar el nombre ni los puntos
  const sceneLive = (on) => document.body.classList.toggle('scene-live', on);
  const front = (stage) => { for (const s of [plates, scenes]) if (s) s.canvas.style.visibility = s === stage ? 'visible' : 'hidden'; card.hidden = true; box.hidden = !stage; sceneLive(Boolean(stage) && mode !== 'plate'); saveMemory(stage); };
  // Las escenas 3D pesan: si no se usa otra en un rato se devuelve la memoria (y la de las placas, si el mostrador no las usa)
  // La cuenta no se reinicia si ya va corriendo: el mostrador clásico pasa por aquí en cada placa
  function saveMemory(stage) {
    if (stage === scenes) keepScenes();
    else if (scenes) releaseTimer ||= setTimeout(() => { releaseTimer = null; if (mode !== 'scene') dropScenes(); }, RELEASE_MS);
    if (stage === plates) keepPlates();
    else if (plates) plateTimer ||= setTimeout(() => { plateTimer = null; if (mode !== 'plate' && mode !== 'solo' && getConfig().mvpShowcaseStyle !== 'studio') dropPlates(); }, RELEASE_MS);
  }
  function keepScenes() { clearTimeout(releaseTimer); releaseTimer = null; }
  function keepPlates() { clearTimeout(plateTimer); plateTimer = null; }
  function showCard(top) {
    card.dataset.rank = top.rank;
    cardTop.textContent = 'TOP';
    cardNum.textContent = top.rank;
    cardWhat.textContent = top.title;
    card.hidden = true;
    void card.offsetWidth; // reinicia la animación del cartel
    card.hidden = false;
    box.hidden = false;
    sceneLive(true);
  }

  function dropPlates() {
    clearTimeout(prepTimer);
    keepPlates();
    upcoming = null;
    if (!plates) return;
    const s = plates; plates = null;
    try { s.release(); } catch { /* el contexto ya no existe */ }
    s.canvas.remove();
  }
  function dropScenes() {
    keepScenes();
    if (!scenes) return;
    const s = scenes; scenes = null;
    try { s.release(); } catch { /* el contexto ya no existe */ }
    s.canvas.remove();
  }

  async function ensurePlates() {
    if (!plateMod) plateMod = await import('./index.js');
    if (!plates) {
      const c = canvas(() => { const was = mode; dropPlates(); if (was === 'plate' || was === 'solo') hide(); if (was === 'plate') onPlateDone(); });
      plates = new plateMod.StudioStage(c);
      // En el mostrador el sonido es opcional (se repite todo el LIVE); en un top suena como los Ascensos
      plates.soundOn = (opts) => isSoundOn() && Boolean(opts?.solo || getConfig().mvpPlateSound);
      plates.onDone = () => { if (mode === 'plate' && !frozen) onPlateDone(); };
    }
    return plates;
  }

  const club = () => String(getConfig().clubTitle || 'CLUB DE FANS').toUpperCase();
  const plateOpts = () => ({ dur: (Number(getConfig().mvpSlideDurationMs) || 0) / 1000, club: club() });

  // La siguiente placa se arma mientras la actual está quieta: así entra sin espera ni tirones
  function planNext() {
    clearTimeout(prepTimer);
    prepTimer = setTimeout(async () => {
      if (mode !== 'plate' || !plates || frozen) return;
      const person = onPrepareNext();
      if (!person) return;
      const next = { person, id: pick(person) }, mine = ticket;
      try {
        const def = await plateMod.loadPlate(next.id);
        if (mine !== ticket || mode !== 'plate' || !plates) return;
        if (await plates.prepare(def, person, plateOpts())) upcoming = next;
      } catch (err) { console.warn('[Placas de Estudio] No se pudo preparar', next.id, err); }
    }, PREPARE_AT * 1000);
  }

  async function showPlate(person, id = '') {
    const mine = ++ticket;
    clearTimeout(prepTimer);
    keepPlates();
    const ready = !id && upcoming?.person === person ? upcoming : null;
    upcoming = null;
    const plate = id || ready?.id || pick(person);
    try {
      const st = await ensurePlates(), def = await plateMod.loadPlate(plate);
      if (mine !== ticket) return null;
      const ok = await st.play(def, person, plateOpts());
      if (mine !== ticket) return null; // quien tomó la pantalla ya se encarga de esta
      if (!ok) return null;
      lastId = plate;
      mode = 'plate';
      front(st);
      if (scenes?.active) scenes.stop();
      planNext();
      return true;
    } catch (err) {
      console.warn('[Placas de Estudio] No se pudo mostrar', plate, err);
      return mine === ticket ? false : null;
    }
  }

  // Ascenso Legendario: la escena 3D asignada a esa persona. La placa que haya en pantalla sigue hasta que está lista.
  // En un top sale antes el cartel con el puesto, y la escena se arma detrás de él.
  async function playScene(id, person, { hold = 12 } = {}) {
    const mine = ++ticket, top = topInfo(person), since = performance.now();
    clearTimeout(prepTimer);
    keepScenes();
    upcoming = null;
    if (top) { plates?.stop(); mode = 'scene'; showCard(top); }
    try {
      if (!sceneMod) sceneMod = await import('../scenes/index.js');
      const def = await sceneMod.loadScene(id);
      if (mine !== ticket) return null;
      if (!scenes) {
        const c = canvas(() => { const shown = mode === 'scene'; dropScenes(); if (shown) hide(); });
        scenes = new sceneMod.SceneStage(c);
        scenes.soundOn = () => isSoundOn();
      }
      const ok = await scenes.play(def, person, { hold, paused: Boolean(top) });
      if (top && ok && mine === ticket) await new Promise((r) => setTimeout(r, Math.max(0, CARD_MS - (performance.now() - since))));
      if (mine !== ticket) { if (mode !== 'scene') scenes?.stop(); return null; }
      if (!ok) { if (top) card.hidden = true; return null; }
      if (top) scenes.resume();
      mode = 'scene';
      front(scenes);
      plates?.stop();
      return true;
    } catch (err) {
      console.warn('[Ascensos] No se pudo mostrar', id, err);
      return mine === ticket ? false : null;
    }
  }

  // Una Placa de Estudio suelta, fuera del turno del mostrador: el puesto de un top (con su cartel antes) o un MVP pedido a mano.
  // Se queda `hold` segundos; quien la pide pone lo siguiente.
  async function playPlate(id, person, { hold = 10 } = {}) {
    const mine = ++ticket, top = topInfo(person), since = performance.now();
    clearTimeout(prepTimer);
    keepPlates();
    upcoming = null;
    if (top) { scenes?.stop(); mode = 'solo'; showCard(top); }
    try {
      const st = await ensurePlates(), def = await plateMod.loadPlate(id);
      if (mine !== ticket) return null;
      const ok = await st.play(def, person, { dur: hold, club: club(), solo: true, paused: Boolean(top) });
      if (top && ok && mine === ticket) await new Promise((r) => setTimeout(r, Math.max(0, CARD_MS - (performance.now() - since))));
      if (mine !== ticket) return null; // quien tomó la pantalla ya se encarga de esta
      if (!ok) { if (top) card.hidden = true; return null; }
      if (top) st.resume();
      mode = 'solo';
      front(st);
      if (scenes?.active) scenes.stop();
      return true;
    } catch (err) {
      console.warn('[Placas de Estudio] No se pudo mostrar', id, err);
      return mine === ticket ? false : null;
    }
  }

  // Solo el cartel del puesto, para quien sale con su emblema clásico. Se quita con hide() cuando el emblema está listo
  function playCard(person) {
    const top = topInfo(person);
    if (!top) return null;
    showCard(top);
    return new Promise((r) => setTimeout(r, CARD_MS));
  }

  // Va bajando lo del siguiente puesto mientras se ve el actual, para que entre sin espera
  async function preloadScene(id, person = null, calm = null) {
    try {
      if (!sceneMod) sceneMod = await import('../scenes/index.js');
      const st = scenes, def = await sceneMod.loadScene(id);
      if (person && st && st === scenes) await st.preload(def, person);
      else await sceneMod.fetchScene(id, calm); // todavía no hay escenario 3D (el puesto anterior salió con una placa): igual se bajan sus archivos
      return true;
    } catch { return false; /* se vuelve a intentar al mostrarla */ }
  }
  async function preloadPlate(id, person) {
    try {
      const st = await ensurePlates();
      await st.preload(await plateMod.loadPlate(id), person, { solo: true });
    } catch { /* se vuelve a intentar al mostrarla */ }
  }

  function hide() {
    ticket++;
    mode = null;
    clearTimeout(prepTimer);
    upcoming = null;
    front(null);
    plates?.stop();
    scenes?.stop();
  }

  // Va a cambiar lo que hay en pantalla: el Ascenso se despide y la promesa avisa cuando ya se fue
  const leave = () => (mode === 'scene' && scenes?.active ? scenes.leave() : Promise.resolve());

  return {
    leave,
    get bye() { return (mode === 'scene' && scenes?.active?.def.bye) || 0; }, // segundos que tarda en despedirse
    showPlate, playScene, playPlate, playCard, preloadScene, preloadPlate, hide,
    get mode() { return mode; },
    get plateId() { return mode === 'plate' ? lastId : ''; },
    // Cambió la lista, una foto o los diseños elegidos: lo que estaba preparado ya no sirve
    refresh() { if (mode === 'plate') { upcoming = null; bag = []; plates?.drop('ready'); planNext(); } },
    freeze(on) { frozen = on; const a = plates?.act; if (a) { if (on) a.paused = true; else plates.resume(); } if (!on && mode === 'plate') planNext(); }
  };
}
