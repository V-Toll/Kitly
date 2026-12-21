// Selbsttest für Kitly: Dateinamen-Parser, Saison-Labels, Saison-Gruppen.
// Aufruf: node test-parser.js   (liest Kitly.html aus demselben Ordner)
// Jeder Fall ist ein echtes Namensschema von Commons; die Erwartung ist von Hand bestimmt.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, 'Kitly.html'), 'utf8');
const cut = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  assert(a >= 0 && b > a, 'Marker nicht gefunden: ' + from);
  return html.slice(a, b);
};
// Die echten Funktionen aus der Datei, nicht nachgebaute Kopien.
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(cut('function isCommonsFile', 'function getBaseFilteredFiles'), ctx);
vm.runInContext(cut('function seasonSortValue', 'function groupIntoTeams'), ctx);

const CASES = [
  // [Dateiname, team, season, kit_type, Zusatz]
  ['Kit_body_kaizerchiefs2627h.png', 'kaizerchiefs', '2627', 'h'],
  ['Kit body kaizerchiefs2627h.png', 'kaizerchiefs', '2627', 'h'],            // Leerzeichen statt _
  ['Kit_left_arm_kaizerchiefs2627h.png', 'kaizerchiefs', '2627', 'h', { part: 'left_arm' }],
  ['Kit_right_arm_kaizerchiefs2627a.png', 'kaizerchiefs', '2627', 'a', { part: 'right_arm' }],
  ['Kit_shorts_kaizerchiefs2627t.png', 'kaizerchiefs', '2627', 't', { part: 'shorts' }],
  ['Kit_body_kaizerchiefs2627h2.png', 'kaizerchiefs', '2627', 'h'],           // Variantenziffer
  ['Kit_socks_kaizerchiefs2627hl.png', 'kaizerchiefs', '2627', 'h', { is_long_socks: true }],
  ['Kit_socks_kaizerchiefs2627gkhl.png', 'kaizerchiefs', '2627', 'gkh', { is_long_socks: true }],
  ['Kit_socks_kaizerchiefs2627h.png', 'kaizerchiefs', '2627', 'h', { is_long_socks: false }],
  ['Kit_body_kashima26tr.png', 'kashima', '26', 'tr'],
  ['Kit_body_kashima26tr.webp', 'kashima', '26', 'tr'],                        // v6.14.0
  ['Kit_body_kashima26tr.tiff', 'kashima', '26', 'tr'],
  ['Kit_body_corinthians13H_wc_la.png', 'corinthians', '13', 'libh'],          // v6.11.1
  ['Kit_body_gremioLT17.png', 'gremio', '17', 'libt'],                         // v6.10.2
  ['Kit_body_djurgardens135y.png', 'djurgardens', null, 'y135'],               // Jubiläum
  ['Kit_body_cskasofia26-27a.png', 'cskasofia', '2627', 'a'],
  ['Kit_body_spartak-vn-26-27-a.png', 'spartak-vn', '2627', 'a'],
  ['Kit_body_bohemians2026-3rd.png', 'bohemians', '2026', 't'],                // v6.10.1
  ['Kit_body_cisf16h_recopa.png', 'cisf', '16', 'recopa', { set_id: 'cisf_16_h-recopa' }],
  ['Kit_body_River_1975.png', 'River', '1975', 'h'],
  ['Kit_body_river1975.png', 'river', '1975', 'h'],
  ['Kit_body_FC_Tokyo_2026_-_27_AWAY_FP.png', 'FC Tokyo', '2627', 'a'],        // v6.3.6
  ['Kit_body_FC_Tokyo_2026_-_27_HOME_GK.png', 'FC Tokyo', '2627', 'gkh'],
  // v7.1.0: echte Namen, die bis v7.0.1 falsch zerlegt wurden.
  ['Kit shorts hullfch.png', 'hullfch', null, null, { part: 'shorts', set_id: 'hullfch_noseason_none' }],
  ['Kit body st marks.png', 'st marks', null, null],
  ['Kit body Alvark TOKYO 25 - 26 3rd.png', 'Alvark TOKYO', '2526', 't'],
  ['Kit body Gunma CraneThunders 26-27 HOME.png', 'Gunma CraneThunders', '2627', 'h'],
  ['Kit body ryukyu goldenkings 26-27 4th.png', 'ryukyu goldenkings', '2627', 'f'],
  ['Kit body Kashiwa Reysol 2026-27 ACLE 2nd.png', 'Kashiwa Reysol', '2627', 'a', { label: 'ACLE', set_id: 'Kashiwa Reysol_2627_a-acle' }],
  ['Kit shorts Kashiwa Reysol 2026-27 ACLE FP.png', 'Kashiwa Reysol', '2627', 'h', { part: 'shorts', set_id: 'Kashiwa Reysol_2627_h-acle' }],
  ['Kit body India2026 away.png', 'India', '2026', 'a'],
  ['Kit left arm India2026 2.png', 'India', '2026', 'a', { part: 'left_arm' }],
  ['Kit left arm GreenWarriors2026la2.png', 'GreenWarriors', '2026', 'a', { part: 'left_arm', variant: '' }],
  ['Kit socks GreenWarriors2026so1.png', 'GreenWarriors', '2026', 'h', { is_long_socks: false }],
  ['Kit right arm fccascavel26b.png', 'fccascavel', '26', 'b', { part: 'right_arm' }],     // „b" ohne Nummer ist kein Teilkürzel
  // Leerzeichen statt Unterstrich (so kommen alle Namen seit v7.0.1 an)
  ['Kit body cisf16h recopa.png', 'cisf', '16', 'recopa', { set_id: 'cisf_16_h-recopa' }],
  ['Kit body corinthians13H wc la.png', 'corinthians', '13', 'libh'],
  ['Kit body river19t la.png', 'river', '19', 'la', { set_id: 'river_19_t-la' }],
  // Varianten und lange Stutzen
  ['Kit body criciuma25g3.png', 'criciuma', '25', 'gk', { variant: '3' }],
  ['Kit socks cro04h2l.png', 'cro', '04', 'h', { variant: '2', is_long_socks: true }],
  ['Kit socks mancity2627fgkl.png', 'mancity', '2627', 'fgk', { is_long_socks: true }],
  ['Kit socks arsenal26final.png', 'arsenal', '26', 'final', { is_long_socks: false }],
  ['Kit shorts peabody26h.png', 'peabody', '26', 'h', { part: 'shorts' }],
];

