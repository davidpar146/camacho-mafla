const { test } = require('node:test'), A = require('node:assert/strict'), Google = require('./google'), M = require('../docs/motor.js').Motor;
function nuevo() {
  const e = Google(); e.ahora = new Date('2026-12-23T15:00:00Z'); e.instalar();
  e.entrar = (c, x) => e.pedir({ action: 'entrar', data: { idToken: e.token(c, x) } });
  const s = e.entrar('jefe@ejemplo.com'); A.ok(s.ok, s.error); e.jefe = s.data.session;
  e.leer = (ses = e.jefe) => e.pedir({ action: 'leer', session: ses }).data;
  e.guardar = (cambios, ses = e.jefe, x = {}) => e.pedir(Object.assign({ action: 'guardar', session: ses, data: { rev: x.rev ?? e.leer().rev, cambios: cambios.map(([t, d]) => ({ t, d })), que: x.que || 'prueba' } }, x.op ? { op: x.op } : {}));
  e.rol = r => { A.ok(e.pedir({ action: 'guardarUsuario', session: e.jefe, data: { correo: r + '@ejemplo.com', nombre: r, rol: r, activo: true } }).ok); return e.entrar(r + '@ejemplo.com').data.session; };
  e.sembrar = () => { const r = e.guardar([
    ['terceros', { id: 'd1', rol: 'arrendador', nombre: 'Dueña', tipoDoc: 'CC', doc: '1', correo: 'a@b.co', dir: 'x', ciudad: 'Cali', tel: '1' }], ['terceros', { id: 'a1', rol: 'arrendatario', nombre: 'Inquilino', tipoDoc: 'CC', doc: '2', correo: 'a@b.co', dir: 'x', ciudad: 'Cali', tel: '1' }],
    ['inmuebles', { id: 'm1', dir: 'Casa', tipo: 'Casa', uso: 'vivienda', duenos: [{ id: 'd1', pct: 100 }] }],
    ['contratos', { id: 'c1', inmuebleId: 'm1', arrendatarioId: 'a1', canones: [{ desde: '2026-12', valor: 1000000 }], inicio: '2026-12-01', fin: '2027-11-30', diaPago: 5, comisionPct: 10, terminado: '', seguro: { aplica: true, cargo: 'arrendador', pct: 2.05, valorAsegurado: 1000000 }, admin: { modo: 'directa', valor: 0 } }]]); A.ok(r.ok, r.error); };
  return e;
}
const pago = (x) => ['recaudos', Object.assign({ id: 'r1', contratoId: 'c1', periodo: '2026-12', fecha: '2026-12-05', valor: 1000000 }, x)];
const giro = (x) => ['giros', Object.assign({ id: 'g1', arrendadorId: 'd1', periodo: '2026-12', fecha: '2026-12-10', valor: 860500, foto: { total: 1 } }, x)];
const no = (r, code, m) => { A.equal(r.ok, false); A.equal(r.code, code); if (m) A.match(r.error, m); };

