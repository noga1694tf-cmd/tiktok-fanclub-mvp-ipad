/* PIN DEL STUDIO (lado de la página)
 * - Si algo intenta hacer un cambio sin PIN (el servidor responde 401), muestra la ventana del PIN y, al ponerlo,
 *   repite lo que se estaba haciendo. Cada dispositivo lo pone una sola vez.
 * - Deja crear, cambiar o quitar el PIN (pestaña ☁️ Nube) y bloquear este dispositivo.
 * - La pantalla del LIVE no lo necesita: solo se pide al abrir el Studio, en el control remoto o al hacer un cambio.
 * Servidor: lib/studioPin.js
 */
(function () {
  'use strict';
  if (window.StudioPin) return;

  var origFetch = window.fetch.bind(window);
  var sockets = [];
  var state = { pinSet: false, unlocked: true, managedByServer: false, loaded: false };
  var pendingModal = null;
  var PIN_OK = /^\d{6,8}$/;
  var isControlPage = /^\/control/.test(location.pathname);

  var CSS = [
    '.spin-overlay{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;',
    'background:rgba(4,4,12,.78);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);font-family:Montserrat,-apple-system,BlinkMacSystemFont,sans-serif}',
    '.spin-card{width:100%;max-width:360px;background:#14141f;border:1px solid rgba(255,209,102,.35);border-radius:18px;padding:20px 18px 16px;color:#f5f5fa;',
    'box-shadow:0 20px 60px rgba(0,0,0,.55)}',
    '.spin-title{font-size:18px;font-weight:800;margin:0 0 6px;color:#ffd166}',
    '.spin-text{font-size:13px;line-height:1.45;margin:0 0 12px;color:#c9c9d6}',
    '.spin-field{display:block;margin:0 0 10px}.spin-field[hidden]{display:none}',
    '.spin-field span{display:block;font-size:12px;font-weight:700;color:#9b9bb0;margin:0 0 4px}',
    '.spin-field input{width:100%;box-sizing:border-box;font-size:24px;letter-spacing:8px;text-align:center;padding:10px 8px;border-radius:12px;',
    'border:1px solid rgba(255,255,255,.18);background:#0b0b13;color:#fff;outline:none}',
    '.spin-field input:focus{border-color:#ffd166;box-shadow:0 0 0 3px rgba(255,209,102,.18)}',
    '.spin-msg{min-height:18px;font-size:13px;margin:2px 0 10px;color:#ff8a8a}',
    '.spin-actions{display:flex;gap:10px}',
    '.spin-btn{flex:1;font:inherit;font-size:15px;font-weight:800;padding:12px 10px;border-radius:12px;border:0;cursor:pointer}',
    '.spin-cancel{background:rgba(255,255,255,.08);color:#d8d8e4}',
    '.spin-ok{background:linear-gradient(135deg,#ffd166,#f59e0b);color:#1a1205}',
    '.spin-ok.spin-danger{background:linear-gradient(135deg,#ff6b6b,#dc2626);color:#fff}',
    '.spin-btn[disabled]{opacity:.6}',
    '.studio-pin-banner{display:flex;align-items:center;gap:10px;margin:0 14px 10px;padding:10px 12px;border-radius:12px;font-size:12.5px;line-height:1.35}',
    '.studio-pin-banner[hidden]{display:none}',
    '.studio-pin-banner .spin-banner-text{flex:1}',
    '.studio-pin-banner.spin-warn{background:rgba(255,107,107,.12);border:1px solid rgba(255,107,107,.45);color:#ffd0d0}',
    '.studio-pin-banner.spin-locked{background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.4);color:#ffe7b0}'
  ].join('');

  function ensureStyles() {
    if (document.getElementById('spin-styles')) return;
    var st = document.createElement('style');
    st.id = 'spin-styles';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function postJson(url, body) {
    return origFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok && data.ok !== false, status: res.status, data: data || {} };
      });
    }).catch(function () {
      return { ok: false, status: 0, data: { error: 'Sin conexión con el servidor. Prueba de nuevo.' } };
    });
  }

  function refresh() {
    return origFetch('/api/studio/pin', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.ok) {
          state.pinSet = !!data.pinSet;
          state.unlocked = !!data.unlocked;
          state.managedByServer = !!data.managedByServer;
          state.loaded = true;
        }
      })
      .catch(function () { /* sin conexión: se deja como estaba */ })
      .then(function () { render(); return state; });
  }

  // Con el PIN recién puesto, la conexión en vivo (control remoto, voz) se rehace para que el servidor lo vea
  function afterAuthChange() {
    sockets.forEach(function (s) {
      try { s.disconnect(); s.connect(); } catch (e) { /* noop */ }
    });
    try { window.dispatchEvent(new CustomEvent('studio-pin:changed', { detail: { pinSet: state.pinSet, unlocked: state.unlocked } })); } catch (e) { /* noop */ }
    render();
  }

  var MODES = {
    unlock: {
      title: '🔒 PIN del Studio',
      text: 'Pon el PIN para hacer cambios desde este dispositivo. Solo se pide una vez.',
      fields: ['pin'], labels: { pin: 'PIN' }, ok: 'Entrar', cancel: 'Solo mirar'
    },
    setup: {
      title: '🔒 Crear PIN del Studio',
      text: 'Elige un PIN de 6 a 8 números. Cada dispositivo nuevo lo pedirá una sola vez para hacer cambios. La pantalla del LIVE sigue funcionando sin PIN.',
      fields: ['pin', 'confirm'], labels: { pin: 'PIN nuevo', confirm: 'Repite el PIN' }, ok: 'Crear PIN', cancel: 'Ahora no'
    },
    change: {
      title: '🔁 Cambiar PIN',
      text: 'Los demás dispositivos tendrán que poner el PIN nuevo.',
      fields: ['current', 'pin', 'confirm'], labels: { current: 'PIN actual', pin: 'PIN nuevo', confirm: 'Repite el PIN nuevo' }, ok: 'Cambiar PIN', cancel: 'Cancelar'
    },
    remove: {
      title: '🔓 Quitar PIN',
      text: 'Sin PIN, cualquiera que tenga el link de la página podrá hacer cambios.',
      fields: ['current'], labels: { current: 'PIN actual' }, ok: 'Quitar PIN', cancel: 'Cancelar', danger: true
    }
  };

  /** Muestra la ventana del PIN. Devuelve una promesa: true si quedó hecho (desbloqueado / creado / cambiado / quitado). */
  function openModal(mode) {
    if (pendingModal) return pendingModal;
    var cfg = MODES[mode] || MODES.unlock;
    ensureStyles();
    pendingModal = new Promise(function (resolve) {
      var overlay = document.createElement('div');
      overlay.className = 'spin-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML =
        '<form class="spin-card" novalidate>' +
        '<p class="spin-title"></p><p class="spin-text"></p>' +
        ['current', 'pin', 'confirm'].map(function (f) {
          return '<label class="spin-field" data-f="' + f + '"><span></span>' +
            '<input type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="8" /></label>';
        }).join('') +
        '<p class="spin-msg" aria-live="polite"></p>' +
        '<div class="spin-actions"><button type="button" class="spin-btn spin-cancel"></button>' +
        '<button type="submit" class="spin-btn spin-ok"></button></div></form>';
      var form = overlay.querySelector('form');
      var msg = overlay.querySelector('.spin-msg');
      var okBtn = overlay.querySelector('.spin-ok');
      var inputs = {};
      overlay.querySelector('.spin-title').textContent = cfg.title;
      overlay.querySelector('.spin-text').textContent = cfg.text;
      okBtn.textContent = cfg.ok;
      if (cfg.danger) okBtn.classList.add('spin-danger');
      overlay.querySelector('.spin-cancel').textContent = cfg.cancel;
      Array.prototype.forEach.call(overlay.querySelectorAll('.spin-field'), function (label) {
        var f = label.getAttribute('data-f');
        var input = label.querySelector('input');
        input.addEventListener('input', function () { input.value = input.value.replace(/\D+/g, '').slice(0, 8); });
        if (cfg.fields.indexOf(f) === -1) { label.hidden = true; return; }
        label.querySelector('span').textContent = cfg.labels[f];
        inputs[f] = input;
      });

      function close(result) {
        document.removeEventListener('keydown', onKey, true);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        pendingModal = null;
        resolve(result);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(false); }
      }
      function fail(text, field) {
        msg.textContent = text;
        okBtn.disabled = false;
        var input = inputs[field] || inputs[cfg.fields[0]];
        if (input) { input.value = ''; input.focus(); }
      }

      overlay.querySelector('.spin-cancel').addEventListener('click', function () { close(false); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = function (f) { return inputs[f] ? inputs[f].value.trim() : ''; };
        if (inputs.current && !PIN_OK.test(v('current'))) return fail('El PIN tiene de 6 a 8 números.', 'current');
        if (inputs.pin && !PIN_OK.test(v('pin'))) return fail('El PIN debe tener de 6 a 8 números.', 'pin');
        if (inputs.confirm && v('confirm') !== v('pin')) return fail('Los dos PIN no son iguales. Escríbelo otra vez.', 'confirm');
        okBtn.disabled = true;
        msg.textContent = '';
        var call = mode === 'unlock' ? postJson('/api/studio/pin/unlock', { pin: v('pin') })
          : mode === 'remove' ? postJson('/api/studio/pin/remove', { currentPin: v('current') })
            : postJson('/api/studio/pin/setup', { pin: v('pin'), currentPin: v('current') });
        call.then(function (r) {
          if (!r.ok) {
            var wrongField = mode === 'unlock' ? 'pin' : 'current';
            return fail(r.data.error || 'No se pudo. Prueba de nuevo.', wrongField);
          }
          return refresh().then(function () {
            close(true);
            afterAuthChange();
          });
        });
      });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(overlay);
      setTimeout(function () { var first = inputs[cfg.fields[0]]; if (first) first.focus(); }, 60);
    });
    return pendingModal;
  }

  /** true si este dispositivo puede hacer cambios (pide el PIN si hace falta). */
  function ensureUnlocked() {
    return refresh().then(function () {
      if (!state.pinSet || state.unlocked) return true;
      return openModal('unlock');
    });
  }

  // Cualquier cambio que el servidor rechace por falta de PIN: pedirlo y repetir lo que se estaba haciendo
  window.fetch = function (input, init) {
    return origFetch(input, init).then(function (res) {
      if (res.status !== 401 || res.headers.get('X-Studio-Pin') !== 'required') return res;
      state.pinSet = true;
      state.unlocked = false;
      render();
      return openModal('unlock').then(function (ok) {
        return ok ? origFetch(input, init) : res;
      });
    });
  };

  function attachSocket(socket) {
    if (!socket || sockets.indexOf(socket) !== -1) return;
    sockets.push(socket);
    socket.on('studio:pin-required', function () {
      state.pinSet = true;
      state.unlocked = false;
      render();
      openModal('unlock');
    });
  }

  function show(el, visible) { if (el) el.hidden = !visible; }

  function render() {
    var banner = document.getElementById('studio-pin-banner');
    if (banner) {
      var text = banner.querySelector('.spin-banner-text');
      var btn = banner.querySelector('.spin-banner-btn');
      if (!state.loaded || (state.pinSet && state.unlocked)) {
        banner.hidden = true;
      } else if (!state.pinSet) {
        ensureStyles();
        banner.hidden = false;
        banner.className = 'studio-pin-banner spin-warn';
        text.textContent = '🔓 El Studio no tiene PIN: cualquiera con el link de la página puede hacer cambios.';
        btn.textContent = 'Crear PIN';
        btn.setAttribute('data-mode', 'setup');
      } else {
        ensureStyles();
        banner.hidden = false;
        banner.className = 'studio-pin-banner spin-locked';
        text.textContent = '🔒 Bloqueado en este dispositivo: puedes mirar, pero para cambiar algo pon el PIN.';
        btn.textContent = 'Poner PIN';
        btn.setAttribute('data-mode', 'unlock');
      }
    }

    var status = document.getElementById('studio-pin-status');
    if (status) {
      status.textContent = !state.loaded ? 'Comprobando…'
        : !state.pinSet ? '🔓 Sin PIN: cualquiera con el link puede hacer cambios.'
          : state.managedByServer ? (state.unlocked ? '🔒 PIN activo (fijado en el servidor) · este dispositivo ya lo tiene.' : '🔒 PIN activo (fijado en el servidor) · este dispositivo está bloqueado.')
            : state.unlocked ? '🔒 PIN activo · este dispositivo ya lo tiene.' : '🔒 PIN activo · este dispositivo está bloqueado.';
      var canEdit = state.loaded && !state.managedByServer;
      show(document.getElementById('btn-pin-create'), canEdit && !state.pinSet);
      show(document.getElementById('btn-pin-unlock'), state.loaded && state.pinSet && !state.unlocked);
      show(document.getElementById('btn-pin-change'), canEdit && state.pinSet && state.unlocked);
      show(document.getElementById('btn-pin-remove'), canEdit && state.pinSet && state.unlocked);
      show(document.getElementById('btn-pin-lock'), state.loaded && state.pinSet && state.unlocked);
    }
  }

  function setBoxMsg(text) {
    var el = document.getElementById('studio-pin-msg');
    if (el) el.textContent = text || '';
  }

  function bindPage() {
    var banner = document.getElementById('studio-pin-banner');
    if (banner) {
      banner.querySelector('.spin-banner-btn').addEventListener('click', function () {
        openModal(this.getAttribute('data-mode') || 'unlock');
      });
    }
    var actions = {
      'btn-pin-create': function () { return openModal('setup').then(function (ok) { if (ok) setBoxMsg('✅ PIN creado. Este dispositivo ya quedó con el PIN puesto.'); }); },
      'btn-pin-unlock': function () { return openModal('unlock').then(function (ok) { if (ok) setBoxMsg('✅ Listo, ya puedes hacer cambios desde aquí.'); }); },
      'btn-pin-change': function () { return openModal('change').then(function (ok) { if (ok) setBoxMsg('✅ PIN cambiado. Los otros dispositivos tendrán que poner el nuevo.'); }); },
      'btn-pin-remove': function () { return openModal('remove').then(function (ok) { if (ok) setBoxMsg('PIN quitado. Puedes crear otro cuando quieras.'); }); },
      'btn-pin-lock': function () {
        return postJson('/api/studio/pin/lock', {}).then(refresh).then(function () {
          afterAuthChange();
          setBoxMsg('🔒 Dispositivo bloqueado. Para hacer cambios hay que poner el PIN otra vez.');
        });
      }
    };
    Object.keys(actions).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { setBoxMsg(''); actions[id](); });
    });

    // Al abrir el Studio en un dispositivo bloqueado, pedir el PIN de una vez (no a mitad de un cambio)
    var drawer = document.getElementById('studio-drawer');
    if (drawer && 'MutationObserver' in window) {
      var wasOpen = drawer.classList.contains('open');
      new MutationObserver(function () {
        var isOpen = drawer.classList.contains('open');
        if (isOpen && !wasOpen) {
          refresh().then(function () { if (state.pinSet && !state.unlocked) openModal('unlock'); });
        }
        wasOpen = isOpen;
      }).observe(drawer, { attributes: true, attributeFilter: ['class'] });
    }

    var params = new URLSearchParams(location.search);
    var askedByServer = params.get('studio_pin') === 'required';
    if (askedByServer) {
      params.delete('studio_pin');
      var rest = params.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    }
    refresh().then(function () {
      if (state.pinSet && !state.unlocked && (askedByServer || isControlPage)) openModal('unlock');
    });
  }

  window.StudioPin = {
    attachSocket: attachSocket,
    ensureUnlocked: ensureUnlocked,
    prompt: function () { return openModal('unlock'); },
    refresh: refresh,
    get state() { return { pinSet: state.pinSet, unlocked: state.unlocked, managedByServer: state.managedByServer }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindPage);
  else bindPage();
})();
