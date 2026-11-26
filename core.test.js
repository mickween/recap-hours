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
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
