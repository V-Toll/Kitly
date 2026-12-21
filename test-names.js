// Selbsttest für Kitly v7.0.1: einheitliche Dateinamen (normTitle), Limit-Obergrenze,
// Kategorien-Lücken und das Ablösen eines laufenden Verwendungs-Scans.
// Aufruf: node test-names.js   (liest Kitly.html aus demselben Ordner)
// Die API-Antworten sind Attrappen im echten Format (formatversion=2), die Erwartungen
// sind von Hand bestimmt.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert(a >= 0 && b > a, 'Marker nicht gefunden: ' + from);
  return html.slice(a, b);
};
// Die echten Funktionen aus der Datei, nicht nachgebaute Kopien.
const ctx = {
  console: { warn() {}, error() {}, info() {}, log: console.log },
  setTimeout, clearTimeout,
  t: k => k, setNotice() {}, progAt() {}, runSignal() {},
  readUsageCache: () => null, writeUsageCache() {},
  mwApi: null
};
vm.createContext(ctx);
vm.runInContext([
  cut('function normTitle', 'function isTrikotTeil'),
  cut('var LIMIT_MAX', 'function readControls'),
  cut('function dayStartMw', '// Dasselbe als ISO'),
  cut('async function resolveUploadInfo', '// === DATENQUELLEN'),
  cut('var categoryCache = {};', 'function fillKitsetUsage'),
  'var excludedCats = {}, catScanGaps = 0;',
  cut('function catsOf', 'function isExcludedByCategory'),
  cut('function countCategoryGaps', 'function categorySummary'),
  'var usageWikiMap = {}, usageScanDone = false, usageScannedNames = {}, activeUsageWikis = {};',
  cut('var usageScanRunning = false;', '// Chips aus den tatsächlich'),
  'var completedItems = { kitsets: {}, files: {} };',
  cut('var kitUploadTsIndex', 'function kitColorKey'), 'var allFiles = [];',
  cut('function isKitsetCompleted', '// === TEAM-FUNKTIONEN')
].join('\n'), ctx);
const plain = o => JSON.parse(JSON.stringify(o));

