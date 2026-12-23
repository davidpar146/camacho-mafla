const test = require('node:test'), A = require('node:assert');
const { Motor: M } = require('../docs/motor.js'), { crearDemo } = require('../docs/demo.js');
const nuevo = () => crearDemo(M);
const sinPagos = () => { const d = nuevo(); d.recaudos = []; d.giros = []; d.lotes = []; d.pagos = []; d.gastos = d.gastos.filter(g => g.periodo === '2026-12'); return d; };

test('12 días, dos dueños con IVA', () => {
  const d = sinPagos(), l = M.liquidar(d, M.por('c3', d.contratos), '2026-12');
  A.equal(l.dias, 12); A.equal(l.canon, 2857143); A.equal(l.iva, 542857); A.equal(l.comision + l.ivaComision, 340000);
  A.equal(l.reteFte, 100000);   // sobre el canon sin IVA
});
test('los repartos siempre cuadran', () => { for (let v = 1; v < 5000; v += 37) A.equal(M.repartir(v, [{ pct: 33.3 }, { pct: 33.3 }, { pct: 33.4 }]).reduce((a, b) => a + b), v); });
test('lo que entra = lo que sale', () => {
  const d = sinPagos();
  M.liquidaciones(d, '2026-12').forEach(l => A.equal(l.cobro, M.suma(l.duenos, 'neto') + l.comision + l.ivaComision + l.seguro + l.admin + M.suma(l.gastosArr, 'valor')));
});
test('saldo en contra pasa al mes siguiente y se cobra una sola vez', () => {
  const d = sinPagos(); d.params.inicio = '2026-12'; M.por('g2', d.gastos).valor = 9000000;
  const e = M.estado(d, 'p1', '2026-12'); A.ok(e.total < 0); A.equal(e.situacion, 'en contra');
  const s = M.estado(d, 'p1', '2027-01'); A.equal(s.anterior, e.total); A.equal(s.total, M.suma(s.items, 'neto') + e.total);
});
test('lo girado queda congelado', () => { const d = nuevo(), a = M.estado(d, 'p4', '2026-12').total; M.por('c4', d.contratos).comisionPct = 20; A.equal(M.estado(d, 'p4', '2026-12').total, a); });
test('retención: solo desde la base y nunca si el dueño no es sujeto', () => {
  const d = sinPagos(), c = M.por('c1', d.contratos); c.canones = [{ desde: '2026-10', valor: 523739 }]; A.equal(M.liquidar(d, c, '2026-12').reteFte, 0);
  c.canones[0].valor = 523740; A.equal(M.liquidar(d, c, '2026-12').reteFte, 18331); M.por('p1', d.terceros).sinRete = true; A.equal(M.liquidar(d, c, '2026-12').reteFte, 0);
});
test('aumento de canon no toca meses anteriores', () => { const d = nuevo(), c = M.por('c5', d.contratos); c.canones.push({ desde: '2027-01', valor: 3600000 }); A.equal(M.canonDe(c, '2026-12'), 3370000); A.equal(M.canonDe(c, '2027-01'), 3600000); });
test('fecha de salida prorratea', () => { const d = nuevo(), c = M.por('c5', d.contratos); c.terminado = '2027-02-28'; A.equal(M.dias(c, '2027-02'), 30); c.terminado = '2027-02-10'; A.equal(M.dias(c, '2027-02'), 10); A.equal(M.dias(c, '2027-03'), 0); });
test('facturas: nada se reporta dos veces y se avisa si cambia', () => {
  const d = nuevo(), f = M.facturas(d, '2026-12').filter(x => !x.falta.length); A.ok(f.length > 8);
  d.lotes.push({ id: 'z', periodo: '2026-12', estado: 'en proceso', facturas: f });
  const q = M.facturas(d, '2026-12').filter(x => x.estado === 'por reportar'); A.ok(q.length && q.every(x => x.falta.length));
  M.por('c1', d.contratos).canones[0].valor += 1000; A.ok(M.facturas(d, '2026-12').some(x => x.cambio));
});
test('NIT con dígito de verificación', () => { A.equal(M.dv('860002180'), '7'); });
test('subir el valor asegurado desde enero no cambia el seguro de diciembre', () => {
  const d = sinPagos(), c = M.por('c5', d.contratos), a = M.liquidar(d, c, '2026-12').seguro; c.canones.push({ desde: '2027-01', valor: 3600000, aseg: 3600000 });
  A.equal(M.liquidar(d, c, '2026-12').seguro, a); A.equal(M.liquidar(d, c, '2027-01').seguro, 73800);
});
test('la UVT de un año no cambia el anterior', () => { const p = M.paramsBase('2026-12'); p.uvts[2027] = 60000; A.equal(M.uvtDe(p, '2026-12'), 52374); A.equal(M.uvtDe(p, '2027-01'), 60000); A.equal(M.uvtDe(p, '2028-01'), 60000); });
