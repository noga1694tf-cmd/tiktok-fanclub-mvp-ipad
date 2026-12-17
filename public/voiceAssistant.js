/**
 * Asistente por Voz estilo Alexa ("Lays") usando Web Speech API nativa del navegador.
 * 100% gratis, sin API keys externas, funciona en Chrome/Edge (PC/Android) y Safari (iPad/iOS sobre HTTPS).
 *
 * Ejemplos de comandos:
 * - "Lays, top donador" / "Lays, top 3 donadores" / "Lays, top 1 donador"
 * - "Lays, top tap tap" / "Lays, top likes"
 * - "Lays, top chat" / "Lays, más activo"
 * - "Lays, top batalla" / "Lays, batalla"
 * - "Lays, volver al club" / "Lays, club" / "Lays, normal" / "Lays, desactivar"
 * - "Lays, prueba batalla" / "Lays, prueba top donadores" (modo demo por voz!)
 */

function normalizeSpeech(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,.;:()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildWakeAliases(wakeWord) {
  const clean = normalizeSpeech(wakeWord) || 'lays';
  const set = new Set([clean]);
  if (clean === 'lays' || clean === 'leis' || clean === 'lais') {
    for (const alias of [
      'lays', 'leis', 'lais', 'leiz', 'laiz', 'lace', 'laze',
      'leyes', 'leis', 'laice', 'lase', 'leice', 'leys', 'lasy', 'leisy'
    ]) {
      set.add(alias);
    }
  }
  return Array.from(set);
}

export class LaysVoiceAssistant {
  constructor({
    wakeWord = 'lays',
    defaultCount = 3,
    lang = 'es-MX',
    onCommand = null,
    onStatus = null,
    onTranscript = null,
    onArmed = null
  } = {}) {
    this.wakeWord = wakeWord;
    this.defaultCount = defaultCount === 1 ? 1 : 3;
    this.lang = lang;
    this.onCommand = onCommand;
    this.onStatus = onStatus;
    this.onTranscript = onTranscript;
    this.onArmed = onArmed;

    this.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.recognition = null;
    this.active = false;
    this.armedUntil = 0;
    this.armedTimer = null;
    this.restartTimer = null;
    this.lastCommandAt = 0;
    this.lastCommandSig = '';
  }

  isSupported() {
    return Boolean(this.SpeechRecognition);
  }

  setConfig({ wakeWord, defaultCount } = {}) {
    if (typeof wakeWord === 'string' && wakeWord.trim()) {
      this.wakeWord = wakeWord.trim().toLowerCase();
    }
    if (defaultCount === 1 || defaultCount === 3) {
      this.defaultCount = defaultCount;
    }
  }

  emitStatus(state, detail = '') {
    if (this.onStatus) this.onStatus({ state, detail, active: this.active, wakeWord: this.wakeWord });
  }

  armWindow(ms = 6000) {
    this.armedUntil = Date.now() + ms;
    if (this.armedTimer) clearTimeout(this.armedTimer);
    if (this.onArmed) this.onArmed(true);
    this.emitStatus('armed', `¡Te escucho! Di tu comando…`);
    this.armedTimer = setTimeout(() => {
      this.armedUntil = 0;
      if (this.onArmed) this.onArmed(false);
      if (this.active) {
        this.emitStatus('listening', `Escuchando "${this.wakeWord}"…`);
      }
    }, ms);
  }

  disarm() {
    this.armedUntil = 0;
    if (this.armedTimer) {
      clearTimeout(this.armedTimer);
      this.armedTimer = null;
    }
    if (this.onArmed) this.onArmed(false);
  }

  start() {
    if (!this.isSupported()) {
      this.emitStatus('unsupported', 'Este navegador no soporta reconocimiento de voz. Usa Chrome, Edge o Safari en HTTPS.');
      return false;
    }
    if (this.active) return true;
    this.active = true;
    this.spawnRecognition();
    return true;
  }

  stop() {
    this.active = false;
    this.disarm();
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
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      this.emitStatus('listening', `Escuchando "${this.wakeWord}"…`);
    };

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const isFinal = Boolean(res.isFinal);
        const candidates = [];
        for (let k = 0; k < Math.min(3, res.length); k++) {
          if (res[k]?.transcript) candidates.push(res[k].transcript);
        }
        const primary = candidates[0] || '';
        if (this.onTranscript && primary.trim()) {
          this.onTranscript(primary.trim(), isFinal);
        }
        for (const text of candidates) {
          if (this.processTranscript(text, isFinal)) {
            break;
          }
        }
      }
    };

    rec.onerror = (event) => {
      const err = event?.error || 'unknown';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        this.active = false;
        this.emitStatus('error', 'Permiso de micrófono denegado. Actívalo en el candado del navegador.');
        return;
      }
      if (err === 'audio-capture') {
        this.active = false;
        this.emitStatus('error', 'No se detectó ningún micrófono disponible.');
        return;
      }
      // En 'no-speech' o 'network' temporal, onend reiniciará suavemente
    };

    rec.onend = () => {
      if (!this.active) return;
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 450);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 900);
    }
  }

  extractAfterWakeWord(normText) {
    const aliases = buildWakeAliases(this.wakeWord);
    for (const alias of aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|\\s)(?:hey\\s+|oye\\s+|ok\\s+|hola\\s+)?${escaped}(?:\\s+(.*)|$)`, 'i');
      const m = normText.match(re);
      if (m) {
        return { matched: true, rest: (m[1] || '').trim() };
      }
    }
    return { matched: false, rest: '' };
  }

  parseIntent(commandText) {
    const t = normalizeSpeech(commandText);
    if (!t) return null;

    const simulate = /\b(prueba|probar|simula|simular|demo|ejemplo|test)\b/.test(t);

    let count = this.defaultCount;
    if (/\b(top\s*1|top\s*uno|numero\s*1|numero\s*uno|primer\s*lugar|solo\s*uno|el\s*mejor|la\s*mejor)\b/.test(t)) {
      count = 1;
    } else if (/\b(top\s*3|top\s*tres|los\s*3|los\s*tres|tres\s*primeros|podio|top\s*donadores)\b/.test(t)) {
      count = 3;
    }

    // 0. MODO TECNO / RAVE (@drive:o + música + láseres club)
    if (/\b(tecno|techno|tekno|rave|reiv|reive|fiesta\s*tecno|drive)\b/.test(t)) {
      if (/\b(quitar|quita|desactivar|desactiva|apagar|apaga|salir|parar|para|detener|deten|sin|off|normal)\b/.test(t)) {
        return { action: 'techno-off', count: 1, simulate: false, label: 'Desactivar Modo Tecno' };
      }
      return { action: 'techno-on', count: 1, simulate: false, label: '⚡ MODO TECNO (@drive:o)' };
    }
    if (/\b(apagar\s*musica|quitar\s*musica|parar\s*musica|silenciar\s*musica)\b/.test(t)) {
      return { action: 'techno-off', count: 1, simulate: false, label: 'Desactivar Modo Tecno' };
    }

    // 1. Batalla PK
    if (/\b(batalla|batallas|pk|pelea|duelo|versus|vs)\b/.test(t)) {
      return { action: 'battle', count, simulate, label: count === 1 ? 'MVP #1 Batalla' : 'Top 3 Batalla (3 → 2 → 1)' };
    }
    // 2. Top Donadores / Regalos
    if (/\b(donador|donadores|donacion|donaciones|regalo|regalos|monedas|diamantes|gasto|gastador)\b/.test(t)) {
      return { action: 'donors', count, simulate, label: count === 1 ? 'Top #1 Donador' : 'Top 3 Donadores (3 → 2 → 1)' };
    }
    // 3. Top Tap Tap / Likes
    if (/\b(tap|taps|taptap|like|likes|me\s*gusta|corazones|corazon|tocar)\b/.test(t)) {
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
    if (/\b(club|normal|volver|regresar|quitar|desactivar|cerrar|terminar|fans|mvp|mvps|carrusel)\b/.test(t)) {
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

  processTranscript(rawText, isFinal) {
    const norm = normalizeSpeech(rawText);
    if (!norm) return false;

    const wake = this.extractAfterWakeWord(norm);
    const isArmed = Date.now() < this.armedUntil;

    let commandPart = '';
    if (wake.matched) {
      commandPart = wake.rest;
      if (!commandPart) {
        if (isFinal) this.armWindow(6500);
        return false;
      }
    } else if (isArmed) {
      commandPart = norm;
    } else {
      return false;
    }

    const intent = this.parseIntent(commandPart);
    if (!intent) {
      if (wake.matched && isFinal) {
        this.armWindow(5500);
      }
      return false;
    }

    // Evitar disparos duplicados entre resultado interino y final
    const sig = `${intent.action}:${intent.count}:${intent.simulate}`;
    const now = Date.now();
    if (now - this.lastCommandAt < 2200 && sig === this.lastCommandSig) {
      return true;
    }
    if (now - this.lastCommandAt < 1200) {
      return true;
    }

    this.lastCommandAt = now;
    this.lastCommandSig = sig;
    this.disarm();
    this.emitStatus('triggered', `✓ ${intent.label}`);
    setTimeout(() => {
      if (this.active && Date.now() >= this.armedUntil) {
        this.emitStatus('listening', `Escuchando "${this.wakeWord}"…`);
      }
    }, 2400);

    if (this.onCommand) {
      this.onCommand({ ...intent, rawText });
    }
    return true;
  }
}
