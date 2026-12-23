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
