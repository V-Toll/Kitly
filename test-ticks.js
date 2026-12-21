// Selbsttest für Kitly v7.1.0: Haken (neue Dateiversion, alle Dateien, voller Speicher),
// Varianten in Figur und Infobox-Code, unbekannte Verwendung, gescheiterter Abruf.
// Aufruf: node test-ticks.js   (liest Kitly.html aus demselben Ordner)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert(a >= 0 && b > a, 'Marker nicht gefunden: ' + from);
  return html.slice(a, b);
};
const store = {}, el = { textContent: '', hidden: true };
let quota = Infinity;
const ctx = {
  console: { warn() {}, error() {}, info() {} }, setTimeout: f => setTimeout(f, 0), clearTimeout,
  t: k => k, setNotice() {}, progAt() {}, runSignal() {}, isAbort: () => false,
  document: { getElementById: () => el },
  localStorage: {
    getItem: k => (k in store ? store[k] : null), removeItem: k => { delete store[k]; },
    setItem: (k, v) => {
      const used = Object.keys(store).filter(x => x !== k).reduce((n, x) => n + store[x].length, 0);
      if (used + v.length > quota) throw new Error('QuotaExceededError');
      store[k] = v;
    },
    key: i => Object.keys(store)[i], get length() { return Object.keys(store).length; }
  },
  mwApi: null
};
vm.createContext(ctx);
vm.runInContext([
  cut('function dayStartMw', '// v6.13.0: Das Datumsfeld'),
  cut('function normTitle', '// Alle Filter AUSSER'),
  cut('// Teile in Figur-Reihenfolge.', 'function kitTypeLabel'),
  cut('var PART_ORDER', 'function checkBtnHtml') ,
  'var allFiles = [];',
  cut('var KIT_COLOR_CACHE_KEY', 'function loadKitColorCache'),
  cut('var kitUploadTsIndex', 'function kitColorKey'),
  cut('var USAGE_CACHE_PREFIX', 'function cleanupUsageCache'),
  cut('async function fetchUsageBatch', '// v6.14.0: Ein Eintrag in usageWikiMap'),
  'var USAGE_CONT_GUARD = 12, USAGE_SPLIT_DEPTH = 6;',
  cut('async function fetchUsageForFiles', '// v6.13.2: Fokusverwaltung'),
  cut('async function resolveUploadInfo', '// === DATENQUELLEN'),
  cut('var COMMONS_TITLE_PHRASES', '// v6.13.0: Beide Quellen'),
  cut("const STORAGE_KEY ", "// Einziger Abhak-Store"),
  'var completedItems = { kitsets: {}, files: {} };',
  cut('function loadStorage', '// === KITSET-FUNKTIONEN'),
  cut('function isKitsetCompleted', '// === TEAM-FUNKTIONEN')
].join('\n'), ctx);
const run = c => vm.runInContext(c, ctx);
const plain = o => JSON.parse(JSON.stringify(o));

