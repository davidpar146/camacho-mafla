/* Estado de cuenta en PDF y libro de Excel del lote de facturación. */
(function () {
  'use strict';
  var M = window.Motor;
  function plata(v) { return (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('es-CO'); }
  /** Renglones del estado de cuenta, iguales para la pantalla, el PDF y WhatsApp. [texto, valor, clase] */
  function renglones(db, e) {
    var out = [];
    e.items.forEach(function (x) {
      var inm = M.por(x.inmuebleId, db.inmuebles), arr = M.por(x.arrendatarioId, db.terceros), f = [];
      var c = M.por(x.contratoId, db.contratos), g = e.gastos.filter(function (k) { return k.inmuebleId === inm.id; });
      f.push(['Canon de arrendamiento' + (x.pct < 100 ? ' (' + String(x.pct).replace('.', ',') + '%)' : ''), x.canon]);
      if (x.iva) f.push(['IVA del canon', x.iva]);
      [['Retención en la fuente', x.reteFte], ['Retención de ICA', x.reteIca], ['Retención de IVA', x.reteIva], ['Servicios inmobiliarios', x.comision], ['IVA servicios inmobiliarios', x.ivaComision], ['Seguro de arrendamiento', x.seguro], ['Administración copropiedad', x.admin]]
        .concat(g.map(function (k) { return [k.concepto, k.valor]; })).forEach(function (k) { if (k[1]) f.push([k[0], -k[1]]); });
      out.push({ inm: inm.dir, arr: arr.nombre, dias: x.dias, inicio: c.inicio, filas: f, neto: x.neto - M.suma(g, 'valor') });
    });
    var sueltos = e.gastos.filter(function (g) { return !e.items.some(function (x) { return x.inmuebleId === g.inmuebleId; }); });
    if (sueltos.length) out.push({ inm: 'Gastos de inmuebles desocupados', arr: '', filas: sueltos.map(function (g) { return [M.por(g.inmuebleId, db.inmuebles).dir + ': ' + g.concepto, -g.valor]; }), neto: -M.suma(sueltos, 'valor') });
    return out;
  }
  function cargar(src) { return new Promise(function (si, no) { var s = document.createElement('script'); s.src = src; s.onload = si; s.onerror = function () { no(new Error('No se pudo cargar el generador de PDF.')); }; document.head.appendChild(s); }); }
  function pdf(db, e) {
    var listo = window.jspdf ? Promise.resolve() : cargar('vendor/jspdf.umd.min.js').then(function () { return cargar('vendor/jspdf.plugin.autotable.min.js'); });
    return listo.then(function () {
      var d = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' }), t = M.por(e.arrendadorId, db.terceros), y = 48;
      d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('INMOBILIARIA CAMACHO MAFLA ASESORES S.A.S.', 18, 20);
      d.setFont('helvetica', 'normal'); d.setFontSize(10); d.text('NIT 901.100.031-6', 18, 26); d.text('Estado de cuenta de ' + M.mesTxt(e.periodo), 18, 34); d.text('Propietario: ' + t.nombre + '   ' + t.tipoDoc + ' ' + t.doc, 18, 40);
      renglones(db, e).forEach(function (b) {
        d.autoTable({ startY: y, margin: { left: 18, right: 18 }, theme: 'plain', styles: { fontSize: 9.5, cellPadding: 1.4 }, headStyles: { fillColor: [143, 63, 32], textColor: 255 },
          head: [[b.inm + (b.arr ? '\nArrendatario: ' + b.arr + ' · contrato desde ' + b.inicio.split('-').reverse().join('/') + (b.dias < 30 ? ' · ' + b.dias + ' días' : '') : ''), '']],
          body: b.filas.map(function (f) { return [f[0], plata(f[1])]; }).concat([[{ content: 'Neto', styles: { fontStyle: 'bold' } }, { content: plata(b.neto), styles: { fontStyle: 'bold' } }]]), columnStyles: { 1: { halign: 'right', cellWidth: 40 } } });
        y = d.lastAutoTable.finalY + 5;
      });
      var fin = (e.anterior ? [['Saldo en contra del mes anterior', plata(e.anterior)]] : []).concat([[e.total < 0 ? 'SALDO EN CONTRA, PASA AL MES SIGUIENTE' : 'TOTAL A TRANSFERIR', plata(e.total)]]);
      d.autoTable({ startY: y, margin: { left: 18, right: 18 }, theme: 'plain', styles: { fontSize: 11, fontStyle: 'bold' }, body: fin, columnStyles: { 1: { halign: 'right' } } });
      y = d.lastAutoTable.finalY + 8; d.setFont('helvetica', 'normal'); d.setFontSize(9);
      if (e.giro) d.text('Girado el ' + e.giro.fecha.split('-').reverse().join('/') + ' por ' + e.giro.medio + (e.giro.ref ? ', ref. ' + e.giro.ref : ''), 18, y);
      else if (t.cuenta) d.text('Cuenta: ' + t.banco + ', ' + t.tipoCuenta + ' ' + t.cuenta, 18, y);
      return d.output('blob');
    });
  }
  function texto(db, e) {
    var t = M.por(e.arrendadorId, db.terceros), l = ['*Camacho Mafla Asesores*', 'Estado de cuenta de ' + M.mesTxt(e.periodo), t.nombre, ''];
    renglones(db, e).forEach(function (b) { l.push('*' + b.inm + '*' + (b.arr ? ' (' + b.arr + ')' : '')); b.filas.forEach(function (f) { l.push(f[0] + ': ' + plata(f[1])); }); l.push('Neto: ' + plata(b.neto), ''); });
    if (e.anterior) l.push('Saldo en contra anterior: ' + plata(e.anterior));
    l.push('*' + (e.total < 0 ? 'Saldo en contra' : 'Total a transferir') + ': ' + plata(e.total) + '*'); return l.join('\n');
  }
  function libroLote(db, lote) {
    var filas = [], res = [], ter = {};
    lote.facturas.forEach(function (f, i) {
      var t = M.por(f.terceroId, db.terceros); ter[t.id] = t;
      f.lineas.forEach(function (x) { filas.push([i + 1, f.numero || '', lote.fecha, f.tipo, t.tipoDoc, t.doc, t.tipoDoc === 'NIT' ? M.dv(t.doc) : '', t.nombre, x.codigo, x.desc, 1, x.valor, x.iva ? db.params.ivaPct : 0, x.iva, x.valor + x.iva, f.obs]); });
      res.push([i + 1, f.numero || '', f.tipo, t.nombre, t.doc, f.subtotal, f.iva, f.total, f.reteFte || 0, f.reteIca || 0, f.reteIva || 0, f.total - (f.reteFte || 0) - (f.reteIca || 0) - (f.reteIva || 0)]);
    });
    return window.XLSX_CM.libro([
      { nombre: 'Facturas', encabezados: ['Factura', 'Número FE', 'Fecha', 'Tipo', 'Tipo doc', 'Identificación', 'DV', 'Cliente', 'Código producto', 'Descripción', 'Cantidad', 'Valor unitario', 'IVA %', 'Valor IVA', 'Total línea', 'Observaciones'], filas: filas },
      { nombre: 'Resumen', encabezados: ['Factura', 'Número FE', 'Tipo', 'Cliente', 'Identificación', 'Subtotal', 'IVA', 'Total', 'Rete fuente', 'Rete ICA', 'Rete IVA', 'Neto a recibir'], filas: res },
      { nombre: 'Terceros', encabezados: ['Tipo doc', 'Identificación', 'DV', 'Nombre', 'Correo', 'Teléfono', 'Dirección', 'Ciudad'], filas: Object.keys(ter).map(function (k) { var t = ter[k]; return [t.tipoDoc, t.doc, t.tipoDoc === 'NIT' ? M.dv(t.doc) : '', t.nombre, t.correo, t.tel, t.dir, t.ciudad]; }) }]);
  }
  window.Docs = { plata: plata, renglones: renglones, pdf: pdf, texto: texto, libroLote: libroLote };
})();
