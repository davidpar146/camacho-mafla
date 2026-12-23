/* Pantallas de Camacho Mafla. Todo cambio pasa por `guardar()`: con servidor envía solo lo que cambió; sin él (demostración) queda en el navegador. */
(function () {
  'use strict';
  var M = window.Motor, D = window.Docs, $ = D.plata, app = document.getElementById('app'), dlg = document.getElementById('dlg');
  var LLAVE = 'cm_demo_v1', ver = { id: 'inicio', per: hoy().slice(0, 7), q: '' };
  function dos(n) { return ('0' + n).slice(-2); }
  function hoy() { var d = new Date(); return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fecha(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—'; }
  function nid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  var REAL = API.REAL, TABLAS = ['terceros', 'inmuebles', 'contratos', 'gastos', 'recaudos', 'giros', 'pagos', 'lotes', 'tareas'], db, yo = { rol: 'admin' }, rev = 0, base = null, ocupado = false, gente = null, ultima = null, turno = 0;
  function copia(x) { return JSON.parse(JSON.stringify(x)); }
  if (!REAL) { try { db = JSON.parse(localStorage.getItem(LLAVE)); } catch (e) { /* sin memoria */ } if (!db) db = window.crearDemo(M); if (!db.params.uvts) db.params.uvts = { 2026: db.params.uvt }; }
  /** Qué puede hacer cada rol. El servidor lo vuelve a revisar: esto solo evita mostrar botones que no sirven. */
  var MIRAR = /^(cerrar|menu|ir|mes|detcobro|estado|copiar|pdf|bajarlote|salir|recargar)$/, JEFE = /^(anular\w*|parametros|usuario)$/;
  function puede(a) { a = a.split(':')[0]; return yo.rol === 'admin' || MIRAR.test(a) || (yo.rol === 'asistente' && !JEFE.test(a)); }
  /** Deja los datos como `n` sin cambiar los objetos que ya usan las pantallas y formularios abiertos. */
  function poner(n) {
    function igualar(o, x) { Object.keys(o).forEach(function (k) { delete o[k]; }); return Object.assign(o, x); }
    n = copia(n); if (!db) { db = n; return; }
    TABLAS.forEach(function (t) { var m = {}; db[t].forEach(function (o) { m[o.id] = o; }); db[t] = n[t].map(function (x) { return m[x.id] ? igualar(m[x.id], x) : x; }); });
    igualar(db.params, n.params); db.bitacora = n.bitacora;
  }
  function cambios() {
    var l = JSON.stringify(db.params) === JSON.stringify(base.params) ? [] : [{ t: 'params', d: db.params }];
    TABLAS.forEach(function (t) { var m = {}; base[t].forEach(function (o) { m[o.id] = JSON.stringify(o); }); db[t].forEach(function (o) { if (m[o.id] !== JSON.stringify(o)) l.push({ t: t, d: o }); }); });
    return l;
  }
  function trabado(si) { ocupado = si; document.body.classList.toggle('ocupado', si); }
  function leer() { var mio = ++turno; return API.llamar('leer').then(function (r) { if (mio !== turno) return; /* mientras llegaba se guardó algo: esta copia ya es vieja */ r.db.lotes.reverse(); poner(r.db); base = copia(db); rev = r.rev; yo = r.usuario; if (ver.per < db.params.inicio) ver.per = db.params.inicio; pintar(); }); }
  function alFallar(e) { if (e.code === 'AUTH') { db = null; base = null; entrada(e.message); } else toast(e.message); }
  function anotar(que) { db.bitacora.unshift({ f: hoy() + ' ' + dos(new Date().getHours()) + ':' + dos(new Date().getMinutes()), que: que }); db.bitacora.length = Math.min(db.bitacora.length, 300); if (REAL) return; /* con servidor no queda copia en el navegador */ try { localStorage.setItem(LLAVE, JSON.stringify(db)); } catch (e) { /* sin memoria */ } }
  /** Guarda lo que cambió y después sigue con `luego`. Si el servidor no lo acepta, todo vuelve a como estaba y el formulario se abre otra vez con lo escrito. */
  function guardar(que, luego) {
    var f = ultima; ultima = null; luego = luego || function () {};
    if (!REAL) { anotar(que); pintar(); toast(que); return luego(); }
    var l = cambios(); if (!l.length) { pintar(); toast('No había cambios.'); return luego(); }
    trabado(true); turno++; toast('Guardando…');
    API.llamar('guardar', { rev: rev, cambios: l, que: que }).then(function (r) { rev = r.rev; anotar(que); base = copia(db); trabado(false); pintar(); toast(que); luego(); }, function (e) {
      if (e.code === 'AUTH') { trabado(false); return alFallar(e); }
      poner(base); var duda = e.code === 'RED' || e.code === 'CONFLICTO' || e.code === 'INTERNO', m = e.message;
      if (e.code === 'RED') m += ' No se sabe si alcanzó a guardar: revise antes de repetirlo.';
      return (duda ? leer() : Promise.resolve()).catch(function (x) { if (x.code === 'AUTH') { alFallar(x); throw x; } }).then(function () { trabado(false); pintar(); reabrir(f, m); }, function () { trabado(false); });
    });
  }
  function reabrir(f, m) { if (!f) return toast(m); document.getElementById('toast').hidden = true; dlg.replaceChildren(f.nodo); dlg.showModal(); alGuardar = f.fn; var p = document.getElementById('f_err'); if (p) { p.textContent = m; p.hidden = false; p.scrollIntoView({ block: 'nearest' }); } else toast(m); }
  var reloj; function toast(t) { var e = document.getElementById('toast'); e.textContent = t; e.hidden = false; clearTimeout(reloj); reloj = setTimeout(function () { e.hidden = true; }, 3800); }
  function ter(id) { return M.por(id, db.terceros) || {}; } function inm(id) { return M.por(id, db.inmuebles) || {}; } function con(id) { return M.por(id, db.contratos); }
  function roles(r) { return db.terceros.filter(function (t) { return t.rol === r; }); }
  function vivo(c) { return !c.terminado || c.terminado >= hoy(); }
  function libre(i) { return !db.contratos.some(function (c) { return c.inmuebleId === i.id && vivo(c); }); }
  function et(c, t) { return '<span class="e ' + c + '">' + esc(t) + '</span>'; }
  function btn(a, t, c) { return !puede(a) ? '' : '<button type="button" class="btn ' + (c || '') + '" data-a="' + esc(a) + '">' + esc(t) + '</button>'; }
  function vacio(t) { return '<p class="vacio">' + esc(t) + '</p>'; }
  /** Tabla que en el celular se vuelve lista. cols: ['Título', 'd'=derecha] */
  function tabla(cols, filas, pie) {
    if (!filas.length) return vacio('Nada por aquí.');
    return '<div class="scroll"><table class="m"><thead><tr>' + cols.map(function (c) { return '<th class="' + (c[1] || '') + '">' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>' + filas.map(function (f) { return '<tr>' + f.map(function (x, i) { return '<td data-l="' + cols[i][0] + '" class="' + (cols[i][1] ? 'd n' : '') + '">' + x + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>' + (pie ? '<tfoot><tr>' + pie.map(function (x, i) { return '<td data-l="' + cols[i][0] + '" class="' + (cols[i][1] ? 'd n' : '') + '">' + x + '</td>'; }).join('') + '</tr></tfoot>' : '') + '</table></div>';
  }
  function dosL(a, b) { return '<div>' + esc(a) + '<div class="s">' + esc(b) + '</div></div>'; }
  function bloque(t, der, cuerpo) { return '<section class="card"><div class="fil sep"><h2>' + t + '</h2>' + (der || '') + '</div>' + cuerpo + '</section>'; }
  function filtra(l, f) { var q = ver.q.toLowerCase(); return q ? l.filter(function (x) { return f(x).toLowerCase().indexOf(q) >= 0; }) : l; }
  function buscador() { return '<input class="busca" id="busca" type="search" aria-label="Buscar" placeholder="Buscar" value="' + esc(ver.q) + '">'; }

  /* ---------- diálogos y formularios ---------- */
  var alGuardar = null;
  function abrir(tit, cuerpo, pie) { dlg.innerHTML = '<form method="dialog" novalidate><div class="dc"><h2>' + esc(tit) + '</h2>' + btn('cerrar', 'Cerrar', 'c') + '</div><div class="db">' + cuerpo + '</div><div class="dp">' + pie + '</div></form>'; if (!dlg.open) dlg.showModal(); dlg.querySelector('.db').scrollTop = 0; }
  function miles(v) { var n = String(v == null ? '' : v).replace(/\D/g, ''); return n ? Number(n).toLocaleString('es-CO') : ''; }
  /** campos: {k, l, t: texto|plata|pct|fecha|mes|sel|si|h|nota, o: opciones, req, ay, v} */
  function forma(tit, campos, fn, texto) {
    abrir(tit, '<div class="campos">' + campos.map(function (c) {
      if (c.t === 'h') return '<h3>' + esc(c.l) + '</h3>'; if (c.t === 'nota') return '<div class="aviso in">' + esc(c.l) + '</div>';
      var id = 'f_' + c.k, v = c.v == null ? '' : c.v, ay = c.ay ? '<small>' + esc(c.ay) + '</small>' : '', cl = c.an ? ' class="an"' : '';
      if (c.t === 'si') return '<label class="ch an"><input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '><span>' + esc(c.l) + ay + '</span></label>';
      if (c.t === 'sel') return '<label' + cl + '>' + esc(c.l) + ay + '<select id="' + id + '">' + c.o.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
      var tp = c.t === 'fecha' ? 'date' : c.t === 'mes' ? 'month' : 'text';
      return '<label' + cl + '>' + esc(c.l) + (c.req ? ' *' : '') + ay + '<input id="' + id + '" type="' + tp + '"' + (c.t === 'plata' ? ' inputmode="numeric" data-plata' : c.t === 'pct' ? ' inputmode="decimal"' : '') + ' value="' + esc(c.t === 'plata' ? miles(v) : c.t === 'pct' ? String(v).replace('.', ',') : v) + '" autocomplete="off"></label>';
    }).join('') + '</div><p id="f_err" class="aviso ro" style="margin-top:12px" role="alert" hidden></p>', '<button class="btn p">' + (texto || 'Guardar') + '</button>');
    alGuardar = function () {
      var r = {}, err = '';
      campos.forEach(function (c) {
        if (!c.k) return; var e = document.getElementById('f_' + c.k), v = c.t === 'si' ? e.checked : e.value.trim();
        if (c.t === 'plata') v = Number(v.replace(/\D/g, '')); if (c.t === 'pct') { v = Number(v.replace(',', '.')); if (!(v >= 0 && v < 1e7)) err = err || 'Revise ' + c.l + '.'; }
        if (c.req && !v) err = err || 'Falta ' + c.l.toLowerCase() + '.'; r[c.k] = v;
      });
      err = err || fn(r); if (err) { var p = document.getElementById('f_err'); p.textContent = err; p.hidden = false; p.scrollIntoView({ block: 'nearest' }); }
    };
  }
  dlg.addEventListener('submit', function (e) { e.preventDefault(); if (alGuardar && !ocupado) alGuardar(); });
  dlg.addEventListener('input', function (e) { if (e.target.hasAttribute('data-plata')) e.target.value = miles(e.target.value); });
  function cerrar() { if (alGuardar && dlg.open) { var u = ultima = { nodo: dlg.firstElementChild, fn: alGuardar }; setTimeout(function () { if (ultima === u) ultima = null; }, 0); } alGuardar = null; if (dlg.open) dlg.close(); }
  function preguntar(t, txt, si, fn) { abrir(t, '<p>' + esc(txt) + '</p>', '<button class="btn p">' + esc(si) + '</button>'); alGuardar = function () { cerrar(); fn(); }; }
  function bajar(nombre, blob) {
    if (window.claude && window.claude.use) return window.claude.use('downloads').then(function (d) { if (!d) throw new Error('Esta vista no permite descargar archivos.'); return d.save({ filename: nombre, data: blob }); }).catch(function (e) { toast(e && e.message ? e.message : 'No se descargó.'); });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; a.click(); return Promise.resolve();
  }

  /* ---------- pantallas ---------- */
  function chipCobro(l) { var v = l.periodo + '-' + dos(con(l.contratoId).diaPago || 5); return l.pendiente <= 0 ? et('ok', 'Pagado') : l.pagado ? et('am', 'Abonó') : hoy() > v ? et('ro', 'En mora') : et('', 'Por pagar'); }
  function chipGiro(e) { return ({ girado: et('ok', 'Girado'), listo: et('in', 'Listo para girar'), 'falta recaudo': et('am', 'Falta recaudo'), 'en contra': et('ro', 'Saldo en contra'), 'en cero': et('', 'En cero') })[e.situacion]; }
  function chipFac(f) { return f.cambio ? et('ro', 'Cambió después de reportar') : f.estado === 'procesada' ? et('ok', 'Solicitud procesada') : f.estado === 'en proceso' ? et('in', 'Solicitud en proceso') : f.falta.length ? et('ro', 'Falta ' + f.falta.join(', ')) : et('am', 'Por reportar'); }
  function lista(l, max) {
    return l.length ? '<ul class="tar">' + l.slice(0, max || 99).map(function (t) {
      return t.k ? '<li><span class="pt ' + t.nivel + '"></span><div class="x"><b>' + esc(t.titulo) + '</b><span class="s">' + esc(t.detalle) + '</span></div>' + btn('ir:' + t.ir + ':' + (t.per || ''), 'Abrir', 'c') + '</li>'
        : '<li class="' + (t.hecha ? 'h' : '') + '"><input type="checkbox" aria-label="Marcar hecha" data-tarea="' + t.id + '"' + (puede('tarea') ? '' : ' disabled') + (t.hecha ? ' checked' : '') + '><div class="x"><b>' + esc(t.titulo) + '</b><span class="s">' + [t.detalle, t.responsable, t.vence ? (!t.hecha && t.vence < hoy() ? 'Vencida el ' : 'Para el ') + fecha(t.vence) : '', t.repite === 'mensual' ? 'Se repite cada mes' : ''].filter(Boolean).map(esc).join(' · ') + '</span></div>' + btn('tarea:' + t.id, 'Editar', 'c') + '</li>';
    }).join('') + '</ul>' : vacio('Todo al día.');
  }
  var P = {
    inicio: function () {
      var L = M.liquidaciones(db, ver.per), E = M.estados(db, ver.per), F = M.facturas(db, ver.per), cob = M.suma(L, 'cobro'), pag = M.suma(L, 'pagado');
      var gir = M.suma(E.filter(function (e) { return e.giro; }), 'total'), tot = M.suma(E.filter(function (e) { return e.total > 0; }), 'total'), rep = F.filter(function (f) { return f.estado !== 'por reportar'; }).length;
      var gi = M.suma(db.gastos.filter(function (g) { return !g.anulado && g.cargo === 'inmobiliaria' && g.periodo === ver.per; }), 'valor');
      function b(ir, t, v, a, z, s) { return '<button type="button" data-a="ir:' + ir + ':"><span class="s">' + t + '</span><b class="n">' + v + '</b>' + (z == null ? '' : '<div class="barra"><i style="width:' + Math.min(100, z ? a / z * 100 : 0) + '%"></i></div>') + '<span class="s">' + s + '</span></button>'; }
      var man = db.tareas.filter(function (t) { return !t.hecha; }), aut = M.automaticas(db, hoy());
      return '<section class="card ciclo">' + b('cobros', 'Recaudado', $(pag), pag, cob, 'de ' + $(cob) + ' por cobrar') + b('giros', 'Girado a dueños', $(gir), gir, tot, 'de ' + $(tot) + ' por girar') + b('facturacion', 'Facturas reportadas', rep + ' de ' + F.length, rep, F.length, F.length - rep ? 'Faltan ' + (F.length - rep) : 'Mes completo') + b('gastos', 'Comisión del mes', $(M.suma(L, 'comision')), 0, null, 'más IVA ' + $(M.suma(L, 'ivaComision')) + '. Gastos propios ' + $(gi)) + '</section>' +
        '<div class="dos">' + bloque('Contratos del mes', '', tabla([['Inmueble'], ['Paga', 'd'], ['Cobro'], ['Giro al dueño']], L.map(function (l) { return [dosL(inm(l.inmuebleId).dir, ter(l.arrendatarioId).nombre), $(l.cobro), chipCobro(l), l.duenos.map(function (o) { return chipGiro(E.find(function (e) { return e.arrendadorId === o.id; })); }).join(' ')]; }))) +
        bloque('Pendientes', btn('tarea:', 'Nueva tarea', 'c'), lista(aut.concat(man), 9) + (aut.length + man.length > 9 ? btn('ir:tareas:', 'Ver los ' + (aut.length + man.length), 'c') : '')) + '</div>';
    },
    tareas: function () {
      var man = db.tareas.slice().sort(function (a, b) { return (a.hecha ? 1 : 0) - (b.hecha ? 1 : 0) || (a.vence < b.vence ? -1 : 1); });
      return '<div class="dos">' + bloque('Lo que piden los datos', '', '<p class="s">Salen solas y se quitan cuando se resuelven.</p>' + lista(M.automaticas(db, hoy()))) + bloque('Tareas del equipo', btn('tarea:', 'Nueva tarea', 'c p'), lista(man)) + '</div>';
    },
    arrendadores: function () { return personas('arrendador'); }, arrendatarios: function () { return personas('arrendatario'); },
    inmuebles: function () {
      return '<div class="fil sep">' + buscador() + btn('inmueble:', 'Nuevo inmueble', 'p') + '</div><div class="tarj">' + filtra(db.inmuebles, function (i) { return i.dir + i.duenos.map(function (o) { return ter(o.id).nombre; }).join(); }).map(function (i) {
        var c = db.contratos.find(function (x) { return x.inmuebleId === i.id && vivo(x); });
        return '<article class="card"><div class="fil sep"><h2>' + esc(i.dir) + '</h2>' + (c ? et('ok', 'Arrendado') : et('am', 'Desocupado')) + '</div><dl><dt>Uso</dt><dd>' + esc(i.tipo) + ', ' + i.uso + '</dd>' + i.duenos.map(function (o) { return '<dt>Dueño</dt><dd>' + esc(ter(o.id).nombre) + (o.pct < 100 ? ' ' + String(o.pct).replace('.', ',') + '%' : '') + '</dd>'; }).join('') + (c ? '<dt>Arrendatario</dt><dd>' + esc(ter(c.arrendatarioId).nombre) + '</dd>' : '') + '</dl><div class="fil">' + btn('inmueble:' + i.id, 'Editar', 'c') + (c ? '' : btn('contrato::' + i.id, 'Arrendar', 'c p')) + btn('gasto::' + i.id, 'Gasto', 'c') + '</div></article>';
      }).join('') + '</div>';
    },
    contratos: function () {
      return bloque('Contratos', btn('contrato:', 'Nuevo contrato', 'p'), tabla([['Inmueble'], ['Canon', 'd'], ['Vigencia'], ['Comisión'], ['Seguro'], ['']], db.contratos.map(function (c) {
        var q = c.fin ? M.diasEntre(hoy(), c.fin) : 999;
        return [dosL(inm(c.inmuebleId).dir, ter(c.arrendatarioId).nombre), $(M.canonDe(c, ver.per)), dosL(fecha(c.inicio) + ' a ' + fecha(c.fin), '') + (c.terminado ? et('', 'Terminado ' + fecha(c.terminado)) : q < 0 ? et('ro', 'Vencido') : q <= 100 ? et('am', 'Vence en ' + q + ' días') : ''), String(c.comisionPct).replace('.', ',') + '%', c.seguro.aplica ? dosL($(M.aseguradoDe(c, ver.per) * c.seguro.pct / 100), 'Lo paga el ' + (c.seguro.cargo === 'arrendador' ? 'dueño' : 'arrendatario')) : 'No', '<div class="fil">' + btn('aumento:' + c.id, 'Aumentar canon', 'c') + btn('contrato:' + c.id, 'Editar', 'c') + (c.terminado ? '' : btn('terminar:' + c.id, 'Terminar', 'c r')) + '</div>'];
      })));
    },
    cobros: function () {
      var L = M.liquidaciones(db, ver.per), ant = M.cartera(db, M.mover(ver.per, -1));
      return (ant.length ? '<div class="aviso ro">Hay ' + $(M.suma(ant, 'pendiente')) + ' pendientes de meses anteriores: ' + ant.map(function (l) { return esc(ter(l.arrendatarioId).nombre) + ' (' + M.mesTxt(l.periodo) + ')'; }).join(', ') + '.</div>' : '') +
        bloque('Por cobrar a arrendatarios', '', tabla([['Arrendatario'], ['Debe pagar', 'd'], ['Pagado', 'd'], ['Pendiente', 'd'], ['Estado'], ['']], L.map(function (l) { return [dosL(ter(l.arrendatarioId).nombre, inm(l.inmuebleId).dir), $(l.cobro), $(l.pagado), $(l.pendiente), chipCobro(l), '<div class="fil">' + (l.pendiente > 0 ? btn('recaudo:' + l.contratoId, 'Registrar pago', 'c p') : '') + btn('detcobro:' + l.contratoId, 'Detalle', 'c') + '</div>']; }), ['Total', $(M.suma(L, 'cobro')), $(M.suma(L, 'pagado')), $(M.suma(L, 'pendiente')), '', '']));
    },
    giros: function () {
      var E = M.estados(db, ver.per);
      return bloque('Cuánto transferir a cada dueño', '', tabla([['Arrendador'], ['Canon e IVA', 'd'], ['Descuentos', 'd'], ['Saldo anterior', 'd'], ['A transferir', 'd'], ['Estado'], ['']], E.map(function (e) {
        var t = ter(e.arrendadorId), br = M.suma(e.items, function (x) { return x.canon + x.iva; });
        return [dosL(t.nombre, t.cuenta ? t.banco + ' ' + t.tipoCuenta + ' ' + t.cuenta : 'Sin cuenta bancaria'), $(br), $(br - (e.total - e.anterior)), $(e.anterior), '<b>' + $(e.total) + '</b>', chipGiro(e), '<div class="fil">' + (e.giro || e.total <= 0 ? '' : btn('girar:' + e.arrendadorId, 'Registrar giro', 'c' + (e.situacion === 'listo' ? ' p' : ''))) + btn('estado:' + e.arrendadorId, 'Estado de cuenta', 'c') + '</div>'];
      })) + '<p class="s" style="margin-top:8px">Un saldo en contra se descuenta solo en el mes siguiente. Al registrar el giro, ese estado de cuenta queda fijo.</p>');
    },
    porpagar: function () {
      var l = M.porPagar(db, ver.per), f = l.filter(function (x) { return !x.pago; });
      return bloque('Administraciones, seguros y arreglos por pagar', et(f.length ? 'am' : 'ok', f.length ? 'Faltan ' + $(M.suma(f, 'valor')) : 'Todo pagado'), tabla([['Se le paga a'], ['Concepto'], ['Valor', 'd'], ['']], l.map(function (x) { return [dosL(x.a, x.tipo), esc(x.detalle), $(x.valor), x.pago ? et('ok', 'Pagado ' + fecha(x.pago.fecha)) + ' ' + btn('despagar:' + x.pago.id, 'Deshacer', 'c') : btn('pagar:' + x.k, 'Marcar pagado', 'c p')]; })));
    },
    gastos: function () {
      var l = db.gastos.filter(function (g) { return !g.anulado && g.periodo === ver.per; }), n = { arrendador: 'Dueño', arrendatario: 'Arrendatario', inmobiliaria: 'Inmobiliaria' }, c = { arrendador: 'in', arrendatario: 'am', inmobiliaria: '' };
      return bloque('Gastos ocasionados', btn('gasto:', 'Nuevo gasto', 'p'), tabla([['Concepto'], ['Inmueble'], ['Se le carga a'], ['Valor', 'd'], ['']], l.map(function (g) { return [dosL(g.concepto, [g.proveedor, fecha(g.fecha)].filter(Boolean).join(' · ')), esc(inm(g.inmuebleId).dir || 'General'), et(c[g.cargo], n[g.cargo]), $(g.valor), btn('anulargasto:' + g.id, 'Anular', 'c r')]; })));
    },
    facturacion: function () {
      var F = M.facturas(db, ver.per), pr = F.filter(function (f) { return f.estado === 'por reportar'; }), ok = pr.filter(function (f) { return !f.falta.length; }), mal = pr.length - ok.length, cam = F.some(function (f) { return f.cambio; });
      return '<section class="card fil sep"><div><h2>' + (ok.length ? ok.length + ' facturas listas para reportar, ' + $(M.suma(ok, 'total')) : pr.length ? 'Faltan datos para reportar' : 'Las facturas de este mes ya se reportaron') + '</h2><p class="s">Incluye arriendo, administración, comisión con IVA y seguros.' + (mal ? ' ' + mal + ' quedan por fuera hasta completar datos.' : '') + '</p></div>' + (ok.length ? btn('reportar', 'Reportar todo', 'p') : '') + '</section>' +
        (cam ? '<div class="aviso ro">Hay facturas cuyo valor cambió después de reportarlas. Revise si necesitan nota crédito o débito.</div>' : '') +
        bloque('Facturas de ' + M.mesTxt(ver.per), '', tabla([['Se le factura a'], ['Qué se factura'], ['Subtotal', 'd'], ['IVA', 'd'], ['Total', 'd'], ['Estado']], F.map(function (f) { return [dosL(ter(f.terceroId).nombre, f.tipo + (f.numero ? ' · ' + f.numero : '')), '<div>' + f.lineas.map(function (x) { return '<div class="s">' + esc(x.desc) + '</div>'; }).join('') + '</div>', $(f.subtotal), $(f.iva), $(f.total), chipFac(f)]; }), ['Total', '', $(M.suma(F, 'subtotal')), $(M.suma(F, 'iva')), $(M.suma(F, 'total')), '']));
    },
    lotes: function () {
      return bloque('Lotes reportados', '', tabla([['Lote'], ['Facturas', 'd'], ['Total', 'd'], ['Estado'], ['']], db.lotes.filter(function (l) { return !l.anulado; }).map(function (l) { return [dosL(M.mesTxt(l.periodo), 'Reportado el ' + fecha(l.fecha)), l.facturas.length, $(M.suma(l.facturas, 'total')), l.estado === 'procesada' ? et('ok', 'Solicitud procesada') : et('in', 'Solicitud en proceso'), '<div class="fil">' + btn('bajarlote:' + l.id, 'Descargar Excel', 'c') + (l.estado === 'procesada' ? '' : btn('procesar:' + l.id, 'Ya se facturó', 'c p') + btn('anularlote:' + l.id, 'Anular', 'c r')) + '</div>']; })));
    },
    parametros: function () {
      var p = db.params, c = p.codigos;
      return bloque('Parámetros', btn('parametros', 'Editar', 'p'), '<div class="tarj" style="margin-top:12px"><dl>' + Object.keys(p.uvts).map(function (a) { return '<dt>UVT de ' + a + '</dt><dd>' + $(p.uvts[a]) + '</dd>'; }).join('') + '<dt>Base de retención en arriendos</dt><dd>' + p.reteBaseUvt + ' UVT (' + $(M.uvtDe(p, ver.per) * p.reteBaseUvt) + ')</dd><dt>Retención en la fuente</dt><dd>' + p.retePct + '%</dd><dt>Retención de ICA</dt><dd>' + p.icaMil + ' por mil</dd><dt>Retención de IVA</dt><dd>' + p.reteIvaPct + '%</dd><dt>IVA</dt><dd>' + p.ivaPct + '%</dd></dl><dl><dt>Comisión usual</dt><dd>' + p.comisionPct + '%</dd><dt>Seguro usual</dt><dd>' + String(p.seguroPct).replace('.', ',') + '%</dd><dt>Arranca en</dt><dd>' + M.mesTxt(p.inicio) + '</dd></dl><dl>' + [['vivienda', 'Arriendo vivienda'], ['comercial', 'Arriendo comercial'], ['admin', 'Administración'], ['comision', 'Comisión'], ['seguro', 'Seguro'], ['reembolso', 'Reembolso de gastos']].map(function (k) { return '<dt>Código Siigo: ' + k[1] + '</dt><dd>' + esc(c[k[0]]) + '</dd>'; }).join('') + '</dl></div>');
    },
    bitacora: function () { return bloque('Bitácora', '', tabla([['Cuándo'], ['Qué se hizo']], db.bitacora.map(function (b) { return [esc(b.f), esc(b.que)]; }))); },
    usuarios: function () {
      var n = { admin: 'Administrador', asistente: 'Asistente', consulta: 'Solo consulta' };
      if (!gente) { API.llamar('usuarios').then(function (l) { gente = l; if (ver.id === 'usuarios') pintar(); }, alFallar); return bloque('Usuarios', '', vacio('Cargando…')); }
      return bloque('Quiénes pueden entrar', btn('usuario:', 'Agregar usuario', 'p'), tabla([['Persona'], ['Rol'], ['Acceso'], ['']], gente.map(function (u) { return [dosL(u.nombre, u.correo), n[u.rol] || esc(u.rol), u.activo ? et('ok', 'Activo') : et('', 'Sin acceso'), btn('usuario:' + u.correo, 'Editar', 'c')]; })) + '<p class="s" style="margin-top:8px">El asistente registra todo, pero no anula ni cambia parámetros. Quien solo consulta ve y descarga.</p>');
    }
  };
  function personas(rol) {
    var l = filtra(roles(rol), function (t) { return t.nombre + t.doc; }), due = rol === 'arrendador';
    return '<div class="fil sep">' + buscador() + btn('persona:' + rol + ':', due ? 'Nuevo arrendador' : 'Nuevo arrendatario', 'p') + '</div><div class="tarj">' + l.map(function (t) {
      var is = due ? db.inmuebles.filter(function (i) { return i.duenos.some(function (o) { return o.id === t.id; }); }) : db.contratos.filter(function (c) { return c.arrendatarioId === t.id && vivo(c); }).map(function (c) { return inm(c.inmuebleId); }), f = M.faltantes(t); if (due && !t.cuenta) f.push('cuenta bancaria');
      return '<article class="card"><div><h2>' + esc(t.nombre) + '</h2><p class="s">' + esc(t.tipoDoc + ' ' + t.doc + (t.tipoDoc === 'NIT' ? '-' + M.dv(t.doc) : '')) + '</p></div>' + (f.length ? '<div>' + et('ro', 'Falta ' + f.join(', ')) + '</div>' : '') + '<dl><dt>Teléfono</dt><dd>' + esc(t.tel || '—') + '</dd><dt>Correo</dt><dd>' + esc(t.correo || '—') + '</dd>' + (due ? '<dt>Cuenta</dt><dd>' + esc(t.cuenta ? t.banco + ' ' + t.cuenta : '—') + '</dd>' : '<dt>Retiene</dt><dd>' + ([t.reteFte && 'fuente', t.reteIca && 'ICA', t.reteIva && 'IVA'].filter(Boolean).join(', ') || 'no') + '</dd>') + '<dt>Inmuebles</dt><dd>' + (is.map(function (i) { return esc(i.dir); }).join('; ') || '—') + '</dd></dl><div class="fil">' + btn('persona:' + rol + ':' + t.id, 'Editar', 'c') + (due ? btn('inmueble::' + t.id, 'Agregar inmueble', 'c') : is.length ? '' : btn('contrato:::' + t.id, 'Crear contrato', 'c p')) + '</div></article>';
    }).join('') + '</div>';
  }

  /* ---------- acciones ---------- */
  function opciones(l, f) { return [['', 'Elija…']].concat(l.map(function (x) { return [x.id, f(x)]; })); }
  function congelado(inmId, per) { return inm(inmId).duenos.find(function (o) { return M.giroDe(db, o.id, per); }); }
  var A = {
    cerrar: cerrar,
    menu: function () { var s = Menu.MENU.find(function (m) { return m.ops.some(function (o) { return o.id === ver.id; }); }); Menu.abrir({ admin: REAL && yo.rol === 'admin', sec: s.id, op: ver.id, ir: function (a, o) { A.ir(o, ''); } }); },
    ir: function (id, per) { ver.id = id; ver.q = ''; if (per) ver.per = per; pintar(); scrollTo(0, 0); },
    mes: function (n) { var p = M.mover(ver.per, +n); if (p >= db.params.inicio && p <= M.mover(hoy().slice(0, 7), 12)) { ver.per = p; pintar(); } },
    reiniciar: function () { preguntar('Volver a empezar', 'Se borra lo que haya escrito y vuelven los datos inventados.', 'Volver a empezar', function () { db = window.crearDemo(M); ultima = null; guardar('Demostración reiniciada'); }); },
    ingreso: function () { abrir('Nuevo ingreso', '<p>¿Quién llega?</p><p class="s">Al terminar, la plataforma lo lleva al paso siguiente: el inmueble del dueño o el contrato del arrendatario.</p>', btn('persona:arrendatario:', 'Arrendatario') + btn('persona:arrendador:', 'Arrendador', 'p')); },
    persona: function (rol, id) {
      var t = id ? ter(id) : { tipoDoc: 'CC', ciudad: 'Cali', tipoCuenta: 'Ahorros' }, due = rol === 'arrendador';
      forma((id ? 'Editar ' : 'Nuevo ') + rol, [
        { k: 'nombre', l: 'Nombre o razón social', v: t.nombre, req: 1, an: 1 }, { k: 'tipoDoc', l: 'Tipo de documento', t: 'sel', o: [['CC', 'Cédula'], ['NIT', 'NIT'], ['CE', 'Cédula de extranjería'], ['PA', 'Pasaporte']], v: t.tipoDoc }, { k: 'doc', l: 'Número', ay: 'Sin dígito de verificación', v: t.doc, req: 1 },
        { k: 'tel', l: 'Teléfono', v: t.tel }, { k: 'correo', l: 'Correo', ay: 'Ahí llega la factura', v: t.correo }, { k: 'dir', l: 'Dirección', v: t.dir }, { k: 'ciudad', l: 'Ciudad', v: t.ciudad }
      ].concat(due ? [{ t: 'h', l: 'Cuenta para transferirle' }, { k: 'banco', l: 'Banco', v: t.banco }, { k: 'tipoCuenta', l: 'Tipo', t: 'sel', o: [['Ahorros', 'Ahorros'], ['Corriente', 'Corriente'], ['Nequi', 'Nequi'], ['Daviplata', 'Daviplata']], v: t.tipoCuenta }, { k: 'cuenta', l: 'Número de cuenta', v: t.cuenta },
        { t: 'h', l: 'Impuestos' }, { k: 'respIva', l: 'Es responsable de IVA', ay: 'El arriendo comercial se factura con IVA', t: 'si', v: t.respIva }, { k: 'sinRete', l: 'No se le practica retención', ay: 'Régimen simple o autorretenedor', t: 'si', v: t.sinRete }]
        : [{ t: 'h', l: 'Retenciones que practica al pagar' }, { k: 'reteFte', l: 'Retención en la fuente', t: 'si', v: t.reteFte }, { k: 'reteIca', l: 'Retención de ICA', t: 'si', v: t.reteIca }, { k: 'reteIva', l: 'Retención de IVA', t: 'si', v: t.reteIva }]), function (r) {
        r.doc = r.doc.replace(/[.\s]/g, ''); if (/-/.test(r.doc)) return 'Escriba el número sin guion ni dígito de verificación.';
        if (r.correo && !/^\S+@\S+\.\S+$/.test(r.correo)) return 'El correo no está completo.';
        if (db.terceros.some(function (x) { return x.rol === rol && x.doc === r.doc && x.id !== id; })) return 'Ya existe un ' + rol + ' con ese documento.';
        if (id) { Object.assign(t, r); cerrar(); return void guardar('Se actualizó a ' + r.nombre); }
        r.id = nid('p'); r.rol = rol; db.terceros.push(r); ver.id = due ? 'arrendadores' : 'arrendatarios'; cerrar();
        guardar('Ingresó el ' + rol + ' ' + r.nombre, function () { if (due) A.inmueble('', r.id); else if (db.inmuebles.some(libre)) A.contrato('', '', r.id); });
      });
    },
    inmueble: function (id, dueno) {
      var i = id ? inm(id) : { uso: 'vivienda', tipo: 'Apartamento', duenos: [{ id: dueno || '', pct: 100 }] }, os = opciones(roles('arrendador'), function (t) { return t.nombre; }), usado = id && db.contratos.some(function (c) { return c.inmuebleId === id; });
      function o(n) { return i.duenos[n] || { id: '', pct: '' }; }
      forma(id ? 'Editar inmueble' : 'Nuevo inmueble', [{ k: 'dir', l: 'Dirección o nombre', v: i.dir, req: 1, an: 1 }, { k: 'tipo', l: 'Tipo', t: 'sel', o: ['Apartamento', 'Casa', 'Local', 'Oficina', 'Bodega', 'Consultorio', 'Lote'].map(function (x) { return [x, x]; }), v: i.tipo }, { k: 'uso', l: 'Uso', t: 'sel', o: [['vivienda', 'Vivienda (sin IVA)'], ['comercial', 'Comercial']], v: i.uso }, { k: 'copropiedad', l: 'Conjunto o edificio', ay: 'A quién se le paga la administración', v: i.copropiedad, an: 1 }, { t: 'h', l: 'Dueños y participación' }].concat([0, 1, 2].reduce(function (a, n) { return a.concat([{ k: 'd' + n, l: 'Dueño ' + (n + 1), t: 'sel', o: os, v: o(n).id }, { k: 'q' + n, l: 'Porcentaje', t: 'pct', v: o(n).pct }]); }, [])), function (r) {
        var ds = [0, 1, 2].filter(function (n) { return r['d' + n]; }).map(function (n) { return { id: r['d' + n], pct: r['q' + n] }; }), s = Math.round(M.suma(ds, 'pct') * 1000) / 1000;
        if (!ds.length) return 'Elija al menos un dueño.'; if (new Set(ds.map(function (d) { return d.id; })).size < ds.length) return 'Un dueño está repetido.';
        if (ds.some(function (d) { return !(d.pct > 0); })) return 'Cada dueño necesita su porcentaje.'; if (s !== 100) return 'Los porcentajes suman ' + String(s).replace('.', ',') + '%. Deben sumar 100%.';
        if (usado && JSON.stringify(ds) !== JSON.stringify(i.duenos) && i.duenos.some(function (d) { return M.giroDe(db, d.id, hoy().slice(0, 7)); })) return 'Este mes ya se le giró a un dueño. Cambie la participación el mes entrante o anule el giro.';
        var x = { dir: r.dir, tipo: r.tipo, uso: r.uso, copropiedad: r.copropiedad, duenos: ds }; cerrar();
        if (id) Object.assign(i, x); else { x.id = nid('m'); db.inmuebles.push(x); ver.id = 'inmuebles'; } guardar(id ? 'Se actualizó ' + r.dir : 'Ingresó el inmueble ' + r.dir);
      });
    },
    contrato: function (id, im, ar) {
      var p = db.params, c = id ? con(id) : { inmuebleId: im || '', arrendatarioId: ar || '', diaPago: 5, inicio: hoy(), comisionPct: p.comisionPct, seguro: { aplica: true, cargo: 'arrendador', pct: p.seguroPct }, admin: { modo: 'directa' }, canones: [] };
      var ls = db.inmuebles.filter(libre);
      if (!id && !ls.length) { abrir('No hay inmuebles desocupados', '<p>Agregue el inmueble o termine el contrato anterior.</p>', btn('inmueble:', 'Nuevo inmueble', 'p')); return; }
      forma(id ? 'Editar contrato' : 'Nuevo contrato', (id ? [{ t: 'nota', l: inm(c.inmuebleId).dir + ', ' + ter(c.arrendatarioId).nombre + '. Los meses ya girados no cambian. Para subir el canon use "Aumentar canon".' }] : [{ k: 'inmuebleId', l: 'Inmueble', t: 'sel', o: opciones(ls, function (x) { return x.dir; }), v: c.inmuebleId, req: 1 }, { k: 'arrendatarioId', l: 'Arrendatario', t: 'sel', o: opciones(roles('arrendatario'), function (x) { return x.nombre; }), v: c.arrendatarioId, req: 1 }, { k: 'canon', l: 'Canon mensual', ay: 'Sin IVA ni administración', t: 'plata', req: 1 }, { k: 'inicio', l: 'Fecha de inicio', ay: 'El primer mes se cobra por días', t: 'fecha', v: c.inicio, req: 1 }]).concat([
        { k: 'fin', l: 'Fecha de vencimiento', ay: 'Avisa 100 días antes', t: 'fecha', v: c.fin }, { k: 'diaPago', l: 'Día límite de pago', t: 'plata', v: c.diaPago, req: 1 }, { k: 'comisionPct', l: 'Comisión de la inmobiliaria (%)', ay: 'Sobre el canon, más IVA', t: 'pct', v: c.comisionPct },
        { t: 'h', l: 'Administración de la copropiedad' }, { k: 'admModo', l: 'Quién la paga', t: 'sel', o: [['directa', 'No pasa por la inmobiliaria'], ['aparte', 'El arrendatario, además del canon'], ['incluida', 'Sale del canon del dueño']], v: c.admin.modo }, { k: 'admValor', l: 'Valor mensual', t: 'plata', v: c.admin.valor },
        { t: 'h', l: 'Seguro de arrendamiento' }, { k: 'segSi', l: 'Tiene seguro', t: 'si', v: c.seguro.aplica }, { k: 'segCargo', l: 'Se le carga a', t: 'sel', o: [['arrendador', 'Dueño'], ['arrendatario', 'Arrendatario']], v: c.seguro.cargo }, { k: 'segPct', l: 'Tarifa mensual (%)', t: 'pct', v: c.seguro.pct }, { k: 'segValor', l: 'Valor asegurado', ay: 'Vacío: se usa el canon', t: 'plata', v: id ? M.aseguradoDe(c, hoy().slice(0, 7)) : '' }, { k: 'aseguradora', l: 'Aseguradora', v: c.seguro.aseguradora }, { k: 'poliza', l: 'Póliza', v: c.seguro.poliza }, { k: 'segVence', l: 'Vence', t: 'fecha', v: c.seguro.vence }]), function (r) {
        if (r.diaPago < 1 || r.diaPago > 30) return 'El día de pago va de 1 a 30.'; if (r.fin && r.fin <= (r.inicio || c.inicio)) return 'El vencimiento debe ser después del inicio.'; if (r.admModo !== 'directa' && !r.admValor) return 'Falta el valor de la administración.'; if (r.comisionPct > 100) return 'Revise la comisión.';
        var canon = id ? M.canonDe(c, ver.per) : r.canon, x = { fin: r.fin, diaPago: r.diaPago, comisionPct: r.comisionPct, admin: { modo: r.admModo, valor: r.admValor }, seguro: { aplica: r.segSi, cargo: r.segCargo, pct: r.segPct, valorAsegurado: r.segValor || canon, aseguradora: r.aseguradora, poliza: r.poliza, vence: r.segVence } };
        if (id) { c.canones.forEach(function (k) { if (k.aseg && k.desde <= hoy().slice(0, 7)) k.aseg = 0; }); Object.assign(c, x); } else {
          var pi = r.inicio.slice(0, 7), fr = pi >= db.params.inicio && congelado(r.inmuebleId, pi); if (fr) return 'A ' + ter(fr.id).nombre + ' ya se le giró ' + M.mesTxt(pi) + '. Anule ese giro para incluir este contrato.';
          db.contratos.push(Object.assign(x, { id: nid('c'), inmuebleId: r.inmuebleId, arrendatarioId: r.arrendatarioId, inicio: r.inicio, terminado: '', canones: [{ desde: pi, valor: r.canon }] })); ver.id = 'contratos'; }
        cerrar(); guardar(id ? 'Se actualizó el contrato de ' + ter(c.arrendatarioId).nombre : 'Nuevo contrato: ' + inm(r.inmuebleId).dir + ' con ' + ter(r.arrendatarioId).nombre);
      });
    },
    aumento: function (id) {
      var c = con(id), a = M.canonDe(c, hoy().slice(0, 7));
      forma('Aumentar canon', [{ t: 'nota', l: 'Hoy paga ' + $(a) + '. Escriba el porcentaje o el valor nuevo. En vivienda urbana el tope es la inflación del año anterior.' }, { k: 'pct', l: 'Porcentaje de aumento', t: 'pct', v: '' }, { k: 'valor', l: 'O canon nuevo', t: 'plata' }, { k: 'desde', l: 'Desde qué mes', t: 'mes', v: M.mover(hoy().slice(0, 7), 1), req: 1 }, { k: 'seg', l: 'Subir también el valor asegurado', t: 'si', v: true }], function (r) {
        var v = r.valor || Math.round(a * (1 + r.pct / 100)); if (v <= 0 || v === a) return 'Escriba el porcentaje o el canon nuevo.'; if (congelado(c.inmuebleId, r.desde)) return 'Ese mes ya se giró al dueño. Use un mes siguiente.';
        c.canones = c.canones.filter(function (k) { return k.desde !== r.desde; }).concat({ desde: r.desde, valor: v, aseg: r.seg ? v : 0 }); cerrar(); guardar('Canon de ' + inm(c.inmuebleId).dir + ' pasa a ' + $(v) + ' desde ' + M.mesTxt(r.desde));
      });
    },
    terminar: function (id) { var c = con(id); forma('Terminar contrato', [{ t: 'nota', l: 'El último mes se cobra solo por los días ocupados.' }, { k: 'f', l: 'Fecha de entrega', t: 'fecha', v: hoy(), req: 1 }], function (r) { if (r.f < c.inicio) return 'La entrega no puede ser antes del inicio.'; if (congelado(c.inmuebleId, r.f.slice(0, 7))) return 'Ese mes ya se le giró al dueño. Anule el giro para recalcularlo.'; c.terminado = r.f; cerrar(); guardar('Terminó el contrato de ' + ter(c.arrendatarioId).nombre); }, 'Terminar contrato'); },
    recaudo: function (id) {
      var L = M.liquidaciones(db, ver.per).filter(function (l) { return l.pendiente > 0; }), l = id && L.find(function (x) { return x.contratoId === id; });
      if (!L.length) return toast('No hay nada por cobrar en ' + M.mesTxt(ver.per) + '.');
      forma('Registrar pago de ' + M.mesTxt(ver.per), [{ k: 'c', l: 'Arrendatario', t: 'sel', an: 1, req: 1, o: opciones(L.map(function (x) { return { id: x.contratoId, t: ter(x.arrendatarioId).nombre + ', debe ' + $(x.pendiente) }; }), function (x) { return x.t; }), v: id }, { k: 'valor', l: 'Valor recibido', ay: 'Vacío: paga todo lo que debe', t: 'plata', v: l ? l.pendiente : '' }, { k: 'fecha', l: 'Fecha', t: 'fecha', v: hoy(), req: 1 }, { k: 'medio', l: 'Cómo pagó', t: 'sel', o: ['Transferencia', 'Consignación', 'Efectivo', 'PSE', 'Tarjeta'].map(function (x) { return [x, x]; }) }, { k: 'ref', l: 'Referencia' }], function (r) {
        var x = M.liquidar(db, con(r.c), ver.per), v = r.valor || x.pendiente; if (v > x.pendiente) return 'Solo debe ' + $(x.pendiente) + ' en este mes. Lo que sobre regístrelo en el mes siguiente.';
        db.recaudos.push({ id: nid('r'), contratoId: r.c, periodo: ver.per, fecha: r.fecha, valor: v, medio: r.medio, ref: r.ref }); cerrar(); guardar(ter(x.arrendatarioId).nombre + ' pagó ' + $(v));
      });
    },
    detcobro: function (id) {
      var l = M.liquidar(db, con(id), ver.per), rs = db.recaudos.filter(function (r) { return !r.anulado && r.contratoId === id && r.periodo === ver.per; });
      var f = [['Canon' + (l.dias < 30 ? ' (' + l.dias + ' días de ' + $(l.canonMes) + ')' : ''), l.canon], ['IVA', l.iva], ['Administración', l.adminAparte], ['Seguro', l.seguroArr]].concat(l.gastosArr.map(function (g) { return [g.concepto, g.valor]; }), [['Retención en la fuente', -l.reteFte], ['Retención de ICA', -l.reteIca], ['Retención de IVA', -l.reteIva]]).filter(function (x) { return x[1]; });
      abrir(ter(l.arrendatarioId).nombre + ', ' + M.mesTxt(ver.per), '<table class="cta">' + f.map(function (x) { return '<tr><td>' + esc(x[0]) + '<td class="d n">' + $(x[1]); }).join('') + '<tr class="gran"><td>Debe pagar<td class="d n">' + $(l.cobro) + '</table><h3>Pagos</h3>' + (rs.length ? tabla([['Fecha'], ['Medio'], ['Valor', 'd'], ['']], rs.map(function (r) { return [fecha(r.fecha), esc(r.medio + (r.ref ? ' ' + r.ref : '')), $(r.valor), btn('anularrecaudo:' + r.id, 'Anular', 'c r')]; })) : '<p class="s">Todavía no ha pagado.</p>'), '');
    },
    anularrecaudo: function (id) { var r = M.por(id, db.recaudos); preguntar('Anular pago', 'Se anula el pago de ' + $(r.valor) + ' y vuelve a quedar pendiente.', 'Anular pago', function () { r.anulado = true; guardar('Se anuló un pago de ' + $(r.valor)); }); },
    girar: function (id) {
      var e = M.estado(db, id, ver.per), t = ter(id);
      forma('Registrar giro a ' + t.nombre, [{ t: 'nota', l: 'Total a transferir: ' + $(e.total) + (t.cuenta ? ' a ' + t.banco + ' ' + t.tipoCuenta + ' ' + t.cuenta : '. Este dueño no tiene cuenta registrada') + '.' + (e.porCobrar > 0 ? ' Ojo: los arrendatarios todavía deben ' + $(e.porCobrar) + '; estaría anticipando plata de la inmobiliaria.' : '') }, { k: 'fecha', l: 'Fecha', t: 'fecha', v: hoy(), req: 1 }, { k: 'medio', l: 'Medio', t: 'sel', o: ['Transferencia', 'Cheque', 'Efectivo'].map(function (x) { return [x, x]; }) }, { k: 'ref', l: 'Número de autorización', an: 1 }], function (r) {
        var ya = M.estado(db, id, ver.per); if (ya.giro || ya.total !== e.total) return 'El estado de cuenta cambió: ahora son ' + $(ya.total) + '. Cierre y vuelva a abrir el giro.';
        db.giros.push({ id: nid('g'), arrendadorId: id, periodo: ver.per, fecha: r.fecha, valor: e.total, medio: r.medio, ref: r.ref, foto: e }); cerrar(); guardar('Giro de ' + $(e.total) + ' a ' + t.nombre);
      }, 'Ya lo transferí');
    },
    anulargiro: function (id) {
      var g = M.por(id, db.giros), sig = db.giros.some(function (x) { return !x.anulado && x.arrendadorId === g.arrendadorId && x.periodo > g.periodo; });
      if (sig) return toast('Ya hay un giro de un mes posterior. Anule primero ese.');
      preguntar('Anular giro', 'El estado de cuenta se vuelve a calcular con los datos de hoy.', 'Anular giro', function () { g.anulado = true; guardar('Se anuló el giro de ' + $(g.valor) + ' a ' + ter(g.arrendadorId).nombre); }); },
    estado: function (id) {
      var e = M.estado(db, id, ver.per), t = ter(id);
      abrir('Estado de cuenta de ' + M.mesTxt(ver.per), '<p><b>' + esc(t.nombre) + '</b> <span class="s">' + esc(t.tipoDoc + ' ' + t.doc) + '</span></p>' + D.renglones(db, e).map(function (b) { return '<h3>' + esc(b.inm) + '</h3>' + (b.arr ? '<p class="s">' + esc(b.arr) + (b.dias < 30 ? ', ' + b.dias + ' días' : '') + '</p>' : '') + '<table class="cta">' + b.filas.map(function (f) { return '<tr><td>' + esc(f[0]) + '<td class="d n">' + $(f[1]); }).join('') + '<tr class="tt"><td>Neto<td class="d n">' + $(b.neto) + '</table>'; }).join('') + '<table class="cta" style="margin-top:14px">' + (e.anterior ? '<tr><td>Saldo en contra del mes anterior<td class="d n">' + $(e.anterior) : '') + '<tr class="gran"><td>' + (e.total < 0 ? 'Saldo en contra, pasa al mes siguiente' : 'Total a transferir') + '<td class="d n">' + $(e.total) + '</table>' + (e.giro ? '<p class="s">Girado el ' + fecha(e.giro.fecha) + ' por ' + esc(e.giro.medio) + '</p>' : ''),
        (e.giro ? btn('anulargiro:' + e.giro.id, 'Anular giro', 'r') : '') + btn('copiar:' + id, 'Copiar para WhatsApp') + btn('pdf:' + id, 'Descargar PDF', 'p'));
    },
    copiar: function (id) { navigator.clipboard.writeText(D.texto(db, M.estado(db, id, ver.per))).then(function () { toast('Copiado. Péguelo en WhatsApp.'); }, function () { toast('El navegador no dejó copiar.'); }); },
    pdf: function (id) { D.pdf(db, M.estado(db, id, ver.per)).then(function (b) { return bajar('Estado de cuenta ' + ter(id).nombre.replace(/[^\wáéíóúñÁÉÍÓÚÑ ]/g, '') + ' ' + ver.per + '.pdf', b); }).catch(function (e) { toast(e.message); }); },
    gasto: function (x, im) {
      forma('Nuevo gasto', [{ k: 'concepto', l: 'Qué se hizo', req: 1, an: 1 }, { k: 'inmuebleId', l: 'Inmueble', t: 'sel', o: [['', 'Ninguno, es de la inmobiliaria']].concat(db.inmuebles.map(function (i) { return [i.id, i.dir]; })), v: im }, { k: 'cargo', l: 'A quién se le carga', t: 'sel', o: [['arrendador', 'Al dueño: se descuenta del giro'], ['arrendatario', 'Al arrendatario: se suma al cobro'], ['inmobiliaria', 'A la inmobiliaria']] }, { k: 'valor', l: 'Valor', t: 'plata', req: 1 }, { k: 'fecha', l: 'Fecha', t: 'fecha', v: hoy(), req: 1 }, { k: 'proveedor', l: 'Quién hizo el trabajo' }, { k: 'periodo', l: 'Se descuenta o cobra en', t: 'mes', v: ver.per, req: 1 }], function (r) {
        if (r.cargo !== 'inmobiliaria' && !r.inmuebleId) return 'Elija el inmueble.'; if (r.periodo < db.params.inicio) return 'Ese mes es anterior al arranque de la plataforma.';
        var c = db.contratos.find(function (k) { return k.inmuebleId === r.inmuebleId && M.dias(k, r.periodo) > 0; });
        if (r.cargo === 'arrendatario' && !c) return 'Ese inmueble no tiene arrendatario en ese mes.';
        var fr = r.cargo === 'arrendador' && congelado(r.inmuebleId, r.periodo); if (fr) return 'A ' + ter(fr.id).nombre + ' ya se le giró ' + M.mesTxt(r.periodo) + '. Cárguelo al mes siguiente.';
        r.id = nid('g'); r.contratoId = c ? c.id : ''; db.gastos.push(r); ver.id = 'gastos'; ver.per = r.periodo; cerrar(); guardar('Gasto de ' + $(r.valor) + ': ' + r.concepto);
      });
    },
    anulargasto: function (id) { var g = M.por(id, db.gastos); if (g.cargo === 'arrendador' && congelado(g.inmuebleId, g.periodo)) return toast('Ya se descontó en un giro. Anule primero el giro.'); if (g.cargo === 'arrendatario' && db.lotes.some(function (l) { return !l.anulado && l.facturas.some(function (f) { return f.lineas.some(function (x) { return x.k === g.periodo + ':g' + g.id; }); }); })) return toast('Ya se reportó para factura. Anule primero el lote.'); preguntar('Anular gasto', g.concepto + ' por ' + $(g.valor), 'Anular gasto', function () { g.anulado = true; guardar('Se anuló el gasto ' + g.concepto); }); },
    pagar: function () { var k = [].slice.call(arguments).join(':'), x = M.porPagar(db, ver.per).find(function (p) { return p.k === k; }); db.pagos.push({ id: nid('p'), k: k, fecha: hoy(), valor: x.valor }); guardar('Pagado ' + $(x.valor) + ' a ' + x.a); },
    despagar: function (id) { M.por(id, db.pagos).anulado = true; guardar('Se deshizo un pago a terceros'); },
    reportar: function () {
      var f = M.facturas(db, ver.per).filter(function (x) { return x.estado === 'por reportar' && !x.falta.length; }), l = { id: nid('l'), periodo: ver.per, fecha: hoy(), estado: 'en proceso', facturas: f }; if (!f.length) return;
      db.lotes.unshift(l); ver.id = 'lotes'; guardar('Se reportaron ' + f.length + ' facturas de ' + M.mesTxt(ver.per), function () { A.bajarlote(l.id); });
    },
    bajarlote: function (id) { var l = M.por(id, db.lotes); bajar('Facturas Camacho Mafla ' + l.periodo + '.xlsx', D.libroLote(db, l)); },
    procesar: function (id) { var l = M.por(id, db.lotes); forma('Ya se facturó', [{ t: 'nota', l: 'Escriba el número de la primera factura; las otras ' + (l.facturas.length - 1) + ' siguen en orden.' }, { k: 'pre', l: 'Prefijo', v: 'FE' }, { k: 'n', l: 'Primera factura', t: 'plata', req: 1 }], function (r) {
      var us = {}; db.lotes.forEach(function (x) { if (!x.anulado) x.facturas.forEach(function (f) { us[f.numero] = 1; }); }); if (l.facturas.some(function (f, i) { return us[r.pre + ' ' + (r.n + i)]; })) return 'Alguno de esos números ya está usado en otro lote.';
      l.facturas.forEach(function (f, i) { f.numero = r.pre + ' ' + (r.n + i); }); l.estado = 'procesada'; cerrar(); guardar('Facturadas ' + r.pre + ' ' + r.n + ' a ' + (r.n + l.facturas.length - 1)); }); },
    anularlote: function (id) { var l = M.por(id, db.lotes); preguntar('Anular lote', 'Las ' + l.facturas.length + ' facturas vuelven a quedar por reportar.', 'Anular lote', function () { l.anulado = true; guardar('Se anuló un lote de ' + M.mesTxt(l.periodo)); }); },
    tarea: function (id) {
      var t = id ? M.por(id, db.tareas) : { vence: hoy(), repite: 'no' };
      forma(id ? 'Editar tarea' : 'Nueva tarea', [{ k: 'titulo', l: 'Tarea', v: t.titulo, req: 1, an: 1 }, { k: 'detalle', l: 'Detalle', v: t.detalle, an: 1 }, { k: 'vence', l: 'Para cuándo', t: 'fecha', v: t.vence }, { k: 'responsable', l: 'Responsable', v: t.responsable }, { k: 'repite', l: 'Se repite', t: 'sel', o: [['no', 'No'], ['mensual', 'Cada mes']], v: t.repite }], function (r) { if (r.repite === 'mensual' && !r.vence) return 'Una tarea mensual necesita fecha.'; if (id) Object.assign(t, r); else { r.id = nid('t'); db.tareas.push(r); } cerrar(); guardar('Tarea guardada: ' + r.titulo); });
    },
    parametros: function () {
      var p = db.params, c = p.codigos, a = +hoy().slice(0, 4), mov = db.recaudos.concat(db.giros, db.lotes, db.pagos).some(function (x) { return !x.anulado; });
      forma('Parámetros', [{ t: 'nota', l: 'Los cambios valen para todo lo que no se haya girado ni reportado.' }, { k: 'u_' + a, l: 'UVT de ' + a, t: 'plata', v: p.uvts[a], req: 1 }, { k: 'u_' + (a + 1), l: 'UVT de ' + (a + 1), ay: 'Póngala cuando la DIAN la publique', t: 'plata', v: p.uvts[a + 1] }, { k: 'reteBaseUvt', l: 'Base de retención (UVT)', t: 'pct', v: p.reteBaseUvt }, { k: 'retePct', l: 'Retención en la fuente (%)', t: 'pct', v: p.retePct }, { k: 'icaMil', l: 'Retención de ICA (por mil)', t: 'pct', v: p.icaMil }, { k: 'reteIvaPct', l: 'Retención de IVA (%)', t: 'pct', v: p.reteIvaPct }, { k: 'ivaPct', l: 'IVA (%)', t: 'pct', v: p.ivaPct }, { k: 'comisionPct', l: 'Comisión usual (%)', t: 'pct', v: p.comisionPct }, { k: 'seguroPct', l: 'Seguro usual (%)', t: 'pct', v: p.seguroPct }, { t: 'h', l: 'Códigos de producto en Siigo' }, { k: 'c_vivienda', l: 'Arriendo vivienda', v: c.vivienda }, { k: 'c_comercial', l: 'Arriendo comercial', v: c.comercial }, { k: 'c_admin', l: 'Administración', v: c.admin }, { k: 'c_comision', l: 'Comisión', v: c.comision }, { k: 'c_seguro', l: 'Seguro', v: c.seguro }, { k: 'c_reembolso', l: 'Reembolso de gastos', v: c.reembolso }].concat(mov ? [] : [{ k: 'inicio', l: 'Mes en que arranca la plataforma', ay: 'Queda fijo con el primer pago, giro o lote', t: 'mes', v: p.inicio, req: 1 }]), function (r) { Object.keys(r).forEach(function (k) { var x = k.slice(2); if (k.slice(0, 2) === 'c_') p.codigos[x] = r[k]; else if (k.slice(0, 2) === 'u_') { if (r[k]) p.uvts[x] = r[k]; } else p[k] = r[k]; }); if (ver.per < p.inicio) ver.per = p.inicio; cerrar(); guardar('Se cambiaron los parámetros'); });
    },
    usuario: function (correo) {
      var u = gente.find(function (x) { return x.correo === correo; }) || { rol: 'asistente', activo: true };
      forma(correo ? 'Editar usuario' : 'Agregar usuario', (correo ? [{ t: 'nota', l: correo }] : [{ k: 'correo', l: 'Correo de Google', req: 1, an: 1 }]).concat([{ k: 'nombre', l: 'Nombre', v: u.nombre, req: 1 }, { k: 'rol', l: 'Rol', t: 'sel', o: [['admin', 'Administrador'], ['asistente', 'Asistente'], ['consulta', 'Solo consulta']], v: u.rol }, { k: 'activo', l: 'Puede entrar', t: 'si', v: u.activo }]), function (r) {
        r.correo = correo || r.correo; trabado(true);
        API.llamar('guardarUsuario', r).then(function (l) { gente = l; trabado(false); cerrar(); pintar(); toast('Usuario guardado.'); }, function (e) { trabado(false); if (e.code === 'AUTH') return alFallar(e); var p = document.getElementById('f_err'); p.textContent = e.message; p.hidden = false; });
      });
    },
    recargar: function () { arrancar(); },
    salir: function () { turno++; API.salir(); db = null; base = null; gente = null; entrada(''); }
  };
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b || ocupado) return; var a = b.getAttribute('data-a').split(':'); if (!db && !/^(salir|recargar)$/.test(a[0])) return; A[a[0]].apply(null, a.slice(1)); });
  document.addEventListener('change', function (e) {
    var id = e.target.getAttribute('data-tarea'); if (!id) return; var t = M.por(id, db.tareas); t.hecha = e.target.checked;
    if (t.hecha && t.repite === 'mensual') { var p = M.mover(t.vence.slice(0, 7), 1); db.tareas.push(Object.assign({}, t, { id: nid('t'), hecha: false, vence: p + '-' + dos(Math.min(M.ultimoDia(p), +t.vence.slice(8))) })); t.repite = 'no'; }
    guardar((t.hecha ? 'Tarea hecha: ' : 'Tarea reabierta: ') + t.titulo);
  });
  app.addEventListener('input', function (e) { if (e.target.id !== 'busca') return; ver.q = e.target.value; var p = e.target.selectionStart; pintar(); var b = document.getElementById('busca'); b.focus(); b.setSelectionRange(p, p); });
  dlg.addEventListener('close', function () { if (!dlg.open) alGuardar = null; });

  var CONMES = { inicio: 1, cobros: 1, giros: 1, porpagar: 1, gastos: 1, facturacion: 1 }, TIT = { inicio: 'Resumen del mes', giros: 'Girar a dueños', facturacion: 'Facturación electrónica' };
  function pintar() {
    if (!db) return; barra();
    var o; Menu.MENU.forEach(function (m) { m.ops.forEach(function (x) { if (x.id === ver.id) o = { m: m, o: x }; }); });
    app.innerHTML = '<header class="top"><button type="button" class="boton-cm" data-a="menu" aria-label="Abrir menú"><b>CM</b><span>menú</span></button><div class="t"><p class="s">Camacho Mafla · ' + o.m.label + '</p><h1>' + (TIT[ver.id] || o.o.label) + '</h1></div>' +
      (CONMES[ver.id] ? '<div class="mes"><button type="button" data-a="mes:-1" aria-label="Mes anterior">‹</button><b>' + M.mesTxt(ver.per) + '</b><button type="button" data-a="mes:1" aria-label="Mes siguiente">›</button></div>' : '') + '</header>' +
      (ver.id === 'inicio' ? '<div class="atajos">' + btn('recaudo:', 'Registrar pago', 'p') + btn('gasto:', 'Nuevo gasto') + btn('ingreso', 'Nuevo ingreso') + btn('ir:giros:', 'Girar a dueños') + btn('ir:facturacion:', 'Reportar facturas') + '</div>' : '') + P[ver.id]();
  }
  // El menú de JOTA usa este ayudante para crear nodos.
  window.U = { vaciar: function (e) { e.textContent = ''; return e; }, h: function (tag, at) { var el = document.createElement(tag); Object.keys(at || {}).forEach(function (k) { var v = at[k]; if (v == null || v === false) return; if (typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v); else el.setAttribute(k, v); }); [].slice.call(arguments, 2).forEach(function p(c) { if (Array.isArray(c)) c.forEach(p); else if (c != null && c !== false) el.append(c); }); return el; } };
  window.CM = { get db() { return db; } };
  function barra() { document.getElementById('demo').innerHTML = REAL ? esc(yo.nombre) + ' · ' + ({ admin: 'Administrador', asistente: 'Asistente', consulta: 'Solo consulta' })[yo.rol] + ' <button data-a="salir">Salir</button>' : 'Demostración con datos inventados. Lo que escriba queda solo en este navegador. <button data-a="reiniciar">Volver a empezar</button>'; }
  function entrada(m) {
    ultima = null; alGuardar = null; if (dlg.open) dlg.close(); dlg.textContent = ''; document.getElementById('demo').innerHTML = '';
    app.innerHTML = '<section class="card ingreso"><h1>Camacho Mafla</h1><p class="s">Entre con su correo de Google autorizado.</p><div id="google"></div><p id="ing" role="alert"></p></section>';
    function avisar(t, info) { var p = document.getElementById('ing'); if (p) { p.textContent = t; p.className = t ? 'aviso' + (info ? ' in' : ' ro') : ''; } }
    avisar(m || ''); API.ingreso(document.getElementById('google'), avisar, arrancar);
  }
  function arrancar() {
    if (!API.sesion()) return entrada('');
    app.innerHTML = '<p class="vacio">Cargando los datos…</p>';
    leer().catch(function (e) { if (e.code === 'AUTH') return alFallar(e); app.innerHTML = '<section class="card ingreso"><p>' + esc(e.message) + '</p>' + '<button type="button" class="btn p" data-a="recargar">Intentar de nuevo</button></section>'; });
  }
  // Si otra persona guardó, se actualiza solo (nunca con un formulario abierto).
  function alDia() { if (REAL && db && !dlg.open && !ocupado && !document.hidden && API.sesion()) API.llamar('rev').then(function (r) { if (r.rev !== rev && db && !dlg.open && !ocupado) return leer(); }).catch(function (e) { if (e.code === 'AUTH' && db && !dlg.open) alFallar(e); }); }
  if (REAL) { setInterval(alDia, 60000); document.addEventListener('visibilitychange', alDia); arrancar(); } else { if (ver.per < db.params.inicio) ver.per = db.params.inicio; pintar(); }
})();
