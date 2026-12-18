/* FICHAS DIARIAS (Studio › ☁️ Nube): lista de respaldos por día, recuperar todo o una parte, descargar.
 * Servidor: lib/dailyBackups.js. Todo pide el PIN del Studio (studioPin.js).
 */
(function () {
  'use strict';
  var box = document.getElementById('daily-backups-box');
  if (!box) return;

  var listEl = document.getElementById('daily-list');
  var msgEl = document.getElementById('daily-msg');
  var whereEl = document.getElementById('daily-where');
  var items = [];
  var loading = false;

  var CSS = [
    '.daily-list{display:flex;flex-direction:column;gap:8px;margin-top:10px}',
    '.daily-card{border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px 12px;background:rgba(255,255,255,.03)}',
    '.daily-card.daily-antes{border-style:dashed;background:rgba(110,231,183,.04)}',
    '.daily-card-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
    '.daily-card-head strong{font-size:14px}',
    '.daily-card-head span{font-size:11.5px;color:#9b9bb0;white-space:nowrap}',
    '.daily-card-sub{font-size:12px;color:#c9c9d6;margin:3px 0 8px}',
    '.daily-restore{margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08)}',
    '.daily-restore[hidden]{display:none}',
    '.daily-check{display:flex;align-items:center;gap:8px;font-size:13px;margin:5px 0}',
    '.daily-check input{width:18px;height:18px}',
    '.daily-empty{font-size:12.5px;color:#9b9bb0}'
  ].join('');
  var st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function localDayKey(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function fmtDay(day) {
    var now = new Date();
    var yesterday = new Date(now.getTime() - 86400000);
    if (day === localDayKey(now)) return 'Hoy';
    if (day === localDayKey(yesterday)) return 'Ayer';
    var d = new Date(day + 'T12:00:00');
    if (isNaN(d.getTime())) return day;
    var txt = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' });
    return txt.charAt(0).toUpperCase() + txt.slice(1);
  }

  function fmtTime(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  }

  function fmtSize(bytes) {
    if (!bytes) return '';
    return bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1048576).toFixed(1).replace('.', ',') + ' MB';
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function setMsg(text) { msgEl.textContent = text || ''; }

  function locked() {
    var s = window.StudioPin && window.StudioPin.state;
    return Boolean(s && s.pinSet && !s.unlocked);
  }

  function render(data) {
    if (data) {
      var where = data.where === 'cloud'
        ? '☁️ Se guardan en tu base de datos (Supabase).'
        : '⚠️ Sin base de datos conectada: las fichas quedan en este servidor (en Render se borran al reiniciar). Inicia sesión con Google arriba para guardarlas en la nube.';
      if (data.lastError) where += ' · Último intento falló: ' + data.lastError;
      whereEl.textContent = where;
    }
    if (!items.length) {
      listEl.innerHTML = '<p class="daily-empty">Todavía no hay fichas. La de hoy se guarda sola unos minutos después de un cambio, o toca «Guardar ficha de hoy ahora».</p>';
      return;
    }
    listEl.innerHTML = items.map(function (it) {
      var s = it.summary || {};
      var isBefore = it.kind === 'antes';
      var title = isBefore ? '🛟 Copia de antes de recuperar · ' + fmtDay(it.day) : '📅 ' + fmtDay(it.day);
      var sub = [
        plural(s.mvps || 0, 'MVP', 'MVPs'),
        plural(s.superFans || 0, 'Super Fan', 'Super Fans'),
        plural(s.lives || 0, 'LIVE', 'LIVES') + ' en historial',
        s.collection === 'capsules' ? 'Cápsulas Cyber' : s.collection === 'plaques' ? 'Placas Aladas' : '',
        fmtSize(it.bytes)
      ].filter(Boolean).join(' · ');
      return '<div class="daily-card' + (isBefore ? ' daily-antes' : '') + '" data-id="' + esc(it.id) + '">' +
        '<div class="daily-card-head"><strong>' + esc(title) + '</strong><span>' + (isBefore ? 'a las ' : 'guardada ') + esc(fmtTime(it.savedAt)) + '</span></div>' +
        '<div class="daily-card-sub">' + esc(sub) + '</div>' +
        '<div class="btn-row">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="open">↩ Recuperar…</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="download">⬇ Descargar</button>' +
        '</div>' +
        '<div class="daily-restore" hidden>' +
        '<p class="small-note">¿Qué quieres recuperar de esta ficha?</p>' +
        '<label class="daily-check"><input type="checkbox" value="config" checked /> Configuración y estilo 3D</label>' +
        '<label class="daily-check"><input type="checkbox" value="mvps" checked /> MVPs (lista, fotos y eliminados)</label>' +
        '<label class="daily-check"><input type="checkbox" value="superfans" checked /> Super Fans</label>' +
        '<label class="daily-check"><input type="checkbox" value="history" checked /> Historial de LIVES</label>' +
        '<p class="small-note">Antes de recuperar se guarda una copia 🛟 de cómo está todo ahora, por si quieres deshacerlo. La cuenta de TikTok y la pantalla encendida no cambian.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-primary btn-sm" data-act="restore">↩ Recuperar ahora</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="cancel">Cancelar</button></div>' +
        '</div></div>';
    }).join('');
  }

  function load(opts) {
    if (loading) return Promise.resolve();
    if (locked() && !(opts && opts.ask)) {
      whereEl.textContent = '';
      listEl.innerHTML = '<p class="daily-empty">🔒 Pon el PIN del Studio para ver y recuperar las fichas.</p>';
      return Promise.resolve();
    }
    loading = true;
    return fetch('/api/backups/daily', { cache: 'no-store' })
      .then(function (res) { return res.json().catch(function () { return {}; }); })
      .then(function (data) {
        if (data.pinRequired) {
          listEl.innerHTML = '<p class="daily-empty">🔒 Pon el PIN del Studio para ver y recuperar las fichas.</p>';
          return;
        }
        items = Array.isArray(data.items) ? data.items : [];
        render(data);
        if (data.error) setMsg('⚠️ ' + data.error);
      })
      .catch(function () { setMsg('⚠️ Sin conexión con el servidor.'); })
      .then(function () { loading = false; });
  }

  function postJson(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok && data.ok !== false, data: data }; });
      })
      .catch(function () { return { ok: false, data: { error: 'Sin conexión con el servidor.' } }; });
  }

  document.getElementById('btn-daily-save').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    setMsg('Guardando la ficha de hoy…');
    postJson('/api/backups/daily/save').then(function (r) {
      btn.disabled = false;
      if (!r.ok) return setMsg(r.data.pinRequired ? '🔒 Hace falta el PIN del Studio.' : '⚠️ ' + (r.data.error || 'No se pudo guardar.'));
      setMsg('✅ Ficha de hoy guardada a las ' + fmtTime(r.data.item && r.data.item.savedAt) + '.');
      load();
    });
  });

  document.getElementById('btn-daily-refresh').addEventListener('click', function () {
    setMsg('');
    load({ ask: true });
  });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var card = btn.closest('.daily-card');
    var id = card && card.getAttribute('data-id');
    if (!id) return;
    var act = btn.getAttribute('data-act');
    var panel = card.querySelector('.daily-restore');
    if (act === 'open') { panel.hidden = !panel.hidden; return; }
    if (act === 'cancel') { panel.hidden = true; return; }
    if (act === 'download') {
      var go = function () { window.location.href = '/api/backups/daily/' + encodeURIComponent(id) + '/download'; };
      if (window.StudioPin) window.StudioPin.ensureUnlocked().then(function (ok) { if (ok) go(); });
      else go();
      return;
    }
    if (act === 'restore') {
      var parts = Array.prototype.map.call(panel.querySelectorAll('input:checked'), function (i) { return i.value; });
      if (!parts.length) return setMsg('Elige al menos una cosa para recuperar.');
      btn.disabled = true;
      setMsg('Recuperando…');
      postJson('/api/backups/daily/' + encodeURIComponent(id) + '/restore', { parts: parts }).then(function (r) {
        btn.disabled = false;
        if (!r.ok) return setMsg(r.data.pinRequired ? '🔒 Hace falta el PIN del Studio.' : '⚠️ ' + (r.data.error || 'No se pudo recuperar.'));
        var names = { config: 'configuración', mvps: 'MVPs', superfans: 'Super Fans', history: 'historial' };
        var undo = r.data.undo ? ' Si quieres deshacerlo, usa la copia 🛟 de las ' + fmtTime(r.data.undo.savedAt) + '.' : '';
        setMsg('✅ Recuperado: ' + parts.map(function (p) { return names[p] || p; }).join(', ') + '.' + undo);
        load();
      });
    }
  });

  // Se cargan al abrir la pestaña ☁️ Nube y al poner el PIN
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-tab="cloud"]')) setTimeout(function () { load(); }, 50);
  });
  window.addEventListener('studio-pin:changed', function () { load(); });
})();
