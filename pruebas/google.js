// Imitación en memoria de los servicios de Google que usa el servidor. Ejecuta el archivo real que se pega en Apps Script.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function (correoDueno = 'jefe@ejemplo.com') {
  const hojas = {}, props = {}, cache = {}, disparos = [], copias = [], tokens = {}, env = { cortar: 0, trabado: false, consultas: 0 };
  function Hoja(n) {
    const d = [], o = { max: 1000, cols: 26 };
    const col = (r, c, f, k) => { if (r < 1 || c < 1 || r + f - 1 > o.max || c + k - 1 > o.cols) throw new Error('Rango fuera de la hoja ' + n); };
    return { d, getMaxRows: () => o.max, getMaxColumns: () => o.cols, insertRowsAfter: (_, x) => { o.max += x; }, insertColumnsAfter: (_, x) => { o.cols += x; }, setFrozenRows() {},
      getLastRow: () => { for (let i = d.length; i > 0; i--) if ((d[i - 1] || []).some(x => x !== '' && x != null)) return i; return 0; },
      getLastColumn: () => Math.max(0, ...d.map(r => (r || []).length)),
      getRange(r, c, f = 1, k = 1) { col(r, c, f, k); const R = { setNumberFormat: () => R, setFontWeight: () => R,
        getValues: () => Array.from({ length: f }, (_, i) => Array.from({ length: k }, (_, j) => (d[r - 1 + i] || [])[c - 1 + j] ?? '')),
        setValues(v) { if (v.length !== f || v.some(x => x.length !== k)) throw new Error('Medidas distintas');
          v.forEach((x, i) => x.forEach((y, j) => { y = String(y ?? ''); if (y.length > 50000) throw new Error('Celda de más de 50.000'); if (/^=/.test(y)) y = '#FÓRMULA'; if (y[0] === "'") y = y.slice(1); (d[r - 1 + i] = d[r - 1 + i] || [])[c - 1 + j] = y; })); return R; } }; return R; } };
  }
  const libro = { getId: () => 'H1', getSheetByName: n => hojas[n] || null, insertSheet: n => (hojas[n] = Hoja(n)) };
  const lista = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  const carpeta = { getFilesByName: n => lista(copias.filter(x => x.n === n && !x.papelera)), getFiles: () => lista(copias.filter(x => !x.papelera)) };
  const g = {
    console: { log() {}, error: (...a) => (env.errores = env.errores || []).push(a.join(' ')), warn() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => libro, openById: () => libro, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v, s) => { if (s > 21600 || String(v).length > 100000) throw new Error('caché'); cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !env.trabado, releaseLock() {} }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => correoDueno }) },
    ScriptApp: { getProjectTriggers: () => disparos, newTrigger: f => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => disparos.push({ getHandlerFunction: () => f }) }) }) }) }) },
    DriveApp: { getFoldersByName: () => lista([carpeta]), createFolder: () => carpeta, getFileById: () => ({ makeCopy: n => copias.push({ n, getName: () => n, setTrashed(v) { this.papelera = v; } }) }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Utilities: { getUuid: () => require('crypto').randomUUID(), base64DecodeWebSafe: t => [...Buffer.from(t, 'base64url')], newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString() }),
      formatDate: (d, z, f) => { const x = new Date((env.ahora || d).getTime() - 18e6).toISOString(); return f.replace('yyyy-MM-dd', x.slice(0, 10)).replace('HH:mm', x.slice(11, 16)); } },
    UrlFetchApp: { fetch: u => { const t = decodeURIComponent(u.split('id_token=')[1] || ''); env.consultas++; return { getResponseCode: () => tokens[t] ? 200 : 400, getContentText: () => JSON.stringify(tokens[t] || {}) }; } }
  };
  vm.createContext(g); vm.runInContext(fs.readFileSync(path.join(__dirname, '../servidor/CAMACHO_servidor.gs'), 'utf8'), g);
  return Object.assign(env, { g, hojas, props, cache, copias, disparos, cliente: '123-prueba.apps.googleusercontent.com',
    token(correo, x) { const c = Object.assign({ aud: env.cliente, iss: 'https://accounts.google.com', exp: String(Date.now() / 1000 + 3600 | 0), email: correo, email_verified: 'true' }, x), t = 'aa.' + Buffer.from(JSON.stringify({ email: correo, n: Math.random() })).toString('base64url') + '.ff'; tokens[t] = c; return t; },
    pedir: c => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(c) } }).t),
    instalar() { g.instalar(); hojas.ajustes.d[1][1] = ' ' + env.cliente + ' '; } });
};
