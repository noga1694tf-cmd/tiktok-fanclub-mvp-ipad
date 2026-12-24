// Galerías del Studio con los diseños animados y su reproductor a pantalla completa:
//  · Placas MVP            -> las Placas de Estudio que se turnan en el mostrador (/studio)
//  · Ascensos Legendarios  -> escenas 3D para la subida de nivel de personas elegidas y para el Top 3 del LIVE (/scenes)
// Los diseños solo se descargan al abrir uno, para no hacer pesada la página.
import { SCENES, SCENE_PARTS } from './scenes/catalog.js';
import { PLATES } from './studio/catalog.js';
import { personKey } from './studio/handles.js';
import { setImage } from './assets.js';

const DEMO = { id: 'demo', nickname: 'Static Shock', username: 'staticshock', level: 50, avatarUrl: '/scenes/assets/demo.webp' };
const HIDE_UI_MS = 3200;
const RELEASE_MS = 20000;

const el = (tag, cls, props = {}) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, props);
const box = (title, note) => { const b = el('div', 'box'); b.append(el('h3', '', { textContent: title })); if (note) b.append(el('p', 'small-note', { textContent: note })); return b; };
const nameOf = (list, id) => list.find((x) => x.id === id)?.name || '';
let uid = 0;

/** Selector de persona + nivel de la muestra (lo usan las dos galerías). */
function personPicker({ getMvps, label, extra, onChange }) {
  const wrap = el('div', 'person-picker'), n = ++uid;
  const sel = el('select', 'input', { id: `pp-sel-${n}` });
  const lvLabel = el('label', 'field-label', { htmlFor: `pp-lv-${n}` }), lvVal = el('span');
  lvLabel.append('Nivel de la muestra ', lvVal);
  const lv = el('input', '', { id: `pp-lv-${n}`, type: 'range', min: '1', max: '50', step: '1', value: '50' });
  wrap.append(el('label', 'field-label', { textContent: label, htmlFor: sel.id }), sel, lvLabel, lv);
  let id = null, touched = false;
  const list = () => getMvps() || [];
  const person = () => (id === DEMO.id ? DEMO : list().find((m) => String(m.id) === id) || list()[0] || DEMO);
  const setLevel = (v) => { lv.value = String(Math.max(1, Math.min(50, Number(v) || 1))); lvVal.textContent = `Nv. ${lv.value}`; };
  sel.addEventListener('change', () => { id = sel.value; touched = false; if (id !== '+') setLevel(person().level); onChange?.(); });
  lv.addEventListener('input', () => { touched = true; lvVal.textContent = `Nv. ${lv.value}`; });
  return {
    wrap,
    get other() { return id === '+'; },
    person: () => ({ ...person(), level: Number(lv.value) }),
    refresh() {
      const opts = list().map((m) => el('option', '', { value: String(m.id), textContent: `${m.nickname || m.username} · Nv. ${m.level}` }));
      if (!opts.length) opts.push(el('option', '', { value: DEMO.id, textContent: 'Ejemplo (Static Shock)' }));
      if (extra) opts.push(el('option', '', { value: '+', textContent: extra }));
      sel.replaceChildren(...opts);
      sel.value = id === '+' && extra ? '+' : String(person().id);
      if (!touched) setLevel(person().level);
    }
  };
}

