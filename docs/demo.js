/* Datos de demostración. Personas, documentos y cuentas inventados. */
(function (raiz) {
  'use strict';
  function T(id, rol, nombre, tipoDoc, doc, x) { return Object.assign({ id: id, rol: rol, nombre: nombre, tipoDoc: tipoDoc, doc: doc, tel: '555 01' + id.replace(/\D/g, '').padStart(2, '0'), correo: id + '@ejemplo.com', dir: 'Calle de ejemplo ' + id.toUpperCase(), ciudad: 'Cali' }, x); }
  function C(id, inm, arr, canon, inicio, fin, x) {
    return Object.assign({ id: id, inmuebleId: inm, arrendatarioId: arr, canones: [{ desde: inicio.slice(0, 7), valor: canon }], inicio: inicio, fin: fin, diaPago: 5, comisionPct: 10, terminado: '',
      seguro: { aplica: true, cargo: 'arrendador', pct: 2.05, valorAsegurado: canon, aseguradora: 'Aseguradora Ejemplo', poliza: 'POL-' + id, vence: '2027-08-31' }, admin: { modo: 'directa', valor: 0 } }, x);
  }
  raiz.crearDemo = function (M) {
    var db = {
      version: 1,
      params: M.paramsBase('2026-11'),
      terceros: [
        T('p1', 'arrendador', 'Beatriz Solarte Prado', 'CC', '31000101', { banco: 'Banco Popular', tipoCuenta: 'Ahorros', cuenta: '000-111-01' }),
        T('p2', 'arrendador', 'Inversiones La Ceiba S.A.S.', 'NIT', '900000202', { banco: 'Banco de Occidente', tipoCuenta: 'Corriente', cuenta: '000-111-02', respIva: true }),
        T('p3', 'arrendador', 'Rentas El Samán S.A.S.', 'NIT', '900000303', { banco: 'Davivienda', tipoCuenta: 'Corriente', cuenta: '000-111-03', respIva: true }),
        T('p4', 'arrendador', 'Hernán Orejuela Rico', 'CC', '16000404', { banco: 'AV Villas', tipoCuenta: 'Ahorros', cuenta: '000-111-04' }),
        T('p5', 'arrendador', 'Marcela Tello Quijano', 'CC', '29000505', { banco: 'Bancolombia', tipoCuenta: 'Ahorros', cuenta: '000-111-05' }),
        T('p6', 'arrendador', 'Óscar Lenis Barona', 'CC', '94000606', { banco: '', tipoCuenta: 'Ahorros', cuenta: '' }),
        T('i1', 'arrendatario', 'Café Tierra Alta S.A.S.', 'NIT', '901000111', { reteFte: true, reteIca: true }),
        T('i2', 'arrendatario', 'Ramón Caicedo Lerma', 'CC', '94000112'),
        T('i3', 'arrendatario', 'Colchones del Pacífico S.A.S.', 'NIT', '901000113', { reteFte: true }),
        T('i4', 'arrendatario', 'Adriana Mosquera Paz', 'CC', '66000114'),
        T('i5', 'arrendatario', 'Julián Varela Ospina', 'CC', '14000115'),
        T('i6', 'arrendatario', 'Paola Renjifo Cruz', 'CC', '38000116', { correo: '' }),
        T('i7', 'arrendatario', 'Esteban Bedoya Gil', 'CC', '11000117')
      ],
      inmuebles: [
        { id: 'm1', dir: 'Local 201, El Peñón', tipo: 'Local', uso: 'comercial', duenos: [{ id: 'p1', pct: 100 }] },
        { id: 'm2', dir: 'Local 102, El Peñón', tipo: 'Local', uso: 'comercial', duenos: [{ id: 'p1', pct: 100 }] },
        { id: 'm3', dir: 'Bodega 2, Calle 9', tipo: 'Bodega', uso: 'comercial', duenos: [{ id: 'p2', pct: 66.4 }, { id: 'p3', pct: 33.6 }] },
        { id: 'm4', dir: 'Apto 301C, Torres del Sur', tipo: 'Apartamento', uso: 'vivienda', copropiedad: 'Conjunto Torres del Sur', duenos: [{ id: 'p4', pct: 100 }] },
        { id: 'm5', dir: 'Casa La Flora', tipo: 'Casa', uso: 'vivienda', duenos: [{ id: 'p5', pct: 100 }] },
        { id: 'm6', dir: 'Apto 901, Granada', tipo: 'Apartamento', uso: 'vivienda', copropiedad: 'Edificio Granada 901', duenos: [{ id: 'p5', pct: 50 }, { id: 'p6', pct: 50 }] },
        { id: 'm7', dir: 'Apto 104, San Antonio', tipo: 'Apartamento', uso: 'vivienda', duenos: [{ id: 'p6', pct: 100 }] },
        { id: 'm8', dir: 'Oficina 302, Centenario', tipo: 'Oficina', uso: 'comercial', duenos: [{ id: 'p4', pct: 100 }] }
      ],
      contratos: [
        C('c1', 'm1', 'i1', 2800000, '2026-10-01', '2027-09-30'),
        C('c2', 'm2', 'i2', 2200000, '2026-02-01', '2027-01-31'),
        C('c3', 'm3', 'i3', 7142857, '2026-12-19', '2027-12-18', { diaPago: 20 }),
        C('c4', 'm4', 'i4', 1253000, '2019-12-01', '2027-11-30', { admin: { modo: 'aparte', valor: 419000 } }),
        C('c5', 'm5', 'i5', 3370000, '2023-01-01', '2027-12-31'),
        C('c6', 'm6', 'i6', 2600000, '2026-05-01', '2027-04-30', { admin: { modo: 'incluida', valor: 380000 } }),
        C('c7', 'm7', 'i7', 1650000, '2026-08-01', '2027-07-31')
      ],
      gastos: [
        { id: 'g1', fecha: '2026-11-26', periodo: '2026-12', inmuebleId: 'm2', contratoId: 'c2', concepto: 'Arreglo de humedad y pintura', valor: 750000, cargo: 'arrendador', proveedor: 'Mantenimientos Ejemplo' },
        { id: 'g2', fecha: '2026-12-03', periodo: '2026-12', inmuebleId: 'm2', contratoId: 'c2', concepto: 'Fachada y mantenimiento de estufa', valor: 1330000, cargo: 'arrendador', proveedor: 'Mantenimientos Ejemplo' },
        { id: 'g3', fecha: '2026-12-10', periodo: '2026-12', inmuebleId: 'm7', contratoId: 'c7', concepto: 'Cambio de vidrio roto por el inquilino', valor: 180000, cargo: 'arrendatario', proveedor: 'Vidrios Ejemplo' },
        { id: 'g4', fecha: '2026-12-14', periodo: '2026-12', inmuebleId: 'm5', contratoId: 'c5', concepto: 'Cerrajero de urgencia', valor: 90000, cargo: 'inmobiliaria', proveedor: 'Cerrajería Ejemplo' }
      ],
      recaudos: [], giros: [], pagos: [], lotes: [],
      tareas: [
        { id: 't1', titulo: 'Visitar Oficina 302 con interesado', detalle: 'Está desocupada', vence: '2026-12-28', responsable: 'Asesor', repite: 'no' },
        { id: 't2', titulo: 'Enviar estados de cuenta a los dueños', detalle: '', vence: '2026-12-30', responsable: 'Administración', repite: 'mensual' }
      ],
      bitacora: []
    };
    // Noviembre completo y diciembre a medias, con los valores que da el propio motor.
    M.liquidaciones(db, '2026-11').forEach(function (l, i) { db.recaudos.push({ id: 'rn' + i, contratoId: l.contratoId, periodo: '2026-11', fecha: '2026-11-05', valor: l.cobro, medio: 'Transferencia' }); });
    M.estados(db, '2026-11').forEach(function (e, i) { db.giros.push({ id: 'gn' + i, arrendadorId: e.arrendadorId, periodo: '2026-11', fecha: '2026-11-11', valor: e.total, medio: 'Transferencia', ref: '', foto: e }); });
    M.porPagar(db, '2026-11').forEach(function (p, i) { db.pagos.push({ id: 'pn' + i, k: p.k, fecha: '2026-11-12', valor: p.valor }); });
    var n = 1001;
    db.lotes.push({ id: 'l1', periodo: '2026-11', fecha: '2026-11-06', estado: 'procesada', facturas: M.facturas(db, '2026-11').map(function (f) { f.numero = 'FE ' + n++; f.estado = 'procesada'; return f; }) });
    ['c1', 'c2', 'c4', 'c5'].forEach(function (id, i) { var l = M.liquidar(db, M.por(id, db.contratos), '2026-12'); db.recaudos.push({ id: 'rd' + i, contratoId: id, periodo: '2026-12', fecha: '2026-12-0' + (3 + i), valor: l.cobro, medio: 'Transferencia' }); });
    db.recaudos.push({ id: 'rd9', contratoId: 'c7', periodo: '2026-12', fecha: '2026-12-09', valor: 1000000, medio: 'Efectivo' });
    var e4 = M.estado(db, 'p4', '2026-12'); db.giros.push({ id: 'gd1', arrendadorId: 'p4', periodo: '2026-12', fecha: '2026-12-07', valor: e4.total, medio: 'Transferencia', ref: '', foto: e4 });
    db.pagos.push({ id: 'pd1', k: 'gas:g1', fecha: '2026-11-26', valor: 750000 });
    return db;
  };
})(typeof module !== 'undefined' ? module.exports : window);
