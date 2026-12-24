/**
 * Asistente por Voz estilo Alexa ("Lays") v4 — Anti-Ruido, Solo Voz Humana y Cero Duplicados.
 *
 * v4 (la streamer habla mucho): Safari escribe "Lays" como "las", "les", "life"… que son palabras de cualquier
 * conversación. Esas solo cuentan si justo después viene un comando claro ("las top tap tap"); el comando tiene que
 * venir pegado a "Lays" (no en cualquier parte de la frase) y se revisan TODAS las veces que dijo "Lays", no solo la última.
 *
 * Mejoras clave v3:
 * 1. Solicita micrófono con Cancelación de Eco + Supresión de Ruido por hardware (echoCancellation,
 *    noiseSuppression, autoGainControl) para ignorar música del altavoz y escuchar solo voz humana.
 * 2. Deduplicación estricta por resultIndex + enfriamiento de 4.2s por comando para jamás disparar
 *    el mismo comando varias veces seguidas ("modo tecno" nunca se repite ni reinicia la canción).
 * 3. Modo Música Activa (`setMusicPlaying(true)`): exige coincidencia fuerte de palabra clave y
 *    filtro de confianza más estricto para que letras/beats de música nunca disparen comandos falsos.
 * 4. Arranque automático al abrir la página (y respaldo al primer toque en iPad/Safari).
 */

function normalizeSpeech(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,.;:()"'–—-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (!al) return bl;
  if (!bl) return al;
  const dp = new Array(bl + 1);
  for (let j = 0; j <= bl; j++) dp[j] = j;
  for (let i = 1; i <= al; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= bl; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[bl];
}

function isLaysFamily(word) {
  return ['lays', 'leis', 'lais', 'lice', 'lies', 'laiz', 'leiz'].includes(word);
}

/**
 * Detecta dónde corre la página: en iPad/iPhone la voz SOLO funciona en Safari normal
 * (no en la app del ícono de inicio ni en Chrome/Firefox para iPad).
 */
function detectVoiceEnvironment() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const ua = String(nav.userAgent || '');
  const isIPadOS = nav.platform === 'MacIntel' && Number(nav.maxTouchPoints || 0) > 1;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPadOS;
  let standalone = nav.standalone === true;
  try {
    standalone = standalone || window.matchMedia('(display-mode: standalone)').matches;
  } catch { /* noop */ }
  return {
    isIOS,
    isIOSHomeScreen: isIOS && standalone,
    isOtherIOSBrowser: isIOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua),
    isSecure: typeof window === 'undefined' || window.isSecureContext !== false
  };
}

// Mensajes claros para la persona que usa el iPad: qué falló y cómo arreglarlo
const VOICE_PROBLEMS = {
  insecure: {
    title: 'Página sin candado (no es https)',
    help: 'El micrófono solo funciona con https://. Abre la dirección de la página que empieza con https://.'
  },
  unsupported: {
    title: 'Este navegador no tiene reconocimiento de voz',
    help: 'En iPad usa Safari actualizado. En PC usa Chrome o Edge.'
  },
  'ios-home-screen': {
    title: 'Abierta desde el ícono de inicio',
    help: 'Apple no permite la voz en apps del ícono de inicio. Abre la misma dirección en Safari y toca este indicador.'
  },
  'ios-other-browser': {
    title: 'Este navegador no permite voz en iPad',
    help: 'Chrome y otros navegadores de iPad no tienen voz. Abre la página en Safari.'
  },
  'ios-dictation': {
    title: 'El iPad no deja usar la voz',
    help: 'Activa Ajustes › General › Teclado › Dictado (y Siri). Si la abriste desde el ícono de inicio, ábrela en Safari. Luego toca para reintentar.'
  },
  'mic-denied': {
    title: 'Permiso del micrófono negado',
    help: 'Safari: toca "aA" en la barra › Ajustes del sitio web › Micrófono › Permitir (o Ajustes › Safari › Micrófono). PC: candado de la barra › Micrófono › Permitir. Luego recarga.'
  },
  'no-mic': {
    title: 'No se pudo usar el micrófono',
    help: 'Otra app lo está usando (llamada, grabadora, TikTok en este mismo iPad) o no hay micrófono. Ciérrala y toca para reintentar.'
  },
  'needs-tap': {
    title: 'Toca aquí para conectar el micrófono',
    help: 'El navegador necesita un toque en la pantalla para encender la voz.'
  },
  'needs-tap-again': {
    title: 'Toca aquí para reconectar el micrófono',
    help: 'El navegador pausó el micrófono. Un toque lo vuelve a conectar.'
  }
};

function voiceProblem(code) {
  return { code, ...(VOICE_PROBLEMS[code] || { title: 'El micrófono falló', help: 'Toca para reintentar.' }) };
}

