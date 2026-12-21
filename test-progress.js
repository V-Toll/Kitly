// Selbsttest für Kitly v6.15.0: Fortschrittsanteil, Restdauer, Abbruch der API-Schleife.
// Aufruf: node test-progress.js   (liest Kitly.html aus demselben Ordner)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert(a >= 0 && b > a, 'Marker nicht gefunden: ' + from);
  return html.slice(a, b);
};
// Die echten Funktionen aus der Datei, nicht nachgebaute Kopien.
const progressCode = cut('var PROG_PHASES', 'function cancelRetrieval()') + 'function cancelRetrieval() { if (RUN) RUN.ctl.abort(); }';
const retryCode = cut('var apiGaveUp', '// v6.0.1: Echte Commons-Datei?');

// --- DOM- und Uhr-Attrappen ------------------------------------------------
const els = {};
const el = id => els[id] || (els[id] = { textContent: '', value: 0 });
let now = 1000000;
const calls = [];
const ctx = {
  document: { getElementById: el },
  t: (k, v) => k + (v ? '|' + Object.keys(v).map(x => v[x]).join(',') : ''),
  setNotice: () => {},
  setInterval: () => 0, clearInterval: () => {},
  Date: { now: () => now },
  AbortController, setTimeout, clearTimeout, console, URL, navigator: { onLine: true },
  fetch: (url, opts) => { calls.push(url); return ctx._fetch(url, opts); }
};
vm.createContext(ctx);
vm.runInContext(progressCode + '\n' + retryCode, ctx);
const run = code => vm.runInContext(code, ctx);

(async () => {
  // 1. Gewichteter Anteil gegen von Hand gerechnete Werte.
  assert.strictEqual(run("progFraction(PROG_PHASES.commons, 'cats', 0.5)"), 0.625);          // (50 + 25*0.5) / 100
  assert.strictEqual(run("progFraction(PROG_PHASES.both, 'pq', 0)"), 0.65);                   // 35+15+15
  assert.strictEqual(run("progFraction(PROG_PHASES.petscan, 'pup', 1)"), 1);
  assert.strictEqual(run("progFraction(PROG_PHASES.petscan, 'titles', 0.5)"), null);          // Phase gehört nicht zur Quelle
  assert.strictEqual(run("progFraction(PROG_PHASES.commons, 'titles', 7)"), 0.5);             // Anteil wird auf 1 gekappt

  // 2. Formate.
  assert.strictEqual(run('fmtEta(3)'), null);
  assert.strictEqual(run('fmtEta(87)'), '85 s');
  assert.strictEqual(run('fmtEta(150)'), '3 min');
  assert.strictEqual(run('fmtDuration(72)'), '1 min 12 s');

  // 3. Balken, Schrittzeile, Restdauer mit angehaltener Uhr.
  run("progStart('commons')");
  assert(el('loadingTime').textContent.startsWith('prog.etaCalc'));   // zu Beginn: noch keine Prognose
  now += 20000;                                                        // 20 s vergangen
  run("progAt('cats', 0.5, 'detail')");                                // 62,5 %
  assert.strictEqual(el('loadingBar').value, 63);
  assert.strictEqual(el('loadingStep').textContent, 'prog.step|2,3,prog.cats');
  assert.strictEqual(el('loadingDetail').textContent, 'detail');
  run('progTick()');                                                   // Gesamtdauer 20/0,625 = 32 s -> Rest 12 s
  assert(el('loadingTime').textContent.startsWith('prog.eta|10 s'), el('loadingTime').textContent); // 12 s auf 5 s gerundet = 10 s
  run("progAt('titles', 0.2)");                                        // ein früherer Wert darf den Balken nicht zurückdrehen
  assert.strictEqual(el('loadingBar').value, 63);
  run('progEnd()');
  assert.strictEqual(run('RUN'), null);

  // 4. Abbruch während einer laufenden Anfrage: kein zweiter Versuch.
  ctx._fetch = (u, o) => new Promise((res, rej) => o.signal.addEventListener('abort', () => rej(o.signal.reason)));
  let ctl = new AbortController(); calls.length = 0;
  let p = ctx.fetchJsonRetry('http://x/1', true, ctl.signal);
  setTimeout(() => ctl.abort(), 20);
  await assert.rejects(p, e => e.name === 'AbortError');
  assert.strictEqual(calls.length, 1);

  // 5. Abbruch in der Wartezeit nach HTTP 429: endet sofort statt nach 1 s.
  ctx._fetch = () => Promise.resolve({ ok: false, status: 429, headers: { get: () => null } });
  ctl = new AbortController(); calls.length = 0;
  const t0 = Date.now();
  p = ctx.fetchJsonRetry('http://x/2', true, ctl.signal);
  setTimeout(() => ctl.abort(), 50);
  await assert.rejects(p, e => e.name === 'AbortError');
  assert(Date.now() - t0 < 600, 'Wartezeit nicht abgebrochen');
  assert.strictEqual(calls.length, 1);

  // 6. Ohne Signal bleibt alles beim Alten: 500, dann 200 -> ein Wiederholungsversuch.
  let n = 0;
  ctx._fetch = () => Promise.resolve(++n === 1
    ? { ok: false, status: 500, headers: { get: () => null } }
    : { ok: true, status: 200, json: async () => ({ ok: 1 }) });
  const data = await ctx.fetchJsonRetry('http://x/3', true);
  assert.deepStrictEqual(data, { ok: 1 });
  assert.strictEqual(n, 2);

  // 7. v7.1.0: Nach erschöpften Wiederholungen bekommt derselbe Host 60 s lang nur noch einen
  // kurzen Versuch, ein anderer Host die volle Geduld. Wartezeiten werden protokolliert, nicht abgewartet.
  const waits = [];
  ctx.setTimeout = (f, ms) => { waits.push(ms); return setTimeout(f, 0); };
  ctx._fetch = () => Promise.reject(new TypeError('NetworkError'));
  await assert.rejects(ctx.fetchJsonRetry('http://a/1', true), /NetworkError/);
  assert.deepStrictEqual(waits.splice(0), [1000, 4000, 12000, 40000]);
  await assert.rejects(ctx.fetchJsonRetry('http://a/2', true), /NetworkError/);
  assert.deepStrictEqual(waits.splice(0), [1000]);
  await assert.rejects(ctx.fetchJsonRetry('http://b/1', true), /NetworkError/);
  assert.strictEqual(waits.splice(0).length, 4);
  now += 61000;
  await assert.rejects(ctx.fetchJsonRetry('http://a/3', true), /NetworkError/);
  assert.strictEqual(waits.splice(0).length, 4);
  // Offline: gar nicht erst warten.
  ctx.navigator.onLine = false; now += 61000;
  await assert.rejects(ctx.fetchJsonRetry('http://a/4', true), /NetworkError/);
  assert.strictEqual(waits.length, 0);

  console.log('alle Prüfungen bestanden');
})().catch(e => { console.error(e); process.exit(1); });
