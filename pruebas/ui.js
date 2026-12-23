// Recorre la app en un navegador real. node pruebas/ui.js [carpeta-de-capturas]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const raiz = path.join(__dirname, '../docs'), out = process.argv[2];
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'x' }); r.end(fs.readFileSync(f)); }).listen(8123, async () => {
  const b = await chromium.launch(), err = [];
  const x = await b.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }), p = await x.newPage();
  await p.route(/googleapis|gstatic/, r => r.abort()); await p.clock.setFixedTime(new Date('2026-12-23T10:00:00'));
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && err.push(m.text()));
  await p.goto('http://localhost:8123/'); const db = () => p.evaluate(() => JSON.parse(JSON.stringify(CM.db)));
  const a = s => p.click(`[data-a="${s}"]`), foto = async n => out && p.screenshot({ path: `${out}/${n}.png`, fullPage: !n.startsWith('menu') });
  const ir = async (sec, op) => { await p.click('[data-a=menu]'); if (!await p.$(`[data-op="${sec}/${op}"]`)) await p.click(`.radial [data-sec=${sec}]`); if (op === 'giros') await foto('menu'); await p.click(`[data-op="${sec}/${op}"]`); };
  await foto('inicio');
  // Nuevo arrendador -> inmueble -> arrendatario -> contrato
  await a('ingreso'); await a('persona:arrendador:'); await p.fill('#f_nombre', 'Dueña <b>Prueba</b>'); await p.fill('#f_doc', '123456'); await p.fill('#f_banco', 'Banco'); await p.fill('#f_cuenta', '99'); await p.click('dialog .btn.p');
  await p.fill('#f_dir', 'Casa Prueba'); await p.fill('#f_q0', '60'); await p.click('dialog .btn.p'); A.match(await p.textContent('#f_err'), /suman 60%/); await p.fill('#f_q0', '100'); await p.click('dialog .btn.p');
  await ir('inicio', 'inicio'); await a('ingreso'); await a('persona:arrendatario:'); await p.fill('#f_nombre', 'Inquilino Prueba'); await p.fill('#f_doc', '654321'); await p.fill('#f_correo', 'a@b.co'); await p.fill('#f_dir', 'x'); await foto('form'); await p.click('dialog .btn.p');
  await p.selectOption('#f_inmuebleId', { label: 'Casa Prueba' }); await p.fill('#f_canon', '2000000'); A.equal(await p.inputValue('#f_canon'), '2.000.000'); await p.fill('#f_inicio', '2026-12-16'); await p.fill('#f_fin', '2027-12-15'); await foto('contrato'); await p.click('dialog .btn.p');
  let d = await db(); const c = d.contratos.at(-1); A.equal(c.canones[0].valor, 2000000);
  await ir('dinero', 'cobros'); await a('recaudo:' + c.id); A.equal(await p.inputValue('#f_valor'), '1.000.000'); await p.click('dialog .btn.p'); await foto('cobros');
  await ir('dinero', 'gastos'); await a('gasto:'); await p.fill('#f_concepto', 'Plomero'); await p.selectOption('#f_inmuebleId', { label: 'Casa Prueba' }); await p.fill('#f_valor', '100000'); await p.click('dialog .btn.p');
  await ir('dinero', 'giros'); await foto('giros'); const du = d.terceros.find(t => t.doc === '123456').id;
  await a('estado:' + du); A.match(await p.textContent('dialog'), /\$740\.000/); await foto('estado');   // 1.000.000-100.000-19.000-41.000-100.000
  let [dl] = await Promise.all([p.waitForEvent('download'), a('pdf:' + du)]); if (out) await dl.saveAs(out + '/estado.pdf'); await a('cerrar');
  await a('girar:' + du); await p.click('dialog .btn.p');
  await ir('dinero', 'gastos'); await a('gasto:'); await p.fill('#f_concepto', 'Tarde'); await p.selectOption('#f_inmuebleId', { label: 'Casa Prueba' }); await p.fill('#f_valor', '5'); await p.click('dialog .btn.p'); A.match(await p.textContent('#f_err'), /ya se le giró/); await a('cerrar');
  await ir('facturar', 'facturacion'); await foto('facturacion'); [dl] = await Promise.all([p.waitForEvent('download'), a('reportar')]); if (out) await dl.saveAs(out + '/lote.xlsx');
  d = await db(); await a('procesar:' + d.lotes[0].id); await p.fill('#f_n', '1001'); await p.click('dialog .btn.p'); A.match(await p.textContent('#f_err'), /ya está usado/); await p.fill('#f_n', '2001'); await p.click('dialog .btn.p'); await foto('lotes');
  await ir('dinero', 'porpagar'); await p.click('[data-a^="pagar:"]'); await foto('porpagar');
  await ir('inicio', 'tareas'); await p.click('[data-tarea=t2]'); d = await db(); A.equal(d.tareas.at(-1).vence, '2027-01-30'); await foto('tareas');
  await ir('predios', 'contratos'); await a('aumento:c5'); await p.fill('#f_pct', '5'); await p.click('dialog .btn.p'); await foto('contratos'); await ir('facturar', 'facturacion'); A.doesNotMatch(await p.textContent('main'), /cambió después/);
  await p.reload(); A.ok((await db()).contratos.some(k => k.id === c.id));
  A.equal(await p.evaluate(() => document.querySelectorAll('main b b, main h2 b').length), 0);
  await p.setViewportSize({ width: 390, height: 800 });
  for (const [s, o] of [['inicio', 'inicio'], ['inicio', 'tareas'], ['personas', 'arrendadores'], ['personas', 'arrendatarios'], ['predios', 'inmuebles'], ['predios', 'contratos'], ['dinero', 'cobros'], ['dinero', 'giros'], ['dinero', 'porpagar'], ['dinero', 'gastos'], ['facturar', 'facturacion'], ['facturar', 'lotes'], ['control', 'parametros'], ['control', 'bitacora']]) { await ir(s, o); const w = await p.evaluate(() => document.documentElement.scrollWidth); if (w > 390) err.push(`${o} se desborda: ${w}`); if (/inicio|giros|facturacion/.test(o)) await foto('cel-' + o); }
  await p.click('[data-a=menu]'); await foto('menu-cel');
  console.log(err.length ? 'ERRORES\n' + err.join('\n') : 'PANTALLAS OK'); await b.close(); process.exit(err.length ? 1 : 0);
});