(async () => {
  // --- normTitle und Limit ----------------------------------------------------
  assert.strictEqual(ctx.normTitle('Kit_body_kaizerchiefs2627h.png'), 'Kit body kaizerchiefs2627h.png');
  assert.strictEqual(ctx.normTitle('Kit body x.png'), 'Kit body x.png');
  assert.strictEqual(ctx.normTitle(undefined), '');
  assert.strictEqual(ctx.clampLimit('100000'), 10000, 'über der Obergrenze');
  assert.strictEqual(ctx.clampLimit('10000'), 10000);
  assert.strictEqual(ctx.clampLimit('250'), 250);
  assert.strictEqual(ctx.clampLimit(''), 1000, 'leer -> Standard');
  assert.strictEqual(ctx.clampLimit('0'), 1000);
  assert.strictEqual(ctx.clampLimit('-5'), 1000);
  assert.strictEqual(ctx.clampLimit('abc'), 1000);

  // --- Upload-Daten: PetScan-Name mit Unterstrich, API antwortet mit Leerzeichen ---
  ctx.mwApi = async () => ({ query: {
    normalized: [{ from: 'File:Kit_body_a2627h.png', to: 'File:Kit body a2627h.png' }],
    pages: [{ title: 'File:Kit body a2627h.png', imageinfo: [
      { timestamp: '2026-12-19T10:00:00Z', user: 'Neu', size: 900 },
      { timestamp: '2026-12-18T09:00:00Z', user: 'Erst', size: 800 }] }]
  } });
  const kept = await ctx.filterByRealUpload([{ title: 'Kit_body_a2627h.png' }], '2026-12-18');
  assert.strictEqual(kept.length, 1);
  assert.strictEqual(kept[0].uploadTs, '20261219100000');
  assert.strictEqual(kept[0].firstUploadTs, '20261218090000');
  assert.strictEqual(kept[0].author, 'Erst');
  assert.strictEqual(kept[0].len, 900);

  // --- Kategorien: ein Schlüssel je Datei, Lücken werden gezählt ----------------
  ctx.mwApi = async () => ({ query: {
    normalized: [{ from: 'File:Kit_body_b.png', to: 'File:Kit body b.png' }],
    pages: [{ title: 'File:Kit body b.png', categories: [{ title: 'Category:B kits' }] },
            { title: 'File:Kit shorts b.png' }]   // ohne sichtbare Kategorie
  } });
  const union = await ctx.fetchCategoriesForFiles(['Kit_body_b.png', 'Kit shorts b.png']);
  assert.deepStrictEqual(plain(union), ['B kits']);
  assert.deepStrictEqual(plain(Object.keys(ctx.categoryCache).sort()), ['Kit body b.png', 'Kit shorts b.png']);
  assert.deepStrictEqual(plain(ctx.catsOf('Kit_body_b.png')), ['B kits'], 'Unterstrich-Schreibweise');
  assert.deepStrictEqual(plain(ctx.catsOf('Kit shorts b.png')), [], 'leere Liste ist ein Ergebnis');
  ctx.mwApi = async () => { throw new Error('HTTP 429'); };
  await ctx.fetchCategoriesForFiles(['Kit socks b.png']);
  assert.strictEqual(ctx.catsOf('Kit socks b.png'), undefined, 'Fehlschlag wird nicht gecacht');
  assert.strictEqual(ctx.countCategoryGaps(['Kit_body_b.png', 'Kit shorts b.png', 'Kit socks b.png']), 1);

  // --- Verwendung: Schlüssel normalisiert, auch beim Anfragen mit Unterstrich ---
  ctx.mwApi = async () => ({ query: {
    normalized: [{ from: 'File:Kit_body_c.png', to: 'File:Kit body c.png' }],
    pages: [{ title: 'File:Kit body c.png',
              globalusage: [{ title: 'FC_C', wiki: 'de.wikipedia.org', url: 'https://de.wikipedia.org/wiki/FC_C' }] }]
  } });
  const res = await ctx.fetchUsageResolved(['Kit_body_c.png'], 0);
  assert.deepStrictEqual(plain(Object.keys(res.usage)), ['Kit body c.png']);
  assert.deepStrictEqual(plain(res.done), { 'Kit body c.png': true });
  ctx.applyUsageToMap('Kit_body_c.png', res.usage['Kit body c.png']);
  assert.deepStrictEqual(plain(ctx.usageWikiMap), { 'Kit body c.png': { 'de.wikipedia.org': true } });

  // --- Kitset-Haken mit Unterstrich-Namen aus älteren Versionen -----------------
  ctx.completedItems.kitsets.S = { touched: 'x', files: ['Kit_body_d.png', 'Kit shorts d.png'] };
  assert.strictEqual(ctx.isKitsetCompleted('S', ['Kit body d.png', 'Kit_shorts_d.png']), true, 'beide Seiten normalisiert');
  assert.strictEqual(ctx.isKitsetCompleted('S', ['Kit body d.png', 'Kit socks d.png']), false, 'neues Teil öffnet wieder');

  // --- Ein neuer Abruf löst den laufenden Verwendungs-Scan ab -------------------
  const releases = [];
  ctx.getBaseFilteredFiles = () => [{ title: 'Kit body e.png' }];
  ctx.mwApi = () => new Promise(r => releases.push(() => r({ query: { pages: [{ title: 'File:Kit body e.png',
    globalusage: [{ title: 'E', wiki: 'en.wikipedia.org', url: 'u' }] }] } })));
  vm.runInContext('usageWikiMap = {}; usageScanDone = false;', ctx);
  // Ohne aktiven Länderfilter startet fetchData() keinen neuen Scan: der alte muss trotzdem verstummen.
  const lone = ctx.startUsageScan();
  ctx.resetUsageScan();
  releases.shift()(); await lone; await new Promise(r => setTimeout(r, 0));
  assert.deepStrictEqual(plain(ctx.usageWikiMap), {}, 'abgelöster Scan ohne Nachfolger schreibt nichts');
  assert.strictEqual(vm.runInContext('usageScanDone', ctx), false);
  const old = ctx.startUsageScan();
  ctx.resetUsageScan();                       // wie fetchData() bei einem neuen Abruf
  const fresh = ctx.startUsageScan();
  assert.notStrictEqual(fresh, old, 'ein neuer Scan startet statt das alte Promise zu teilen');
  releases[0](); await old; await new Promise(r => setTimeout(r, 0));
  assert.deepStrictEqual(plain(ctx.usageWikiMap), {}, 'der alte Scan schreibt nichts mehr');
  assert.strictEqual(vm.runInContext('usageScanDone', ctx), false, 'und meldet sich nicht als fertig');
  assert.strictEqual(vm.runInContext('usageScanPromise', ctx), fresh, 'und räumt das neue Promise nicht weg');
  releases[1](); await fresh;
  assert.strictEqual(vm.runInContext('usageScanDone', ctx), true);
  assert.deepStrictEqual(plain(ctx.usageWikiMap), { 'Kit body e.png': { 'en.wikipedia.org': true } });

  console.log('alle Prüfungen bestanden');
})().catch(e => { console.error(e); process.exit(1); });
