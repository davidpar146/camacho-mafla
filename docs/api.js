/* Comunicación con el servidor de Google e ingreso. Los datos del negocio nunca se guardan en el navegador: solo la sesión, hasta cerrar la pestaña. */
(function () {
  'use strict';
  var C = window.CM_CONFIG || {}, URL_ = String(C.API_URL || '').trim(), LL = 'cm_sesion', ses = null;
  try { ses = JSON.parse(sessionStorage.getItem(LL)); } catch (e) { /* sin memoria */ }
  function recordar(s) { ses = s; try { if (s) sessionStorage.setItem(LL, JSON.stringify(s)); else sessionStorage.removeItem(LL); } catch (e) { /* sin memoria */ } }
  function falla(code, m) { var e = new Error(m); e.code = code; return e; }
  function enviar(c) {
    var corte = new AbortController(), r = setTimeout(function () { corte.abort(); }, 90000);
    // text/plain: así el navegador no hace la consulta previa, que Apps Script no contesta.
    return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(c), cache: 'no-store', signal: corte.signal })
      .then(function (x) { return x.json(); }).catch(function () { throw falla('RED', 'No hubo respuesta del servidor. Revise el internet.'); }).finally(function () { clearTimeout(r); });
  }
  function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  /** Repite una vez si se cortó la red o el servidor estaba ocupado: va con la misma clave (op), así que no se guarda dos veces. */
  function llamar(action, data) {
    var mia = ses, c = { action: action, session: mia && mia.session, data: data || {}, op: Date.now().toString(36) + Math.random().toString(36).slice(2) };
    function una() { return enviar(c).then(function (r) { if (r && r.ok) return r.data; throw falla((r && r.code) || 'INTERNO', (r && r.error) || 'Algo falló en el servidor.'); }); }
    return una().catch(function (e) { if ((e.code !== 'RED' && e.code !== 'OCUPADO') || action === 'entrar') throw e; return espera(2000).then(una); })
      .catch(function (e) { if (e.code === 'AUTH' && ses === mia) recordar(null); throw e; });
  }
  function cargarGoogle() {
    return new Promise(function (ok, no) {
      if (window.google && window.google.accounts) return ok(window.google);
      var s = document.createElement('script'), r = setTimeout(function () { no(); }, 15000); s.src = 'https://accounts.google.com/gsi/client';
      s.onload = function () { clearTimeout(r); if (window.google && window.google.accounts) ok(window.google); else no(); }; s.onerror = function () { clearTimeout(r); no(); }; document.head.appendChild(s);
    });
  }
  /** Pone el botón de Google en `caja` y llama `alEntrar` cuando el servidor reconoce a la persona. */
  function ingreso(caja, avisar, alEntrar) {
    if (!C.CLIENTE) return avisar('Falta poner el ID de cliente de Google en config.js.');
    cargarGoogle().then(function (g) {
      g.accounts.id.initialize({ client_id: C.CLIENTE, callback: function (r) { avisar('Verificando…', 1); llamar('entrar', { idToken: r.credential }).then(function (s) { recordar(s); alEntrar(); }, function (e) { avisar(e.message); }); } });
      g.accounts.id.renderButton(caja, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es', width: 280 });
    }, function () { avisar('No cargó el ingreso de Google. Revise el internet y vuelva a abrir la página.'); });
  }
  window.API = { REAL: !!URL_, llamar: llamar, ingreso: ingreso, sesion: function () { return ses; }, salir: function () { var p = llamar('salir').catch(function () {}); recordar(null); return p; } };
})();