// Palabras de los comandos que se usan para validar lo que viene justo después de una palabra clave débil
const TOP_WORDS = new Set(['top', 'tops']);
const TECNO_WORDS = new Set(['tecno', 'techno', 'tekno', 'tecnico', 'tecnica', 'tectno', 'rave', 'reiv', 'reive', 'reibe']);
const OFF_WORDS = new Set(['quitar', 'quita', 'quitale', 'desactivar', 'desactiva', 'apagar', 'apaga', 'parar', 'detener', 'deten']);
// Comandos que pueden ser el principio de otro ("Lays quitar…" → "Lays quitar tecno"): con texto parcial se esperan 2 palabras más
const NEEDS_LOOKAHEAD = new Set(['club', 'next', 'power-off', 'power-on']);
// Solo se buscan palabras clave entre las últimas palabras oídas (Safari junta todo en una frase que crece sin parar)
const RECENT_WORDS = 14;
const STRONG_WINDOW = 6;
const WEAK_WINDOW = 5;
const ARMED_WINDOW = 4;
// "Lays top" partido o pegado por Safari (LIVE del 20-dic: "La Stop tap tap", "La Top Top Top", "Laptop Top Top", "Lato tap tap"):
// "la" y "le" son de cualquier frase, así que solo cuentan con "top" justo después y el comando muy cerca
const FUSED_WAKE_TOP = new Set([
  'laptop', 'laptops', 'lapto', 'leptop', 'lato', 'latop', 'lastop', 'lestop', 'laystop', 'leistop', 'laistop'
]);
const SPLIT_WAKE = new Set(['la', 'le']);
const STOP_AFTER_WAKE = new Set(['la', 'le', 'las', 'les', 'lays', 'leis', 'lais', 'lay', 'ley', 'lei', 'like', 'likes', 'light']);
const SPLIT_WINDOW = 3;
// Tiempo mínimo entre dos comandos distintos (una corrección rápida tarda más que esto en decirse)
const CORRECTION_MIN_MS = 600;
// iPad: tras un comando, si en este tiempo el micrófono no entregó nada, se reconecta (pudo quedar sordo con el sonido)
const AFTER_COMMAND_CHECK_MS = 2200;

function buildWakeConfig(wakeWord, extraAliases = '') {
  const clean = normalizeSpeech(wakeWord) || 'lays';
  const strong = new Set([clean]);
  const weak = new Set();
  const weakPairs = new Set();

  if (isLaysFamily(clean)) {
    // Formas en que se escribe "Lays" que NO son palabras del español: basta con oírlas
    for (const w of [
      'lays', 'leis', 'lais', 'lice', 'lies', 'laiz', 'leiz', 'lize',
      'lace', 'laze', 'laice', 'leice', 'leys', 'lasy', 'leisy',
      'laysi', 'lys', 'lase', 'laise', 'leise', 'lyce', 'lyse', 'lairs',
      'laes', 'laiss', 'leiss', 'blays', 'plays', 'place'
    ]) {
      strong.add(w);
    }
    // Formas que SÍ son palabras de una conversación ("las batallas", "les di regalo", "varias veces", "el live"):
    // solo valen si justo después viene "top", "modo tecno", "super fan"…
    for (const w of [
      'las', 'les', 'leyes', 'lay', 'lai', 'ley', 'lei', 'likes', 'like', 'lights', 'light', 'lites', 'lite',
      'life', 'laif', 'live', 'lives', 'luis', 'lewis', 'lisa', 'liz', 'ice', 'ais', 'eyes', 'nice', 'veces'
    ]) {
      weak.add(w);
    }
    for (const p of ['la is', 'la es', 'le is', 'le es']) weakPairs.add(p);
  }

  for (const part of String(extraAliases || '').split(/[,;]+/)) {
    const p = normalizeSpeech(part);
    if (p && p.length >= 2) {
      strong.add(p);
      weak.delete(p);
    }
  }

  return { clean, strong, weak, weakPairs, laysForms: isLaysFamily(clean) };
}

/**
 * Deshace los cortes raros de Safari antes de buscar "Lays": "laptop"/"lato" → "la top" y "la stop" → "la top"
 * (la "s" de "Lays" se pegó al "top"). Solo con la palabra clave "Lays".
 */
function rewriteWakeWords(words, laysForms) {
  if (!laysForms) return words;
  const out = [];
  for (const w of words) {
    if (FUSED_WAKE_TOP.has(w)) {
      out.push('la', 'top');
    } else if ((w === 'stop' || w === 'stops') && STOP_AFTER_WAKE.has(out[out.length - 1])) {
      out.push('top');
    } else {
      out.push(w);
    }
  }
  return out;
}