test('instalar dos veces no duplica nada y deja respaldo', () => { const e = nuevo(); e.g.instalar(); A.equal(e.leer().db.params.inicio, '2026-12'); A.equal(e.hojas.usuarios.d.length, 2); A.equal(e.hojas.params.d.length, 2); A.equal(e.disparos.length, 1); A.equal(e.copias.length, 1); A.match(e.hojas.ajustes.d[1][1], /123-prueba/); });
test('ingreso: solo correos de la lista, con token de esta app y vigente', () => {
  const e = nuevo(); no(e.entrar('otro@ejemplo.com'), 'AUTH', /no está autorizado/); no(e.entrar('jefe@ejemplo.com', { aud: '999-otra.apps.googleusercontent.com' }), 'AUTH'); no(e.entrar('jefe@ejemplo.com', { exp: '1000' }), 'AUTH'); no(e.entrar('jefe@ejemplo.com', { email_verified: 'false' }), 'AUTH'); no(e.entrar('jefe@ejemplo.com', { iss: 'x' }), 'AUTH');
  no(e.pedir({ action: 'entrar', data: { idToken: 'x' } }), 'AUTH'); for (const a of ['leer', 'guardar', 'usuarios', 'rev', 'guardarUsuario']) { no(e.pedir({ action: a }), 'AUTH'); no(e.pedir({ action: a, session: 'x'.repeat(72) }), 'AUTH'); }
});
test('los intentos de afuera no agotan las consultas de los de la lista', () => { const e = nuevo(); for (let i = 0; i < 70; i++) e.entrar('x' + i + '@ejemplo.com'); A.ok(e.consultas < 70); A.ok(e.entrar('jefe@ejemplo.com').ok); });
test('sin el ID de cliente nadie entra', () => { const e = nuevo(); e.hojas.ajustes.d[1][1] = ''; no(e.entrar('jefe@ejemplo.com'), 'INTERNO', /ajustes/); });
test('roles: consulta no guarda; asistente no anula ni cambia parámetros ni ve usuarios', () => {
  const e = nuevo(); e.sembrar(); const c = e.rol('consulta'), a = e.rol('asistente'); A.equal(e.leer(c).db.contratos.length, 1); no(e.guardar([pago()], c), 'PERMISO'); A.ok(e.guardar([pago()], a).ok);
  no(e.guardar([pago({ anulado: true })], a), 'PERMISO'); no(e.guardar([['params', e.leer().db.params]], a), 'PERMISO'); no(e.pedir({ action: 'usuarios', session: a }), 'PERMISO'); no(e.pedir({ action: 'guardarUsuario', session: a, data: { correo: 'asistente@ejemplo.com', rol: 'admin', activo: true } }), 'PERMISO');
  e.pedir({ action: 'guardarUsuario', session: e.jefe, data: { correo: 'asistente@ejemplo.com', rol: 'asistente', activo: false } }); no(e.pedir({ action: 'leer', session: a }), 'AUTH');
  no(e.pedir({ action: 'guardarUsuario', session: e.jefe, data: { correo: 'jefe@ejemplo.com', rol: 'admin', activo: false } }), 'DATOS', /al menos un administrador/);
});
test('dos personas a la vez: la segunda no pisa a la primera', () => { const e = nuevo(); e.sembrar(); const { rev } = e.leer(); A.ok(e.guardar([pago({ valor: 400000 })], e.jefe, { rev }).ok); no(e.guardar([pago({ id: 'r2', valor: 1000000 })], e.jefe, { rev }), 'CONFLICTO'); A.equal(e.leer().db.recaudos.length, 1); });
test('el mismo envío repetido no se guarda dos veces', () => { const e = nuevo(); e.sembrar(); const { rev } = e.leer(), x = { rev, op: 'abc' }; A.deepEqual(e.guardar([pago()], e.jefe, x), e.guardar([pago()], e.jefe, x)); A.equal(e.leer().db.recaudos.length, 1); });
test('no recibe más de lo que deben', () => { const e = nuevo(); e.sembrar(); no(e.guardar([pago({ valor: 1000001 })]), 'DATOS', /Solo debe/); no(e.guardar([pago({ valor: -5 })]), 'DATOS'); });
test('el giro lo recalcula el servidor, no se repite y congela el estado de cuenta', () => {
  const e = nuevo(); e.sembrar(); e.guardar([pago()]); no(e.guardar([giro({ valor: 900000 })]), 'DATOS', /no coincide/); A.ok(e.guardar([giro()]).ok); let g = e.leer().db.giros[0]; A.equal(g.foto.total, 860500);
  no(e.guardar([giro({ id: 'g2' })]), 'DATOS', /ya se le registró/); no(e.guardar([giro({ valor: 1 })]), 'DATOS', /no se edita/); no(e.guardar([['gastos', { id: 'x1', concepto: 'x', cargo: 'arrendador', inmuebleId: 'm1', valor: 5, fecha: '2026-12-11', periodo: '2026-12' }]]), 'DATOS', /ya se le giró/);
  A.ok(e.guardar([giro({ anulado: true, foto: null })]).ok); g = e.leer().db.giros[0]; A.ok(g.anulado); A.equal(g.foto.total, 860500);
});
test('una factura no se reporta dos veces ni con otro valor', () => {
  const e = nuevo(); e.sembrar(); const f = M.facturas(e.leer().db, '2026-12'), lote = (id, fs) => ['lotes', { id, periodo: '2026-12', fecha: '2026-12-23', estado: 'en proceso', facturas: fs }], mal = JSON.parse(JSON.stringify(f)); mal[0].lineas[0].valor++;
  no(e.guardar([lote('l1', mal)]), 'DATOS'); A.ok(e.guardar([lote('l1', f)]).ok); no(e.guardar([lote('l2', f)]), 'DATOS', /ya se reportó/);
  const n = JSON.parse(JSON.stringify(f)); n.forEach((x, i) => { x.numero = 'FE ' + i; }); const p = lote('l1', n); p[1].estado = 'procesada'; A.ok(e.guardar([p]).ok); no(e.guardar([['lotes', Object.assign({}, p[1], { anulado: true })]]), 'DATOS', /ya se facturó/);
});
test('un error deja la hoja intacta', () => { const e = nuevo(); e.sembrar(); const a = JSON.stringify(e.leer().db); no(e.guardar([pago({ valor: 100 }), ['inmuebles', { id: 'm9', dir: 'y', duenos: [{ id: 'nadie', pct: 100 }] }]]), 'DATOS'); A.equal(JSON.stringify(e.leer().db), a); });
test('textos raros y registros grandes vuelven iguales', () => {
  const e = nuevo(); for (const x of ['=1+1', "'hola", '<b>ñ</b> "x"']) { const id = 't' + x.length; A.ok(e.guardar([['tareas', { id, titulo: x }]], e.jefe, { que: x }).ok); A.equal(e.leer().db.tareas.find(t => t.id === id).titulo, x); }
  A.ok(!Object.values(e.hojas).some(h => h.d.some(r => r.includes('#FÓRMULA')))); for (const c of ['=', "'"]) { const t = c.repeat(130000); A.ok(e.guardar([['tareas', { id: 'grande', titulo: t }]]).ok); A.equal(e.leer().db.tareas.find(t => t.id === 'grande').titulo, t); }
  no(e.guardar([['tareas', { id: 'enorme', titulo: 'x'.repeat(400000) }]]), 'DATOS'); });
test('identificadores peligrosos y pestañas desconocidas se rechazan', () => { const e = nuevo(); for (const [t, id] of [['usuarios', 'x1'], ['bitacora', 'x1'], ['tareas', '=x'], ['tareas', ''], ['__proto__', 'x1']]) no(e.guardar([[t, { id, titulo: 'x' }]]), 'DATOS'); });
test('servidor ocupado', () => { const e = nuevo(); e.trabado = true; no(e.guardar([['tareas', { id: 't1', titulo: 'x' }]]), 'OCUPADO'); });
test('UVT del año siguiente y mes de arranque fijo cuando hay pagos', () => { const e = nuevo(); e.sembrar(); const p = e.leer().db.params; p.uvts[2027] = 60000; A.ok(e.guardar([['params', p]]).ok); e.guardar([pago()]); p.inicio = '2027-01'; no(e.guardar([['params', p]]), 'DATOS', /arranque/); });
