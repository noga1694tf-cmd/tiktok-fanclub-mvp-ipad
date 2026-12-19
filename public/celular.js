// Cámara iPhone · página del celular (/celular)
// Abre la cámara del teléfono y la envía por WebRTC, directo por el Wi-Fi, a la ventana /camara de la PC.
(function () {
  'use strict';
  const C = window.CamLink;
  const $ = (id) => document.getElementById(id);

  const TOKEN_KEY = 'camlink.tx.token';
  const PREFS_KEY = 'camlink.tx.prefs';
  const INVITE_RE = /^[A-Za-z0-9_-]{22}$/;

  // ---------- Vinculación: invitación del QR (un solo uso) o llave guardada ----------
  const hash = new URLSearchParams(location.hash.slice(1));
  let invite = INVITE_RE.test(hash.get('i') || '') ? hash.get('i') : null;
  let token = C.validToken(hash.get('t')) ? hash.get('t') : null;
  if (token) C.save(TOKEN_KEY, token);
  else {
    const stored = C.load(TOKEN_KEY);
    token = C.validToken(stored) ? stored : null;
  }
  // La invitación se usa una vez: se quita de la dirección para que recargar no la repita.
  // La llave queda en la dirección para que un acceso en la pantalla de inicio también la tenga.
  if (invite) history.replaceState(null, '', location.pathname + (token ? `#t=${token}` : ''));

  const prefs = Object.assign({ quality: C.DEFAULT_QUALITY, deviceId: '' }, C.loadJson(PREFS_KEY, {}));
  if (!C.QUALITY[prefs.quality]) prefs.quality = C.DEFAULT_QUALITY;
  const savePrefs = () => C.saveJson(PREFS_KEY, prefs);

  const T = {
    instance: C.randomId(9),
    socket: null,
    online: false,
    iceServers: C.DEFAULT_ICE,
    rx: { online: false, instance: null },
    stream: null,
    track: null,
    wantLive: false,
    starting: false,
    reopening: false,
    reopenAgain: false,
    needReopen: false,
    cameras: [],
    facing: '',
    pc: null,
    connId: null,
    pcRx: null,
    pcCreatedAt: 0,
    lastRestartAt: 0,
    restartTimer: null,
    discTimer: null,
    backoff: 0,
    wakeLock: null,
    dark: false,
    redeeming: !!invite,
    replaced: false,
    stats: null,
    meter: C.rateMeter()
  };

  const quality = () => C.QUALITY[prefs.quality] || C.QUALITY[C.DEFAULT_QUALITY];

  // ---------- Servidor ----------
  function connect() {
    const socket = io('/camlink', { transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    T.socket = socket;
    socket.on('connect', () => {
      if (invite) redeem({ invite });
      else hello();
    });
    socket.on('disconnect', () => {
      T.online = false;
      render();
    });
    socket.on('peer:online', (p) => {
      if (!p || p.role !== 'rx') return;
      T.rx = { online: true, instance: p.instance };
      render();
      ensurePeer('pc-online');
    });
    socket.on('peer:offline', (p) => {
      if (!p || p.role !== 'rx' || (p.instance && p.instance !== T.rx.instance)) return;
      T.rx.online = false;
      render();
    });
    socket.on('signal', (msg) => {
      if (msg && msg.from === 'rx') onSignal(msg);
    });
    socket.on('replaced', () => {
      T.replaced = true;
      T.online = false;
      stopCamera({ silent: true });
    });
    socket.on('unpaired', () => {
      forgetPairing('La PC vinculó otro celular. Para volver a usar este, escanea el código nuevo que aparece en la PC.');
    });
  }

  function redeem(payload) {
    T.redeeming = true;
    render();
    T.socket.emit('tx:redeem', Object.assign({ instance: T.instance, name: C.deviceName() }, payload), (res) => {
      T.redeeming = false;
      invite = null;
      if (res && res.ok && C.validToken(res.token)) {
        token = res.token;
        C.save(TOKEN_KEY, token);
        history.replaceState(null, '', `${location.pathname}#t=${token}`);
        setCodeMsg('', '');
        showUnpairedNotice('');
        toast('Celular vinculado con la PC');
        hello();
        return;
      }
      let msg = 'Ese código no es válido o ya se usó. Usa el que aparece ahora en la PC.';
      if (!res) msg = 'No hubo respuesta del servidor. Revisa la conexión y vuelve a intentar.';
      else if (res.error === 'rate') msg = `Demasiados intentos seguidos. Espera ${Math.max(1, Math.ceil((res.retryAfterS || 60) / 60))} min y vuelve a intentar.`;
      else if (res.error === 'pc-offline') msg = 'La ventana de la cámara se cerró en la PC. Ábrela de nuevo y usa el código nuevo.';
      if (payload.code) setCodeMsg(msg, 'bad');
      else showUnpairedNotice(msg);
      render();
    });
  }

  function hello() {
    render();
    if (!token || !T.socket || !T.socket.connected || T.replaced) return;
    T.socket.emit('tx:hello', { token, instance: T.instance, name: C.deviceName() }, (res) => {
      if (!res || !res.ok) {
        T.online = false;
        if (res && res.error === 'unpaired') forgetPairing('');
        else {
          setTimeout(() => {
            if (T.socket.connected) hello();
          }, 5000);
          render();
        }
        return;
      }
      T.online = true;
      if (Array.isArray(res.iceServers) && res.iceServers.length) T.iceServers = res.iceServers;
      T.rx = res.peer ? { online: true, instance: res.peer.instance } : { online: false, instance: null };
      sendStatus();
      render();
      ensurePeer('hello');
    });
  }

  function forgetPairing(message) {
    stopCamera({ silent: true });
    token = null;
    C.save(TOKEN_KEY, null);
    history.replaceState(null, '', location.pathname);
    T.online = false;
    T.rx = { online: false, instance: null };
    if (T.socket && T.socket.connected) T.socket.emit('tx:leave');
    showUnpairedNotice(message);
    render();
  }

  // ---------- Cámara ----------
  function stopTracks() {
    if (T.track) T.track.removeEventListener('ended', onTrackEnded);
    if (T.stream) T.stream.getTracks().forEach((t) => t.stop());
    T.stream = null;
    T.track = null;
  }

  async function openCamera() {
    const q = quality();
    const video = { width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.fps, max: q.fps } };
    if (prefs.deviceId) video.deviceId = { exact: prefs.deviceId };
    else video.facingMode = { ideal: 'environment' };
    stopTracks(); // el iPhone deja usar una sola cámara a la vez
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (err) {
      if (prefs.deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
        prefs.deviceId = '';
        savePrefs();
        return openCamera();
      }
      throw err;
    }
    const track = stream.getVideoTracks()[0];
    T.stream = stream;
    T.track = track;
    track.addEventListener('ended', onTrackEnded);
    track.addEventListener('mute', onTrackMute);
    track.addEventListener('unmute', onTrackMute);
    const settings = track.getSettings ? track.getSettings() : {};
    if (settings.deviceId) {
      prefs.deviceId = settings.deviceId;
      savePrefs();
    }
    T.facing = settings.facingMode || '';
    const preview = $('preview');
    preview.srcObject = stream;
    preview.classList.toggle('mirror', T.facing === 'user');
    if (!T.dark) preview.play().catch(() => {});
    await listCameras();
    // Con la conexión abierta solo se cambia la imagen: la PC no pierde el video
    const sender = T.pc ? T.pc.getSenders().find((s) => !s.track || s.track.kind === 'video') : null;
    if (sender) {
      await sender.replaceTrack(track);
      applyEncoding();
    }
  }

  async function listCameras() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const seen = new Set();
      T.cameras = devices
        .filter((d) => d.kind === 'videoinput' && d.deviceId)
        .map((d, i) => {
          let label = C.cameraLabel(d.label, i);
          if (seen.has(label)) label = `${label} · ${i + 1}`;
          seen.add(label);
          return { id: d.deviceId, label };
        });
    } catch {
      T.cameras = [];
    }
    renderSettings();
  }

  function cameraErrorText(err) {
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return '<b>La cámara no tiene permiso.</b> En Safari toca <b>aA › Ajustes del sitio web › Cámara › Permitir</b> y vuelve a tocar «Iniciar cámara».';
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      return '<b>La cámara está ocupada.</b> Cierra las apps que la usan (Cámara, FaceTime, TikTok) y vuelve a intentar.';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No se encontró esa cámara. Elige otra en «Ajustes».';
    return 'No se pudo abrir la cámara. Vuelve a intentar.';
  }

  async function startCamera() {
    if (T.starting) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) {
      showMainNotice('Este navegador no permite enviar la cámara. Abre esta página en <b>Safari</b>.', 'bad');
      return;
    }
    T.starting = true;
    showMainNotice('');
    render();
    try {
      await openCamera();
      T.wantLive = true;
      await requestWakeLock();
      sendStatus();
      ensurePeer('start');
    } catch (err) {
      stopTracks();
      showMainNotice(cameraErrorText(err), 'bad');
    } finally {
      T.starting = false;
      render();
    }
  }

  function stopCamera({ silent } = {}) {
    const wasLive = T.wantLive;
    T.wantLive = false;
    setDark(false);
    if (T.pc && T.connId) emitSignal({ type: 'bye', connId: T.connId });
    closePeer();
    stopTracks();
    releaseWakeLock();
    $('preview').srcObject = null;
    if (!silent && wasLive) sendStatus();
    render();
  }

  async function reopen() {
    if (!T.wantLive) return;
    if (T.reopening) {
      T.reopenAgain = true;
      return;
    }
    T.reopening = true;
    T.needReopen = false;
    sendStatus('paused');
    try {
      await openCamera();
      showMainNotice('');
    } catch (err) {
      showMainNotice(cameraErrorText(err), 'bad');
      T.reopening = false;
      stopCamera();
      return;
    }
    T.reopening = false;
    if (T.reopenAgain) {
      T.reopenAgain = false;
      return reopen();
    }
    sendStatus();
    ensurePeer('reopen');
    render();
  }

  function onTrackEnded() {
    if (!T.wantLive || T.reopening) return;
    if (document.visibilityState === 'visible') setTimeout(reopen, 400);
    else T.needReopen = true;
    render();
  }

  function onTrackMute() {
    sendStatusSoon();
    render();
  }

  async function setQuality(key, message) {
    if (!C.QUALITY[key]) return;
    prefs.quality = key;
    savePrefs();
    renderSettings();
    if (T.wantLive && T.track) {
      const q = quality();
      try {
        await T.track.applyConstraints({ width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.fps, max: q.fps } });
        applyEncoding();
        sendStatusSoon();
      } catch {
        await reopen();
      }
    }
    if (message) toast(message);
    render();
  }

  async function setCamera(deviceId, message) {
    if (!T.cameras.some((c) => c.id === deviceId)) return;
    prefs.deviceId = deviceId;
    savePrefs();
    renderSettings();
    if (T.wantLive) await reopen();
    if (message) toast(message);
    render();
  }

  async function setZoom(value) {
    const track = T.track;
    const caps = track && track.getCapabilities ? track.getCapabilities() : {};
    if (!caps.zoom) return;
    const v = Math.min(caps.zoom.max, Math.max(caps.zoom.min, value));
    try {
      await track.applyConstraints({ advanced: [{ zoom: v }] });
    } catch {
      try {
        await track.applyConstraints({ zoom: v });
      } catch {
        /* este modelo no deja cambiar el zoom */
      }
    }
    renderSettings();
    sendStatusSoon();
  }

  function flipCamera() {
    if (T.cameras.length < 2) {
      toast('Este celular muestra una sola cámara');
      return;
    }
    const isFront = (c) => c.label.indexOf('Frontal') === 0;
    const current = T.cameras.find((c) => c.id === prefs.deviceId);
    const onFront = T.facing === 'user' || (current && isFront(current));
    let target = onFront
      ? T.cameras.find((c) => c.label === 'Trasera (principal)') || T.cameras.find((c) => !isFront(c))
      : T.cameras.find(isFront);
    if (!target) {
      const i = T.cameras.findIndex((c) => c.id === prefs.deviceId);
      target = T.cameras[(i + 1) % T.cameras.length];
    }
    setCamera(target.id, '');
  }

  // ---------- Conexión directa con la PC (WebRTC) ----------
  const queue = C.serialQueue();

  function emitSignal(msg) {
    if (T.socket && T.socket.connected) T.socket.emit('signal', msg);
  }

  function closePeer() {
    clearTimeout(T.discTimer);
    const pc = T.pc;
    T.pc = null;
    T.connId = null;
    T.pcRx = null;
    T.stats = null;
    if (!pc) return;
    pc.onicecandidate = null;
    pc.onconnectionstatechange = null;
    pc.oniceconnectionstatechange = null;
    try {
      pc.close();
    } catch {
      /* ya estaba cerrada */
    }
  }

  function ensurePeer(reason) {
    if (!T.wantLive || !T.track || !T.online || !T.rx.online) return;
    const st = C.pcState(T.pc);
    if (T.pc && T.pcRx === T.rx.instance) {
      if (st === 'connected') return;
      if ((st === 'new' || st === 'connecting' || st === 'disconnected') && Date.now() - T.pcCreatedAt < 10000) return;
    }
    restartPeer(reason);
  }

  function restartPeer(reason) {
    clearTimeout(T.restartTimer);
    const wait = 1000 - (Date.now() - T.lastRestartAt);
    if (wait > 0) {
      T.restartTimer = setTimeout(() => restartPeer(reason), wait);
      return;
    }
    T.lastRestartAt = Date.now();
    queue(() => makeOffer(reason));
  }

  async function makeOffer() {
    if (!T.wantLive || !T.track || !T.online || !T.rx.online) return;
    closePeer();
    const connId = C.randomId(8);
    const pc = new RTCPeerConnection({ iceServers: T.iceServers, bundlePolicy: 'max-bundle' });
    T.pc = pc;
    T.connId = connId;
    T.pcRx = T.rx.instance;
    T.pcCreatedAt = Date.now();
    const q = quality();
    const transceiver = pc.addTransceiver(T.track, {
      direction: 'sendonly',
      streams: [T.stream],
      sendEncodings: [{ maxBitrate: q.bitrate, maxFramerate: q.fps }]
    });
    C.preferH264(transceiver);
    pc.onicecandidate = (e) => {
      if (T.pc === pc && e.candidate) emitSignal({ type: 'candidate', connId, candidate: C.candidateJson(e.candidate) });
    };
    pc.onconnectionstatechange = () => onPeerState(pc);
    pc.oniceconnectionstatechange = () => onPeerState(pc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (T.pc !== pc) return;
    emitSignal({ type: 'offer', connId, sdp: pc.localDescription.sdp });
    render();
  }

  function onSignal(msg) {
    if (msg.type === 'answer' || msg.type === 'candidate') {
      queue(async () => {
        const pc = T.pc;
        if (!pc || msg.connId !== T.connId) return;
        if (msg.type === 'answer') {
          if (typeof msg.sdp !== 'string' || pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
        } else if (msg.candidate) {
          await pc.addIceCandidate(msg.candidate).catch(() => {});
        }
      });
    } else if (msg.type === 'need-offer') {
      if (!T.wantLive) {
        sendStatus();
        return;
      }
      const st = C.pcState(T.pc);
      if (T.pc && T.pcRx === T.rx.instance && (st === 'new' || st === 'connecting') && Date.now() - T.pcCreatedAt < 5000) return;
      restartPeer('need-offer');
    } else if (msg.type === 'control') {
      applyControl(msg.action, msg.value);
    }
  }

  function applyControl(action, value) {
    if (action === 'camera' && typeof value === 'string') setCamera(value, 'La PC cambió la cámara');
    else if (action === 'quality' && typeof value === 'string') setQuality(value, 'La PC cambió la calidad');
    else if (action === 'zoom' && Number.isFinite(Number(value))) setZoom(Number(value));
  }

  function onPeerState(pc) {
    if (T.pc !== pc) return;
    const st = C.pcState(pc);
    if (st === 'connected') {
      T.backoff = 0;
      clearTimeout(T.discTimer);
      applyEncoding();
      sendStatus();
    } else if (st === 'disconnected') {
      clearTimeout(T.discTimer);
      T.discTimer = setTimeout(() => {
        if (T.pc === pc && C.pcState(pc) !== 'connected') restartPeer('disconnected');
      }, 5000);
    } else if (st === 'failed') {
      const wait = Math.min(10000, 1000 * Math.pow(2, T.backoff));
      T.backoff = Math.min(T.backoff + 1, 4);
      clearTimeout(T.restartTimer);
      T.restartTimer = setTimeout(() => restartPeer('failed'), wait);
    }
    render();
  }

  // Calidad de envío: en la red de la casa se permite un bitrate alto para que la imagen salga nítida
  async function applyEncoding() {
    const pc = T.pc;
    const sender = pc ? pc.getSenders().find((s) => s.track && s.track.kind === 'video') : null;
    if (!sender || !sender.getParameters) return;
    const q = quality();
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) return;
      params.encodings[0].maxBitrate = q.bitrate;
      params.encodings[0].maxFramerate = q.fps;
      await sender.setParameters(params);
    } catch (err) {
      console.warn('[Cámara] No se pudo fijar la calidad de envío', err);
    }
  }

  // ---------- Estado para la PC ----------
  function statusPayload(forced) {
    const track = T.track;
    const s = track && track.getSettings ? track.getSettings() : {};
    const caps = track && track.getCapabilities ? track.getCapabilities() : {};
    let state = forced;
    if (!state) {
      if (!T.wantLive) state = 'idle';
      else if (document.visibilityState === 'hidden' || !track || track.readyState !== 'live' || track.muted) state = 'paused';
      else state = 'live';
    }
    return {
      state,
      device: C.deviceName(),
      quality: prefs.quality,
      deviceId: s.deviceId || prefs.deviceId || '',
      cameras: T.cameras.slice(0, 8),
      facing: s.facingMode || T.facing || '',
      width: s.width || 0,
      height: s.height || 0,
      fps: Math.round(s.frameRate || 0),
      zoom:
        caps.zoom && caps.zoom.max > caps.zoom.min
          ? { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1, value: typeof s.zoom === 'number' ? s.zoom : caps.zoom.min }
          : null
    };
  }

  function sendStatus(forced) {
    if (T.socket && T.socket.connected && T.online) T.socket.emit('status', statusPayload(forced));
  }
  let statusTimer = null;
  function sendStatusSoon() {
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => sendStatus(), 250);
  }

  // ---------- Pantalla encendida ----------
  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || T.wakeLock || document.visibilityState !== 'visible') return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      T.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (T.wakeLock === lock) T.wakeLock = null;
      });
    } catch {
      /* no disponible: los consejos explican cómo evitar que la pantalla se apague */
    }
  }

  function releaseWakeLock() {
    const lock = T.wakeLock;
    T.wakeLock = null;
    if (lock) lock.release().catch(() => {});
  }

  function setDark(on) {
    T.dark = !!on && T.wantLive;
    $('dark').hidden = !T.dark;
    const preview = $('preview');
    if (T.dark) preview.pause();
    else if (preview.srcObject) preview.play().catch(() => {});
  }

  // ---------- Vista ----------
  let toastTimer = null;
  function toast(text, ms = 2600) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  function setCodeMsg(text, kind) {
    const el = $('code-msg');
    el.textContent = text;
    el.className = `msg ${kind || ''}`;
  }

  function showUnpairedNotice(html) {
    const el = $('unpaired-notice');
    el.innerHTML = html || '';
    el.hidden = !html;
  }

  function showMainNotice(html, kind) {
    const el = $('main-notice');
    el.innerHTML = html || '';
    el.className = `notice ${kind || ''}`;
    el.hidden = !html;
  }

  function linkText() {
    const st = C.pcState(T.pc);
    if (!T.online) return { dot: 'warn', text: 'Reconectando…' };
    if (!T.rx.online) return { dot: 'warn', text: 'Esperando a la PC' };
    if (st === 'connected') {
      if (T.track && T.track.muted) return { dot: 'warn', text: 'Cámara en pausa' };
      return { dot: 'live', text: 'Enviando a la PC' };
    }
    return { dot: 'warn', text: 'Conectando con la PC…' };
  }

  function renderPill() {
    let dot = '';
    let text = 'Conectando…';
    if (!token) text = 'Sin vincular';
    else if (T.replaced) {
      dot = 'warn';
      text = 'Abierta en otro lugar';
    } else if (T.online) {
      if (T.wantLive && T.track) {
        const l = linkText();
        dot = l.dot === 'live' ? 'live' : l.dot;
        text = l.dot === 'live' ? 'En vivo' : T.rx.online ? 'Conectando…' : 'PC desconectada';
      } else if (T.rx.online) {
        dot = 'ok';
        text = 'PC en línea';
      } else {
        dot = 'warn';
        text = 'PC desconectada';
      }
    }
    $('pc-dot').className = `dot ${dot}`;
    $('pc-text').textContent = text;
  }

  let lastSettings = '';
  function renderSettings() {
    const cams = T.cameras.length ? T.cameras : [{ id: '', label: 'Trasera (principal)' }];
    const key = JSON.stringify([cams, prefs.deviceId, prefs.quality]);
    if (key !== lastSettings) {
      lastSettings = key;
      $('sel-camera').innerHTML = cams
        .map((c) => `<option value="${C.esc(c.id)}"${c.id === prefs.deviceId ? ' selected' : ''}>${C.esc(c.label)}</option>`)
        .join('');
      $('seg-quality').innerHTML = Object.keys(C.QUALITY)
        .map((k) => `<button type="button" data-q="${k}" aria-pressed="${k === prefs.quality}">${C.QUALITY[k].label}<small>${C.QUALITY[k].fps} fps</small></button>`)
        .join('');
      $('quality-hint').textContent = quality().hint.charAt(0).toUpperCase() + quality().hint.slice(1);
    }
    const track = T.track;
    const caps = track && track.getCapabilities ? track.getCapabilities() : {};
    const z = caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null;
    $('zoom-row').hidden = !z;
    if (z && document.activeElement !== $('zoom')) {
      const s = track.getSettings ? track.getSettings() : {};
      const input = $('zoom');
      input.min = z.min;
      input.max = Math.min(z.max, z.min * 10);
      input.step = z.step || 0.1;
      input.value = typeof s.zoom === 'number' ? s.zoom : z.min;
      $('zoom-val').textContent = `${Number(input.value).toFixed(1)}×`;
    }
  }

  function render() {
    const paired = !!token;
    $('v-linking').hidden = !(T.redeeming && !paired);
    $('v-unpaired').hidden = paired || T.redeeming;
    $('v-main').hidden = !paired;
    $('pc-url').textContent = `${location.host}/camara`;
    renderPill();
    if (!paired) return;

    const live = T.wantLive && !!T.track;
    const start = $('btn-start');
    start.hidden = live || T.reopening;
    start.disabled = T.starting || T.replaced;
    start.textContent = T.starting ? 'Abriendo la cámara…' : 'Iniciar cámara';
    $('live-actions').hidden = !live && !T.reopening;
    $('preview-empty').hidden = live || T.reopening;
    $('preview-empty-text').textContent = T.reopening ? 'Cambiando de cámara…' : 'La vista previa aparecerá aquí';

    const l = linkText();
    $('live-chip').hidden = !live;
    $('live-dot').className = `dot ${l.dot}`;
    $('live-text').textContent = l.text;
    $('dark-text').textContent = l.text;

    const stats = T.stats;
    $('preview-stats').hidden = !live || !stats;
    if (stats) {
      $('stats-left').textContent = [stats.width && stats.height ? `${stats.width}×${stats.height}` : '', stats.fps ? `${Math.round(stats.fps)} fps` : '']
        .filter(Boolean)
        .join(' · ');
      $('stats-right').textContent = [C.fmtMbps(stats.mbps), C.ROUTE_LABEL[stats.route]].filter(Boolean).join(' · ');
    }

    if (T.replaced) {
      showMainNotice('Esta cámara se abrió en otra pestaña o en otro celular. <button id="btn-take-over" class="btn btn-sm" type="button" style="margin-top:10px">Usar este celular</button>', '');
    }
    renderSettings();
  }

  async function pollStats() {
    const pc = T.pc;
    if (!pc || C.pcState(pc) !== 'connected') {
      T.stats = null;
      return;
    }
    try {
      const s = await C.readStats(pc, 'outbound');
      if (T.pc !== pc) return;
      T.stats = Object.assign({}, s, { mbps: s.bytes !== undefined ? T.meter(s.bytes) : 0 });
    } catch {
      /* la conexión se cerró mientras se leía */
    }
  }

  // ---------- Eventos ----------
  $('btn-start').addEventListener('click', startCamera);
  $('btn-stop').addEventListener('click', () => stopCamera());
  $('btn-flip').addEventListener('click', flipCamera);
  $('btn-dark').addEventListener('click', () => setDark(true));
  $('dark').addEventListener('click', () => setDark(false));
  $('sel-camera').addEventListener('change', (e) => {
    if (!e.target.value) return;
    setCamera(e.target.value, '');
  });
  $('seg-quality').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-q]');
    if (btn) setQuality(btn.dataset.q, '');
  });
  let zoomTimer = null;
  $('zoom').addEventListener('input', (e) => {
    const value = Number(e.target.value);
    $('zoom-val').textContent = `${value.toFixed(1)}×`;
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => setZoom(value), 60);
  });
  $('btn-unpair').addEventListener('click', () => {
    if (window.confirm('¿Desvincular este celular? Para volver a usarlo tendrás que escanear el código de la PC otra vez.')) forgetPairing('');
  });
  $('main-notice').addEventListener('click', (e) => {
    if (!e.target.closest('#btn-take-over')) return;
    T.replaced = false;
    showMainNotice('');
    hello();
  });

  const codeInput = $('code-input');
  codeInput.addEventListener('input', () => {
    const raw = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    codeInput.value = raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3)}` : raw;
    setCodeMsg('', '');
  });
  $('code-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeInput.value.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      setCodeMsg('El código tiene 6 letras y números, por ejemplo ABC-234.', 'bad');
      return;
    }
    if (!T.socket || !T.socket.connected) {
      setCodeMsg('Sin conexión con el servidor. Revisa el internet del celular.', 'bad');
      return;
    }
    codeInput.blur();
    redeem({ code });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (T.wantLive) sendStatus('paused');
      return;
    }
    if (!T.wantLive) return;
    requestWakeLock();
    if (T.needReopen || !T.track || T.track.readyState === 'ended') reopen();
    else {
      sendStatus();
      ensurePeer('visible');
    }
    render();
  });
  window.addEventListener('pagehide', () => {
    if (T.wantLive) sendStatus('paused');
  });

  render();
  connect();
  setInterval(async () => {
    await pollStats();
    render();
  }, 2000);
  setInterval(() => {
    if (T.wantLive) sendStatus();
  }, 5000);
})();
