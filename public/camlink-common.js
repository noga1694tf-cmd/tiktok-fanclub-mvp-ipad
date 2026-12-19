// Cámara iPhone · piezas compartidas por /camara (PC) y /celular (teléfono)
(function () {
  'use strict';

  // Calidad de envío. El bitrate es el máximo: en la red de la casa sobra espacio y la imagen sale nítida.
  const QUALITY = {
    '720p30': { label: '720p', hint: '30 fps · gasta menos batería', width: 1280, height: 720, fps: 30, bitrate: 3500000 },
    '1080p30': { label: '1080p', hint: '30 fps · recomendada', width: 1920, height: 1080, fps: 30, bitrate: 6500000 },
    '1080p60': { label: '1080p 60', hint: '60 fps · más fluida, pide buen Wi-Fi', width: 1920, height: 1080, fps: 60, bitrate: 10000000 }
  };
  const DEFAULT_QUALITY = '1080p30';
  const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302'] }];
  const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

  function randomId(bytes) {
    const b = new Uint8Array(bytes || 12);
    crypto.getRandomValues(b);
    let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  const validToken = (t) => typeof t === 'string' && TOKEN_RE.test(t);

  function load(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function save(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* modo privado: se usa solo en esta visita */ }
  }
  function loadJson(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  }
  function saveJson(key, value) {
    save(key, value == null ? null : JSON.stringify(value));
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Ejecuta los pasos de la conexión en orden (una oferta, luego sus rutas de red...) aunque lleguen seguidos
  function serialQueue() {
    let chain = Promise.resolve();
    return (fn) => {
      chain = chain.then(fn).catch((err) => console.warn('[Cámara]', err));
      return chain;
    };
  }

  function pcState(pc) {
    if (!pc) return 'none';
    if (pc.connectionState) return pc.connectionState;
    const ice = pc.iceConnectionState;
    if (ice === 'checking') return 'connecting';
    if (ice === 'completed') return 'connected';
    return ice || 'new';
  }

  // H.264 primero: el iPhone lo codifica con su chip (no se calienta) y la PC lo decodifica sin esfuerzo
  function preferH264(transceiver) {
    try {
      if (!transceiver.setCodecPreferences || !window.RTCRtpReceiver || !RTCRtpReceiver.getCapabilities) return;
      const codecs = (RTCRtpReceiver.getCapabilities('video') || {}).codecs || [];
      const h264 = codecs.filter((c) => /video\/h264/i.test(c.mimeType));
      if (!h264.length) return;
      const rank = (c) => (/packetization-mode=1/.test(c.sdpFmtpLine || '') ? 0 : 1);
      h264.sort((a, b) => rank(a) - rank(b));
      transceiver.setCodecPreferences(h264.concat(codecs.filter((c) => !/video\/h264/i.test(c.mimeType))));
    } catch (err) {
      console.warn('[Cámara] No se pudo elegir H.264; se usa el códec por defecto.', err);
    }
  }

  // Pide al celular empezar con buena calidad: sin esto WebRTC arranca a ~300 kbps y la imagen sale borrosa
  // los primeros segundos. Se agrega solo en la copia que viaja al celular (la PC no toca su propia descripción).
  function withStartBitrate(sdp, kbps) {
    const lines = sdp.split(/\r\n/);
    const videoPts = new Set();
    let inVideo = false;
    lines.forEach((l) => {
      if (l.indexOf('m=') === 0) inVideo = l.indexOf('m=video') === 0;
      const m = inVideo && /^a=rtpmap:(\d+) (H264|VP8|VP9|AV1)\//i.exec(l);
      if (m) videoPts.add(m[1]);
    });
    const withFmtp = new Set();
    let out = lines.map((l) => {
      const m = /^a=fmtp:(\d+) (.*)$/.exec(l);
      if (!m || !videoPts.has(m[1])) return l;
      withFmtp.add(m[1]);
      return /x-google-start-bitrate/.test(m[2]) ? l : `${l};x-google-start-bitrate=${kbps}`;
    });
    out = out.flatMap((l) => {
      const m = /^a=rtpmap:(\d+) /.exec(l);
      return m && videoPts.has(m[1]) && !withFmtp.has(m[1]) ? [l, `a=fmtp:${m[1]} x-google-start-bitrate=${kbps}`] : [l];
    });
    return out.join('\r\n');
  }

  function candidateJson(c) {
    return { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex, usernameFragment: c.usernameFragment || undefined };
  }

  function routeOf(local, remote) {
    const types = [local && local.candidateType, remote && remote.candidateType];
    if (types.includes('relay')) return 'relay';
    if (types.every((t) => t === 'host' || t === 'prflx')) return 'local';
    if (types.some(Boolean)) return 'internet';
    return '';
  }

  const ROUTE_LABEL = { local: 'Red local', internet: 'Por internet', relay: 'Servidor TURN', '': '' };

  // Lee del navegador cómo va el video: tamaño, cuadros por segundo, bytes y por dónde viaja
  async function readStats(pc, direction) {
    const report = await pc.getStats();
    const byId = new Map();
    report.forEach((s) => byId.set(s.id, s));
    let rtp = null;
    let pair = null;
    const want = direction === 'outbound' ? 'outbound-rtp' : 'inbound-rtp';
    report.forEach((s) => {
      if (s.type === want && (s.kind === 'video' || s.mediaType === 'video')) rtp = s;
      if (s.type === 'transport' && s.selectedCandidatePairId) pair = byId.get(s.selectedCandidatePairId) || pair;
    });
    if (!pair) {
      report.forEach((s) => {
        if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) pair = s;
      });
    }
    const local = pair ? byId.get(pair.localCandidateId) : null;
    const remote = pair ? byId.get(pair.remoteCandidateId) : null;
    if (!rtp) return { route: routeOf(local, remote) };
    return {
      frames: direction === 'outbound' ? rtp.framesEncoded || rtp.framesSent || 0 : rtp.framesDecoded || 0,
      width: rtp.frameWidth || 0,
      height: rtp.frameHeight || 0,
      fps: rtp.framesPerSecond || 0,
      bytes: direction === 'outbound' ? rtp.bytesSent || 0 : rtp.bytesReceived || 0,
      route: routeOf(local, remote)
    };
  }

  // Convierte un acumulado de bytes en Mbps entre dos lecturas
  function rateMeter() {
    let last = null;
    return (bytes) => {
      const now = performance.now();
      let mbps = 0;
      if (last && now > last.at && bytes >= last.bytes) mbps = ((bytes - last.bytes) * 8) / ((now - last.at) / 1000) / 1e6;
      last = { bytes, at: now };
      return mbps;
    };
  }

  function deviceName() {
    const ua = navigator.userAgent || '';
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    return 'Celular';
  }

  // Nombres claros para las cámaras del iPhone (Safari los da en inglés o en español según el idioma)
  function cameraLabel(label, index) {
    const l = String(label || '');
    if (/front|frontal|delantera|user/i.test(l)) return 'Frontal (selfie)';
    if (/ultra/i.test(l)) return 'Trasera · ultra gran angular 0.5×';
    if (/tele/i.test(l)) return 'Trasera · teleobjetivo (zoom)';
    if (/triple/i.test(l)) return 'Trasera · triple (automática)';
    if (/dual wide|doble.*gran|gran.*doble/i.test(l)) return 'Trasera · doble gran angular (automática)';
    if (/dual|doble/i.test(l)) return 'Trasera · doble (automática)';
    if (/back|rear|trasera|posterior|environment/i.test(l)) return 'Trasera (principal)';
    return l || `Cámara ${index + 1}`;
  }

  function fmtMbps(mbps) {
    if (!mbps) return '';
    return mbps >= 1 ? `${mbps.toFixed(1)} Mbps` : `${Math.round(mbps * 1000)} kbps`;
  }

  window.CamLink = {
    QUALITY,
    DEFAULT_QUALITY,
    DEFAULT_ICE,
    ROUTE_LABEL,
    randomId,
    validToken,
    load,
    save,
    loadJson,
    saveJson,
    esc,
    serialQueue,
    pcState,
    preferH264,
    candidateJson,
    withStartBitrate,
    readStats,
    rateMeter,
    deviceName,
    cameraLabel,
    fmtMbps
  };
})();
