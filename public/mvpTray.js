// Pestaña «MVP» de la pantalla: abre la lista de MVP con el emblema de su Ascenso; al tocar a alguien, su Ascenso (o una Placa de Estudio, si no tiene) sale en el LIVE.
import { SCENES } from './scenes/catalog.js';
import { PLATES } from './studio/catalog.js';
import { personKey } from './studio/handles.js';
import { setImage } from './assets.js';

const el = (tag, cls = '', props = {}) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, props);

// Hueco de la foto en la miniatura de cada diseño: centro, ancho y alto en % (la miniatura es de 384×512)
const HOLES = {
  fenix: { x: 51.2, y: 47.6, w: 35.6, h: 24, heart: true },
  leon: { x: 49.2, y: 44.2, w: 35.4 },
  dragon: { x: 51, y: 50.9, w: 40.4 },
  mariposa: { x: 50.4, y: 39.8, w: 34, h: 32.6 },
  hielo: { x: 51.1, y: 40.4, w: 43.6, h: 28, heart: true, zoom: 1.22, from: 14 }, // su nombre va arriba: se recorta
  ronin: { x: 50.5, y: 42, w: 57.6 },
  oceano: { x: 50.6, y: 39.4, w: 45.4 },
  libro: { x: 50.7, y: 40.4, w: 43 },
  moneda: { x: 49.2, y: 35.8, w: 46.4 },
  estrellas: { x: 52.4, y: 40.8, w: 55 },
  rosa: { x: 72.8, y: 39.2, w: 36.6, h: 43.4, r: '6% 6% 0 0', rot: 3.3 },
  otaku: { x: 72.8, y: 33.8, w: 48.2, h: 44.6, r: '0', rot: 0.6, zoom: 1.04 },
  pirata: { x: 51, y: 40.8, w: 49.4, h: 27.6, r: '0', zoom: 1.27 },
  bano: { x: 49.1, y: 39.9, w: 44.6, h: 33.4, zoom: 1.05 },
  cuervos: { x: 50.7, y: 37, w: 51, zoom: 1.07 },
  neon: { x: 50.3, y: 39.2, w: 55.4, h: 35.6, r: '3%', zoom: 1.09 },
  pixel: { x: 50, y: 30.7, w: 55, h: 41.6, r: '0', zoom: 1.37, from: 2 },
  agujero: { x: 49.5, y: 35.5, w: 53, zoom: 1.03 },
  muertos: { x: 50.4, y: 39.6, w: 43.4, h: 30, heart: true, zoom: 1.11 },
  futbol: { x: 50.5, y: 35.3, w: 38.4, h: 29.8, r: '3% 3% 50% 50% / 3% 3% 60% 60%' },
  garra: { x: 50.9, y: 35.9, w: 48, zoom: 1.11 },
  faraon: { x: 49.9, y: 33.6, w: 40.2, zoom: 1.17 },
  drift: { x: 49.6, y: 28.4, w: 53, h: 33, r: '50% 50% 46% 46%', zoom: 1.11 }
};
const PIC_RATIO = 0.96; // alto / ancho del recorte: deja fuera el nombre de muestra que trae la miniatura

const HEART = (() => {
  const pts = Array.from({ length: 60 }, (_, i) => {
    const t = (i / 60) * Math.PI * 2;
    return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  });
  const span = (k) => { const v = pts.map((p) => p[k]), lo = Math.min(...v); return [lo, Math.max(...v) - lo]; };
  const [x0, w] = span(0), [y0, h] = span(1);
  return `polygon(${pts.map(([x, y]) => `${(((x - x0) / w) * 100).toFixed(1)}% ${(((y - y0) / h) * 100).toFixed(1)}%`).join(',')})`;
})();

const nameOf = (m) => String(m.nickname || m.username || 'MVP').trim() || 'MVP';

