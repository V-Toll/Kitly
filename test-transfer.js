// Selbsttest für Kitly v7.0.0: Zusammenführen beim Import der Haken.
// Aufruf: node test-transfer.js   (liest Kitly.html aus demselben Ordner)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const a = html.indexOf('var TRANSFER_FORMAT'), b = html.indexOf('function exportCompleted', a);
assert(a >= 0 && b > a, 'Marker nicht gefunden');
const ctx = { t: k => k };
vm.createContext(ctx);
vm.runInContext(html.slice(a, b), ctx);
const merge = (cur, data) => { const cats = {}, wikis = {}; const s = ctx.mergeTransfer(cur, data, cats, wikis); return { s, cats, wikis }; };

const cur = {
  kitsets: { 'A_2627_h': { touched: '2026-12-01T10:00:00Z', files: ['x'] } },
  files: { 'old.png': { touched: '2026-12-10T10:00:00Z', ts: '20261210000000' } }
};
const r = merge(cur, {
  app: 'Kitly', format: 1,
  completed: {
    kitsets: { 'A_2627_h': { touched: '2026-12-05T10:00:00Z', files: ['x', 'y', 7] },   // neuer -> ersetzt
               'B_2627_a': { touched: '2026-12-02T10:00:00Z', files: ['z'] } },          // neu
    files: { 'old.png': { touched: '2026-11-01T10:00:00Z', ts: '1' },                    // älter -> bleibt
             'new.png': { touched: '2026-12-03T10:00:00Z', ts: '20261203000000' },        // neu
             'bad.png': 'kaputt' },                                                       // ungültig -> weg
    legacyKitsets: { 'L': true }
  },
  excludedCats: ['AFL Sydney football kit templates', 5], usageWikis: ['de.wikipedia.org']
});
assert.deepStrictEqual(JSON.parse(JSON.stringify(r.s)), { sets: 1, files: 1 });
assert.deepStrictEqual(cur.kitsets['A_2627_h'].files, ['x', 'y']);
assert.strictEqual(cur.kitsets['B_2627_a'].touched, '2026-12-02T10:00:00Z');
assert.strictEqual(cur.files['old.png'].ts, '20261210000000');
assert.strictEqual(cur.files['new.png'].ts, '20261203000000');
assert.ok(!('bad.png' in cur.files));
assert.ok(!('legacyKitsets' in cur), 'Altfeld aus früheren Exporten wird ignoriert');   // v7.1.1
assert.deepStrictEqual(Object.keys(r.cats), ['AFL Sydney football kit templates']);
assert.deepStrictEqual(Object.keys(r.wikis), ['de.wikipedia.org']);

// Fremde oder zu neue Dateien werden abgelehnt, ohne etwas zu ändern.
const before = JSON.stringify(cur);
assert.throws(() => merge(cur, { foo: 1 }), /transfer.notKitly/);
assert.throws(() => merge(cur, { app: 'Kitly', format: 2, completed: { files: { 'z.png': { touched: 'x' } } } }), /transfer.tooNew/);
assert.strictEqual(JSON.stringify(cur), before);
console.log('alle Prüfungen bestanden');