/** Rejilla de tarjetas + reproductor. `action` es el botón propio de cada galería (turnar o asignar). Con `parts`, los diseños van en pestañas y se recorren dentro de la suya. */
function createGallery({ items, parts, base, load, person, action, badge, soundOn, onOpen, onClose }) {
  let mod = null, stage = null, openId = null, playToken = 0, hideTimer = null, releaseTimer = null;
  const grid = el('div', parts ? 'scene-parts' : 'scene-grid'), cards = new Map(), n = ++uid;
  const groups = (parts || [{ items }]).map((p, k) => ({ ...p, box: parts ? el('div', 'scene-grid', { id: `part-${n}-${k}` }) : grid }));
  const groupOf = (id) => groups.find((g) => g.items.some((s) => s.id === id)) || groups[0];
  const addCard = (box, s, i) => {
    const card = el('article', 'scene-card'), play = el('button', 'scene-card-play', { type: 'button' });
    play.setAttribute('aria-label', `Ver ${s.name}`);
    const pic = el('span', 'scene-card-pic');
    pic.append(setImage(el('img', '', { alt: '', loading: 'lazy', width: 384, height: 512 }), `${base}/thumbs/${s.id}.webp`), el('span', 'scene-card-num', { textContent: String(i + 1) }));
    const b = badge?.(s);
    if (b) pic.append(el('span', 'scene-card-badge', { textContent: b }));
    const txt = el('span', 'scene-card-text');
    txt.append(el('strong', '', { textContent: s.name }), el('span', '', { textContent: s.tag }));
    play.append(pic, txt);
    play.addEventListener('click', () => open(s.id));
    const act = el('button', 'scene-pick', { type: 'button' });
    act.addEventListener('click', () => action.run(s.id));
    card.append(play, act);
    box.append(card);
    cards.set(s.id, { card, act });
  };
  for (const g of groups) g.items.forEach((s, i) => addCard(g.box, s, i));

  // Pestañas de las tandas
  const showPart = (g) => {
    if (!parts) return;
    for (const x of groups) { const on = x === g; x.box.hidden = !on; x.tab.setAttribute('aria-selected', String(on)); x.tab.tabIndex = on ? 0 : -1; }
  };
  if (parts) {
    const tabs = el('div', 'part-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Tandas de animaciones');
    groups.forEach((g, k) => {
      const t = g.tab = el('button', 'part-tab', { type: 'button', id: `part-tab-${n}-${k}` });
      t.append(el('strong', '', { textContent: g.name }), el('span', '', { textContent: `${g.note} · ${g.items.length}` }));
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', g.box.id);
      g.box.setAttribute('role', 'tabpanel');
      g.box.setAttribute('aria-labelledby', t.id);
      t.addEventListener('click', () => showPart(g));
      t.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        const next = groups[(k + d + groups.length) % groups.length];
        showPart(next);
        next.tab.focus();
      });
      tabs.append(t);
    });
    grid.append(tabs, ...groups.map((g) => g.box));
    showPart(groups[0]);
  }

  const view = el('div', 'scene-view', { hidden: true });
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-modal', 'true');
  view.setAttribute('aria-label', 'Muestra del diseño');
  const status = el('div', 'scene-status', { hidden: true });
  status.setAttribute('role', 'status');
  const top = el('div', 'scene-ui scene-ui-top'), title = el('div', 'scene-title');
  const closeBtn = el('button', 'scene-btn', { type: 'button', textContent: '✕ Cerrar' });
  top.append(title, closeBtn);
  const bottom = el('div', 'scene-ui scene-ui-bottom');
  const prevBtn = el('button', 'scene-btn', { type: 'button', textContent: '‹ Anterior' });
  const againBtn = el('button', 'scene-btn', { type: 'button', textContent: '↻ Repetir' });
  const actBtn = el('button', 'scene-btn scene-btn-main', { type: 'button' });
  const nextBtn = el('button', 'scene-btn', { type: 'button', textContent: 'Siguiente ›' });
  bottom.append(prevBtn, againBtn, actBtn, nextBtn);
  view.append(status, top, bottom);
  document.body.append(view);

  const paint = () => {
    for (const [id, c] of cards) {
      const on = action.isOn(id);
      c.card.classList.toggle('picked', on);
      c.act.setAttribute('aria-pressed', String(on));
      c.act.textContent = action.label(id, on);
      c.act.setAttribute('aria-label', `${action.label(id, on)}: ${nameOf(items, id)}`);
    }
    if (openId) { const on = action.isOn(openId); actBtn.setAttribute('aria-pressed', String(on)); actBtn.textContent = action.label(openId, on); }
  };
  const showUi = () => {
    view.classList.remove('ui-off');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { const f = document.activeElement; if (!view.contains(f) || !f.matches('button:focus-visible')) view.classList.add('ui-off'); }, HIDE_UI_MS);
  };
  const say = (text, isError = false) => { status.hidden = !text; status.textContent = text || ''; status.classList.toggle('error', isError); };

  async function open(id) {
    const group = groupOf(id), list = group.items, i = list.findIndex((s) => s.id === id);
    if (i < 0) return;
    showPart(group);
    const token = ++playToken, first = !openId;
    openId = id;
    if (first) { view.hidden = false; document.body.classList.add('scene-open'); onOpen?.(); closeBtn.focus({ preventScroll: true }); }
    title.replaceChildren(el('small', '', { textContent: `${group.name ? `${group.name} · ` : ''}${i + 1} de ${list.length}` }), el('strong', '', { textContent: list[i].name }));
    paint();
    showUi();
    // La que está en pantalla se despide mientras se prepara la otra
    const wait = () => { view.classList.add('loading'); say(`Preparando ${list[i].name}…`); };
    const bye = !first && stage?.active && stage.leave ? Promise.race([stage.leave(), new Promise((r) => setTimeout(r, 4500))]) : null;
    if (!bye) wait();
    try {
      // El sonido solo se puede activar dentro del toque: se pide en cuanto el módulo está listo
      mod?.unlock();
      clearTimeout(releaseTimer);
      if (!mod) mod = await load();
      if (token !== playToken) return;
      if (!stage) {
        const canvas = el('canvas', 'scene-canvas');
        view.prepend(canvas);
        stage = new mod.Stage(canvas);
        stage.soundOn = () => soundOn();
      }
      mod.unlock();
      const [def] = await Promise.all([mod.design(id), bye]);
      if (token !== playToken) return;
      wait();
      const ok = await stage.play(def, person());
      if (token !== playToken || !ok) return;
      view.classList.remove('loading');
      say('');
      showUi();
    } catch (err) {
      if (token !== playToken) return;
      console.warn('[Diseños] No se pudo abrir', id, err);
      say('No se pudo cargar este diseño. Revisa el internet y toca Repetir.', true);
    }
  }

  function close() {
    if (!openId) return;
    const last = openId;
    playToken++;
    openId = null;
    clearTimeout(hideTimer);
    stage?.stop();
    view.hidden = true;
    view.classList.remove('loading');
    say('');
    document.body.classList.remove('scene-open');
    onClose?.();
    cards.get(last)?.card.querySelector('.scene-card-play').focus({ preventScroll: true });
    // Si no se abre otra en un rato, se devuelve la memoria gráfica al iPad
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => { if (openId || !stage) return; const c = stage.canvas; stage.release(); stage = null; c.remove(); }, RELEASE_MS);
  }

  const step = (d) => { const l = groupOf(openId).items, i = l.findIndex((s) => s.id === openId); open(l[(i + d + l.length) % l.length].id); };
  closeBtn.addEventListener('click', close);
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  againBtn.addEventListener('click', () => { if (stage?.active && status.hidden) { stage.restart(); showUi(); } else open(openId); });
  actBtn.addEventListener('click', () => { action.run(openId); showUi(); });
  view.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) { showUi(); return; }
    if (view.classList.contains('ui-off')) showUi(); else { clearTimeout(hideTimer); view.classList.add('ui-off'); }
  });
  view.addEventListener('focusin', showUi);
  document.addEventListener('keydown', (e) => {
    if (!openId) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });
  return { grid, open, close, paint, get isOpen() { return Boolean(openId); } };
}

