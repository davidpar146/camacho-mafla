/**
 * CAMACHO MAFLA - Servidor (Google Apps Script). Vive pegado a la hoja privada CAMACHO_DB.
 * La app manda POST text/plain {action, session, data, op}; responde {ok, data} o {ok:false, code, error}.
 * Códigos: AUTH, PERMISO, DATOS, CONFLICTO, OCUPADO, INTERNO.
 * Nada se borra: se marca anulado. Los valores de giros, pagos y lotes se recalculan aquí antes de guardar.
 */
var VERSION = '1.0.0';
var ZONA = 'America/Bogota';
var TABLAS = ['params', 'terceros', 'inmuebles', 'contratos', 'gastos', 'recaudos', 'giros', 'pagos', 'lotes', 'tareas'];
var TROZOS = 8, LARGO = 45000; // una celda admite 50.000 caracteres; un lote grande se parte en varias
var ENC = ['id', 'actualizado', 'por', 'lectura'].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return 'datos' + n; }));
var ENC_USUARIOS = ['correo', 'nombre', 'rol', 'activo'], ENC_BITACORA = ['fecha', 'correo', 'nombre', 'que'];
var ROLES = ['admin', 'asistente', 'consulta'];

/* ---------- instalación ---------- */
/** Ejecutar una vez desde el editor. Se puede repetir: no borra ni duplica nada. */
function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abra este editor desde la hoja CAMACHO_DB: Extensiones > Apps Script.');
  PropertiesService.getScriptProperties().setProperty('hoja', ss.getId());
  TABLAS.forEach(function (t) { crearHoja_(ss, t, ENC); });
  crearHoja_(ss, 'ajustes', ['clave', 'valor']); if (!valores_(ss, 'ajustes').length) agregar_(ss.getSheetByName('ajustes'), [['cliente_google', '']]);
  crearHoja_(ss, 'usuarios', ENC_USUARIOS); crearHoja_(ss, 'bitacora', ENC_BITACORA);
  if (!leerTabla_(ss, 'params').lista.length) escribir_(ss, 'params', [Object.assign({ id: 'params' }, Motor.paramsBase(hoy_().slice(0, 7)))], 'instalación');
  var yo = String(Session.getEffectiveUser().getEmail()).toLowerCase();
  if (yo && !usuarios_(ss).some(function (u) { return u.correo === yo; })) agregar_(ss.getSheetByName('usuarios'), [[yo, yo.split('@')[0], 'admin', 'SI']]);
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'respaldoDiario'; })) ScriptApp.newTrigger('respaldoDiario').timeBased().everyDays(1).atHour(2).create();
  respaldoDiario();
  UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/certs'); // pide de una vez el permiso que necesita el ingreso
  console.log('Listo. Administrador: ' + yo + '. Ahora: Implementar > Nueva implementación > Aplicación web.');
}
function crearHoja_(ss, nombre, enc) {
  var h = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (h.getMaxColumns() < enc.length) h.insertColumnsAfter(h.getMaxColumns(), enc.length - h.getMaxColumns());
  h.getRange(1, 1, h.getMaxRows(), enc.length).setNumberFormat('@'); // todo como texto: ni fechas ni fórmulas
  h.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold'); h.setFrozenRows(1);
}
/** Copia diaria. Guarda 30 días y la del día 1 de cada mes. */
function respaldoDiario() {
  var ss = libro_(), n = 'CAMACHO_RESPALDOS', it = DriveApp.getFoldersByName(n), c = it.hasNext() ? it.next() : DriveApp.createFolder(n), hoy = 'CAMACHO_DB_' + hoy_();
  if (!c.getFilesByName(hoy).hasNext()) DriveApp.getFileById(ss.getId()).makeCopy(hoy, c);
  var viejos = [], fs = c.getFiles(); while (fs.hasNext()) { var f = fs.next(); if (/^CAMACHO_DB_\d{4}-\d\d-\d\d$/.test(f.getName())) viejos.push(f); }
  viejos.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; }).slice(30).forEach(function (f) { if (!/-01$/.test(f.getName())) f.setTrashed(true); });
}

