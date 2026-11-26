const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const core = html.split('/*CORE-START*/')[1].split('/*CORE-END*/')[0];
const script = html.split('<script>')[1].split('</script>')[0];
new Function(script.replace(/\(function start\(\)[\s\S]*$/, '')); // syntax check of everything before start()
new Function('document', 'window', 'localStorage', script); // full syntax check (not run)
const { solvePlan, dayMoney } = new Function(core + '; return {solvePlan, dayMoney};')();

const S = { cpm: 0.42, hourly: 15, mph: 50, nonDrive: 1, sleep: 8, personal: 2, ceiling: 8.75 };
const r = (a) => a.map((x) => Math.round(x * 1000) / 1000);
let fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want)));
}
// every 8-day window must stay at or under 70
function legal(logged, plan) {
  const all = logged.concat(plan);
  for (let i = 7; i < all.length; i++) {
    let s = 0; for (let k = i - 7; k <= i; k++) s += all[k];
    if (s > 70 + 1e-6) return false;
  }
  return true;
}
const cases = {
  fresh: [0, 0, 0, 0, 0, 0, 0],
  steady: [8.75, 8.75, 8.75, 8.75, 8.75, 8.75, 8.75],
  heavy: [10, 10, 10, 10, 10, 10, 8],
  uneven: [0, 14, 14, 14, 14, 5.25, 0],
  light: [6, 6, 6, 6, 6, 6, 6],
};
check('fresh 70 gives 8.75 a day', r(solvePlan(cases.fresh, S).plan), Array(8).fill(8.75));
check('steady recaps stay 8.75', r(solvePlan(cases.steady, S).plan), Array(8).fill(8.75));
check('heavy week: 2h today then 8.75', r(solvePlan(cases.heavy, S).plan), [2, 8.75, 8.75, 8.75, 8.75, 8.75, 8.75, 8.75]);
check('uneven: splits the two tight days', r(solvePlan(cases.uneven, S).plan), [4.375, 4.375, 8.75, 8.75, 8.75, 8.75, 8.75, 8.75]);
check('light week still capped at pace', r(solvePlan(cases.light, S).plan), Array(8).fill(8.75));
for (const k in cases) check('legal: ' + k, legal(cases[k], solvePlan(cases[k], S).plan), true);
check('14-hour clock caps today', r(solvePlan(cases.fresh, { ceiling: 8.75, minToday: 3, maxToday: 5 }).plan)[0], 5);
check('already worked more than plan', r(solvePlan(cases.heavy, { ceiling: 8.75, minToday: 3 }).plan)[0], 3);
check('avail at start of today', r(solvePlan(cases.heavy, S).avail)[0], 2);
const after = [0, 0, 0, 0, 11, 11, 11]; // 3 days worked since a reset, 37h left
check('after reset: 37h over 5 days', r(solvePlan(after, S).plan), [7.4, 7.4, 7.4, 7.4, 7.4, 8.75, 8.75, 8.75]);
check('legal: after reset', legal(after, solvePlan(after, S).plan), true);
const hard = [0, 0, 12, 12, 12, 12, 12]; // 5 days worked, 10h left
check('hard week: 10h over 3 days', r(solvePlan(hard, S).plan), [3.333, 3.333, 3.333, 8.75, 8.75, 8.75, 8.75, 8.75]);
check('legal: hard week', legal(hard, solvePlan(hard, S).plan), true);
const m = dayMoney(8.75, S);
check('day at 8.75h', [m.drive, m.other, m.miles, Math.round(m.pay * 100) / 100, m.free], [7.75, 1, 387.5, 177.75, 5.25]);
check('week pay', Math.round(m.pay * 7 * 100) / 100, 1244.25);
const m2 = dayMoney(14, S);
check('drive capped at 11', [m2.drive, m2.other], [11, 3]);
// ---- storage (spec section 8) ----
const store = html.split('/*STORE-START*/')[1].split('/*STORE-END*/')[0];
const ST = new Function(store + '; return {LS_KEY, OLD_KEY, BACKUP_KEY, META_KEY, SCHEMA, blank, isDate, migrate, sanitize, loadState, parseImport, loadMeta, backupDue};')();
function fakeStore(init) {
  const m = Object.assign({}, init);
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
}
const T = '2026-11-26';
check('keys', [ST.LS_KEY, ST.OLD_KEY, ST.BACKUP_KEY, ST.META_KEY, ST.SCHEMA],
  ['recap-hours-planner', 'recap-planner-v1', 'recap-hours-planner-backup', 'recap-hours-planner-meta', 3]);