// La muestra se puede ver tal como sale en un top, con su puesto y sus puntos
function viewAs(id, normal) {
  const as = el('select', 'input', { id });
  as.append(...[['', normal], ['1', 'Top 1 de la batalla'], ['2', 'Top 2 de la batalla'], ['3', 'Top 3 de la batalla']].map(([value, textContent]) => el('option', '', { value, textContent })));
  return {
    parts: [el('label', 'field-label', { textContent: 'Ver la muestra como', htmlFor: id }), as],
    apply: (p) => (as.value ? { ...p, isRankingItem: true, rankingCategory: 'battle', rank: Number(as.value), score: [24800, 15300, 9450][as.value - 1] } : p)
  };
}

/** Pestaña Placas MVP: elegir qué sale en el mostrador. */
export function initPlates({ panel, getMvps, getConfig, patchConfig, isSoundOn, onOpen, onClose }) {
  const all = PLATES.map((p) => p.id);
  const chosen = () => { const l = (getConfig().mvpPlateIds || []).filter((id) => all.includes(id)); return l.length ? l : all; };
  const save = (partial) => { Object.assign(getConfig(), partial); refresh(); patchConfig(partial); };

  const head = box('¿Qué sale en tu mostrador de MVP?', 'Se usa con todos tus MVP mientras no pasa nada más en el LIVE. Las subidas de nivel, batallas y tops siguen interrumpiendo como siempre.');
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Tipo de placas del mostrador');
  const modes = [['plaques', 'Placas clásicas'], ['studio', 'Placas de Estudio']].map(([v, t]) => {
    const b = el('button', 'seg-btn', { type: 'button', textContent: t });
    b.addEventListener('click', () => save({ mvpShowcaseStyle: v }));
    seg.append(b);
    return [v, b];
  });
  const state = el('p', 'small-note');
  state.setAttribute('role', 'status');
  const soundRow = el('label', 'toggle-line'), soundIn = el('input', '', { type: 'checkbox' });
  soundRow.append(soundIn, 'Con sonido en el mostrador (suena en cada placa)');
  soundIn.addEventListener('change', () => save({ mvpPlateSound: soundIn.checked }));
  head.append(seg, state, soundRow);

  const who = box('Placa de cada persona', 'Las placas se turnan solas. Si quieres que alguien tenga siempre la misma, elígela aquí: también será la suya en los tops si no tiene un Ascenso propio.');
  const picker = personPicker({ getMvps, label: '¿Quién?', onChange: () => refresh() });
  const fix = el('select', 'input', { id: 'plate-fixed' });
  fix.append(el('option', '', { value: '', textContent: 'Se turnan todas' }), ...PLATES.map((p) => el('option', '', { value: p.id, textContent: `Siempre ${p.name}` })));
  fix.addEventListener('change', () => {
    const user = personKey(picker.person()), map = { ...(getConfig().mvpPlates || {}) };
    if (fix.value) map[user] = fix.value; else delete map[user];
    getConfig().mvpPlates = map;
    patchConfig({ setMvpPlate: { user, design: fix.value } });
  });
  const as = viewAs('plate-as', 'Mostrador (con su nivel)');
  who.append(picker.wrap, el('label', 'field-label', { textContent: 'Su placa', htmlFor: fix.id }), fix, ...as.parts);

  const gallery = createGallery({
    items: PLATES, base: '/studio', person: () => as.apply(picker.person()), soundOn: isSoundOn, onOpen, onClose,
    badge: (s) => (s.three ? '3D' : s.urban ? 'Urbana' : ''),
    load: async () => { const m = await import('./studio/index.js'); return { Stage: m.StudioStage, design: m.loadPlate, unlock: m.unlockSceneAudio }; },
    action: {
      isOn: (id) => chosen().includes(id),
      label: (_id, on) => (on ? '✓ Se turna' : '+ Agregar'),
      run: (id) => {
        const now = chosen(), next = now.includes(id) ? now.filter((x) => x !== id) : all.filter((x) => x === id || now.includes(x));
        if (!next.length) { state.textContent = 'Deja al menos una placa para que se turne.'; return; }
        save({ mvpPlateIds: next.length === all.length ? [] : next });
      }
    }
  });
  panel.append(head, who, gallery.grid);

  function refresh() {
    const cfg = getConfig(), style = cfg.mvpShowcaseStyle === 'studio' ? 'studio' : 'plaques', n = chosen().length;
    for (const [v, b] of modes) b.setAttribute('aria-pressed', String(v === style));
    state.textContent = style === 'studio' ? `En tu LIVE se turnan ${n} ${n === 1 ? 'placa' : 'placas'} de estudio.` : 'En tu LIVE salen las placas y cápsulas clásicas. Toca «Placas de Estudio» para cambiarlas.';
    soundIn.checked = Boolean(cfg.mvpPlateSound);
    picker.refresh();
    fix.value = (cfg.mvpPlates || {})[personKey(picker.person())] || '';
    gallery.paint();
  }
  refresh();
  return { open: gallery.open, close: gallery.close, refresh, get isOpen() { return gallery.isOpen; } };
}