function photo(m) {
  const box = el('span', 'mt-photo');
  const letter = () => box.replaceChildren(el('b', '', { textContent: (Array.from(nameOf(m))[0] || 'M').toUpperCase() }));
  if (!m.avatarUrl) { letter(); return box; }
  const img = el('img', '', { alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', letter);
  img.src = m.avatarUrl;
  box.append(img);
  return box;
}

function picture(m, sceneId) {
  const pic = el('span', 'mt-pic'), ph = photo(m), hole = HOLES[sceneId];
  if (!hole) { pic.classList.add('is-plain'); pic.append(ph); return pic; }
  const art = el('span', 'mt-art'), zoom = hole.zoom || 1;
  Object.assign(art.style, { width: `${zoom * 100}%`, left: `${(1 - zoom) * 50}%`, top: `${-((hole.from || 0) * zoom * (512 / 384)) / PIC_RATIO}%` });
  Object.assign(ph.style, { left: `${hole.x}%`, top: `${hole.y}%`, width: `${hole.w}%`, height: `${hole.h || hole.w * 0.75}%` });
  if (hole.r) ph.style.borderRadius = hole.r;
  if (hole.rot) ph.style.transform = `translate(-50%, -50%) rotate(${hole.rot}deg)`;
  if (hole.heart) { ph.style.borderRadius = '0'; ph.style.webkitClipPath = ph.style.clipPath = HEART; }
  art.append(setImage(el('img', 'mt-thumb', { alt: '', loading: 'lazy', width: 384, height: 512 }), `/scenes/thumbs/${sceneId}.webp`), ph);
  pic.append(art);
  return pic;
}

/** `show(mvp)` pide que salga en el LIVE y devuelve { ok, message, wait }. */
export function initMvpTray({ getMvps, getConfig, show, onChange }) {
  const tab = el('button', 'mvp-tab', { type: 'button', title: 'Mostrar a un MVP en la pantalla' });
  tab.setAttribute('aria-label', 'Abrir la lista de MVP');
  tab.setAttribute('aria-expanded', 'false');
  tab.setAttribute('aria-controls', 'mvp-tray');
  tab.append(el('span', 'mvp-tab-icon', { textContent: '👑' }), el('span', 'mvp-tab-text', { textContent: 'MVP' }));

  const tray = el('aside', 'mvp-tray', { id: 'mvp-tray', hidden: true });
  tray.setAttribute('role', 'dialog');
  tray.setAttribute('aria-label', 'MVP y sus Ascensos');
  const head = el('div', 'mt-head'), close = el('button', 'hud-btn mt-close', { type: 'button', textContent: '✕' });
  close.setAttribute('aria-label', 'Cerrar');
  head.append(el('h2', '', { textContent: '👑 MVP del club' }), close);
  const note = el('p', 'mt-note');
  note.setAttribute('role', 'status');
  const grid = el('div', 'mt-grid');
  const change = el('button', 'btn btn-ghost btn-sm mt-change', { type: 'button', textContent: '✨ Cambiar el Ascenso de alguien' });
  tray.append(head, note, grid, change);
  document.body.append(tab, tray);

  const HINT = 'Toca a alguien y su animación sale en la pantalla.';
  let busy = false, signature = '', closeTimer = null;
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('is-bad', bad); };

  function render() {
    if (tray.hidden) return;
    const cfg = getConfig(), list = getMvps(), lend = cfg.topSceneLend !== false;
    const rows = list.map((m) => {
      const own = (items, map) => items.find((x) => x.id === (map || {})[personKey(m)]), scene = own(SCENES, cfg.levelScenes);
      return { m, scene, what: scene ? scene.name : !lend ? 'Emblema clásico' : own(PLATES, cfg.mvpPlates)?.name || 'Placa al azar' };
    });
    // Solo se vuelve a dibujar si cambió algo que se ve: así la lista no salta mientras se busca a alguien
    const next = JSON.stringify(rows.map(({ m, scene, what }) => [m.id, nameOf(m), m.level, m.avatarUrl, scene?.id, what]));
    if (next === signature) return;
    signature = next;
    grid.replaceChildren(...rows.map(({ m, scene, what }) => {
      const card = el('button', 'mt-card', { type: 'button' }), info = el('span', 'mt-info');
      info.append(el('strong', '', { textContent: nameOf(m) }), el('span', '', { textContent: `Nv. ${m.level} · ${what}` }));
      card.append(picture(m, scene?.id), info);
      card.addEventListener('click', () => pick(m, card));
      return card;
    }));
    if (!rows.length) grid.append(el('p', 'mt-empty', { textContent: 'Todavía no hay MVP en la lista. Se agregan solos en tu LIVE o desde Studio › MVPs.' }));
  }

  async function pick(m, card) {
    if (busy) return;
    busy = true;
    card.classList.add('is-busy');
    say(`Mostrando a ${nameOf(m)}…`);
    const r = await show(m).catch(() => ({ ok: false, message: 'Sin conexión con el servidor. Prueba otra vez.' }));
    busy = false;
    card.classList.remove('is-busy');
    if (!r.ok) { say(r.message || 'No se pudo mostrar.', true); return; }
    if (r.message) say(r.message);
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => toggle(false), r.message ? 1800 : 0);
  }

  function toggle(on) {
    clearTimeout(closeTimer);
    if (on === !tray.hidden) return;
    const hadFocus = tray.contains(document.activeElement);
    tray.hidden = !on;
    tab.classList.toggle('is-open', on);
    tab.setAttribute('aria-expanded', String(on));
    if (on) { say(HINT); render(); close.focus({ preventScroll: true }); } else if (hadFocus) tab.focus({ preventScroll: true });
  }

  tab.addEventListener('click', () => toggle(tray.hidden));
  close.addEventListener('click', () => toggle(false));
  change.addEventListener('click', () => { toggle(false); onChange(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
  document.addEventListener('pointerdown', (e) => { if (!tray.hidden && !busy && !tray.contains(e.target) && !tab.contains(e.target)) toggle(false); });

  return { refresh: render, close: () => toggle(false) };
}