check('store block is DOM-free', /\b(document|window|navigator|localStorage)\b/.test(store), false);
check('blank is v3 with the spec fields', Object.keys(ST.blank()).sort(),
  ['dayOffReset', 'log', 'sample', 'settings', 'startDate', 'updatedAt', 'v']);
check('isDate', ['2026-11-25', '2026-02-31', '2026-13-01', '26-11-25', 20261125, '2026-11-25x'].map(ST.isDate),
  [true, false, false, false, false, false]);

const v2 = { v: 2, q: 3, settings: { cpm: 0.5, hourly: 20, mph: 55, nonDrive: 1.5, sleep: 7, personal: 2 },
  log: { '2026-11-25': 9.5, '2026-11-24': 6.75 }, sample: { '2026-11-24': true }, startDate: '2026-11-20', dayOffReset: false, updatedAt: 1795729404000 };
const m2s = ST.sanitize(ST.migrate(v2), T);
check('migrate v2 seeded: keeps everything, drops q', m2s,
  { v: 3, settings: v2.settings, log: v2.log, sample: v2.sample, startDate: '2026-11-20', dayOffReset: false, updatedAt: 1795729404000 });
const v1 = { settings: { cpm: 0.6 }, log: { '2026-11-25': 9 }, resetDate: '2026-11-20', updatedAt: 5 };
const m1s = ST.sanitize(ST.migrate(v1), T);
check('migrate unseeded v1: settings only', [m1s.v, m1s.settings.cpm, m1s.log, m1s.startDate, m1s.updatedAt], [3, 0.6, {}, null, 5]);
check('migrate rejects non-objects and newer versions', [null, 42, 'x', [], { v: 9 }].map(ST.migrate), [null, null, null, null, null]);
const v3 = { v: 3, settings: {}, log: {} };
check('migrate passes v3 through', ST.migrate(v3) === v3, true);

const dirty = JSON.parse('{"v":3,"settings":{"cpm":99,"hourly":"abc","mph":0,"sleep":-4},"log":{"2026-11-25":40,"2026-11-24":"7.5","2026-02-31":5,"nope":3,"2026-11-23":null,"2026-11-22":"x","__proto__":{"polluted":1}},"sample":{"2026-11-25":true,"2026-11-01":true},"startDate":"bad","dayOffReset":"no","updatedAt":"zzz","extra":1}');
const cs = ST.sanitize(dirty, T);
check('sanitize clamps settings', cs.settings, { cpm: 5, hourly: 15, mph: 1, nonDrive: 1, sleep: 0, personal: 2 });
check('sanitize cleans the log', cs.log, { '2026-11-25': 24, '2026-11-24': 7.5 });
check('sanitize keeps sample flags only for logged days', cs.sample, { '2026-11-25': true });
check('sanitize fills the rest', [cs.startDate, cs.dayOffReset, cs.updatedAt, 'extra' in cs, ({}).polluted], [T, true, 0, false, undefined]);
check('sanitize of junk is blank', ST.sanitize(null, T), ST.blank());
const odd = ST.sanitize({ v: 3, settings: { cpm: true, hourly: [20], mph: '', sleep: ' ' }, log: { '2026-11-25': '', '2026-11-24': true, '2026-11-23': [5], '2026-11-22': ' ', '2026-11-21': ' 8 ' }, updatedAt: true }, T);
check('sanitize drops non-numeric types', [odd.settings, odd.log, odd.updatedAt], [ST.blank().settings, { '2026-11-21': 8 }, 0]);
check('sanitize pulls a future start date back to today', [ST.sanitize({ v: 3, settings: {}, log: {}, startDate: '2027-01-05' }, T).startDate, ST.sanitize({ v: 3, settings: {}, log: {}, startDate: '2026-11-20' }, T).startDate], [T, '2026-11-20']);