/** Pestaña Ascensos Legendarios: una escena 3D propia para la subida de nivel de quien se elija, y para el Top 3. */
export function initLevelScenes({ panel, getMvps, getConfig, patchConfig, isSoundOn, tryTop, syncStudio, onOpen, onClose }) {
  const map = () => getConfig().levelScenes || {};
  const partOf = (id) => SCENE_PARTS.find((p) => p.items.some((s) => s.id === id))?.name || '';
  const head = box('Ascensos Legendarios', 'Dale a una persona especial su propia animación en 3D. Sale cuando sube de nivel en tu LIVE y, si arriba eliges «Ascensos», también cuando queda en un top. Los demás suben de nivel con la animación normal.');
  const picker = personPicker({ getMvps, label: '¿Para quién?', extra: 'Escribir otro @usuario…', onChange: () => refresh() });
  const other = el('input', 'input', { type: 'text', placeholder: '@usuario de TikTok', autocomplete: 'off', id: 'level-scene-user' });
  other.setAttribute('aria-label', 'Usuario de TikTok');
  other.setAttribute('autocapitalize', 'none');
  other.spellcheck = false;
  other.addEventListener('input', () => refresh());
  const state = el('p', 'small-note');
  state.setAttribute('role', 'status');
  const as = viewAs('level-scene-as', 'Subida de nivel');
  head.append(picker.wrap, other, ...as.parts, state);

  // Qué sale en el Top 3 del LIVE
  const topBox = box('¿Qué sale en el Top 3 y el MVP de la batalla?', 'También vale para los tops de donadores, Tap Tap y chat.');
  const topSeg = el('div', 'seg');
  topSeg.setAttribute('role', 'group');
  topSeg.setAttribute('aria-label', 'Qué sale en el Top 3');
  const save = (partial) => { Object.assign(getConfig(), partial); refresh(); syncStudio?.(); patchConfig(partial); };
  const styles = [['podium', 'Podio de trofeos'], ['sequence', 'Placas'], ['scenes', 'Ascensos']].map(([v, t]) => {
    const b = el('button', 'seg-btn', { type: 'button', textContent: t });
    b.addEventListener('click', () => save({ top3DisplayStyle: v }));
    topSeg.append(b);
    return [v, b];
  });
  const topNote = el('p', 'small-note');
  topNote.setAttribute('role', 'status');
  const lendRow = el('label', 'toggle-line'), lendIn = el('input', '', { type: 'checkbox' });
  lendRow.append(lendIn, 'Dar una Placa de Estudio a quien no tenga Ascenso propio');
  lendIn.addEventListener('change', () => save({ topSceneLend: lendIn.checked }));
  const tryBtn = el('button', 'btn btn-ghost btn-sm', { type: 'button', textContent: '▶ Probar un Top 3 de ejemplo en la pantalla' });
  tryBtn.addEventListener('click', () => tryTop?.());
  topBox.append(topSeg, topNote, lendRow, tryBtn);

  const typed = () => other.value.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  const user = () => (picker.other ? typed() : personKey(picker.person()));
  const person = () => as.apply(picker.other ? { ...DEMO, nickname: typed() || DEMO.nickname, username: typed() || DEMO.username, avatarUrl: typed() ? '' : DEMO.avatarUrl, level: picker.person().level } : picker.person());
  const shown = () => (picker.other ? (typed() ? `@${typed()}` : '') : picker.person().nickname || picker.person().username);

  function assign(u, design) {
    const next = { ...map() };
    if (design) next[u] = design; else delete next[u];
    getConfig().levelScenes = next;
    patchConfig({ setLevelScene: { user: u, design } });
    refresh();
  }

  const gallery = createGallery({
    items: SCENES, parts: SCENE_PARTS, base: '/scenes', person, soundOn: isSoundOn, onOpen, onClose,
    badge: (s) => (s.unique ? 'Idea única' : ''),
    load: async () => { const m = await import('./scenes/index.js'); return { Stage: m.SceneStage, design: m.loadScene, unlock: m.unlockSceneAudio }; },
    action: {
      isOn: (id) => map()[user()] === id,
      label: (_id, on) => (on ? '✓ Es la suya' : 'Asignar'),
      run: (id) => {
        const u = user();
        if (!u) { state.textContent = 'Primero escribe el @usuario de la persona.'; gallery.close(); other.focus(); return; }
        assign(u, map()[u] === id ? '' : id);
      }
    }
  });

  const listBox = box('Personas con ascenso propio'), rows = el('div', 'assign-list');
  listBox.append(rows);
  panel.append(topBox, head, gallery.grid, listBox);

  function refresh() {
    picker.refresh();
    other.hidden = !picker.other;
    const u = user(), mine = nameOf(SCENES, map()[u]);
    const cfg = getConfig(), style = ['sequence', 'scenes'].includes(cfg.top3DisplayStyle) ? cfg.top3DisplayStyle : 'podium', lend = cfg.topSceneLend !== false;
    for (const [v, b] of styles) b.setAttribute('aria-pressed', String(v === style));
    lendIn.checked = lend;
    lendRow.hidden = style !== 'scenes';
    topNote.textContent = style === 'podium' ? 'Salen los tres juntos en el podio 3D de oro, plata y bronce.'
      : style === 'sequence' ? 'Sale la placa de cada puesto, una por una: 3, 2 y 1.'
        : `Sale el Ascenso de cada puesto (3, 2 y 1) con su TOP y sus puntos. ${lend ? 'A quien no tenga uno propio le toca una Placa de Estudio al azar, también con su TOP y sus puntos.' : 'Quien no tenga uno propio sale con su emblema clásico, también con su TOP y sus puntos.'} Los tres duran entre 35 y 45 segundos.`;
    state.textContent = !u ? 'Escribe su @usuario y luego toca «Asignar» en la animación que quieras.' : mine ? `${shown()} tiene «${mine}» (${partOf(map()[u])}). Toca otra para cambiarla, o la misma para quitarla.` : `${shown()} usa la animación normal. Toca «Asignar» en la que quieras darle.`;
    const known = new Map((getMvps() || []).map((m) => [personKey(m), m.nickname || m.username]));
    const entries = Object.entries(map()).filter(([, id]) => nameOf(SCENES, id));
    rows.replaceChildren(...(entries.length ? entries.map(([k, id]) => {
      const row = el('div', 'assign-row'), txt = el('div', 'assign-text');
      txt.append(el('strong', '', { textContent: known.get(k) || `@${k}` }), el('span', '', { textContent: `${nameOf(SCENES, id)} · ${partOf(id)}` }));
      const del = el('button', 'btn btn-ghost btn-sm', { type: 'button', textContent: 'Quitar' });
      del.setAttribute('aria-label', `Quitar el ascenso de ${known.get(k) || k}`);
      del.addEventListener('click', () => assign(k, ''));
      row.append(txt, del);
      return row;
    }) : [el('p', 'small-note', { textContent: 'Todavía nadie tiene un ascenso propio.' })]));
    gallery.paint();
  }
  refresh();
  return { open: gallery.open, close: gallery.close, refresh, get isOpen() { return gallery.isOpen; } };
}
