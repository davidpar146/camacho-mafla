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