const s1 = fakeStore({ 'recap-hours-planner': JSON.stringify(m2s) });
check('load: reads the new key', ST.loadState(s1, T), { state: m2s, ok: true, recovered: false, migrated: false });
const s2 = fakeStore({ 'recap-planner-v1': JSON.stringify(v2) });
const l2 = ST.loadState(s2, T);
check('load: migrates the old key', [l2.state, l2.ok, l2.recovered, l2.migrated], [m2s, true, false, true]);
check('load: migration writes the new key and leaves the old one', [JSON.parse(s2.m['recap-hours-planner']), s2.m['recap-planner-v1']], [m2s, JSON.stringify(v2)]);
const s3 = fakeStore({ 'recap-hours-planner': '{oops', 'recap-planner-v1': JSON.stringify(v2) });
const l3 = ST.loadState(s3, T);
check('load: unreadable text is backed up, app starts blank', [l3.state, l3.ok, l3.recovered, s3.m['recap-hours-planner-backup']], [ST.blank(), true, true, '{oops']);
for (const bad of ['null', '42', '[]', '{"v":9,"log":{}}']) {
  const s = fakeStore({ 'recap-hours-planner': bad }), l = ST.loadState(s, T);
  check('load: wrong shape is backed up: ' + bad, [l.state, l.recovered, s.m['recap-hours-planner-backup']], [ST.blank(), true, bad]);
}
const s4 = fakeStore({ 'recap-planner-v1': 'garbage' });
check('load: unreadable old key is backed up too', [ST.loadState(s4, T).recovered, s4.m['recap-hours-planner-backup']], [true, 'garbage']);
check('load: nothing stored', ST.loadState(fakeStore({}), T), { state: ST.blank(), ok: true, recovered: false, migrated: false });
const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
check('load: storage that throws', ST.loadState(thrower, T), { state: ST.blank(), ok: false, recovered: false, migrated: false });
const readOnly = { getItem: (k) => (k === 'recap-hours-planner' ? '{oops' : null), setItem() { throw new Error('full'); } };
check('load: no copy could be kept, so nothing may be saved', ST.loadState(readOnly, T), { state: ST.blank(), ok: false, recovered: false, migrated: false });
const s5 = fakeStore({ 'recap-hours-planner': '{two', 'recap-hours-planner-backup': '{one' });
const l5 = ST.loadState(s5, T);
check('load: a second unreadable value goes to the next slot', [l5.ok, l5.recovered, s5.m['recap-hours-planner-backup'], s5.m['recap-hours-planner-backup-2']], [true, true, '{one', '{two']);
const s6 = fakeStore({ 'recap-hours-planner': '{one', 'recap-hours-planner-backup': '{one' });
check('load: an identical copy is not duplicated', [ST.loadState(s6, T).recovered, Object.keys(s6.m).length], [true, 2]);
const s7 = fakeStore({ 'recap-hours-planner': '{six', 'recap-hours-planner-backup': 'a', 'recap-hours-planner-backup-2': 'b', 'recap-hours-planner-backup-3': 'c', 'recap-hours-planner-backup-4': 'd', 'recap-hours-planner-backup-5': 'e' });
const l7 = ST.loadState(s7, T);
check('load: full backup slots are never overwritten', [l7.ok, l7.recovered, s7.m['recap-hours-planner-backup'], s7.m['recap-hours-planner-backup-5'], Object.keys(s7.m).length], [false, false, 'a', 'e', 6]);

check('import: good backup', ST.parseImport(JSON.stringify(m2s), T), { ok: true, state: m2s, days: 2 });
check('import: old v2 backup migrates', ST.parseImport(JSON.stringify(v2), T), { ok: true, state: m2s, days: 2 });
check('import: dirty backup is cleaned', ST.parseImport(JSON.stringify(dirty), T).state, cs);
for (const bad of ['', 'nope', 'null', '[]', '7', '{}', '{"settings":{}}', '{"log":{}}', '{"settings":[],"log":{}}', '{"settings":{},"log":"x"}'])
  check('import: rejects ' + JSON.stringify(bad), ST.parseImport(bad, T), { ok: false, error: 'That is not a backup file.' });
check('import: newer version', ST.parseImport('{"v":4,"settings":{},"log":{}}', T), { ok: false, error: 'This backup is from a newer version of the app.' });

const NOW = 1795729404000, DAY = 86400000;
check('meta: defaults', ST.loadMeta(fakeStore({}), NOW), { firstAt: NOW, lastBackupAt: 0, nudgeAt: 0, hintSeen: false });
check('meta: reads stored', ST.loadMeta(fakeStore({ 'recap-hours-planner-meta': '{"firstAt":5,"lastBackupAt":6,"nudgeAt":7,"hintSeen":true}' }), NOW),
  { firstAt: 5, lastBackupAt: 6, nudgeAt: 7, hintSeen: true });
