/**
 * Asistente por Voz estilo Alexa ("Lays") v2 — Motor Fonético Rápido en Español.
 *
 * Soluciona el mayor reto de Web Speech API en español:
 * Google STT suele transcribir "Lays" como "lice", "lies", "likes", "leis", "lais", "leyes", "lights", etc.,
 * y a veces transcribe "tecno" como "técnico" o "techno".
 *
 * Características:
 * 1. Solo despierta o ejecuta cuando detecta su nombre (en espera ignora tu conversación normal del LIVE).
 * 2. Dos niveles de alias fonéticos:
 *    - Fuertes (lays, lice, lies, leis, lais, laiz, leiz, leyes, lace, laze, ...): despiertan en 1 o 2 pasos.
 *    - Contextuales (likes, like, lights, live, luis, lewis, ley, liz, ice...): SOLO disparan si van seguidos
 *      inmediatamente de un comando real ("likes modo tecno", "likes top donador"), CERO falsos positivos en LIVE!
 * 3. Ventana deslizante de 2 fragmentos + disparo instantáneo en resultados interinos (<150ms) sin esperar silencio.
 * 4. Distancia de Levenshtein (tolerancia a 1 letra) para cualquier palabra clave personalizada que escriba el usuario.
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

function buildWakeConfig(wakeWord, extraAliases = '') {
  const clean = normalizeSpeech(wakeWord) || 'lays';
  const strong = new Set([clean]);
  const contextual = new Set();

  if (isLaysFamily(clean)) {
    for (const w of [
      'lays', 'leis', 'lais', 'lice', 'lies', 'laiz', 'leiz', 'lize',
      'lace', 'laze', 'leyes', 'laice', 'leice', 'leys', 'lasy', 'leisy',
      'laysi', 'lys', 'lase', 'laise', 'leise', 'lyce', 'lyse', 'lairs',
      'laes', 'laiss', 'leiss', 'laes', 'leiz', 'blays', 'plays', 'place'
    ]) {
      strong.add(w);
    }
    // Palabras comunes que Google STT confunde con "Lays" -> SOLO válidas si les sigue un comando real!
    for (const w of [
      'likes', 'like', 'lights', 'light', 'lites', 'lite', 'life', 'laif',
      'live', 'lives', 'ley', 'les', 'luis', 'lewis', 'lisa', 'liz', 'ice', 'ais', 'eyes', 'nice', 'veces'
    ]) {
      contextual.add(w);
    }
  }

  // Alias extra escritos por el usuario separados por coma (ej. "lice, lies, lais")
  for (const part of String(extraAliases || '').split(/[,;]+/)) {
    const p = normalizeSpeech(part);
    if (p && p.length >= 2) strong.add(p);
  }

  return { clean, strong, contextual };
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
    onArmed = null
  } = {}) {
    this.wakeWord = wakeWord;
    this.extraAliases = extraAliases;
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
    this.lastChunkText = '';
    this.lastChunkAt = 0;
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

  emitStatus(state, detail = '') {
    if (this.onStatus) this.onStatus({ state, detail, active: this.active, wakeWord: this.wakeWord });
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
        this.emitStatus('listening', `En espera de "${this.wakeWord}"…`);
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

  start() {
    if (!this.isSupported()) {
      this.emitStatus('unsupported', 'Este navegador no soporta voz. Usa Chrome, Edge o Safari en HTTPS.');
      return false;
    }
    if (this.active) return true;
    this.active = true;
    this.lastChunkText = '';
    this.spawnRecognition();
    return true;
  }

  stop() {
    this.active = false;
    this.disarm();
    this.lastChunkText = '';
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
    rec.maxAlternatives = 5;

    rec.onstart = () => {
      if (Date.now() >= this.armedUntil) {
        this.emitStatus('listening', `En espera de "${this.wakeWord}"…`);
      }
    };

    rec.onresult = (event) => {
      const now = Date.now();
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const isFinal = Boolean(res.isFinal);
        const candidates = [];
        for (let k = 0; k < Math.min(5, res.length); k++) {
          const t = (res[k]?.transcript || '').trim();
          if (t) candidates.push(t);
        }
        const primary = candidates[0] || '';
        if (!primary) continue;

        // Combinar también con el fragmento inmediato anterior (< 3.5s) por si Chrome cortó "Lays" | "modo tecno"
        const combinedCandidates = [...candidates];
        if (this.lastChunkText && now - this.lastChunkAt < 3500) {
          combinedCandidates.push(`${this.lastChunkText} ${primary}`);
        }

        let matchedSomething = false;
        for (const text of combinedCandidates) {
          if (this.processTranscript(text, isFinal)) {
            matchedSomething = true;
            this.lastChunkText = '';
            break;
          }
        }

        if (!matchedSomething && isFinal) {
          this.lastChunkText = primary;
          this.lastChunkAt = now;
        }

        // Mostrar lo escuchado solo si despertó o si ejecutó o si está en ventana armada (y guardar debug discreto)
        if (this.onTranscript) {
          this.onTranscript(primary, isFinal, Date.now() < this.armedUntil || matchedSomething);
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
    };

    rec.onend = () => {
      if (!this.active) return;
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 220);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.restartTimer = setTimeout(() => {
        if (this.active) this.spawnRecognition();
      }, 650);
    }
  }

  /**
   * Busca la palabra de activación ("lays" y sus equivalentes fonéticos en español) dentro de la frase.
   * Devuelve { matched, strength: 'strong' | 'contextual', rest }
   */
  extractAfterWakeWord(normText) {
    const { clean, strong, contextual } = buildWakeConfig(this.wakeWord, this.extraAliases);
    const words = normText.split(' ').filter(Boolean);
    if (words.length === 0) return { matched: false, strength: 'none', rest: '' };

    // Primero revisar frases de 2 palabras si el wakeWord tiene espacios o "la es" / "la is"
    if (isLaysFamily(clean)) {
      for (let i = 0; i < words.length - 1; i++) {
        const pair = `${words[i]} ${words[i + 1]}`;
        if (pair === 'la is' || pair === 'la es' || pair === 'le is' || pair === 'le es') {
          return { matched: true, strength: 'strong', rest: words.slice(i + 2).join(' ') };
        }
      }
    }

    // Revisar cada palabra de atrás hacia adelante para capturar el último llamado en frases largas
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i];
      if (strong.has(w)) {
        return { matched: true, strength: 'strong', rest: words.slice(i + 1).join(' ') };
      }
      // Distancia de edición <= 1 para palabras clave de >= 4 letras (ej. "lays" vs "layz", "nova" vs "noba")
      if (clean.length >= 4 && Math.abs(w.length - clean.length) <= 1 && levenshtein(w, clean) <= 1) {
        return { matched: true, strength: 'strong', rest: words.slice(i + 1).join(' ') };
      }
      if (contextual.has(w)) {
        const rest = words.slice(i + 1).join(' ');
        if (rest.length >= 3) {
          return { matched: true, strength: 'contextual', rest };
        }
      }
    }

    return { matched: false, strength: 'none', rest: '' };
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
    // Incluye "tecnico"/"tecnica"/"techo" porque Google STT en español corrige "tecno" a "técnico"!
    if (/\b(tecno|techno|tekno|tecnico|tecnica|tectno|rave|reiv|reive|reibe|fiesta|discoteca|drive)\b/.test(t)) {
      if (/\b(quitar|quita|desactivar|desactiva|apagar|apaga|salir|parar|para|detener|deten|sin|off|normal|cerrar)\b/.test(t)) {
        return { action: 'techno-off', count: 1, simulate: false, label: 'Desactivar Modo Tecno' };
      }
      return { action: 'techno-on', count: 1, simulate: false, label: '⚡ MODO TECNO (@drive:o)' };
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
    if (/\b(tap|taps|taptap|tapa|like|likes|me\s*gusta|corazones|corazon)\b/.test(t)) {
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
      // Si solo dijo el nombre fuerte ("Lays" / "Lice" / "Lies"), despertar ventana Alexa de 6.5s al instante!
      if (!commandPart) {
        if (wake.strength === 'strong') {
          this.armWindow(6500);
        }
        return false;
      }
    } else if (isArmed) {
      commandPart = norm;
    } else {
      // Sin palabra clave y sin ventana armada: IGNORAR completamente la conversación del LIVE
      return false;
    }

    const intent = this.parseIntent(commandPart);
    if (!intent) {
      // Si dijo palabra clave fuerte + algo incompleto aún, armar ventana Alexa para que siga hablando
      if (wake.matched && wake.strength === 'strong' && isFinal) {
        this.armWindow(5500);
      }
      return false;
    }

    // Evitar que palabras contextuales como "likes" disparen "taptap" por sí solas sin decir "top"
    if (wake.matched && wake.strength === 'contextual' && intent.action === 'taptap' && !/\b(top|tap|corazon|me\s*gusta)\b/.test(commandPart)) {
      return false;
    }

    // Deduplicar disparo interino vs final (1.8s)
    const sig = `${intent.action}:${intent.count}:${intent.simulate}`;
    const now = Date.now();
    if (now - this.lastCommandAt < 2200 && sig === this.lastCommandSig) {
      return true;
    }
    if (now - this.lastCommandAt < 900) {
      return true;
    }

    this.lastCommandAt = now;
    this.lastCommandSig = sig;
    this.disarm();
    this.emitStatus('triggered', `⚡ Ejecutado: ${intent.label}`);
    setTimeout(() => {
      if (this.active && Date.now() >= this.armedUntil) {
        this.emitStatus('listening', `En espera de "${this.wakeWord}"…`);
      }
    }, 2200);

    if (this.onCommand) {
      this.onCommand({ ...intent, rawText });
    }
    return true;
  }
}
