// La app real en un navegador contra el servidor real (con Google imitado). node pruebas/ui_servidor.js [carpeta-de-capturas]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert'), e = require('./google')(); e.instalar();
const raiz = path.join(__dirname, '../docs'), out = process.argv[2], tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }; let caida = '';
const web = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(`window.CM_CONFIG={API_URL:'http://localhost:8125/exec',CLIENTE:'${e.cliente}'}`); } const f = path.join(raiz, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'x' }); r.end(fs.readFileSync(f)); }).listen(8124);
http.createServer((q, r) => { let t = ''; q.on('data', d => t += d).on('end', () => { r.setHeader('access-control-allow-origin', '*'); if (q.method === 'OPTIONS') { r.writeHead(405); return r.end(); } // Apps Script no contesta consultas previas
  const c = JSON.parse(t); if (caida === 'antes' && c.action === 'guardar') return r.destroy(); const x = e.pedir(c); if (caida === 'despues' && c.action === 'guardar') { caida = ''; return r.destroy(); } r.end(JSON.stringify(x)); }); }).listen(8125, async () => {
  const b = await chromium.launch(), err = [];
  async function persona(correo) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true })).newPage();
    await p.route(/fonts\.g/, r => r.abort()); await p.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{id:{initialize(o){this.o=o},renderButton(c){const b=document.createElement('button');b.id='gbtn';b.textContent='Google';b.onclick=()=>this.o.callback({credential:'${e.token(correo)}'});c.append(b)}}}}` }));
    p.on('pageerror', x => err.push(x.message)); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && err.push(m.text()));
    p.a = s => p.click(`[data-a="${s}"]`); p.listo = async () => { await p.waitForTimeout(60); await p.waitForFunction(() => !document.body.classList.contains('ocupado')); };
    p.enviar = async () => { await p.click('dialog .btn.p'); await p.listo(); };
    p.ir = async (s, o) => { await p.click('[data-a=menu]'); if (!await p.$(`[data-op="${s}/${o}"]`)) await p.click(`.radial [data-sec=${s}]`); await p.click(`[data-op="${s}/${o}"]`); };
    await p.goto('http://localhost:8124/'); await p.click('#gbtn'); return p;
  }
  const ajeno = await persona('ajeno@ejemplo.com'); await ajeno.waitForSelector('#ing.ro'); A.match(await ajeno.textContent('#ing'), /no está autorizado/); if (out) await ajeno.screenshot({ path: out + '/ingreso.png' });
  const p = await persona('jefe@ejemplo.com'); await p.waitForSelector('.atajos'); A.match(await p.textContent('#demo'), /Administrador/);
  const db = () => p.evaluate(() => JSON.parse(JSON.stringify(CM.db))), hoja = t => e.g.leerTabla_({ getSheetByName: n => e.hojas[n] }, t).lista;
  // dueña -> inmueble -> arrendatario -> contrato: cada paso queda en la hoja antes de abrir el siguiente
  await p.a('ingreso'); await p.a('persona:arrendador:'); await p.fill('#f_nombre', 'Dueña Prueba'); await p.fill('#f_doc', '123'); await p.fill('#f_correo', 'a@b.co'); await p.fill('#f_dir', 'x'); await p.enviar(); A.equal(hoja('terceros').length, 1);
  await p.fill('#f_dir', 'Casa Prueba'); await p.enviar(); await p.ir('inicio', 'inicio'); await p.a('ingreso'); await p.a('persona:arrendatario:'); await p.fill('#f_nombre', 'Inquilino'); await p.fill('#f_doc', '456'); await p.fill('#f_correo', 'a@b.co'); await p.fill('#f_dir', 'x'); await p.enviar();
  await p.selectOption('#f_inmuebleId', { label: 'Casa Prueba' }); await p.fill('#f_canon', '1000000'); const mes = (await db()).params.inicio; await p.fill('#f_inicio', mes + '-01'); await p.enviar(); A.equal(hoja('contratos').length, 1); const c = hoja('contratos')[0].id;
  // usuarios y permisos
  await p.ir('control', 'usuarios'); await p.waitForSelector('[data-a="usuario:"]'); for (const r of ['asistente', 'consulta']) { await p.a('usuario:'); await p.fill('#f_correo', r + '@ejemplo.com'); await p.fill('#f_nombre', r); await p.selectOption('#f_rol', r); await p.enviar(); } if (out) await p.screenshot({ path: out + '/usuarios.png' });
  const q = await persona('asistente@ejemplo.com'); await q.waitForSelector('.atajos'); const v = await persona('consulta@ejemplo.com'); await v.waitForSelector('header'); A.equal(await v.$$eval('[data-a^=recaudo],[data-a^=gasto],[data-a^=tarea],[data-a=ingreso]', l => l.length), 0);
  await q.ir('control', 'parametros'); A.equal(await q.$('[data-a=parametros]'), null); await q.click('[data-a=menu]'); await q.click('.radial [data-sec=control]'); A.equal(await q.$('[data-op="control/usuarios"]'), null); await q.keyboard.press('Escape');
  // la asistente cobra mientras el jefe tiene el formulario abierto: el jefe no la pisa y conserva lo escrito
  await p.ir('dinero', 'cobros'); await p.a('recaudo:' + c); await p.fill('#f_valor', '700000'); await p.fill('#f_ref', 'mi referencia');
  await q.ir('dinero', 'cobros'); await q.a('recaudo:' + c); await q.fill('#f_valor', '400000'); await q.enviar(); await p.enviar(); A.match(await p.textContent('#f_err'), /Otra persona guardó/); A.equal(await p.inputValue('#f_ref'), 'mi referencia'); if (out) await p.screenshot({ path: out + '/conflicto.png' });
  await p.enviar(); A.match(await p.textContent('#f_err'), /Solo debe \$600\.000/); await p.fill('#f_valor', '600000');
  // se pierde la respuesta después de guardar: se repite sola y queda un solo pago
  caida = 'despues'; await p.enviar(); A.equal(hoja('recaudos').length, 2); A.equal(await p.$('dialog[open]'), null);
  // sin red: no queda nada a medias y el formulario sigue abierto
  await p.ir('dinero', 'gastos'); await p.a('gasto:'); await p.fill('#f_concepto', 'Plomero'); await p.fill('#f_valor', '50000'); await p.selectOption('#f_inmuebleId', { label: 'Casa Prueba' }); caida = 'antes'; await p.enviar(); A.match(await p.textContent('#f_err'), /No se sabe/); A.equal((await db()).gastos.length, 0); caida = ''; await p.enviar(); A.equal(hoja('gastos').length, 1);
  // giro, anulación y facturas
  await p.ir('dinero', 'giros'); const d = hoja('terceros')[0].id; await p.a('girar:' + d); await p.enviar(); A.equal(hoja('giros')[0].valor, 810500); await p.a('estado:' + d); await p.a('anulargiro:' + hoja('giros')[0].id); await p.enviar(); A.ok(hoja('giros')[0].anulado); await p.a('girar:' + d); await p.enviar(); A.equal(hoja('giros').length, 2);
  await p.ir('facturar', 'facturacion'); const [dl] = await Promise.all([p.waitForEvent('download'), p.a('reportar')]); A.match(dl.suggestedFilename(), /xlsx$/); await p.listo(); A.equal(hoja('lotes').length, 1); await p.a('procesar:' + hoja('lotes')[0].id); await p.fill('#f_n', '10'); await p.enviar(); A.equal(hoja('lotes')[0].estado, 'procesada');
  await p.ir('control', 'parametros'); await p.a('parametros'); const a = +mes.slice(0, 4) + 1; await p.fill('#f_u_' + a, '60000'); await p.enviar(); A.equal(hoja('params')[0].uvts[a], 60000);
  await p.ir('inicio', 'tareas'); await p.a('tarea:'); await p.fill('#f_titulo', 'Llamar'); await p.enviar(); await p.click('[data-tarea]'); await p.listo(); A.ok(hoja('tareas')[0].hecha);
  // al recargar vuelve todo igual; nada del negocio queda en el navegador; quitar el acceso corta de una
  const antes = await db(); await p.reload(); await p.waitForSelector('.atajos'); const luego = await db(); for (const t of ['terceros', 'inmuebles', 'contratos', 'gastos', 'recaudos', 'giros', 'lotes', 'tareas']) A.deepEqual(luego[t].map(x => x.id).sort(), antes[t].map(x => x.id).sort());
  A.deepEqual(await p.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]), [[], ['cm_sesion']]);
  await p.ir('control', 'usuarios'); await p.waitForSelector('[data-a="usuario:asistente@ejemplo.com"]'); await p.a('usuario:asistente@ejemplo.com'); await p.uncheck('#f_activo'); await p.enviar(); await q.ir('inicio', 'tareas'); await q.a('tarea:'); await q.fill('#f_titulo', 'x'); await q.enviar(); await q.waitForSelector('#ing.ro'); A.match(await q.textContent('#ing'), /ya no tiene acceso/);
  await p.a('salir'); await p.waitForSelector('#gbtn'); A.equal(await p.evaluate(() => sessionStorage.length), 0);
  console.log(err.length || e.errores ? 'ERRORES\n' + err.concat(e.errores || []).join('\n') : 'SERVIDOR Y PANTALLAS OK'); await b.close(); process.exit(err.length || e.errores ? 1 : 0);
});
process.on('unhandledRejection', x => { console.error(x); process.exit(1); });
