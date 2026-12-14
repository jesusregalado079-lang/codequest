import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEY = 'codequest-daily-v1';
const data = new Map();
let failBackup = false;
globalThis.localStorage = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => { if (failBackup && key === 'codequest-daily-backup-v1') throw Error('full'); data.set(key, String(value)); },
  removeItem: (key) => data.delete(key),
};
const store = await import('../src/daily/store.js');
const { CONTENT_LEVEL, weekNumber } = await import('../src/cq/daily-work/state.js');
assert.equal(CONTENT_LEVEL, 23);
assert.equal(weekNumber('week-23'), 23);
assert.equal(weekNumber('junk-23'), 0);
const item = (value) => ({ value, status: 'answered', checkedAt: null });
const week = (items) => ({ days: { monday: { sheets: { math: { items } }, submittedAt: null } } });
const answer = (core, id = 'week-23') => core.dailyWork.weeks[id].days.monday.sheets.math.items;
const parse = (key = KEY) => JSON.parse(localStorage.getItem(key));
const base = () => ({ ...store.emptyStore(), track: 'guided' });

data.clear();
localStorage.setItem(KEY, JSON.stringify({ ...base(), dailyWork: { weeks: {
  'week-23': week({ known: item('yes') }), 'week-99': week({ typed: item('text'), blanks: item(['a', null]), choice: item('D') }),
  'week-1': week({ old: item('no') }), 'not-a-week': week({ junk: item('no') }),
} } }));
store.commit(store.load(), (s) => s);
assert.deepEqual(answer(parse(), 'week-99'), { typed: item('text'), blanks: item(['a', null]), choice: item('D') });
assert.equal(answer(parse()).known.value, 'yes');
assert.equal(parse().dailyWork.weeks['week-1'], undefined);
assert.equal(parse().dailyWork.weeks['not-a-week'], undefined);
data.clear();
localStorage.setItem(KEY, JSON.stringify({ ...base(), dailyWork: { weeks: Object.fromEntries(Array.from({ length: 10 }, (_, n) => [`week-${30+n}`, week({ x: item('x') })])) } }));
store.commit(store.load(), (s) => s);
assert.deepEqual(Object.keys(parse().dailyWork.weeks).sort((a,b) => weekNumber(a)-weekNumber(b)),
  Array.from({ length: 8 }, (_, n) => `week-${30+n}`));

data.clear();
localStorage.setItem(KEY, JSON.stringify({ ...base(), contentLevel: 999 }));
const before = localStorage.getItem(KEY);
const stale = store.commit(store.load(), (s) => ({ ...s, track: 'standard' }), { ink: true });
assert.deepEqual(stale.core, { ok: false, stale: true, evictedInk: false });
assert.equal(stale.store.track, 'guided');
assert.equal(stale.ink, null);
assert.equal(localStorage.getItem(KEY), before);
assert.equal(localStorage.getItem('codequest-daily-ink-v1'), null);
localStorage.setItem(KEY, JSON.stringify({ ...base(), contentLevel: CONTENT_LEVEL }));
assert.equal(store.commit(store.load(), (s) => s).core.ok, true);

data.clear();
const withAnswers = { ...base(), dailyWork: { weeks: { 'week-23': week({ typed: item('first'), removed: item(['a', null]) }) } } };
assert.equal(store.commit(withAnswers, () => withAnswers).core.ok, true);
assert.deepEqual(parse(store.BACKUP_KEY).dailyWork, parse().dailyWork);
const erased = parse();
delete erased.dailyWork.weeks['week-23'];
localStorage.setItem(KEY, JSON.stringify(erased));
assert.equal(answer(store.readCore()).typed.value, 'first');
assert.equal(answer(store.load()).typed.value, 'first');
assert.deepEqual(store.load().recoveries.at(-1).weeks, ['week-23']);
store.commit(store.load(), (s) => s);
assert.equal(answer(parse()).typed.value, 'first');
const main = parse();
main.dailyWork.weeks['week-23'].days.monday.sheets.math.items.typed = item(null);
localStorage.setItem(KEY, JSON.stringify(main));
assert.equal(answer(store.load()).typed.value, null, 'present null answer wins over backup');
let cleared = store.load();
delete cleared.dailyWork.weeks['week-23'].days.monday.sheets.math.items.removed;
store.commit(cleared, () => cleared);
assert.equal(answer(parse()).removed, undefined);
assert.equal(answer(parse(store.BACKUP_KEY)).removed, undefined);
assert.equal(answer(store.load()).removed, undefined, 'deliberate removal does not return');
failBackup = true;
store.commit(store.load(), (s) => s);
assert.equal(localStorage.getItem(store.BACKUP_KEY), null, 'failed backup write removes old copy');
failBackup = false;
localStorage.setItem(store.BACKUP_KEY, '{garbage');
assert.doesNotThrow(() => store.load());

// Prove the deployed Week 21 code erases Week 23, then the new code repairs it.
data.clear();
// The deploy workflow checks out only the newest commit, so the old page's source is missing there.
// The real-old-code proof then cannot run in CI: skip just that part, loudly. Everywhere with full history it runs.
const OLD_PAGE_COMMIT = '365767e';
const haveOldPage = spawnSync('git', ['cat-file', '-e', `${OLD_PAGE_COMMIT}^{commit}`]).status === 0;
if (!haveOldPage) console.log(`SKIPPED (not a failure): commit ${OLD_PAGE_COMMIT} is not in this checkout, so the real old-page erase-and-restore proof did not run. Run this test in a full clone to include it.`);
const temp = mkdtempSync(join(tmpdir(), 'daily-old-page-'));
try {
  if (haveOldPage) {
  const archive = execFileSync('git', ['archive', '365767e', 'src', 'package.json'], { maxBuffer: 30_000_000 });
  const unpack = spawnSync('tar', ['-x', '-C', temp], { input: archive });
  assert.equal(unpack.status, 0, String(unpack.stderr));
  const old = await import(pathToFileURL(join(temp, 'src/daily/store.js')).href);
  store.commit(withAnswers, () => withAnswers);
  assert.ok(answer(parse()).typed);
  old.commit(old.load(), (s) => s);
  assert.equal(parse().dailyWork.weeks['week-23'], undefined, 'real old bundle erased Week 23');
  assert.equal(answer(store.load()).typed.value, 'first', 'new bundle repairs from backup');
  }
} finally { rmSync(temp, { recursive: true, force: true }); }
console.log(haveOldPage ? 'ok — stale page, backup, real Week 21 erase and restore' : 'ok — stale page and backup (real old-page proof skipped: no history in this checkout)');
