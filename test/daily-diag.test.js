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