/** ¿Lo que viene justo después de una palabra clave débil ("las", "les", "life"…) es de verdad un comando? */
function weakFollowUpOk(w) {
  const [a, b, c] = w;
  if (!a) return false;
  if (TOP_WORDS.has(a)) return true;
  if (a === 'modo' && TECNO_WORDS.has(b)) return true;
  if (OFF_WORDS.has(a) && (TECNO_WORDS.has(b) || (b === 'modo' && TECNO_WORDS.has(c)))) return true;
  if (a === 'superfan' || a === 'superfans' || (a === 'super' && (b === 'fan' || b === 'fans'))) return true;
  if (a === 'club' || a === 'cancelar' || (a === 'volver' && b === 'al' && c === 'club')) return true;
  return false;
}

export class LaysVoiceAssistant {
  constructor({
    wakeWord = 'lays',
    extraAliases = '',
    defaultCount = 3,
    lang = 'es-MX',
    onCommand = null,
    onStatus = null,
    onTranscript = null,
    onArmed = null,
    onActivity = null
  } = {}) {
    this.wakeWord = wakeWord;
    this.extraAliases = extraAliases;
    this.defaultCount = defaultCount === 1 ? 1 : 3;
    this.lang = lang;
    this.onCommand = onCommand;
    this.onStatus = onStatus;
    this.onTranscript = onTranscript;
    this.onArmed = onArmed;
    this.onActivity = onActivity; // 'sound' cuando el micrófono oye algo, 'quiet' cuando vuelve el silencio

    this.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.env = detectVoiceEnvironment();
    this.state = 'idle';
    this.problem = null;
    this.everStarted = false; // el reconocimiento llegó a arrancar en esta sesión (el permiso está dado)
    this.startedFromGesture = false;
    this.recognition = null;
    this.active = false;
    this.musicPlaying = false;
    this.micPermissionGranted = false;
    this.voiceFilterStream = null;

    this.armedUntil = 0;
    this.armedTimer = null;
    this.restartTimer = null;

    this.lastCommandAt = 0;
    this.lastCommandSig = '';
    // Texto de cada resultado que ya disparó un comando. Safari (iPad) junta todo lo que se dice en UN solo
    // resultado que va creciendo: antes ese resultado quedaba bloqueado y ya no se oía ningún otro comando.
    this.handledText = new Map();
    this.lastChunkText = '';
    // Vigilante para Safari del iPad, que a veces deja de entregar texto sin avisar
    this.lastEventAt = 0;
    this.lastResultAt = 0;
    this.lastSpeechAt = 0;
    this.audioPlayedAt = 0;
    this.watchdogTimer = null;
    this.recycleTimer = null;
    this.onDiag = null; // (texto) => anota en el servidor qué le pasa a la voz
    this.lastChunkAt = 0;
    // Frases que ya no se deben volver a revisar en esta sesión del micrófono:
    // las anteriores al último comando (p. ej. el "Lays" que lo activó) y las terminadas que Chrome vuelve a mandar
    this.spentBefore = 0;
    this.finalSeen = new Map();
  }

  isSupported() {
    return Boolean(this.SpeechRecognition);
  }

  setConfig({ wakeWord, extraAliases, defaultCount } = {}) {
    if (typeof wakeWord === 'string' && wakeWord.trim()) {
      this.wakeWord = wakeWord.trim().toLowerCase();
    }
    if (typeof extraAliases === 'string') {
      this.extraAliases = extraAliases;
    }
    if (defaultCount === 1 || defaultCount === 3) {
      this.defaultCount = defaultCount;
    }
  }

  setMusicPlaying(playing) {
    this.musicPlaying = Boolean(playing);
  }

  emitStatus(state, detail = '', problem = null) {
    this.state = state;
    this.problem = problem;
    if (this.onStatus) this.onStatus({ state, detail, active: this.active, wakeWord: this.wakeWord, problem });
  }

  emitProblem(code, state = 'error') {
    const problem = voiceProblem(code);
    this.emitStatus(state, problem.title, problem);
    return problem;
  }

  /** Problemas que impiden la voz antes siquiera de intentarlo. */
  getBlockingProblem() {
    if (!this.env.isSecure) return 'insecure';
    if (!this.isSupported()) return this.env.isOtherIOSBrowser ? 'ios-other-browser' : 'unsupported';
    return null;
  }

  /** En iPad la voz solo puede arrancar con un toque: dejar el indicador pidiendo ese toque. */
  markNeedsTap() {
    if (this.active) return;
    const blocking = this.getBlockingProblem();
    if (blocking) {
      this.emitProblem(blocking, 'unsupported');
      return;
    }
    this.emitProblem('needs-tap', 'needs-tap');
  }

  /** ¿Conviene arrancar solo (sin toque)? En iPad/iPhone Safari lo bloquea, así que no. */
  canAutoStartWithoutTap() {
    return !this.env.isIOS;
  }