(async () => {
  // --- Haken ------------------------------------------------------------------
  const B = 'Kit body abc2627h.png', S = 'Kit shorts abc2627h.png';
  const list = ts => { ctx.L = [{ title: B, uploadTs: ts }, { title: S, uploadTs: '20261218120000' }]; run('allFiles = L; rebuildUploadTsIndex()'); };
  ctx.completedItems.kitsets['abc_2627_h'] = { touched: 'x', files: [B, S] };
  ctx.completedItems.files[B] = { touched: 'x', ts: '20261218120000' };
  ctx.completedItems.files[S] = { touched: 'x', ts: '20261218120000' };
  list('20261218120000');
  assert.strictEqual(ctx.isKitsetCompleted('abc_2627_h', [B, S]), true);
  list('20261220120000');
  assert.strictEqual(ctx.isKitsetCompleted('abc_2627_h', [B, S]), false, 'neue Dateiversion öffnet das Set');
  list('20261218120000');
  assert.strictEqual(ctx.isKitsetCompleted('andere_kennung', [B, S]), true, 'alle Dateien erledigt = Set erledigt, auch unter neuer Kennung');
  assert.strictEqual(ctx.isKitsetCompleted('andere_kennung', [B, S, 'Kit socks abc2627h.png']), false);

  // --- Voller Speicher: Zwischenspeicher weichen, sonst Warnung ------------------
  store['usage_v3_x'] = JSON.stringify({ timestamp: 1, usage: 'u'.repeat(900) });
  quota = 1000;
  run('saveStorage()');
  assert.ok(store.kitStorage_v6, 'Haken gespeichert');
  assert.ok(!store['usage_v3_x'], 'Verwendungs-Cache geräumt');
  assert.strictEqual(el.hidden, true);
  quota = 10; delete store.kitStorage_v6;
  run('saveStorage()');
  assert.strictEqual(el.textContent, 'warn.ticksNotSaved'); assert.strictEqual(el.hidden, false);
  quota = Infinity;
  run('saveStorage()');
  assert.strictEqual(el.hidden, true, 'Warnung verschwindet, sobald gespeichert ist');

  // --- Laden: Reste des alten Schemas stören nicht, Defektes startet leer ------------
  store.kitStorage_v6 = JSON.stringify({ v: 6, kitsets: { k: { files: ['a'] } }, files: { a: { ts: '1' } }, legacyKitsets: { alt: true } });
  run('loadStorage()');
  assert.deepStrictEqual(plain(ctx.completedItems), { v: 6, kitsets: { k: { files: ['a'] } }, files: { a: { ts: '1' } } });
  store.kitStorage_v6 = '{kaputt';
  run('loadStorage()');
  assert.deepStrictEqual(plain(ctx.completedItems), { v: 6, kitsets: {}, files: {} });

  // --- Varianten --------------------------------------------------------------
  const variants = names => plain(ctx.kitVariants(names.map(n => ({ file: { title: n }, analysis: ctx.analyzeKitFilename(n) })))
    .map(v => [v.variant, v.parts.map(p => p.file.title.replace(/^Kit |\.png$/g, '')).sort()]));
  assert.deepStrictEqual(variants(['Kit body c25g4.png', 'Kit body c25g3.png', 'Kit left arm c25g3.png', 'Kit shorts c25g4.png']),
    [['3', ['body c25g3', 'left arm c25g3']], ['4', ['body c25g4', 'shorts c25g4']]]);
  assert.deepStrictEqual(variants(['Kit body d26h1.png', 'Kit body d26h2.png', 'Kit shorts d26h.png']),
    [['1', ['body d26h1', 'shorts d26h']], ['2', ['body d26h2', 'shorts d26h']]], 'Hose ohne Nummer gilt für beide');
  assert.deepStrictEqual(variants(['Kit body e26tr.png', 'Kit body e26tr2.png', 'Kit left arm e26tr.png']),
    [['', ['body e26tr', 'left arm e26tr']], ['2', ['body e26tr2']]], 'eigenes Trikot ohne Nummer verleiht nichts');

  // --- Verwendung: unbekannt ist nicht „unbenutzt" --------------------------------
  ctx.mwApi = async () => ({ query: { pages: [{ title: 'File:u.png' }] } });
  assert.deepStrictEqual(plain(await ctx.fetchUsageForFiles(['u.png'])), { 'u.png': [] });
  ctx.mwApi = async () => ({ continue: { gucontinue: 'x' }, query: { pages: [{ title: 'File:v.png' }] } });
  assert.deepStrictEqual(plain(await ctx.fetchUsageForFiles(['v.png'])), { 'v.png': null });
  await assert.rejects(ctx.fetchGlobalUsage('v.png'));

  // --- Abruf: Totalausfall ist ein Fehler, ein Teilausfall eine Warnung --------------
  ctx.mwApi = async () => { throw new Error('NetworkError'); };
  await assert.rejects(ctx.fetchFromCommons({ after: '2026-12-19', limit: 100 }), /NetworkError/);
  ctx.mwApi = async q => {
    if (q.list === 'search' && /body/.test(q.srsearch)) return { query: { search: [{ title: 'File:Kit body f26h.png' }] } };
    if (q.prop === 'imageinfo') return { query: { pages: [{ title: 'File:Kit body f26h.png', imageinfo: [{ timestamp: '2026-12-20T10:00:00Z', user: 'x', size: 1 }] }] } };
    if (q.list === 'categorymembers') return { query: { categorymembers: [] } };
    throw new Error('NetworkError');
  };
  const part = await ctx.fetchFromCommons({ after: '2026-12-19', limit: 100 });
  assert.strictEqual(part.files.length, 1);
  assert.deepStrictEqual(plain(part.warnings), [['notice.commonsPartial', { fail: 4 }]]);

  console.log('alle Prüfungen bestanden');
})().catch(e => { console.error(e); process.exit(1); });
