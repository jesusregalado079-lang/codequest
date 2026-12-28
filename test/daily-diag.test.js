import assert from 'node:assert/strict';
import { emptyStore, saveCore } from '../src/daily/store.js';
import { buildReport } from '../src/daily/diag-report.js';

// A storage-like object the report can walk (length, key, getItem).
function fakeStorage(data) {
  return { get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}
const base = { nowIso: '2026-12-27T20:00:00.000Z', timeZone: 'America/Los_Angeles', localTime: 'Sun Dec 27 2026', href: 'https://example.github.io/codequest/diag.html',
  userAgent: 'Mozilla/5.0 (iPad)', standalone: false, cookieEnabled: true, secure: true, cookieCount: 0, writeTest: { ok: true }, sessionKeyCount: 0 };

// A real saved store, produced by the real saving code, is described correctly and leaks nothing private.
{
  const data = new Map(); globalThis.localStorage = fakeStorage(data);
  const item = (value) => ({ value, status: 'answered', checkedAt: null });
  const store = { ...emptyStore(), track: 'standard', parent: { ...emptyStore().parent, pinHash: 'SECRETPINHASH', pinSalt: 'SECRETSALT' },
    dailyWork: { weeks: { 'week-24': { days: { monday: { submittedAt: '2026-12-21T17:00:00.000Z', sheets: { 'math-mon': { items: { 1: item('my private answer'), 2: item(null) } } } } } } } } };
  assert.equal(saveCore(store).ok, true);
  data.set('codequest-progress', JSON.stringify({ coins: 3, pin: 'ALSOSECRET' }));
  const report = buildReport({ ...base, localStorage: globalThis.localStorage, estimate: { usage: 2097152, quota: 1073741824 }, persisted: false,
    indexedDb: [], serviceWorkers: [{ scope: 'https://x/codequest/', state: 'activated' }],
    caches: [{ name: 'codequest-v2', entries: [{ path: '/codequest/daily.html', date: '2026-12-26T09:00:00.000Z' }, { path: '/codequest/assets/a.js', date: '2026-12-20T09:00:00.000Z' }] }] });
  assert.match(report, /which boy: standard/);
  assert.match(report, /THIS STORAGE WAS FIRST CREATED: 20\d\d-\d\d-\d\dT/);
  assert.match(report, /week-24: 1 answer\(s\); handed in: mon 2026-12-21T17:00/);
  assert.match(report, /parent PIN set: yes/);
  assert.match(report, /DAILY WORK, BACKUP COPY[\s\S]*which boy: standard/);
  assert.match(report, /codequest-progress \(\d+ characters\); fields: coins, pin/);
  assert.match(report, /cache "codequest-v2": 2 file\(s\); oldest copy 2026-12-20T09:00:00.000Z; newest copy 2026-12-26T09:00:00.000Z/);
  assert.match(report, /daily\.html fetched 2026-12-26T09:00:00.000Z/);
  assert.match(report, /SAVE TEST[\s\S]*works/);
  assert.match(report, /used 2.00 MB of 1024 MB; marked as kept when space is low: no/);
  for (const secret of ['SECRETPINHASH', 'SECRETSALT', 'my private answer', 'ALSOSECRET']) assert.equal(report.includes(secret), false, `report must not contain ${secret}`);
}

// Empty storage: says so plainly.
{
  const report = buildReport({ ...base, localStorage: fakeStorage(new Map()) });
  assert.match(report, /MAIN COPY[^\n]*\n  NOT PRESENT/);
  assert.match(report, /BACKUP COPY[^\n]*\n  NOT PRESENT/);
  assert.match(report, /SAVED KEYS FOR THIS SITE: 0/);
  assert.match(report, /cached files: none/);
}

// Damaged data, throwing storage, missing storage, and no input at all never throw.
{
  const damaged = new Map([['codequest-daily-v1', '{"track":'], ['codequest-daily-backup-v1', '[1,2]']]);
  const report = buildReport({ ...base, localStorage: fakeStorage(damaged) });
  assert.match(report, /PRESENT BUT UNREADABLE \(9 characters\)/);
  assert.match(report, /present, but not an object/);
  const throwing = { length: 1, key: () => 'codequest-daily-v1', getItem() { throw Error('SecurityError: blocked'); } };
  assert.match(buildReport({ ...base, localStorage: throwing }), /READING IT THREW AN ERROR: SecurityError: blocked/);
  const blocked = buildReport({ ...base, localStorageError: 'The operation is insecure', writeTest: { ok: false, error: 'insecure' } });
  assert.match(blocked, /FAILED: insecure/);
  assert.match(blocked, /localStorage is not available: The operation is insecure/);
  assert.match(blocked, /MAIN COPY[^\n]*\n  CANNOT BE READ/);
  assert.equal(typeof buildReport(undefined), 'string');
  assert.equal(typeof buildReport({}), 'string');
  assert.match(buildReport({ ...base, standalone: true, localStorage: fakeStorage(new Map()) }), /opened as: HOME SCREEN APP/);
}

// A very large or odd store stays one bounded report.
{
  const big = new Map([['codequest-daily-ink-v1', 'x'.repeat(400000)]]);
  for (let n = 0; n < 60; n += 1) big.set(`k${n}`, '{}');
  const report = buildReport({ ...base, localStorage: fakeStorage(big) });
  assert.match(report, /DRAWINGS \(codequest-daily-ink-v1\): 400000 characters/);
  assert.ok(report.length < 8000, `report is ${report.length} characters`);
}

console.log('Storage report page: describes real saved data, leaks no PIN or answers, survives damaged and missing storage');

// Witness markers: an in-memory area stands in for each browser storage area.
const { visitArea, visitWitnesses, witnessLines } = await import('../src/daily/witness.js');
function memoryArea(initial = null) {
  let record = initial; const log = [];
  return { log, get record() { return record; }, read: async () => record, write: async (r) => { log.push(r); record = r; } };
}
{
  const NOW1 = '2026-12-27T20:00:00.000Z', NOW2 = '2026-12-29T08:00:00.000Z', NOW3 = '2026-12-31T09:00:00.000Z';
  const ls = memoryArea(), idb = memoryArea(), cache = memoryArea();
  const areas = { localStorage: ls, indexedDb: idb, cache };
  // First visit: nothing found, a marker is placed in each area.
  let seen = await visitWitnesses(areas, NOW1, 'aaaaaaaaaaaa');
  assert.deepEqual(['localStorage', 'indexedDb', 'cache'].map((n) => seen[n].found), [false, false, false]);
  assert.deepEqual(ls.record, { id: 'aaaaaaaaaaaa', plantedAt: NOW1, lastSeenAt: NOW1, visits: 1 });
  assert.match(witnessLines(seen).join('\n'), /none of the three existed before this visit/);
  // Second visit: found, first-placed date kept, last-seen and visit count move.
  seen = await visitWitnesses(areas, NOW2, 'bbbbbbbbbbbb');
  assert.equal(seen.cache.found, true); assert.equal(seen.cache.plantedAt, NOW1); assert.equal(seen.cache.visits, 1);
  assert.deepEqual(ls.record, { id: 'aaaaaaaaaaaa', plantedAt: NOW1, lastSeenAt: NOW2, visits: 2 });
  assert.match(witnessLines(seen).join('\n'), /all three survived/);
  // localStorage alone is lost: the other two still know the history, and localStorage is NOT refilled from them.
  const lost = memoryArea();
  seen = await visitWitnesses({ localStorage: lost, indexedDb: idb, cache }, NOW3, 'cccccccccccc');
  assert.equal(seen.localStorage.found, false); assert.equal(seen.indexedDb.found, true);
  assert.equal(lost.record.plantedAt, NOW3, 'a lost area starts its own date, never a copy of another area');
  assert.equal(lost.record.id, 'cccccccccccc');
  const partial = witnessLines(seen).join('\n');
  assert.match(partial, /localStorage: NONE FOUND/); assert.match(partial, /only IndexedDB and Cache Storage survived/);
}
// A broken area never throws and says why; an unavailable one is reported, the rest still run.
{
  const broken = { read: async () => { throw new Error('SecurityError'); }, write: async () => { throw new Error('QuotaExceeded'); } };
  const r = await visitArea(broken, '2026-12-27T20:00:00.000Z', 'x');
  assert.equal(r.found, false); assert.equal(r.wrote, false); assert.match(r.error, /could not read: SecurityError; could not write: QuotaExceeded/);
  const junk = await visitArea(memoryArea({ plantedAt: 'not a date' }), '2026-12-27T20:00:00.000Z', 'y');
  assert.equal(junk.found, false, 'a damaged marker counts as none');
  const hang = { read: () => new Promise(() => {}), write: async () => {} };
  const started = Date.now(); const timed = await visitArea(hang, '2026-12-27T20:00:00.000Z', 'z');
  assert.match(timed.error, /did not answer/); assert.ok(Date.now() - started < 6000);
  const out = await visitWitnesses({ localStorage: memoryArea(), indexedDb: null, cache: null }, '2026-12-27T20:00:00.000Z', 'q');
  assert.equal(out.indexedDb.error, 'not available in this browser');
}
// The report shows the markers, and still holds no PIN or answers.
{
  const witness = await visitWitnesses({ localStorage: memoryArea(), indexedDb: memoryArea(), cache: memoryArea() }, '2026-12-27T20:00:00.000Z', 'w');
  const report = buildReport({ ...base, localStorage: fakeStorage(new Map()), witness });
  assert.match(report, /MARKERS THIS PAGE LEAVES[\s\S]*localStorage: NONE FOUND \(placed just now\)/);
}
console.log('Witness markers: placed once per area, never copied between areas, partial loss visible, broken areas never throw');