  /**
   * Solicita permiso de micrófono con Cancelación de Eco + Supresión de Ruido por hardware
   * (ayuda a que el sistema ignore la música del altavoz y escuche solo la voz humana).
   */
  async ensureMicPermission() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return true;
    }
    try {
      if (!this.voiceFilterStream) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: { ideal: true },
            noiseSuppression: { ideal: true },
            autoGainControl: { ideal: true },
            channelCount: 1
          }
        });
        this.voiceFilterStream = stream;
        this.micPermissionGranted = true;
      }
      return true;
    } catch (err) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        // Sin toque del usuario algunos navegadores lo niegan sin preguntar: pedir el toque en vez de culpar al permiso
        this.emitProblem(this.startedFromGesture ? 'mic-denied' : 'needs-tap', this.startedFromGesture ? 'error' : 'needs-tap');
        return false;
      }
      if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') {
        this.emitProblem('no-mic');
        return false;
      }
      // Si el navegador aún requiere gesto del usuario (ej. iPad Safari antes del primer toque)
      this.emitProblem('needs-tap', 'needs-tap');
      return false;
    }
  }

  releaseVoiceStream() {
    if (this.voiceFilterStream) {
      try {
        this.voiceFilterStream.getTracks().forEach((t) => t.stop());
      } catch { /* noop */ }
      this.voiceFilterStream = null;
    }
  }

  armWindow(ms = 6500) {
    const alreadyArmed = Date.now() < this.armedUntil;
    this.armedUntil = Date.now() + ms;
    if (this.armedTimer) clearTimeout(this.armedTimer);
    if (!alreadyArmed && this.onArmed) this.onArmed(true);
    this.emitStatus('armed', `¡"${this.wakeWord}" activa! Di tu comando…`);
    this.armedTimer = setTimeout(() => {
      this.armedUntil = 0;
      if (this.onArmed) this.onArmed(false);
      if (this.active) {
        this.emitStatus('listening', `En espera de "${this.wakeWord}" (solo voz)…`);
      }
    }, ms);
  }

  disarm() {
    const wasArmed = Date.now() < this.armedUntil;
    this.armedUntil = 0;
    if (this.armedTimer) {
      clearTimeout(this.armedTimer);
      this.armedTimer = null;
    }
    if (wasArmed && this.onArmed) this.onArmed(false);
  }

  /**
   * Enciende la voz. Llamar con { fromGesture: true } desde un toque/clic del usuario.
   * IMPORTANTE (iPad): no debe haber ningún `await` antes de `recognition.start()`, o Safari pierde el toque y lo bloquea.
   */
  async start({ fromGesture = false } = {}) {
    const blocking = this.getBlockingProblem();
    if (blocking) {
      this.emitProblem(blocking, 'unsupported');
      return false;
    }
    if (this.active) return true;
    this.startedFromGesture = Boolean(fromGesture);

    if (this.env.isIOS) {
      // iPad/iPhone: el propio reconocimiento de Safari pide el permiso del micrófono.
      // Se arranca YA, dentro del toque, y sin abrir otro stream de micrófono que compita por el audio del iPad.
      this.active = true;
      this.lastChunkText = '';
      this.handledText.clear();
      this.emitStatus('connecting', 'Conectando micrófono…');
      this.spawnRecognition();
      this.startWatchdog();
      return true;
    }

    if (this.starting) return false; // ya se está pidiendo el micrófono (dos toques seguidos)
    this.starting = true;
    this.emitStatus('connecting', 'Conectando micrófono…');
    let granted = false;
    try {
      granted = await this.ensureMicPermission();
    } finally {
      this.starting = false;
    }
    if (!granted) return false;
    if (this.active) return true;

    this.active = true;
    this.lastChunkText = '';
    this.handledText.clear();
    this.spawnRecognition();
    this.startWatchdog();
    return true;
  }

  /** La página va a sonar (efecto, campana, música): en iPad eso puede dejar sordo al reconocimiento. */
  noteAudioPlayback() {
    this.audioPlayedAt = Date.now();
  }

  /** Cierra el reconocimiento actual y abre uno nuevo (la ventana de "Lays activada" se mantiene). */
  recycle(reason = '', delayMs = 0) {
    if (!this.active) return;
    if (this.recycleTimer) clearTimeout(this.recycleTimer);
    this.recycleTimer = setTimeout(() => {
      this.recycleTimer = null;
      if (!this.active) return;
      if (this.onDiag) this.onDiag(`reconectando el micrófono (${reason})`);
      const old = this.recognition;
      this.recognition = null;
      if (old) {
        try {
          old.onend = null;
          old.onerror = null;
          old.onresult = null;
          old.abort();
        } catch { /* noop */ }
      }
      this.handledText.clear();
      this.lastEventAt = Date.now();
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 300);
    }, delayMs);
  }

  /** Solo en iPad/iPhone: Safari puede quedarse "escuchando" sin entregar nada; si pasa, se reconecta solo. */
  startWatchdog() {
    if (this.watchdogTimer || !this.env.isIOS) return;
    this.watchdogTimer = setInterval(() => {
      if (!this.active || !this.recognition || this.recycleTimer) return;
      const now = Date.now();
      // 1) Sonó algo de la página y desde entonces el reconocimiento no dio ninguna señal
      if (this.audioPlayedAt > this.lastEventAt && now - this.audioPlayedAt > 3500) {
        this.recycle('después de un sonido de la página');
        return;
      }
      // 2) Oyó a alguien hablar pero en 8 s no llegó ningún texto
      if (!this.musicPlaying && this.lastSpeechAt > this.lastResultAt && now - this.lastSpeechAt > 8000 && now - this.lastResultAt > 8000) {
        this.recycle('oyó voz pero no entregó texto');
        return;
      }
      // 3) Mucho rato sin ninguna señal del micrófono
      if (now - this.lastEventAt > 20000) this.recycle('20 s sin señales');
    }, 2000);
  }

  stopWatchdog() {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = null;
    if (this.recycleTimer) clearTimeout(this.recycleTimer);
    this.recycleTimer = null;
  }

  /** Traduce un error del reconocimiento a un problema entendible según el dispositivo. */
  describeDeniedError(err) {
    if (this.everStarted && err === 'not-allowed') return { code: 'needs-tap-again', state: 'needs-tap' };
    if (this.env.isIOSHomeScreen) return { code: 'ios-home-screen', state: 'error' };
    if (this.env.isOtherIOSBrowser) return { code: 'ios-other-browser', state: 'error' };
    if (!this.startedFromGesture) return { code: 'needs-tap', state: 'needs-tap' };
    if (err === 'service-not-allowed' && this.env.isIOS) return { code: 'ios-dictation', state: 'error' };
    return { code: 'mic-denied', state: 'error' };
  }

  stop() {
    this.active = false;
    this.stopWatchdog();
    if (this.afterCommandTimer) clearTimeout(this.afterCommandTimer);
    this.afterCommandTimer = null;
    this.disarm();
    this.lastChunkText = '';
    this.handledText.clear();
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.stop();
      } catch { /* noop */ }
      this.recognition = null;
    }
    this.releaseVoiceStream();
    this.emitStatus('idle', 'Control por voz apagado');
  }

  spawnRecognition() {
    if (!this.active || !this.SpeechRecognition) return;
    if (this.recognition) {
      try { this.recognition.stop(); } catch { /* noop */ }
      this.recognition = null;
    }

    const rec = new this.SpeechRecognition();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 4;
    this.handledText.clear();
    this.spentBefore = 0;
    this.finalSeen.clear();

    rec.onstart = () => {
      this.everStarted = true;
      this.lastEventAt = Date.now();
      this.lastResultAt = Date.now();
      if (Date.now() >= this.armedUntil) {
        this.emitStatus('listening', `En espera de "${this.wakeWord}" (solo voz)…`);
      }
    };

    // Señales de que el micrófono SÍ está oyendo (para el indicador visual)
    const activity = (kind) => () => {
      if (this.recognition !== rec) return;
      this.lastEventAt = Date.now();
      if (this.onActivity) this.onActivity(kind);
    };
    rec.onaudiostart = () => {
      if (this.recognition === rec) this.lastEventAt = Date.now();
    };
    rec.onsoundstart = activity('sound');
    rec.onspeechstart = () => {
      if (this.recognition !== rec) return;
      this.lastSpeechAt = Date.now();
      activity('sound')();
    };
    rec.onspeechend = activity('quiet');
    rec.onsoundend = activity('quiet');

    rec.onresult = (event) => {
      const now = Date.now();
      this.lastEventAt = now;
      this.lastResultAt = now;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const isFinal = Boolean(res.isFinal);
        const topConfidence = Number(res[0]?.confidence || 0);

        // Frases de ANTES del último comando (el "Lays" que lo activó): ya se usaron. Antes se volvían a leer,
        // "Lays" quedaba activa sola otra vez y el comando se repetía a los pocos segundos sin decir nada.
        if (i < this.spentBefore) continue;
        // Chrome (PC) vuelve a mandar las frases ya terminadas junto con cada frase nueva: se revisan una sola vez
        const finalText = isFinal ? String(res[0]?.transcript || '').trim() : '';
        if (isFinal && this.finalSeen.get(i) === finalText) continue;
        if (isFinal) this.finalSeen.set(i, finalText);

        // Cuando es resultado final con confianza explícita muy baja (música/ruido de fondo), ignorar!
        const minConf = this.musicPlaying ? 0.58 : 0.40;
        if (isFinal && topConfidence > 0 && topConfidence < minConf) {
          continue;
        }

        const candidates = [];
        for (let k = 0; k < Math.min(4, res.length); k++) {
          const t = (res[k]?.transcript || '').trim();
          const c = Number(res[k]?.confidence || 0);
          if (t && (!isFinal || c === 0 || c >= minConf)) {
            candidates.push(t);
          }
        }
        // Si con este resultado ya se ejecutó un comando, solo cuenta lo que se dijo DESPUÉS
        // (Safari sigue alargando el mismo resultado: "lays top batalla … lays top donadores")
        const consumed = this.handledText.get(i) || '';
        const fullTop = normalizeSpeech(candidates[0] || '');
        const fresh = consumed
          ? candidates
              .map((t) => {
                const n = normalizeSpeech(t);
                return n.startsWith(consumed) ? n.slice(consumed.length).trim() : n;
              })
              .filter(Boolean)
          : candidates;
        if (consumed && fullTop === consumed) continue;
        const primary = fresh[0] || '';
        if (!primary) continue;

        const combinedCandidates = fresh.map((text) => ({ text, allowArmed: true }));
        if (this.lastChunkText && now - this.lastChunkAt < 3200) {
          combinedCandidates.push({ text: `${this.lastChunkText} ${primary}`, allowArmed: false });
        }

        let matchedSomething = false;
        for (const { text, allowArmed } of combinedCandidates) {
          if (this.processTranscript(text, isFinal, { allowArmed })) {
            matchedSomething = true;
            this.handledText.set(i, fullTop);
            this.spentBefore = Math.max(this.spentBefore, i);
            this.lastChunkText = '';
            break;
          }
        }

        if (!matchedSomething && isFinal) {
          this.lastChunkText = primary;
          this.lastChunkAt = now;
        }

        if (this.onTranscript) {
          this.onTranscript(primary, isFinal, Date.now() < this.armedUntil || matchedSomething);
        }
      }
    };

    rec.onerror = (event) => {
      const err = event?.error || 'unknown';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.active = false;
        this.disarm();
        this.releaseVoiceStream();
        const { code, state } = this.describeDeniedError(err);
        this.emitProblem(code, state);
        return;
      }
      if (err === 'audio-capture') {
        this.active = false;
        this.disarm();
        this.releaseVoiceStream();
        this.emitProblem('no-mic');
        return;
      }
      // 'no-speech', 'aborted', 'network': pasajeros, onend vuelve a arrancar el reconocimiento
    };

    rec.onend = () => {
      if (!this.active) return;
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 260);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 700);
    }
  }

  /** Las palabras de un texto ya normalizado, con los cortes raros de "Lays top" arreglados. */
  wakeWords(normText) {
    const words = String(normText || '').split(' ').filter(Boolean);
    return rewriteWakeWords(words, isLaysFamily(normalizeSpeech(this.wakeWord) || 'lays'));
  }

  /** Todas las veces que aparece la palabra clave (fuerte o débil) entre las últimas palabras oídas. */
  findWakeHits(words) {
    const { clean, strong, weak, weakPairs, laysForms } = buildWakeConfig(this.wakeWord, this.extraAliases);
    const multi = [...strong].filter((p) => p.includes(' '));
    const hits = [];
    const from = Math.max(0, words.length - RECENT_WORDS);
    for (let i = from; i < words.length; i++) {
      const w = words[i];
      const pair = i + 1 < words.length ? `${w} ${words[i + 1]}` : '';
      const phrase = multi.find((p) => words.slice(i, i + p.split(' ').length).join(' ') === p);
      if (phrase) {
        hits.push({ at: i, next: i + phrase.split(' ').length, strength: 'strong' });
      } else if (strong.has(w)) {
        hits.push({ at: i, next: i + 1, strength: 'strong' });
      } else if (pair && weakPairs.has(pair)) {
        hits.push({ at: i, next: i + 2, strength: 'weak' });
        i++;
      } else if (laysForms && SPLIT_WAKE.has(w) && TOP_WORDS.has(words[i + 1])) {
        // "La top tap tap" = "Lays top tap tap" partido por Safari: solo vale con el comando enseguida
        hits.push({ at: i, next: i + 1, strength: 'weak', split: true });
      } else if (weak.has(w) || (clean.length >= 4 && Math.abs(w.length - clean.length) <= 1 && levenshtein(w, clean) <= 1)) {
        // Parecidas a la palabra clave por una letra ("las" ↔ "lays"): débiles
        hits.push({ at: i, next: i + 1, strength: 'weak' });
      }
    }
    return hits;
  }

  /**
   * El comando tiene que empezar JUSTO después de la palabra clave: se prueba palabra por palabra
   * y gana la primera intención que aparece ("top donadores de la batalla" → donadores).
   * Devuelve la intención, { pending: true } si con texto parcial aún puede cambiar, o null.
   */
  firstIntent(words, isFinal) {
    for (let j = 1; j <= words.length; j++) {
      const intent = this.parseIntent(words.slice(0, j).join(' '));
      if (!intent) continue;
      if (NEEDS_LOOKAHEAD.has(intent.action)) {
        const ahead = Math.min(j + 2, words.length);
        if (ahead < j + 2 && !isFinal) return { pending: true };
        return this.parseIntent(words.slice(0, ahead).join(' ')) || intent;
      }
      return intent;
    }
    return null;
  }

  /**
   * Busca "Lays" + comando en lo último que se oyó.
   * → { intent } si hay comando, { arm, armMs } si dijo "Lays" sola (esperar el comando), o null.
   */
  matchCommand(normText, isFinal) {
    const words = this.wakeWords(normText);
    if (!words.length) return null;
    const hits = this.findWakeHits(words);
    let arm = null;
    // De la más reciente a la más antigua: si una no trae comando se prueba la anterior
    for (let h = hits.length - 1; h >= 0; h--) {
      const hit = hits[h];
      const stop = h + 1 < hits.length ? hits[h + 1].at : words.length;
      const after = words.slice(hit.next, stop);
      if (hit.strength === 'weak') {
        if (!weakFollowUpOk(after)) continue;
        const intent = this.firstIntent(after.slice(0, hit.split ? SPLIT_WINDOW : WEAK_WINDOW), isFinal);
        if (intent?.pending) return null;
        if (intent) return { intent };
        // "las top" y nada más todavía: esperar el resto un momento ("la top"/"laptop" solos no: son palabras normales)
        if (!arm && !hit.split && after.length === 1 && TOP_WORDS.has(after[0])) arm = { armMs: 4500 };
        continue;
      }
      const intent = this.firstIntent(after.slice(0, STRONG_WINDOW), isFinal);
      if (intent?.pending) return null;
      if (intent) return { intent };
      // "Lays" sola (o "Lays top"): esperar el comando
      if (!arm && after.length <= 2) arm = { armMs: after.length ? 5500 : 6500 };
    }
    return arm ? { arm: true, armMs: arm.armMs } : null;
  }

  parseIntent(commandText) {
    const t = normalizeSpeech(commandText);
    if (!t) return null;

    const simulate = /\b(prueba|probar|simula|simular|demo|ejemplo|test)\b/.test(t);

    let count = this.defaultCount;
    if (/\b(top\s*1|top\s*uno|numero\s*1|numero\s*uno|primer\s*lugar|solo\s*uno|el\s*mejor|la\s*mejor|un\s*solo)\b/.test(t)) {
      count = 1;
    } else if (/\b(top\s*3|top\s*tres|los\s*3|los\s*tres|tres\s*primeros|podio|top\s*donadores)\b/.test(t)) {
      count = 3;
    }

    // 0. MODO TECNO / RAVE (@drive:o + música + láseres club)
    if (/\b(tecno|techno|tekno|tecnico|tecnica|tectno|rave|reiv|reive|reibe|fiesta|discoteca|drive)\b/.test(t)) {
      if (/\b(quitar|quita|desactivar|desactiva|apagar|apaga|salir|parar|para|detener|deten|sin|off|normal|cerrar)\b/.test(t)) {
        return { action: 'techno-off', count: 1, simulate: false, label: 'Desactivar Modo Tecno' };
      }
      return { action: 'techno-on', count: 1, simulate: false, label: '⚡ MODO TECNO / RAVE' };
    }
    if (/\b(apagar\s*musica|quitar\s*musica|parar\s*musica|silenciar\s*musica|quita\s*la\s*musica)\b/.test(t)) {
      return { action: 'techno-off', count: 1, simulate: false, label: 'Desactivar Modo Tecno' };
    }

    // 1. Batalla PK
    if (/\b(batalla|batallas|pk|peka|p\s*k|pelea|duelo|versus|vs)\b/.test(t)) {
      return { action: 'battle', count, simulate, label: count === 1 ? 'MVP #1 Batalla' : 'Top 3 Batalla (3 → 2 → 1)' };
    }
    // 2. Top Donadores / Regalos
    if (/\b(donador|donadores|donacion|donaciones|dona|regalo|regalos|monedas|diamantes|gasto|gastador)\b/.test(t)) {
      return { action: 'donors', count, simulate, label: count === 1 ? 'Top #1 Donador' : 'Top 3 Donadores (3 → 2 → 1)' };
    }
    // 3. Top Tap Tap / Likes
    if (/\b(tap|taps|taptap|tapa|tapas|tab|tabs|like|likes|me\s*gusta|corazones|corazon)\b/.test(t) || /\btop\s+top\b/.test(t)) {
      return { action: 'taptap', count, simulate, label: count === 1 ? 'Top #1 Tap Tap' : 'Top 3 Tap Tap (3 → 2 → 1)' };
    }
    // 4. Top Más Activo del Chat
    if (/\b(chat|activo|activa|activos|chateador|mensajes|comentarios|habla|hablador)\b/.test(t)) {
      return { action: 'chat', count, simulate, label: count === 1 ? 'Top #1 Chat' : 'Top 3 Chat (3 → 2 → 1)' };
    }
    // 5. Super Fan / Suscriptor
    if (/\b(super\s*fan|superfan|suscriptor|suscriptores|suscripcion)\b/.test(t)) {
      const isSuper = /\b(super\s*fan|superfan)\b/.test(t);
      return { action: isSuper ? 'superfan' : 'subscriber', count: 1, simulate, label: isSuper ? 'Super Fan' : 'Suscriptor' };
    }
    // 6. Volver al Club de Fans / Desactivar ranking
    if (/\b(club|normal|volver|regresar|quitar|desactivar|cerrar|terminar|cancelar|cancela|fans|mvp|mvps|carrusel)\b/.test(t)) {
      return { action: 'club', count: 3, simulate: false, label: 'Volver al Club de Fans' };
    }
    // 7. Siguiente MVP
    if (/\b(siguiente|cambiar|pasa|otro|otra)\b/.test(t)) {
      return { action: 'next', count: 1, simulate: false, label: 'Siguiente MVP' };
    }
    // 8. Encender / Apagar
    if (/\b(apagar|apagate|dormir|suspender)\b/.test(t)) {
      return { action: 'power-off', count: 1, simulate: false, label: 'Apagar pantalla' };
    }
    if (/\b(encender|prender|despertar)\b/.test(t)) {
      return { action: 'power-on', count: 1, simulate: false, label: 'Encender pantalla' };
    }

    return null;
  }

  /**
   * allowArmed=false: el texto lleva pegada la frase ANTERIOR (la que se dijo antes de "Lays"). Ahí solo vale
   * "Lays" + comando; si no, una palabra dicha antes de llamarla ("…donadores. Light top…") disparaba el comando.
   */
  processTranscript(rawText, isFinal, { allowArmed = true } = {}) {
    const norm = normalizeSpeech(rawText);
    if (!norm) return false;

    const isArmed = Date.now() < this.armedUntil;
    const found = this.matchCommand(norm, isFinal);
    let intent = found?.intent || null;

    if (!intent && isArmed && allowArmed) {
      // Ya dijo "Lays" hace un momento: el comando tiene que ser lo primero que dice después
      // (lo que sigue a la última "Lays" de esta frase, o el principio de una frase nueva)
      const words = this.wakeWords(norm);
      const strongHits = this.findWakeHits(words).filter((x) => x.strength === 'strong');
      const tail = strongHits.length ? words.slice(strongHits[strongHits.length - 1].next) : words;
      const armedIntent = this.firstIntent(tail.slice(0, ARMED_WINDOW), isFinal);
      if (armedIntent?.pending) return false;
      intent = armedIntent;
    }

    if (!intent) {
      if (found?.arm && (isFinal || !isArmed)) this.armWindow(found.armMs);
      return false;
    }

    // El MISMO comando no se repite en 4.5 s (Safari corrige el texto y lo vuelve a mandar).
    // Uno DISTINTO con un "Lays" nuevo es una corrección ("Lays top batalla… no, Lays top donadores"):
    // reemplaza al anterior enseguida. Solo se espera un instante para que no salgan dos de un mismo texto.
    const sig = `${intent.action}:${intent.count}:${intent.simulate}`;
    const now = Date.now();
    if (now - this.lastCommandAt < 4500 && sig === this.lastCommandSig) {
      return true;
    }
    if (now - this.lastCommandAt < CORRECTION_MIN_MS) {
      return false; // sin marcarlo como usado: si de verdad es una corrección, sale con el siguiente texto
    }

    this.lastCommandAt = now;
    this.lastCommandSig = sig;
    this.disarm();
    this.emitStatus('triggered', `⚡ Ejecutado: ${intent.label}`);
    setTimeout(() => {
      if (this.active && Date.now() >= this.armedUntil) {
        this.emitStatus('listening', `En espera de "${this.wakeWord}" (solo voz)…`);
      }
    }, 2400);

    if (this.onCommand) {
      this.onCommand({ ...intent, rawText });
    }
    if (this.onDiag) this.onDiag(`comando: ${intent.label} ← "${String(rawText).slice(0, 60)}"`);
    if (this.env.isIOS) this.checkHearingAfterCommand(now);
    return true;
  }

  /**
   * iPad: el sonido de confirmación puede dejar sordo al reconocimiento de Safari. Antes se reconectaba SIEMPRE
   * a los 1.8 s y en ese medio segundo se perdía lo que ella dijera (por ejemplo, la corrección del comando).
   * Ahora solo se reconecta si desde el comando no llegó ningún texto; si la sigue oyendo, no se toca.
   */
  checkHearingAfterCommand(commandAt) {
    if (this.afterCommandTimer) clearTimeout(this.afterCommandTimer);
    this.afterCommandTimer = setTimeout(() => {
      this.afterCommandTimer = null;
      if (!this.active || this.lastCommandAt !== commandAt) return;
      if (this.lastResultAt > commandAt) return; // sigue entregando texto: está oyendo bien
      this.recycle('sin texto después de un comando');
    }, AFTER_COMMAND_CHECK_MS);
  }
}
