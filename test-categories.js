// Selbsttest für Kitly v6.16.0 (v7.0.1 angepasst): Kategorien-Filter und deutsche Sprachlinks.
// Aufruf: node test-categories.js   (liest Kitly.html aus demselben Ordner)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert(a >= 0 && b > a, 'Marker nicht gefunden: ' + from);
  return html.slice(a, b);
};
// Die echten Funktionen aus der Datei, nicht nachgebaute Kopien.
const code = cut('function normTitle', 'function isTrikotTeil') + cut('var deLinkCache = {};', 'async function scanAllCategories()');
const ctx = { categoryCache: {}, localStorage: { getItem: () => null, setItem: () => {} }, console };
vm.createContext(ctx);
vm.runInContext(code, ctx);

// --- Ausblenden -----------------------------------------------------------
ctx.categoryCache['Kit body North Shore 1950.png'] = ['AFL Sydney football kit templates', 'North Shore Australian Football Club'];
ctx.categoryCache['Kit body Reading 2026.png'] = ['Reading F.C. kits'];
vm.runInContext("excludedCats = { 'AFL Sydney football kit templates': true };", ctx);
assert.strictEqual(ctx.isExcludedByCategory('Kit_body_North_Shore_1950.png'), true, 'Unterstrich-Schreibweise wird erkannt');
assert.strictEqual(ctx.isExcludedByCategory('Kit body Reading 2026.png'), false);
assert.strictEqual(ctx.isExcludedByCategory('Unbekannt.png'), false, 'ungeladene Datei bleibt sichtbar');

// --- Liste: abgewählte zuerst (auch mit 0), dann nach Anzahl ----------------
vm.runInContext("excludedCats = { 'AFL Sydney football kit templates': true, 'Alte Kategorie': true };", ctx);
ctx.categoryCache['Kit shorts Reading 2026.png'] = ['Reading F.C. kits'];
const list = ctx.buildCategoryList([
  { title: 'Kit body North Shore 1950.png' }, { title: 'Kit body Reading 2026.png' }, { title: 'Kit shorts Reading 2026.png' }
]);
assert.deepStrictEqual(JSON.parse(JSON.stringify(list)), [
  { name: 'AFL Sydney football kit templates', count: 1, off: true },
  { name: 'Alte Kategorie', count: 0, off: true },
  { name: 'Reading F.C. kits', count: 2, off: false },
  { name: 'North Shore Australian Football Club', count: 1, off: false }
]);

// --- Sprachlinks (Antwortformat formatversion=2) ----------------------------
const map = ctx.parseDeLangLinks({ query: {
  normalized: [{ from: 'reading F.C.', to: 'Reading F.C.' }],
  pages: [
    { title: 'Reading F.C.', langlinks: [{ lang: 'de', title: 'FC Reading' }] },
    { title: 'North Shore Australian Football Club' }
  ] } });
assert.strictEqual(map['Reading F.C.'], 'FC Reading');
assert.strictEqual(map['reading F.C.'], 'FC Reading', 'Titel vor der Normalisierung');
assert.strictEqual(map['North Shore Australian Football Club'], '');

console.log('alle Prüfungen bestanden');
