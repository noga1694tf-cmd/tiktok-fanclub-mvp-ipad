// Cámara iPhone · ventana de la PC (/camara)
// Recibe el video del celular por WebRTC y lo muestra a pantalla completa para capturarlo en TikTok LIVE Studio u OBS.
// El servidor solo presenta a los dos equipos; el video viaja directo por la red de la casa.
(function () {
  'use strict';
  const C = window.CamLink;
  const $ = (id) => document.getElementById(id);
  const icon = (name) => `<svg class="i"><use href="#i-${name}"/></svg>`;

  const PAIR_KEY = 'camlink.rx.pair';
  const VIEW_KEY = 'camlink.rx.view';
  const IDLE_MS = 2800;

  // ---------- Celular vinculado (se guarda solo la huella de su llave) ----------
  let pairInfo = C.loadJson(PAIR_KEY, null);
  if (!pairInfo || !C.validToken(pairInfo.pair)) pairInfo = null;
  const hashPair = new URLSearchParams(location.hash.slice(1)).get('p');
  if (C.validToken(hashPair) && (!pairInfo || pairInfo.pair !== hashPair)) {
    pairInfo = { pair: hashPair, name: '', at: Date.now() };
    C.saveJson(PAIR_KEY, pairInfo);
  }

  const view = Object.assign({ mirror: false, fit: 'cover', rotate: 0, stats: true }, C.loadJson(VIEW_KEY, {}));
  if (![0, 90, 180, 270].includes(view.rotate)) view.rotate = 0;
  if (view.fit !== 'contain') view.fit = 'cover';

  const R = {
    instance: C.randomId(9),
    socket: null,
    online: false,
    iceServers: C.DEFAULT_ICE,
    pairing: !pairInfo,
    invite: null,
    inviteError: '',
    inviteTimer: null,
    tx: { online: false, instance: null, name: pairInfo ? pairInfo.name : '', status: null },
    pc: null,
    connId: null,
    pcCreatedAt: 0,
    pcStateAt: 0,
    videoOn: false,
    everVideo: false,
    lostTimer: null,
    stalled: false,
    lastFrames: -1,
    lastFrameAt: 0,
    failures: 0,
    lastNeedOfferAt: 0,
    txLiveAt: 0,
    replaced: false,
    stats: null,
    meter: C.rateMeter(),
    menuOpen: false,
    sheet: null,
    sheetOnClose: null,
    uiHidden: false,
    screenHtml: ''
  };

  // ---------- Video con doble búfer: al reconectar no hay pantallazo negro ----------
  const feeds = [$('feed-a'), $('feed-b')];
  let front = 0;

  function showStream(stream) {
    const next = feeds[1 - front];
    const prev = feeds[front];
    if (next.srcObject === stream || prev.srcObject === stream) return;
    next.srcObject = stream;
    let done = false;
    const swap = () => {
      if (done || next.srcObject !== stream) return;
      done = true;
      next.classList.add('on');
      prev.classList.remove('on');
      front = 1 - front;
      setTimeout(() => {
        if (feeds[front] !== prev) prev.srcObject = null;
      }, 400);
      R.videoOn = true;
      R.everVideo = true;
      R.stalled = false;
      R.lastFrameAt = performance.now();
      clearTimeout(R.lostTimer);
      render();
    };
    if (typeof next.requestVideoFrameCallback === 'function') next.requestVideoFrameCallback(swap);
    else next.addEventListener('loadeddata', swap, { once: true });
    next.play().catch(() => {});
  }

  function clearVideo() {
    feeds.forEach((f) => {
      f.classList.remove('on');
      f.srcObject = null;
    });
    R.videoOn = false;
    R.stalled = false;
  }

  // Si el video se corta, la última imagen se queda unos segundos (con aviso) por si vuelve sola
  function videoLost(immediately) {
    clearTimeout(R.lostTimer);
    if (!R.videoOn) return;
    const drop = () => {
      if (C.pcState(R.pc) === 'connected') return;
      clearVideo();
      render();
    };
    if (immediately) drop();
    else R.lostTimer = setTimeout(drop, 8000);
  }

  // ---------- Conexión directa con el celular (WebRTC) ----------
  const queue = C.serialQueue();

  function emitSignal(msg) {
    if (R.socket && R.socket.connected) R.socket.emit('signal', msg);
  }

  function closePeer() {
    const pc = R.pc;
    R.pc = null;
    R.connId = null;
    R.stats = null;
    if (!pc) return;
    pc.ontrack = null;
    pc.onicecandidate = null;
    pc.onconnectionstatechange = null;
    pc.oniceconnectionstatechange = null;
    try {
      pc.close();
    } catch {
      /* ya estaba cerrada */
    }
  }

  async function handleSignal(msg) {
    if (msg.type === 'offer' && typeof msg.sdp === 'string') {
      closePeer();
      const connId = String(msg.connId || '');
      const pc = new RTCPeerConnection({ iceServers: R.iceServers, bundlePolicy: 'max-bundle' });
      R.pc = pc;
      R.connId = connId;
      R.pcCreatedAt = Date.now();
      R.pcStateAt = Date.now();
      R.lastFrames = -1;
      pc.ontrack = (e) => {
        if (R.pc === pc) showStream(e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]));
      };
      pc.onicecandidate = (e) => {
        if (R.pc === pc && e.candidate) emitSignal({ type: 'candidate', connId, candidate: C.candidateJson(e.candidate) });
      };
      pc.onconnectionstatechange = () => onPeerState(pc);
      pc.oniceconnectionstatechange = () => onPeerState(pc);
      await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (R.pc === pc) emitSignal({ type: 'answer', connId, sdp: C.withStartBitrate(pc.localDescription.sdp, 2500) });
      render();
    } else if (msg.type === 'candidate') {
      if (R.pc && msg.connId === R.connId && msg.candidate) await R.pc.addIceCandidate(msg.candidate).catch(() => {});
    } else if (msg.type === 'bye') {
      if (msg.connId && msg.connId === R.connId) {
        closePeer();
        videoLost(true);
        render();
      }
    }
  }

  function onPeerState(pc) {
    if (R.pc !== pc) return;
    const st = C.pcState(pc);
    R.pcStateAt = Date.now();
    if (st === 'connected') {
      R.failures = 0;
      clearTimeout(R.lostTimer);
    } else if (st === 'failed') {
      R.failures += 1;
      videoLost(false);
    } else if (st === 'disconnected') {
      videoLost(false);
    }
    render();
  }

  // Si el celular está enviando y aquí no llega nada, se le pide de nuevo el video
  function watchdog() {
    if (!R.online || R.pairing || R.replaced || !R.tx.online) return;
    if (!R.tx.status || R.tx.status.state !== 'live') return;
    // Recién encendida, el celular ya está mandando su oferta: no se le pide otra
    if (Date.now() - R.txLiveAt < 5000) return;
    const st = C.pcState(R.pc);
    const age = Date.now() - R.pcCreatedAt;
    const healthy =
      st === 'connected' ||
      ((st === 'new' || st === 'connecting') && age < 12000) ||
      (st === 'disconnected' && Date.now() - R.pcStateAt < 7000);
    if (healthy || Date.now() - R.lastNeedOfferAt < 6000) return;
    R.lastNeedOfferAt = Date.now();
    emitSignal({ type: 'need-offer' });
  }

  async function pollStats() {
    const pc = R.pc;
    if (!pc || C.pcState(pc) !== 'connected') {
      R.stats = null;
      R.stalled = false;
      return;
    }
    try {
      const s = await C.readStats(pc, 'inbound');
      if (R.pc !== pc) return;
      const now = performance.now();
      if (s.frames !== undefined) {
        if (s.frames !== R.lastFrames) {
          R.lastFrames = s.frames;
          R.lastFrameAt = now;
        }
        R.stalled = R.videoOn && now - R.lastFrameAt > 2500;
        R.stats = Object.assign({}, s, { mbps: R.meter(s.bytes) });
      } else {
        R.stats = { route: s.route };
      }
    } catch {
      /* la conexión se cerró mientras se leía */
    }
  }

  // ---------- Servidor: presentarse, códigos para vincular, avisos del celular ----------
  function connect() {
    const socket = io('/camlink', { transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    R.socket = socket;
    socket.on('connect', hello);
    socket.on('disconnect', () => {
      R.online = false;
      R.invite = null;
      clearTimeout(R.inviteTimer);
      render();
    });
    socket.on('peer:online', (p) => {
      if (!p || p.role !== 'tx') return;
      R.tx = { online: true, instance: p.instance, name: p.name || R.tx.name, status: p.status || null };
      rememberName(p.name);
      R.failures = 0;
      render();
    });
    socket.on('peer:offline', (p) => {
      if (!p || p.role !== 'tx' || (p.instance && p.instance !== R.tx.instance)) return;
      R.tx.online = false;
      render();
    });
    socket.on('peer:status', onStatus);
    socket.on('signal', (msg) => {
      if (msg && msg.from === 'tx') queue(() => handleSignal(msg));
    });
    socket.on('paired', onPaired);
    socket.on('replaced', () => {
      R.replaced = true;
      R.online = false;
      closePeer();
      clearVideo();
      render();
    });
  }

  function hello() {
    if (R.replaced || !R.socket) return;
    R.socket.emit('rx:hello', { pair: pairInfo ? pairInfo.pair : null, instance: R.instance, name: 'PC' }, (res) => {
      if (!res || !res.ok) {
        R.online = false;
        render();
        setTimeout(() => {
          if (R.socket.connected) hello();
        }, 5000);
        return;
      }
      R.online = true;
      if (Array.isArray(res.iceServers) && res.iceServers.length) R.iceServers = res.iceServers;
      if (res.peer) {
        R.tx = { online: true, instance: res.peer.instance, name: res.peer.name || R.tx.name, status: res.peer.status || null };
        rememberName(res.peer.name);
      } else {
        R.tx = { online: false, instance: null, name: R.tx.name, status: null };
      }
      if (!res.paired) R.pairing = true;
      if (R.pairing) requestInvite();
      render();
    });
  }

  function onStatus(status) {
    if (!status || typeof status !== 'object') return;
    if (status.state === 'live' && (!R.tx.status || R.tx.status.state !== 'live')) R.txLiveAt = Date.now();
    R.tx.status = status;
    R.tx.online = true;
    if (status.state === 'idle') {
      closePeer();
      clearVideo();
    }
    render();
    watchdog();
  }

  function rememberName(name) {
    if (!name || !pairInfo || pairInfo.name === name) return;
    pairInfo.name = name;
    C.saveJson(PAIR_KEY, pairInfo);
  }

  function onPaired(p) {
    if (!p || !C.validToken(p.pair)) return;
    pairInfo = { pair: p.pair, name: p.name || '', at: Date.now() };
    C.saveJson(PAIR_KEY, pairInfo);
    if (new URLSearchParams(location.hash.slice(1)).get('p')) history.replaceState(null, '', `${location.pathname}#p=${p.pair}`);
    R.pairing = false;
    R.invite = null;
    clearTimeout(R.inviteTimer);
    closePeer();
    clearVideo();
    R.everVideo = false;
    R.failures = 0;
    R.tx = { online: false, instance: null, name: p.name || '', status: null };
    toast(`${p.name || 'Celular'} vinculado. Toca «Iniciar cámara» en el celular.`);
    render();
  }

  function requestInvite() {
    clearTimeout(R.inviteTimer);
    if (!R.online || !R.pairing || !R.socket) return;
    R.socket.emit('rx:invite', { origin: location.origin }, (res) => {
      if (!R.pairing) return;
      if (!res || !res.ok) {
        const rate = res && res.error === 'rate';
        R.inviteError = rate ? 'Se pidieron muchos códigos seguidos. Espera un momento…' : 'No se pudo crear el código. Reintentando…';
        R.inviteTimer = setTimeout(requestInvite, rate && res.retryAfterS ? res.retryAfterS * 1000 : 8000);
        render();
        return;
      }
      R.inviteError = '';
      R.invite = Object.assign({}, res, { until: Date.now() + res.expiresInMs });
      R.inviteTimer = setTimeout(requestInvite, Math.max(5000, res.expiresInMs - 20000));
      render();
    });
  }

  function startRepair() {
    R.pairing = true;
    R.invite = null;
    requestInvite();
    render();
  }

  function cancelRepair() {
    if (!pairInfo) return;
    R.pairing = false;
    R.invite = null;
    clearTimeout(R.inviteTimer);
    if (R.socket && R.socket.connected) R.socket.emit('rx:invite-cancel');
    render();
  }

  // ---------- Pantallas ----------
  const phoneName = () => R.tx.name || (pairInfo && pairInfo.name) || 'celular';
  const phoneHost = () => `${location.host}/celular`;

  function viewName() {
    if (R.replaced) return 'replaced';
    if (R.pairing) return 'pair';
    if (R.videoOn) return 'live';
    const sending = R.tx.online && R.tx.status && R.tx.status.state === 'live';
    if (sending && R.failures >= 3) return 'failed';
    // Si ya hubo imagen en esta sesión, el público solo ve una lámina limpia (sin códigos ni instrucciones)
    if (R.everVideo) return 'slate';
    if (!R.online) return 'connecting';
    if (sending) return 'linking';
    if (R.tx.online) return 'ready';
    return 'waiting';
  }

  function stateCard({ icon: ic, spin, warn, title, text, extra = '', actions = '', meta = '' }) {
    const badge = spin ? '<span class="spinner"></span>' : icon(ic);
    return `<section class="card state">
      <div class="state-icon${warn ? ' warn' : ''}">${badge}</div>
      <h2>${title}</h2>
      <p>${text}</p>
      ${extra}
      ${actions ? `<div class="actions">${actions}</div>` : ''}
      ${meta ? `<div class="meta">${meta}</div>` : ''}
    </section>`;
  }

  function ttlText() {
    if (R.inviteError) return R.inviteError;
    if (!R.invite) return R.online ? 'Creando el código…' : 'Conectando…';
    const left = Math.max(0, Math.round((R.invite.until - Date.now()) / 1000));
    const mm = Math.floor(left / 60);
    const ss = String(left % 60).padStart(2, '0');
    return `Sirve una sola vez · se renueva solo en ${mm}:${ss}`;
  }

  function pairHtml() {
    const inv = R.invite;
    const phoneUrl = inv && inv.phoneUrl ? inv.phoneUrl.replace(/^https?:\/\//, '') : phoneHost();
    const qr = inv && inv.qrSvg ? inv.qrSvg : '<div class="qr-wait"><span class="spinner"></span></div>';
    return `<section class="card">
      <div class="pair">
        <div>
          <div class="eyebrow">${icon('camera')} Cámara iPhone</div>
          <h1>Usa la cámara de tu celular en esta PC</h1>
          <ol class="steps">
            <li><span>Conecta el celular y esta PC al <b>mismo Wi-Fi</b>.</span></li>
            <li><span><b>Escanea el código</b> con la cámara del iPhone y abre el enlace en Safari.</span></li>
            <li><span>Toca <b>«Iniciar cámara»</b> en el celular. La imagen aparecerá aquí.</span></li>
          </ol>
          <p class="alt">¿No puedes escanear? En el celular abre <b>${C.esc(phoneUrl)}</b> y escribe este código:<br />
            <span class="code" id="pair-code">${inv && inv.code ? C.esc(inv.code) : '··· ···'}</span></p>
          <p class="fine">Gratis, sin marca de agua y sin instalar apps. El video viaja directo del celular a esta PC por tu Wi-Fi.</p>
        </div>
        <div class="pair-qr">
          <div class="qr">${qr}</div>
          <div class="qr-meta" id="pair-ttl"></div>
          <div class="qr-warn">${icon('alert')} No muestres este código en tu LIVE.</div>
        </div>
      </div>
      ${pairInfo ? `<div class="pair-cancel"><button class="btn" type="button" data-action="cancel-repair">Cancelar · seguir con ${C.esc(phoneName())}</button></div>` : ''}
    </section>`;
  }

  function screenHtml(v) {
    const name = C.esc(phoneName());
    switch (v) {
      case 'pair':
        return pairHtml();
      case 'connecting':
        return stateCard({ spin: true, title: 'Conectando…', text: 'Preparando la cámara.' });
      case 'waiting':
        return stateCard({
          icon: 'phone',
          title: 'Esperando a tu celular',
          text: `En tu ${name} abre <b>${C.esc(phoneHost())}</b> y toca <b>«Iniciar cámara»</b>.`,
          meta: `Celular vinculado: ${name} · <button class="btn btn-quiet" type="button" data-action="repair">Vincular otro celular</button>`
        });
      case 'ready':
        return stateCard({
          icon: 'phone',
          title: `${name} conectado`,
          text: 'Toca <b>«Iniciar cámara»</b> en el celular para empezar.'
        });
      case 'linking':
        return stateCard({ spin: true, title: 'Conectando el video…', text: `Creando la conexión directa con tu ${name}.` });
      case 'failed':
        return stateCard({
          icon: 'wifi',
          warn: true,
          title: 'No se pudo conectar con el celular',
          text: 'El video viaja directo por tu red y no encontró camino. Revisa esto y vuelve a intentar:',
          extra: `<ul class="tips-list">
            <li>El celular y la PC en el <b>mismo Wi-Fi</b> (no en la red de invitados).</li>
            <li>Sin VPN activa en la PC ni en el celular.</li>
            <li>En Windows, la red marcada como <b>Privada</b> (Configuración › Red e Internet › Wi-Fi).</li>
            <li>Si el router tiene <b>aislamiento de clientes</b> (AP isolation), desactívalo.</li>
          </ul>`,
          actions: `<button class="btn btn-primary" type="button" data-action="retry">Reintentar</button><button class="btn" type="button" data-action="help">Ver ayuda</button>`
        });
      case 'replaced':
        return stateCard({
          icon: 'window',
          title: 'La cámara se abrió en otra ventana',
          text: 'Solo una ventana puede recibir la cámara a la vez.',
          actions: '<button class="btn btn-primary" type="button" data-action="take-over">Usar esta ventana</button>'
        });
      case 'slate':
        return '<div class="slate-box"><div class="slate-dot"></div><h2>Cámara en pausa</h2><p>Volvemos enseguida</p></div>';
      default:
        return '';
    }
  }

  function statsText() {
    const s = R.stats;
    if (!s) return '';
    const parts = [];
    if (view.stats && s.width && s.height) parts.push(`${s.width}×${s.height}`);
    if (view.stats && s.fps) parts.push(`${Math.round(s.fps)} fps`);
    if (view.stats && s.mbps) parts.push(C.fmtMbps(s.mbps));
    if (s.route) parts.push(C.ROUTE_LABEL[s.route]);
    return parts.join(' · ');
  }

  function barInfo(v) {
    const name = phoneName();
    const sending = R.tx.online && R.tx.status && R.tx.status.state === 'live';
    switch (v) {
      case 'live': {
        const unstable = R.stalled || C.pcState(R.pc) !== 'connected';
        return { dot: unstable ? 'warn' : 'live', title: `En vivo · ${name}`, sub: statsText() || 'Recibiendo video' };
      }
      case 'pair':
        return { dot: '', title: 'Vincular un celular', sub: 'Escanea el código con el iPhone' };
      case 'connecting':
        return { dot: '', title: 'Conectando…', sub: 'Conectando con el servidor' };
      case 'waiting':
        return { dot: 'warn', title: 'Esperando al celular', sub: `${name} sin conexión` };
      case 'ready':
        return { dot: 'ok', title: `${name} conectado`, sub: 'Cámara detenida en el celular' };
      case 'linking':
        return { dot: 'warn', title: 'Conectando el video…', sub: `Conexión directa con ${name}` };
      case 'failed':
        return { dot: 'bad', title: 'Sin conexión directa', sub: 'Revisa el Wi-Fi · ver ayuda (?)' };
      case 'replaced':
        return { dot: '', title: 'Abierta en otra ventana', sub: '' };
      case 'slate':
        if (!R.online) return { dot: 'warn', title: 'Cámara en pausa', sub: 'Reconectando con el servidor…' };
        if (sending) return { dot: 'warn', title: 'Cámara en pausa', sub: R.failures >= 3 ? 'Sin conexión directa · ver ayuda (?)' : `Reconectando con ${name}…` };
        if (R.tx.online) return { dot: 'ok', title: 'Cámara en pausa', sub: `${name} conectado · cámara detenida` };
        return { dot: 'warn', title: 'Cámara en pausa', sub: `${name} sin conexión` };
      default:
        return { dot: '', title: 'Cámara iPhone', sub: '' };
    }
  }

  function badgeText(v) {
    if (v !== 'live') return '';
    if (R.tx.status && R.tx.status.state === 'paused') return 'El celular pausó la cámara';
    const st = C.pcState(R.pc);
    if (st !== 'connected') return 'Reconectando la cámara…';
    if (R.stalled) return 'Sin imagen del celular…';
    return '';
  }

  let lastOptions = '';
  function renderPhoneControls() {
    const status = R.tx.status;
    const show = R.tx.online && status && !R.pairing && !R.replaced && (status.state === 'live' || status.state === 'paused');
    $('phone-controls').hidden = !show;
    if (!show) return;
    const cameras = Array.isArray(status.cameras) ? status.cameras.slice(0, 8) : [];
    const key = JSON.stringify([cameras, status.deviceId, status.quality]);
    if (key !== lastOptions) {
      lastOptions = key;
      const selCam = $('sel-camera');
      selCam.hidden = cameras.length < 2;
      selCam.innerHTML = cameras
        .map((c) => `<option value="${C.esc(c.id)}"${c.id === status.deviceId ? ' selected' : ''}>${C.esc(c.label)}</option>`)
        .join('');
      $('sel-quality').innerHTML = Object.keys(C.QUALITY)
        .map((k) => `<option value="${k}"${k === status.quality ? ' selected' : ''}>${C.QUALITY[k].label} · ${C.QUALITY[k].fps} fps</option>`)
        .join('');
    }
    const z = status.zoom;
    const zoomBox = $('zoom-box');
    zoomBox.hidden = !(z && z.max > z.min);
    if (!zoomBox.hidden && document.activeElement !== $('zoom')) {
      const input = $('zoom');
      input.min = z.min;
      input.max = Math.min(z.max, z.min * 10);
      input.step = z.step || 0.1;
      input.value = z.value;
      $('zoom-val').textContent = `${Number(z.value).toFixed(1)}×`;
    }
  }

  function render() {
    const v = viewName();
    document.body.dataset.view = v;

    const screen = $('screen');
    screen.hidden = v === 'live';
    screen.classList.toggle('slate', v === 'slate');
    const html = v === 'live' ? '' : screenHtml(v);
    if (html !== R.screenHtml) {
      R.screenHtml = html;
      screen.innerHTML = html;
      tickCountdown();
    }

    const badge = badgeText(v);
    $('badge').hidden = !badge;
    $('badge-text').textContent = badge;
    $('stage').classList.toggle('dim', !!badge && (R.stalled || C.pcState(R.pc) !== 'connected'));

    const info = barInfo(v);
    $('bar-dot').className = `dot ${info.dot}`;
    $('bar-title').textContent = info.title;
    $('bar-sub').textContent = info.sub;
    renderPhoneControls();
  }

  function tickCountdown() {
    const ttl = $('pair-ttl');
    if (ttl) ttl.textContent = ttlText();
  }

  // ---------- Vista: espejo, ajuste, giro ----------
  function applyView() {
    const stage = $('stage');
    stage.style.setProperty('--mirror', view.mirror ? '-1' : '1');
    stage.style.setProperty('--fit', view.fit);
    stage.classList.remove('rot-90', 'rot-180', 'rot-270');
    if (view.rotate) stage.classList.add(`rot-${view.rotate}`);
    $('btn-mirror').setAttribute('aria-pressed', String(view.mirror));
    $('btn-fit').setAttribute('aria-pressed', String(view.fit === 'contain'));
    $('btn-fit').title = view.fit === 'cover' ? 'Mostrar la imagen completa (A)' : 'Llenar la ventana (A)';
    $('btn-rotate').title = `Girar 90° (R) · ahora ${view.rotate}°`;
    $('menu-stats-label').firstChild.nodeValue = view.stats ? 'Ocultar datos técnicos' : 'Mostrar datos técnicos';
    C.saveJson(VIEW_KEY, view);
  }

  const actions = {
    mirror() {
      view.mirror = !view.mirror;
      applyView();
      toast(view.mirror ? 'Espejo activado' : 'Espejo desactivado', 1400);
    },
    fit() {
      view.fit = view.fit === 'cover' ? 'contain' : 'cover';
      applyView();
      toast(view.fit === 'cover' ? 'Imagen llenando la ventana' : 'Imagen completa (con bordes)', 1600);
    },
    rotate() {
      view.rotate = (view.rotate + 90) % 360;
      applyView();
      toast(`Giro: ${view.rotate}°`, 1400);
    },
    fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    },
    stats() {
      view.stats = !view.stats;
      applyView();
      render();
    },
    popup() {
      const win = window.open('/camara', 'camlink-capture', 'popup=yes,width=540,height=960,left=60,top=40');
      if (!win) toast('El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.', 4200);
    },
    async 'copy-link'() {
      if (!pairInfo) {
        toast('Primero vincula un celular.', 2400);
        return;
      }
      const url = `${location.origin}/camara#p=${pairInfo.pair}`;
      try {
        await navigator.clipboard.writeText(url);
        toast('Enlace copiado. En LIVE Studio: Agregar fuente › Enlace, y pégalo.', 4200);
      } catch {
        openSheet(
          `<h2>Enlace para LIVE Studio u OBS</h2>
          <p>Cópialo y pégalo en <b>Agregar fuente › Enlace</b> (en OBS: <b>Navegador</b>). Tamaño recomendado: 1080 × 1920.</p>
          <input class="sel" style="width:100%;max-width:none;font-family:var(--mono)" readonly value="${C.esc(url)}" onclick="this.select()" />
          <p style="margin-top:12px">Este enlace da acceso a tu cámara: no lo compartas.</p>`
        );
      }
    },
    async repair() {
      const ok = await confirmSheet({
        title: '¿Vincular otro celular?',
        text: `${C.esc(phoneName())} dejará de enviar su cámara a esta ventana. En pantalla aparecerá un código nuevo: si estás en LIVE, quita antes esta ventana de la escena.`,
        ok: 'Mostrar código'
      });
      if (ok) startRepair();
    },
    'cancel-repair': cancelRepair,
    retry() {
      R.failures = 0;
      R.lastNeedOfferAt = 0;
      watchdog();
      render();
    },
    help: openHelp,
    'take-over'() {
      R.replaced = false;
      render();
      hello();
    }
  };

  // ---------- Hojas (ayuda, confirmaciones) ----------
  function openSheet(html, onAction, onClose) {
    closeSheet();
    const back = document.createElement('div');
    back.className = 'backdrop';
    back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<button class="btn btn-icon btn-quiet sheet-close" type="button" data-sheet="close" aria-label="Cerrar">${icon('close')}</button></div>`;
    back.addEventListener('click', (e) => {
      if (e.target === back) return closeSheet();
      const btn = e.target.closest('[data-sheet]');
      if (!btn) return;
      if (btn.dataset.sheet === 'close') return closeSheet();
      if (onAction) onAction(btn.dataset.sheet);
    });
    document.body.appendChild(back);
    R.sheet = back;
    R.sheetOnClose = onClose || null;
    wakeUi();
    const focus = back.querySelector('.sheet-actions .btn-primary') || back.querySelector('.sheet-close');
    if (focus) focus.focus();
  }

  function closeSheet() {
    if (!R.sheet) return;
    R.sheet.remove();
    R.sheet = null;
    const cb = R.sheetOnClose;
    R.sheetOnClose = null;
    if (cb) cb();
  }

  function confirmSheet({ title, text, ok, cancel = 'Cancelar' }) {
    return new Promise((resolve) => {
      let answered = false;
      openSheet(
        `<h2>${title}</h2><p>${text}</p>
        <div class="sheet-actions"><button class="btn" type="button" data-sheet="no">${cancel}</button><button class="btn btn-primary" type="button" data-sheet="yes">${ok}</button></div>`,
        (a) => {
          if (a !== 'yes' && a !== 'no') return;
          answered = true;
          closeSheet();
          resolve(a === 'yes');
        },
        () => {
          if (!answered) resolve(false);
        }
      );
    });
  }

  function openHelp() {
    closeMenu();
    openSheet(`
      <h2>Cómo usarla en TikTok LIVE Studio</h2>
      <p>Esta ventana muestra la cámara del celular a pantalla completa. TikTok LIVE Studio (u OBS) la toma como si fuera una cámara más.</p>

      <h3>Opción 1 · Captura de ventana</h3>
      <ol class="steps">
        <li><span>Abre <b>⋯ › Abrir ventana limpia para capturar</b>: queda una ventana vertical sin pestañas.</span></li>
        <li><span>En LIVE Studio: <b>Agregar fuente › Captura de ventana</b> y elige <b>«Cámara iPhone · Club de Fans»</b>.</span></li>
        <li><span>Estira la fuente para que ocupe toda la pantalla. Los controles se esconden solos a los 3 segundos.</span></li>
      </ol>
      <p>No minimices la ventana: una ventana minimizada no se puede capturar. Puedes dejarla al lado de LIVE Studio.</p>

      <h3>Opción 2 · Fuente «Enlace»</h3>
      <ol class="steps">
        <li><span>Toca <b>⋯ › Copiar enlace para LIVE Studio u OBS</b>.</span></li>
        <li><span>En LIVE Studio: <b>Agregar fuente › Enlace</b> y pega el enlace (en OBS: <b>Navegador</b>). Tamaño: 1080 × 1920.</span></li>
        <li><span>Cierra esta ventana: solo una puede recibir la cámara a la vez.</span></li>
      </ol>
      <p>Ese enlace da acceso a tu cámara: no lo compartas. Si vinculas otro celular, cópialo de nuevo.</p>

      <h3>Para la mejor imagen</h3>
      <ul>
        <li>Calidad <b>1080p · 30 fps</b>. Usa 60 fps solo si el Wi-Fi es bueno.</li>
        <li>Desde aquí puedes cambiar la cámara del iPhone, la calidad y el zoom (barra de abajo).</li>
        <li>Solo viaja el video: el sonido lo toma LIVE Studio del micrófono de la PC.</li>
        <li>Celular cargando, en trípode y con Safari abierto en la página de la cámara.</li>
      </ul>

      <h3>Si no conecta</h3>
      <ul>
        <li>Celular y PC en el mismo Wi-Fi (no en la red de invitados) y sin VPN.</li>
        <li>En Windows, la red marcada como <b>Privada</b>.</li>
        <li>Si el router tiene aislamiento de clientes (AP isolation), desactívalo.</li>
      </ul>

      <h3>Atajos de teclado</h3>
      <div class="shortcuts">
        <span class="kbd">F</span><span>Pantalla completa</span>
        <span class="kbd">M</span><span>Espejo</span>
        <span class="kbd">A</span><span>Llenar la ventana o mostrar la imagen completa</span>
        <span class="kbd">R</span><span>Girar 90°</span>
        <span class="kbd">H</span><span>Ocultar o mostrar los controles</span>
      </div>
    `);
  }

  // ---------- Menú ----------
  function openMenu() {
    R.menuOpen = true;
    $('menu').hidden = false;
    $('btn-more').setAttribute('aria-expanded', 'true');
    wakeUi();
  }
  function closeMenu() {
    R.menuOpen = false;
    $('menu').hidden = true;
    $('btn-more').setAttribute('aria-expanded', 'false');
  }

  // ---------- Controles que se esconden solos (para capturar limpio) ----------
  let idleTimer = null;
  function wakeUi() {
    document.body.classList.remove('ui-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (R.menuOpen || R.sheet || $('bar').matches(':hover') || $('bar').contains(document.activeElement)) return wakeUi();
      document.body.classList.add('ui-idle');
    }, IDLE_MS);
  }

  let toastTimer = null;
  function toast(text, ms = 3200) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  // ---------- Eventos ----------
  $('btn-mirror').addEventListener('click', actions.mirror);
  $('btn-fit').addEventListener('click', actions.fit);
  $('btn-rotate').addEventListener('click', actions.rotate);
  $('btn-full').addEventListener('click', actions.fullscreen);
  $('btn-help').addEventListener('click', openHelp);
  $('btn-more').addEventListener('click', (e) => {
    e.stopPropagation();
    if (R.menuOpen) closeMenu();
    else openMenu();
  });
  $('menu').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    closeMenu();
    const fn = actions[btn.dataset.action];
    if (fn) fn();
  });
  document.addEventListener('click', (e) => {
    if (R.menuOpen && !e.target.closest('#menu')) closeMenu();
  });
  $('screen').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    const fn = btn && actions[btn.dataset.action];
    if (fn) fn();
  });

  $('sel-camera').addEventListener('change', (e) => {
    emitSignal({ type: 'control', action: 'camera', value: e.target.value });
    toast('Cambiando de cámara…', 1600);
  });
  $('sel-quality').addEventListener('change', (e) => {
    emitSignal({ type: 'control', action: 'quality', value: e.target.value });
    toast(`Calidad: ${C.QUALITY[e.target.value] ? C.QUALITY[e.target.value].label : e.target.value}`, 1600);
  });
  let zoomTimer = null;
  $('zoom').addEventListener('input', (e) => {
    const value = Number(e.target.value);
    $('zoom-val').textContent = `${value.toFixed(1)}×`;
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => emitSignal({ type: 'control', action: 'zoom', value }), 90);
  });

  ['mousemove', 'pointerdown', 'wheel'].forEach((ev) => document.addEventListener(ev, wakeUi, { passive: true }));
  document.addEventListener('keydown', (e) => {
    wakeUi();
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.key === 'Escape') {
      if (R.sheet) closeSheet();
      else if (R.menuOpen) closeMenu();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || R.sheet) return;
    const k = e.key.toLowerCase();
    if (k === 'f') actions.fullscreen();
    else if (k === 'm') actions.mirror();
    else if (k === 'a') actions.fit();
    else if (k === 'r') actions.rotate();
    else if (k === '?' || e.key === 'F1') {
      e.preventDefault();
      openHelp();
    } else if (k === 'h') {
      R.uiHidden = !R.uiHidden;
      document.body.classList.toggle('ui-hidden', R.uiHidden);
      if (R.uiHidden) toast('Controles ocultos · pulsa H para mostrarlos', 2200);
    }
  });

  applyView();
  render();
  wakeUi();
  connect();
  setInterval(async () => {
    await pollStats();
    watchdog();
    render();
    tickCountdown();
  }, 1000);
})();