let n = 0;
CASES.forEach(([fn, team, season, kt, extra]) => {
  const a = ctx.analyzeKitFilename(fn);
  const got = { team: a.team, season: a.season, kit_type: a.kit_type };
  assert.deepStrictEqual(got, { team, season, kit_type: kt }, fn);
  assert.strictEqual(a.part, (extra && extra.part) || (/socks/.test(fn) ? 'socks' : 'body'), fn + ' → part');
  Object.keys(extra || {}).forEach(k => assert.strictEqual(a[k], extra[k], fn + ' → ' + k));
  n++;
});

// Teamware und Nicht-Trikots
const tw = ctx.analyzeKitFilename('Kit_body_adidastiro23.png');
assert.strictEqual(tw.is_teamware, true); assert.strictEqual(tw.manufacturer, 'adidas'); n++;
assert.strictEqual(ctx.analyzeKitFilename('Football_pitch.svg').part, null); n++;
assert.strictEqual(ctx.isCommonsFile('Category:Football kit body'), false); n++;
assert.strictEqual(ctx.isCommonsFile('Kit body x.webp'), true); n++;

// Saison-Labels (Stand: Kalenderjahr ≥ 2026)
[['2627', '2026/27'], ['9900', '1999/2000'], ['1819', '2018/19'], ['1975', '1975'],
 ['8792', '1987–1992'], ['26', '2026'], ['2026', '2026']].forEach(([code, label]) => {
  assert.strictEqual(ctx.formatSeasonLabel(code), label, 'Label ' + code); n++;
});
// „16" und „2016" landen in derselben Gruppe, die Spanne „1617" nicht (v6.13.1).
assert.strictEqual(ctx.seasonGroupKey('16'), ctx.seasonGroupKey('2016')); n++;
assert.notStrictEqual(ctx.seasonGroupKey('1617'), ctx.seasonGroupKey('2016')); n++;

console.log('alle Prüfungen bestanden (' + n + ')');
