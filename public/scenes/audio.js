// Banda sonora de las Escenas MVP: una mezcla por diseño, con tema propio y grabaciones reales (fuentes en sound/CREDITOS.md)
// y pegada al reloj de la animación. Si la animación salta, se repite o se detiene, el sonido la sigue.
const KEEP = 3;      // mezclas en memoria: cada una ocupa unos 5 MB ya abierta
const DRIFT = 0.14;  // segundos de desfase que se toleran antes de recolocar el sonido
let ctx = null, out = null, now = null;
const tracks = new Map();

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  out = ctx.createGain();
  out.gain.value = 0.9;
  out.connect(ctx.destination);
  return ctx;
}

// El iPad solo deja sonar después de un toque: hay que llamarlo dentro del toque
export function unlockSceneAudio() {
  try { if (ensure() && ctx.state !== 'running') ctx.resume(); } catch { /* sin audio */ }
}

// Safari antiguo solo entiende decodeAudioData con funciones de respuesta
const decode = (data) => new Promise((ok, fail) => { const p = ctx.decodeAudioData(data, ok, fail); p?.catch?.(fail); });

export function loadTrack(id, url = `/scenes/sound/${id}.mp3`) {
  if (!ensure()) return Promise.resolve(null);
  let tr = tracks.get(id);
  if (tr) tracks.delete(id);
  else {
    tr = { buffer: null };
    tr.ready = fetch(url).then((r) => { if (!r.ok) throw new Error(`sonido ${r.status}`); return r.arrayBuffer(); }).then(decode).then((b) => { tr.buffer = b; return b; })
      .catch((err) => { tracks.delete(id); console.warn('[Escenas MVP] Sin sonido para', id, err); return null; });
  }
  tracks.set(id, tr);
  for (const old of tracks.keys()) { if (tracks.size <= KEEP) break; if (old !== now?.id) tracks.delete(old); }
  return tr.ready;
}

export function stopTrack(fade = 0.25) {
  if (!now) return;
  const { src, gain } = now, t = ctx.currentTime;
  now = null;
  try {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.02);
  } catch { /* ya había terminado */ }
}

// Segundo por el que va la música que está sonando (null si no suena)
export function trackTime(id) {
  return now?.id === id && ctx.state === 'running' ? ctx.currentTime - now.zero : null;
}

// Se llama en cada cuadro con el segundo exacto de la animación.
// loop { at, every, song }: la canción que se repite mientras la escena siga en pantalla (dura `song`, que son varios momentos fuertes seguidos)
export function syncTrack(id, t, on, loop = null) {
  if (!on || !ctx || ctx.state !== 'running') { stopTrack(0.12); return; }
  const buffer = tracks.get(id)?.buffer;
  if (!buffer) return;
  if (now?.id === id && Math.abs(ctx.currentTime - now.zero - t) < DRIFT) return;
  stopTrack(0.06);
  const dura = loop && (loop.song || loop.every), again = loop && buffer.duration >= loop.at + dura - 0.05, from = again && t >= loop.at + dura ? loop.at + ((t - loop.at) % dura) : t;
  if (t < 0 || from >= buffer.duration - 0.05) return;
  const src = ctx.createBufferSource(), gain = ctx.createGain(), at = ctx.currentTime;
  src.buffer = buffer;
  if (again) { src.loop = true; src.loopStart = loop.at; src.loopEnd = loop.at + dura; }
  gain.gain.setValueAtTime(t < 0.05 ? 1 : 0, at);
  gain.gain.linearRampToValueAtTime(1, at + 0.05);
  src.connect(gain);
  gain.connect(out);
  src.start(at, from);
  now = { id, src, gain, zero: at - t };
}

// Con la pantalla apagada o en otra pestaña la animación se congela: el sonido también
document.addEventListener('visibilitychange', () => { if (document.hidden) stopTrack(0.1); });