check('meta: junk gives defaults', ['{oops', 'null', '{"firstAt":"x","hintSeen":"yes"}'].map((t) => ST.loadMeta(fakeStore({ 'recap-hours-planner-meta': t }), NOW)),
  Array(3).fill({ firstAt: NOW, lastBackupAt: 0, nudgeAt: 0, hintSeen: false }));
check('meta: storage that throws', ST.loadMeta(thrower, NOW), { firstAt: NOW, lastBackupAt: 0, nudgeAt: 0, hintSeen: false });
const mt = (o) => Object.assign({ firstAt: 0, lastBackupAt: 0, nudgeAt: 0, hintSeen: false }, o);
check('nudge: timing', [
  ST.backupDue(mt({ firstAt: NOW - 13 * DAY }), NOW), ST.backupDue(mt({ firstAt: NOW - 15 * DAY }), NOW),
  ST.backupDue(mt({ firstAt: NOW - 40 * DAY, lastBackupAt: NOW - 2 * DAY }), NOW),
  ST.backupDue(mt({ firstAt: NOW - 40 * DAY, lastBackupAt: NOW - 20 * DAY, nudgeAt: NOW - DAY }), NOW),
  ST.backupDue(mt({ firstAt: NOW - 40 * DAY, lastBackupAt: NOW - 20 * DAY }), NOW)], [false, true, false, false, true]);
check('sync code is gone', /window\.claude|docRef|initRemote|queueRemote/.test(html), false);
check('old seed flag is gone', /\bq\s*[:=]=?=?\s*3|state\.q\b/.test(script.replace(store, '')), false);
// ---- hosting files (spec section 9) ----
const path = require('path');
const dir = path.dirname(path.resolve(process.argv[2]));
const read = (f) => fs.readFileSync(path.join(dir, f));
const exists = (f) => fs.existsSync(path.join(dir, f));
const man = JSON.parse(read('manifest.webmanifest'));
check('manifest basics', [man.name, man.short_name, man.start_url, man.scope, man.display, man.background_color, man.theme_color],
  ['Recap Hours Planner', 'Recap Hours', './', './', 'standalone', '#f2f2f7', '#f2f2f7']);
check('manifest icons', man.icons.map((i) => [i.src, i.sizes, i.type]),
  [['icons/icon-180.png', '180x180', 'image/png'], ['icons/icon-512.png', '512x512', 'image/png']]);
for (const [f, n] of [['icons/icon-180.png', 180], ['icons/icon-512.png', 512]]) {
  const b = read(f);
  check('png size: ' + f, [b.toString('latin1', 1, 4), b.readUInt32BE(16), b.readUInt32BE(20)], ['PNG', n, n]);
}
const sw = read('sw.js').toString();
check('sw cache name is versioned', /const CACHE = 'recap-hours-v\d+';/.test(sw), true);
const swFiles = JSON.parse(sw.match(/const FILES = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
check('sw precache list', swFiles, ['./', './index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-512.png']);
check('sw precached files exist', swFiles.filter((f) => f !== './').every(exists), true);
check('sw handles install, activate, fetch', ['install', 'activate', 'fetch'].every((e) => sw.includes("addEventListener('" + e + "'")), true);
check('sw refetches on install and matches without the query', [sw.includes("cache: 'reload'"), sw.includes('ignoreSearch: true')], [true, true]);
check('sw leaves other sites\' caches alone', [sw.includes("startsWith('recap-hours-')"), /caches\.match\(/.test(sw)], [true, false]);
new Function('self', 'caches', 'fetch', 'Request', 'location', sw); // syntax check of sw.js (not run)
check('head links', ['<link rel="manifest" href="manifest.webmanifest">', '<link rel="apple-touch-icon" href="icons/icon-180.png">',
  '<meta name="theme-color" content="#f2f2f7" media="(prefers-color-scheme: light)">', '<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">',
  '<meta name="apple-mobile-web-app-capable" content="yes">', '<meta name="apple-mobile-web-app-title" content="Recap Hours">'].filter((t) => !html.includes(t)), []);
check('service worker is registered with a relative path', html.includes("navigator.serviceWorker.register('./sw.js')"), true);
check('one script element', html.split('<script').length - 1, 1);
check('no absolute paths', [/(href|src)="\//.test(html), /"(src|start_url|scope)":\s*"\//.test(read('manifest.webmanifest').toString()), swFiles.some((f) => f[0] === '/')], [false, false, false]);
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