/* ---------- hoja ---------- */
function libro_() { var id = PropertiesService.getScriptProperties().getProperty('hoja'); if (!id) throw err_('INTERNO', 'Falta ejecutar "instalar" en el servidor.'); return SpreadsheetApp.openById(id); }
function ahora_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm'); }
function hoy_() { return ahora_().slice(0, 10); }
function err_(code, msg) { var e = new Error(msg); e.code = code; return e; }
function valores_(ss, nombre) { var h = ss.getSheetByName(nombre); if (!h) throw err_('INTERNO', 'Falta la pestaña ' + nombre + '. Ejecute "instalar".'); var u = h.getLastRow(); return u < 2 ? [] : h.getRange(2, 1, u - 1, h.getLastColumn()).getValues(); }
function leerTabla_(ss, nombre) {
  var fila = {}, lista = [];
  valores_(ss, nombre).forEach(function (r, i) {
    var id = String(r[0]); if (!id) return;
    var d; try { d = JSON.parse(r.slice(4, 4 + TROZOS).map(function (x) { return String(x).slice(1); }).join('')); } catch (x) { throw err_('INTERNO', 'La fila ' + (i + 2) + ' de la pestaña ' + nombre + ' está dañada. Recupérela con Archivo > Historial de versiones.'); }
    fila[id] = i + 2; lista.push(d);
  });
  return { fila: fila, lista: lista };
}
/** Para quien mire la hoja: de qué trata cada fila. La app no lee esta columna. */
function lectura_(t, d) { return [d.anulado ? 'ANULADO' : '', d.nombre || d.dir || d.concepto || d.titulo || d.k || '', d.doc || '', d.periodo || d.inicio || d.vence || '', d.valor ? '$' + d.valor : '', d.estado || ''].filter(String).join(' | ').slice(0, 500).replace(/^[=+'@-]/, ' $&'); }
function fila_(t, d, quien) {
  var j = JSON.stringify(d), r = [d.id, ahora_(), quien, lectura_(t, d)];
  if (j.length > LARGO * TROZOS) throw err_('DATOS', 'Ese registro es demasiado grande para guardarlo.');
  for (var i = 0; i < TROZOS; i++) r.push('~' + j.slice(i * LARGO, (i + 1) * LARGO)); // la marca evita que un trozo que empiece por "=" o comilla cambie al guardarse
  return r;
}
function escribir_(ss, t, regs, quien, fila) {
  var h = ss.getSheetByName(t), nuevos = []; fila = fila || {};
  regs.forEach(function (d) { var r = fila_(t, d, quien); if (fila[d.id]) h.getRange(fila[d.id], 1, 1, ENC.length).setValues([r]); else nuevos.push(r); });
  if (nuevos.length) agregar_(h, nuevos);
}
function agregar_(h, filas) {
  var u = h.getLastRow(), falta = u + filas.length - h.getMaxRows(); if (falta > 0) h.insertRowsAfter(h.getMaxRows(), falta + 50);
  h.getRange(u + 1, 1, filas.length, filas[0].length).setNumberFormat('@').setValues(filas);
}
function base_(ss) { var b = { filas: {} }; TABLAS.forEach(function (t) { var x = leerTabla_(ss, t); b[t] = x.lista; b.filas[t] = x.fila; }); b.params = b.params[0]; return b; }
function rev_() { return Number(PropertiesService.getScriptProperties().getProperty('rev')) || 0; }
function anotar_(ss, u, que) { agregar_(ss.getSheetByName('bitacora'), [[ahora_(), u.correo, u.nombre, String(que || '').slice(0, 300).replace(/^[=+'@-]/, ' $&')]]); }

/* ---------- ingreso ---------- */
/** ID de cliente de Google propio de Camacho Mafla: se pega en la pestaña "ajustes". Sin él nadie entra. */
function cliente_(ss) { var m = String((valores_(ss, 'ajustes').filter(function (r) { return r[0] === 'cliente_google'; })[0] || [])[1] || '').match(/\d+-[a-z0-9]+\.apps\.googleusercontent\.com/); if (!m) throw err_('INTERNO', 'Falta el ID de cliente de Google en la pestaña "ajustes" de la hoja.'); return m[0]; }
function usuarios_(ss) { return valores_(ss, 'usuarios').map(function (r, i) { return { fila: i + 2, correo: String(r[0]).trim().toLowerCase(), nombre: String(r[1] || r[0]), rol: String(r[2]).trim().toLowerCase(), activo: /^(si|sí|true|verdadero|1)$/i.test(String(r[3]).trim()) }; }).filter(function (u) { return u.correo; }); }
function activo_(ss, correo) { return usuarios_(ss).filter(function (u) { return u.correo === correo && u.activo && ROLES.indexOf(u.rol) >= 0; })[0]; }
function entrar_(ss, d) {
  var t = String(d.idToken || ''), malo = 'El ingreso con Google no es válido. Intente de nuevo.', cache = CacheService.getScriptCache(), cliente = cliente_(ss);
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t) || t.length > 1990) throw err_('AUTH', malo);
  // El ingreso es público y cada consulta gasta del límite diario: quien no esté en la lista solo alcanza a gastar 60 cada 6 horas.
  var dice = ''; try { var p = t.split('.')[1]; dice = String(JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p + '==='.slice((p.length + 3) % 4))).getDataAsString()).email).toLowerCase(); } catch (x) { throw err_('AUTH', malo); }
  var clave = activo_(ss, dice) ? 'dudas_lista' : 'dudas', tope = clave === 'dudas' ? 60 : 1500, n = Number(cache.get(clave)) || 0;
  if (n >= tope) throw err_('AUTH', 'Demasiados intentos. Espere unas horas.');
  cache.put(clave, String(n + 1), 21600);
  var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t), { muteHttpExceptions: true }), g = null;
  if (r.getResponseCode() === 200) try { g = JSON.parse(r.getContentText()); } catch (x) { /* inválido */ }
  if (!g || g.aud !== cliente || ['accounts.google.com', 'https://accounts.google.com'].indexOf(g.iss) < 0 || !(Number(g.exp) * 1000 > Date.now()) || String(g.email_verified) !== 'true') throw err_('AUTH', malo);
  var u = activo_(ss, String(g.email).toLowerCase());
  if (!u) throw err_('AUTH', 'El correo ' + g.email + ' no está autorizado. Pídale al administrador que lo agregue en Control > Usuarios.');
  var s = Utilities.getUuid() + Utilities.getUuid(); cache.put('ses_' + s, JSON.stringify({ correo: u.correo, desde: Date.now() }), 21600);
  return { session: s, correo: u.correo, nombre: u.nombre, rol: u.rol, version: VERSION };
}
function sesion_(ss, s) {
  var cache = CacheService.getScriptCache(), c = /^[\w-]{40,90}$/.test(String(s)) && cache.get('ses_' + s); if (!c) throw err_('AUTH', 'Su sesión venció. Entre de nuevo.');
  var d = JSON.parse(c), u = activo_(ss, d.correo); // se mira la lista cada vez: quitar el acceso corta de inmediato
  if (!u || Date.now() - d.desde > 50400000) { cache.remove('ses_' + s); throw err_('AUTH', u ? 'Su sesión venció. Entre de nuevo.' : 'Su usuario ya no tiene acceso.'); }
  cache.put('ses_' + s, c, 21600); return u;
}

/* ---------- acciones ---------- */
function doGet() { return salida_({ ok: true, data: { servicio: 'Camacho Mafla', version: VERSION } }); }
function doPost(e) { var c; try { c = JSON.parse(e.postData.contents); } catch (x) { return salida_({ ok: false, code: 'DATOS', error: 'La petición no se entiende.' }); } return salida_(atender_(c || {})); }
function salida_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function atender_(c) {
  try {
    var ss = libro_(), d = c.data || {};
    if (c.action === 'entrar') return { ok: true, data: entrar_(ss, d) };
    var u = sesion_(ss, c.session);
    if (c.action === 'salir') { CacheService.getScriptCache().remove('ses_' + c.session); return { ok: true, data: null }; }
    if (c.action === 'rev') return { ok: true, data: { rev: rev_() } };
    if (c.action === 'leer') return { ok: true, data: leer_(ss, u) };
    if (u.rol === 'consulta') throw err_('PERMISO', 'Su usuario solo puede consultar.');
    if (c.action === 'guardar') return { ok: true, data: turno_(function () { return guardar_(ss, u, d, c.op); }) };
    if (u.rol !== 'admin') throw err_('PERMISO', 'Eso solo lo puede hacer un administrador.');
    if (c.action === 'usuarios') return { ok: true, data: usuarios_(ss) };
    if (c.action === 'guardarUsuario') return { ok: true, data: turno_(function () { return guardarUsuario_(ss, u, d); }) };
    throw err_('DATOS', 'Acción desconocida.');
  } catch (x) {
    if (!x.code) console.error(x.stack || x);
    return { ok: false, code: x.code || 'INTERNO', error: x.code ? x.message : 'Algo falló en el servidor. Intente de nuevo; si sigue igual, avise.' };
  }
}
function turno_(fn) { var l = LockService.getScriptLock(); if (!l.tryLock(20000)) throw err_('OCUPADO', 'Otra persona está guardando. Intente de nuevo en unos segundos.'); try { return fn(); } finally { SpreadsheetApp.flush(); l.releaseLock(); } }
function leer_(ss, u) {
  // Si alguien guarda justo mientras se lee, se lee otra vez: nunca se entrega una mezcla.
  for (var i = 0; i < 3; i++) { var r = rev_(), b = base_(ss); if (r === rev_()) break; if (i === 2) throw err_('OCUPADO', 'Hay muchos cambios en este momento. Intente de nuevo.'); }
  delete b.filas; b.bitacora = valores_(ss, 'bitacora').slice(-200).reverse().map(function (x) { return { f: String(x[0]), que: x[2] + ': ' + x[3] }; });
  return { rev: r, db: b, usuario: { correo: u.correo, nombre: u.nombre, rol: u.rol }, version: VERSION };
}
function guardarUsuario_(ss, yo, d) {
  var correo = String(d.correo || '').trim().toLowerCase(), l = usuarios_(ss), h = ss.getSheetByName('usuarios'), x = l.filter(function (u) { return u.correo === correo; })[0];
  if (!/^[^\s@=+]+@[^\s@]+\.[^\s@]+$/.test(correo) && !x) throw err_('DATOS', 'El correo no está completo.'); if (ROLES.indexOf(d.rol) < 0) throw err_('DATOS', 'Elija el rol.');
  if (!l.some(function (u) { return u.correo === correo ? d.activo && d.rol === 'admin' : u.activo && u.rol === 'admin'; })) throw err_('DATOS', 'Debe quedar al menos un administrador con acceso.');
  var r = [correo, String(d.nombre || correo).slice(0, 80).replace(/^[=+'@-]/, ' $&'), d.rol, d.activo ? 'SI' : 'NO'];
  if (x) h.getRange(x.fila, 1, 1, 4).setValues([r]); else agregar_(h, [r]);
  anotar_(ss, yo, 'Usuario ' + correo + ': ' + (d.activo ? d.rol : 'sin acceso')); SpreadsheetApp.flush(); return usuarios_(ss);
}

/** data: {rev, cambios: [{t, d}], que}. rev = versión de los datos que veía la persona: si otra guardó después, no se pisa. */
function guardar_(ss, u, data, op) {
  var cache = CacheService.getScriptCache(), k = op && 'op_' + u.correo + '_' + String(op).slice(0, 60), ya = k && cache.get(k);
  if (ya) return JSON.parse(ya); // se perdió la respuesta y la app repitió el envío
  if (Number(data.rev) !== rev_()) throw err_('CONFLICTO', 'Otra persona guardó un cambio mientras tanto. Ya se actualizaron los datos: revise y guarde de nuevo.');
  var l = data.cambios; if (!Array.isArray(l) || !l.length || l.length > 500) throw err_('DATOS', 'No hay nada para guardar.');
  var b = base_(ss), por = {}, vistos = {};
  l.forEach(function (c) {
    var d = c.d; if (TABLAS.indexOf(c.t) < 0 || !d || typeof d !== 'object' || !/^[a-z][\w-]{0,40}$/i.test(String(d.id)) || vistos[c.t + d.id]) throw err_('DATOS', 'Hay un registro que no se entiende.'); vistos[c.t + d.id] = 1;
    if (c.t === 'params') { if (u.rol !== 'admin') throw err_('PERMISO', 'Los parámetros solo los cambia un administrador.'); d.id = 'params'; revisarParams_(b, d); b.params = d; }
    else {
      var i = b[c.t].findIndex(function (x) { return x.id === d.id; }), antes = i < 0 ? null : b[c.t][i];
      if (d.anulado && !(antes && antes.anulado) && c.t !== 'pagos' && u.rol !== 'admin') throw err_('PERMISO', 'Anular solo lo puede hacer un administrador.');
      if (antes && antes.anulado) throw err_('DATOS', 'Ese registro ya está anulado.');
      revisar_(b, c.t, d, antes);
      if (i < 0) b[c.t].push(d); else b[c.t][i] = d;
    }
    (por[c.t] = por[c.t] || []).push(d);
  });
  var r = rev_() + 1; PropertiesService.getScriptProperties().setProperty('rev', String(r)); // primero la versión: si algo se corta, las demás personas recargan
  Object.keys(por).forEach(function (t) { escribir_(ss, t, por[t], u.correo, b.filas[t]); });
  anotar_(ss, u, data.que);
  var res = { rev: r }; if (k) cache.put(k, JSON.stringify(res), 21600); return res;
}
function revisarParams_(b, d) {
  var a = b.params; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.inicio)) throw err_('DATOS', 'Revise el mes de arranque.');
  if (d.inicio !== a.inicio && b.recaudos.concat(b.giros, b.lotes, b.pagos).some(function (x) { return !x.anulado; })) throw err_('DATOS', 'El mes de arranque ya no se puede cambiar: hay pagos, giros o facturas registrados.');
  if (!d.codigos || !Object.keys(d.uvts || {}).length) throw err_('DATOS', 'Faltan parámetros.');
}
/** Reglas del negocio que no pueden depender de la pantalla. b = datos de la hoja; d = registro nuevo; antes = como estaba. */
function revisar_(b, t, d, antes) {
  var M = Motor, P = /^\d{4}-(0[1-9]|1[0-2])$/, F = /^\d{4}-\d\d-\d\d$/; function no(m) { throw err_('DATOS', m); }
  function igualSalvo(campos) { var x = JSON.parse(JSON.stringify(d)), y = JSON.parse(JSON.stringify(antes)); campos.forEach(function (c) { delete x[c]; delete y[c]; }); return orden_(x) === orden_(y); }
  function girado(inm, per) { return inm.duenos.some(function (o) { return M.giroDe(b, o.id, per); }); }
  if (/^(gastos|recaudos|giros|pagos)$/.test(t)) {
    if (antes) { if (!d.anulado || !igualSalvo(['anulado', 'foto'])) no('Un movimiento guardado no se edita: se anula y se hace de nuevo.'); }
    else if (!(d.valor > 0) || Math.round(d.valor) !== d.valor || !F.test(d.fecha)) no('Revise el valor y la fecha.');
    if (t !== 'pagos' && (!P.test(d.periodo) || d.periodo < b.params.inicio)) no('Ese mes es anterior al arranque de la plataforma.');
  }
  if (t === 'terceros') { if (!d.nombre || !d.doc || !/^(arrendador|arrendatario)$/.test(d.rol)) no('Faltan el nombre o el documento.'); if (b.terceros.some(function (x) { return x.id !== d.id && x.rol === d.rol && x.doc === d.doc; })) no('Ya existe un ' + d.rol + ' con ese documento.'); }
  if (t === 'inmuebles') { if (!d.dir || !d.duenos || !d.duenos.length || Math.abs(M.suma(d.duenos, 'pct') - 100) > 0.001 || d.duenos.some(function (o) { return !M.por(o.id, b.terceros) || !(o.pct > 0); })) no('Los dueños deben existir y sumar 100%.'); }
  if (t === 'contratos') {
    if (!M.por(d.inmuebleId, b.inmuebles) || !M.por(d.arrendatarioId, b.terceros) || !F.test(d.inicio) || !d.canones || !d.canones.length || d.canones.some(function (k) { return !(k.valor > 0) || !P.test(k.desde); })) no('Al contrato le faltan datos.');
    if (!d.terminado && b.contratos.some(function (c) { return c.id !== d.id && c.inmuebleId === d.inmuebleId && (!c.terminado || c.terminado >= d.inicio); })) no('Ese inmueble ya tiene un contrato en esas fechas.');
  }
  if (t === 'gastos') {
    var inm = d.inmuebleId && M.por(d.inmuebleId, b.inmuebles); if (!/^(arrendador|arrendatario|inmobiliaria)$/.test(d.cargo) || (d.cargo !== 'inmobiliaria' && !inm)) no('Elija el inmueble y a quién se le carga.');
    if (d.cargo === 'arrendador' && girado(inm, d.periodo)) no('Ese mes ya se le giró al dueño. ' + (antes ? 'Anule primero el giro.' : 'Cárguelo al mes siguiente.'));
  }
  if (t === 'recaudos' && !antes) { var c = M.por(d.contratoId, b.contratos), q = c && M.liquidar(b, c, d.periodo); if (!q || d.valor > q.pendiente) no(q ? 'Solo debe $' + q.pendiente + ' de ese mes.' : 'Ese contrato no tiene cobro en ese mes.'); }
  if (t === 'giros') {
    if (antes) { if (b.giros.some(function (g) { return !g.anulado && g.arrendadorId === d.arrendadorId && g.periodo > d.periodo; })) no('Ya hay un giro de un mes posterior. Anule primero ese.'); d.foto = antes.foto; }
    else { if (M.giroDe(b, d.arrendadorId, d.periodo)) no('A este dueño ya se le registró el giro de ese mes.'); var e = M.estado(b, d.arrendadorId, d.periodo); if (e.total !== d.valor) no('El valor no coincide con el estado de cuenta actual. Vuelva a abrirlo.'); d.foto = e; }
  }
  if (t === 'pagos' && !antes && b.pagos.some(function (p) { return !p.anulado && p.k === d.k; })) no('Esa cuenta ya está pagada.');
  if (t === 'lotes') {
    if (!P.test(d.periodo) || !d.facturas || !d.facturas.length) no('El lote está vacío.');
    if (antes) { var sin = function (x) { return orden_(x.facturas.map(function (f) { f = Object.assign({}, f); delete f.numero; return f; })); }; if (sin(d) !== sin(antes)) no('Un lote reportado no se cambia: anúlelo y repórtelo de nuevo.'); if (antes.estado === 'procesada') no('Ese lote ya se facturó.'); }
    else { var libres = {}; M.facturas(b, d.periodo).forEach(function (f) { if (f.estado === 'por reportar') f.lineas.forEach(function (x) { libres[x.k] = x.valor + x.iva; }); }); d.facturas.forEach(function (f) { f.lineas.forEach(function (x) { if (libres[x.k] !== x.valor + x.iva) no('Alguna factura ya se reportó o cambió de valor. Actualice y reporte de nuevo.'); }); }); }
  }
  if (t === 'tareas' && !d.titulo) no('Falta la tarea.');
}
/** JSON con las claves en orden, para comparar. */
function orden_(v) { return JSON.stringify(v, function (k, x) { return x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce(function (o, c) { o[c] = x[c]; return o; }, {}) : x; }); }

/* ===== MOTOR DE CÁLCULO: el mismo archivo que usa la app (docs/motor.js) ===== */
/* Motor de Camacho Mafla: todo el cálculo, sin pantallas. Corre igual en el navegador y en Node (pruebas).
 * Periodo = 'AAAA-MM'. Valores en pesos enteros. Meses de 30 días. */
(function (raiz) {
  'use strict';
  var r = Math.round;
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function por(id, lista) { return lista.find(function (x) { return x.id === id; }); }
  function suma(l, f) { return l.reduce(function (a, x) { return a + num(typeof f === 'string' ? x[f] : f(x)); }, 0); }
  function mover(per, n) { var a = per.split('-'), t = +a[0] * 12 + (+a[1] - 1) + n; return Math.floor(t / 12) + '-' + ('0' + (t % 12 + 1)).slice(-2); }
  function periodos(desde, hasta) { var l = []; for (var p = desde; p <= hasta && l.length < 600; p = mover(p, 1)) l.push(p); return l; }
  function ultimoDia(per) { var a = per.split('-'); return new Date(+a[0], +a[1], 0).getDate(); }
  function diasEntre(a, b) { function t(s) { s = s.split('-'); return Date.UTC(+s[0], s[1] - 1, +s[2]); } return r((t(b) - t(a)) / 864e5); }

  /** Dígito de verificación del NIT. */
  function dv(nit) {
    var p = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71], s = 0, n = String(nit).replace(/\D/g, '');
    if (!n) return '';
    n.split('').reverse().forEach(function (d, i) { s += d * (p[i] || 0); });
    s %= 11; return String(s > 1 ? 11 - s : s);
  }
  /** Reparte un valor por porcentajes; el último recibe la diferencia para que siempre cuadre al peso. */
  function repartir(v, duenos) {
    var q = v; return duenos.map(function (d, i) { var x = i === duenos.length - 1 ? q : r(v * d.pct / 100); q -= x; return x; });
  }
  function canonDe(c, per) {
    var v = 0; c.canones.slice().sort(function (a, b) { return a.desde < b.desde ? -1 : 1; }).forEach(function (k, i) { if (i === 0 || k.desde <= per) v = k.valor; }); return num(v);
  }
  /** Valor asegurado vigente en un mes: un aumento puede subirlo solo desde su fecha. */
  function aseguradoDe(c, per) { var v = num(c.seguro.valorAsegurado), d = ''; c.canones.forEach(function (k) { if (k.aseg && k.desde <= per && k.desde >= d) { v = k.aseg; d = k.desde; } }); return v; }
  function dias(c, per) {
    var ini = c.inicio.slice(0, 7), fin = c.terminado ? c.terminado.slice(0, 7) : null;
    if (per < ini || (fin && per > fin)) return 0;
    var a = per === ini ? Math.min(30, +c.inicio.slice(8)) : 1, b = 30;
    if (per === fin) { b = +c.terminado.slice(8); b = b >= ultimoDia(per) ? 30 : Math.min(30, b); }
    return Math.max(0, b - a + 1);
  }
  /** Parámetros con los que arranca una hoja nueva. La UVT va por año: la de 2027 no cambia diciembre de 2026. */
  function paramsBase(inicio) {
    return { inicio: inicio, uvts: { 2026: 52374 }, reteBaseUvt: 10, retePct: 3.5, icaMil: 10, reteIvaPct: 15, ivaPct: 19, comisionPct: 10, seguroPct: 2.05,
      codigos: { vivienda: '002', comercial: '004', admin: '001', comision: 'por definir', seguro: 'por definir', reembolso: 'por definir' } };
  }
  /** UVT del año; si aún no está puesta, la última conocida. */
  function uvtDe(P, per) { var a = per.slice(0, 4), v = 0, u = P.uvts || { 2026: P.uvt }; Object.keys(u).sort().forEach(function (k) { if (num(u[k]) > 0 && (k <= a || !v)) v = num(u[k]); }); return v; }
  function gastosDe(db, f) { return db.gastos.filter(function (g) { return !g.anulado && f(g); }); }

  /** Liquida un contrato en un mes: cuánto paga el arrendatario y cuánto queda a cada dueño. */
  function liquidar(db, c, per) {
    var P = db.params, inm = por(c.inmuebleId, db.inmuebles), arr = por(c.arrendatarioId, db.terceros), d = dias(c, per);
    if (!d) return null;
    var mes = canonDe(c, per), canon = r(mes * d / 30), base = uvtDe(P, per) * P.reteBaseUvt;
    var seguro = c.seguro.aplica ? r(aseguradoDe(c, per) * num(c.seguro.pct) / 100) : 0;
    var admin = c.admin.modo === 'directa' ? 0 : r(num(c.admin.valor) * d / 30);
    var gs = gastosDe(db, function (g) { return g.periodo === per && g.contratoId === c.id && g.cargo === 'arrendatario'; });
    var dc = repartir(canon, inm.duenos), ds = repartir(c.seguro.cargo === 'arrendador' ? seguro : 0, inm.duenos), da = repartir(c.admin.modo === 'incluida' ? admin : 0, inm.duenos);
    var com = repartir(r(canon * num(c.comisionPct) / 100), inm.duenos), ivc = repartir(r(canon * num(c.comisionPct) / 100 * P.ivaPct / 100), inm.duenos);
    var duenos = inm.duenos.map(function (o, i) {
      var t = por(o.id, db.terceros), x = { id: o.id, pct: o.pct, canon: dc[i] };
      x.iva = inm.uso === 'comercial' && t.respIva ? r(x.canon * P.ivaPct / 100) : 0;
      // La retención va sobre el canon SIN IVA y con la calidad tributaria del dueño, no la de la inmobiliaria.
      x.reteFte = arr.reteFte && !t.sinRete && canon >= base ? r(x.canon * P.retePct / 100) : 0;
      x.reteIca = arr.reteIca && !t.sinRete ? r(x.canon * P.icaMil / 1000) : 0;
      x.reteIva = arr.reteIva && !t.sinRete ? r(x.iva * P.reteIvaPct / 100) : 0;
      x.comision = com[i]; x.ivaComision = ivc[i]; x.seguro = ds[i]; x.admin = da[i];
      x.neto = x.canon + x.iva - x.reteFte - x.reteIca - x.reteIva - x.comision - x.ivaComision - x.seguro - x.admin;
      return x;
    });
    var l = { contratoId: c.id, inmuebleId: inm.id, arrendatarioId: arr.id, periodo: per, dias: d, canonMes: mes, canon: canon, duenos: duenos,
      seguro: seguro, admin: admin, adminAparte: c.admin.modo === 'aparte' ? admin : 0, seguroArr: c.seguro.cargo === 'arrendatario' ? seguro : 0,
      gastosArr: gs, comision: suma(duenos, 'comision'), ivaComision: suma(duenos, 'ivaComision') };
    ['iva', 'reteFte', 'reteIca', 'reteIva'].forEach(function (k) { l[k] = suma(duenos, k); });
    l.cobro = canon + l.iva + l.adminAparte + l.seguroArr + suma(gs, 'valor') - l.reteFte - l.reteIca - l.reteIva;
    l.pagado = suma(db.recaudos.filter(function (x) { return !x.anulado && x.contratoId === c.id && x.periodo === per; }), 'valor');
    l.pendiente = l.cobro - l.pagado;
    return l;
  }
  function liquidaciones(db, per) { return db.contratos.map(function (c) { return liquidar(db, c, per); }).filter(Boolean); }

  function giroDe(db, dueno, per) { return db.giros.find(function (g) { return !g.anulado && g.arrendadorId === dueno && g.periodo === per; }); }

  /** Estado de cuenta de un dueño en un mes. Si ya se le giró, devuelve la foto guardada: lo pagado no cambia. */
  function estado(db, dueno, per) {
    var giro = giroDe(db, dueno, per);
    if (giro) return Object.assign(JSON.parse(JSON.stringify(giro.foto)), { giro: giro, situacion: 'girado' });
    var items = [];
    liquidaciones(db, per).forEach(function (l) {
      var o = l.duenos.find(function (x) { return x.id === dueno; });
      if (o) items.push(Object.assign({}, o, { contratoId: l.contratoId, inmuebleId: l.inmuebleId, arrendatarioId: l.arrendatarioId, dias: l.dias, cobro: l.cobro, pendiente: l.pendiente }));
    });
    var gastos = [];
    gastosDe(db, function (g) { return g.periodo === per && g.cargo === 'arrendador'; }).forEach(function (g) {
      var inm = por(g.inmuebleId, db.inmuebles), i = inm.duenos.findIndex(function (o) { return o.id === dueno; });
      if (i >= 0) gastos.push({ id: g.id, concepto: g.concepto, inmuebleId: inm.id, valor: repartir(g.valor, inm.duenos)[i] });
    });
    var anterior = 0, prev = mover(per, -1);
    if (prev >= db.params.inicio) anterior = Math.min(0, estado(db, dueno, prev).total);
    var e = { arrendadorId: dueno, periodo: per, items: items, gastos: gastos, anterior: anterior };
    e.total = suma(items, 'neto') - suma(gastos, 'valor') + anterior;
    e.porCobrar = suma(items, function (x) { return Math.max(0, x.pendiente); });
    e.situacion = !items.length && !gastos.length && !anterior ? 'vacio' : e.total < 0 ? 'en contra' : e.total === 0 ? 'en cero' : e.porCobrar > 0 ? 'falta recaudo' : 'listo';
    return e;
  }
  function estados(db, per) { return db.terceros.filter(function (t) { return t.rol === 'arrendador'; }).map(function (t) { return estado(db, t.id, per); }).filter(function (e) { return e.situacion !== 'vacio'; }); }

  function cartera(db, hasta) {
    var l = [];
    periodos(db.params.inicio, hasta).forEach(function (p) { liquidaciones(db, p).forEach(function (x) { if (x.pendiente > 0) l.push(x); }); });
    return l;
  }

  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function mesTxt(per) { var a = per.split('-'); return MESES[a[1] - 1] + ' de ' + a[0]; }
  function faltantes(t) { return [['doc', 'documento'], ['nombre', 'nombre'], ['correo', 'correo'], ['dir', 'dirección'], ['ciudad', 'ciudad']].filter(function (k) { return !String(t[k[0]] || '').trim(); }).map(function (k) { return k[1]; }); }

  /** Todas las facturas del mes: arrendatarios (arriendo por cuenta del dueño) y dueños (comisión y seguro). */
  function facturas(db, per) {
    var P = db.params, docs = {}, orden = [];
    function doc(k, tipo, tercero, obs) { if (!docs[k]) { docs[k] = { k: k, tipo: tipo, terceroId: tercero, periodo: per, obs: obs, lineas: [] }; orden.push(k); } return docs[k]; }
    function linea(d, k, codigo, desc, valor, iva) { if (valor > 0) d.lineas.push({ k: per + ':' + k, codigo: codigo, desc: desc, valor: valor, iva: iva || 0 }); }
    liquidaciones(db, per).forEach(function (l) {
      var inm = por(l.inmuebleId, db.inmuebles), en = inm.dir + ' · ' + mesTxt(per) + (l.dias < 30 ? ' (' + l.dias + ' días)' : '');
      var mand = l.duenos.map(function (o) { var t = por(o.id, db.terceros); return t.nombre + ' ' + t.tipoDoc + ' ' + t.doc + (l.duenos.length > 1 ? ' (' + o.pct + '%)' : ''); }).join('; ');
      var a = doc('A:' + l.contratoId, 'Arriendo', l.arrendatarioId, 'Ingreso recibido para terceros. Mandante: ' + mand);
      a.reteFte = l.reteFte; a.reteIca = l.reteIca; a.reteIva = l.reteIva;
      linea(a, l.contratoId + ':canon', inm.uso === 'comercial' ? P.codigos.comercial : P.codigos.vivienda, 'Arriendo ' + en, l.canon, l.iva);
      linea(a, l.contratoId + ':admin', P.codigos.admin, 'Administración copropiedad ' + en, l.adminAparte);
      linea(a, l.contratoId + ':segarr', P.codigos.seguro, 'Seguro de arriendo ' + en, l.seguroArr);
      l.gastosArr.forEach(function (g) { linea(a, 'g' + g.id, P.codigos.reembolso, 'Reembolso: ' + g.concepto, g.valor); });
      l.duenos.forEach(function (o) {
        linea(doc('C:' + o.id, 'Comisión', o.id, 'Servicio de intermediación y administración inmobiliaria'), l.contratoId + ':com:' + o.id, P.codigos.comision, 'Comisión administración ' + en, o.comision, o.ivaComision);
        linea(doc('S:' + o.id, 'Seguro', o.id, 'Seguro de arrendamiento'), l.contratoId + ':seg:' + o.id, P.codigos.seguro, 'Seguro de arriendo ' + en, o.seguro);
      });
    });
    var ya = {};
    db.lotes.forEach(function (lo) { if (!lo.anulado) lo.facturas.forEach(function (f) { f.lineas.forEach(function (x) { ya[x.k] = { v: x.valor + x.iva, lote: lo, f: f }; }); }); });
    var res = [];
    orden.forEach(function (k) {
      var d = docs[k], nuevas = d.lineas.filter(function (x) { return !ya[x.k]; }), viejas = d.lineas.filter(function (x) { return ya[x.k]; });
      function hacer(ls, extra) { if (ls.length) res.push(Object.assign({}, d, { lineas: ls, subtotal: suma(ls, 'valor'), iva: suma(ls, 'iva'), total: suma(ls, function (x) { return x.valor + x.iva; }), falta: faltantes(por(d.terceroId, db.terceros)) }, extra)); }
      hacer(nuevas, { estado: 'por reportar' });
      if (viejas.length) { var y = ya[viejas[0].k]; hacer(viejas, { estado: y.lote.estado, numero: y.f.numero, loteId: y.lote.id, cambio: viejas.some(function (x) { return ya[x.k].v !== x.valor + x.iva; }) }); }
    });
    return res;
  }

  /** Lo que la inmobiliaria debe pagar a terceros con la plata recaudada: administraciones, pólizas y arreglos. */
  function porPagar(db, per) {
    var l = [], seg = {};
    liquidaciones(db, per).forEach(function (x) {
      var c = por(x.contratoId, db.contratos), inm = por(x.inmuebleId, db.inmuebles);
      if (x.admin) l.push({ k: 'adm:' + c.id + ':' + per, tipo: 'Administración', a: inm.copropiedad || 'Copropiedad', detalle: inm.dir, valor: x.admin });
      if (x.seguro) { var a = c.seguro.aseguradora || 'Aseguradora'; seg[a] = seg[a] || { k: 'seg:' + a + ':' + per, tipo: 'Seguro', a: a, n: 0, valor: 0 }; seg[a].n++; seg[a].valor += x.seguro; }
    });
    Object.keys(seg).forEach(function (a) { seg[a].detalle = seg[a].n + (seg[a].n === 1 ? ' contrato' : ' contratos'); l.push(seg[a]); });
    gastosDe(db, function (g) { return g.periodo === per; }).forEach(function (g) {
      var inm = por(g.inmuebleId, db.inmuebles); l.push({ k: 'gas:' + g.id, tipo: 'Gasto', a: g.proveedor || 'Proveedor', detalle: g.concepto + (inm ? ' · ' + inm.dir : ''), valor: g.valor });
    });
    l.forEach(function (x) { x.pago = db.pagos.find(function (p) { return p.k === x.k && !p.anulado; }); });
    return l;
  }

  /** Tareas que la plataforma saca sola de los datos. Desaparecen cuando se resuelven. */
  function automaticas(db, hoy) {
    var per = hoy.slice(0, 7), t = [];
    function nom(id) { return por(id, db.terceros).nombre; }
    function plata(v) { return '$' + r(v).toLocaleString('es-CO'); }
    cartera(db, per).forEach(function (l) {
      var c = por(l.contratoId, db.contratos), vence = l.periodo + '-' + ('0' + Math.min(ultimoDia(l.periodo), c.diaPago || 5)).slice(-2);
      if (l.dias < 30 && c.inicio > vence && c.inicio.slice(0, 7) === l.periodo) vence = c.inicio;
      if (hoy > vence) t.push({ k: 'mora:' + c.id + l.periodo, nivel: 'alta', vence: vence, titulo: 'Cobrar a ' + nom(l.arrendatarioId), detalle: plata(l.pendiente) + ' de ' + mesTxt(l.periodo) + ', ' + diasEntre(vence, hoy) + ' días de atraso', ir: 'cobros', per: l.periodo });
    });
    periodos(db.params.inicio, per).forEach(function (p) {
      estados(db, p).forEach(function (e) { if (e.situacion === 'listo') t.push({ k: 'giro:' + e.arrendadorId + p, nivel: 'alta', titulo: 'Girar a ' + nom(e.arrendadorId), detalle: plata(e.total) + ' de ' + mesTxt(p) + ', ya se recaudó', ir: 'giros', per: p }); });
      var f = facturas(db, p).filter(function (x) { return x.estado === 'por reportar'; });
      if (f.length) t.push({ k: 'fac' + p, nivel: 'media', titulo: 'Reportar ' + f.length + (f.length === 1 ? ' factura' : ' facturas') + ' de ' + mesTxt(p), detalle: 'Total ' + plata(suma(f, 'total')), ir: 'facturacion', per: p });
      var pp = porPagar(db, p).filter(function (x) { return !x.pago; });
      if (pp.length) t.push({ k: 'pag' + p, nivel: 'media', titulo: 'Pagar ' + pp.length + (pp.length === 1 ? ' cuenta' : ' cuentas') + ' de terceros', detalle: plata(suma(pp, 'valor')) + ' de ' + mesTxt(p) + ': administraciones, seguros y arreglos', ir: 'porpagar', per: p });
    });
    db.lotes.forEach(function (l) { if (!l.anulado && l.estado === 'en proceso') t.push({ k: 'lote' + l.id, nivel: 'baja', titulo: 'Lote de facturas en proceso', detalle: l.facturas.length + ' facturas de ' + mesTxt(l.periodo) + ' sin número todavía', ir: 'facturacion', per: l.periodo }); });
    db.contratos.forEach(function (c) {
      if (c.terminado && c.terminado < hoy) return;
      var dir = por(c.inmuebleId, db.inmuebles).dir, q = c.fin ? diasEntre(hoy, c.fin) : 999;
      if (q <= 100) t.push({ k: 'fin' + c.id, nivel: q <= 30 ? 'alta' : 'media', vence: c.fin, titulo: 'Contrato por vencer: ' + dir, detalle: nom(c.arrendatarioId) + (q >= 0 ? ', faltan ' + q + ' días. Defina prórroga o aviso' : ', venció hace ' + -q + ' días'), ir: 'contratos' });
      [per, mover(per, 1)].forEach(function (p) {
        if (p.slice(5) === c.inicio.slice(5, 7) && p > c.inicio.slice(0, 7) && !c.canones.some(function (k) { return k.desde === p; }))
          t.push({ k: 'aum' + c.id + p, nivel: 'media', titulo: 'Revisar aumento de canon: ' + dir, detalle: 'Cumple años en ' + mesTxt(p) + '. Hoy paga ' + plata(canonDe(c, per)), ir: 'contratos' });
      });
      if (c.seguro.aplica && c.seguro.vence) { var s = diasEntre(hoy, c.seguro.vence); if (s <= 30) t.push({ k: 'pol' + c.id, nivel: s < 0 ? 'alta' : 'media', vence: c.seguro.vence, titulo: 'Renovar póliza: ' + dir, detalle: (c.seguro.aseguradora || 'Aseguradora') + (s >= 0 ? ', vence en ' + s + ' días' : ', vencida hace ' + -s + ' días'), ir: 'contratos' }); }
    });
    var sig = mover(per, 1).slice(0, 4);
    if (!(db.params.uvts || {})[sig]) t.push({ k: 'uvt' + sig, nivel: sig === per.slice(0, 4) ? 'alta' : 'media', titulo: 'Poner la UVT de ' + sig, detalle: 'La base de retención de ' + sig + ' se calcula con ella. Mientras tanto se usa la última', ir: 'parametros' });
    db.terceros.forEach(function (x) {
      var f = x.rol === 'proveedor' ? [] : faltantes(x); if (x.rol === 'arrendador' && !x.cuenta) f.push('cuenta bancaria');
      if (f.length) t.push({ k: 'dat' + x.id, nivel: 'media', titulo: 'Completar datos de ' + x.nombre, detalle: 'Falta: ' + f.join(', '), ir: x.rol === 'arrendador' ? 'arrendadores' : 'arrendatarios' });
    });
    var n = { alta: 0, media: 1, baja: 2 };
    return t.sort(function (a, b) { return n[a.nivel] - n[b.nivel]; });
  }

  raiz.Motor = { paramsBase: paramsBase, uvtDe: uvtDe, por: por, suma: suma, mover: mover, periodos: periodos, ultimoDia: ultimoDia, diasEntre: diasEntre, dv: dv, repartir: repartir, canonDe: canonDe, aseguradoDe: aseguradoDe, dias: dias, liquidar: liquidar, liquidaciones: liquidaciones,
    giroDe: giroDe, estado: estado, estados: estados, cartera: cartera, facturas: facturas, porPagar: porPagar, automaticas: automaticas, faltantes: faltantes, mesTxt: mesTxt };
})(typeof module !== 'undefined' ? module.exports : typeof window !== 'undefined' ? window : globalThis);
