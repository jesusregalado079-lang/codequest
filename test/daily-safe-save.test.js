import assert from 'node:assert/strict';
import { emptyStore, commit, saveCore, load, refreshed, BACKUP_KEY } from '../src/daily/store.js';
import { buildBackupFile, validateBackupFile, restoreBackupFile } from '../src/daily/backup-file.js';

const KEY = 'codequest-daily-v1';
const INK = 'codequest-daily-ink-v1';
function storage() {
  const data = new Map(); let fail = new Set(); let nullOnce = false;
  globalThis.localStorage = { getItem(k) { if (k === KEY && nullOnce) { nullOnce = false; return null; } return data.get(k) ?? null; },
    setItem(k, v) { if (fail.has(k)) throw Error('quota'); data.set(k, v); }, removeItem(k) { data.delete(k); } };
  return { data, fail(k, yes = true) { if (yes) fail.add(k); else fail.delete(k); }, nullOnce() { nullOnce = true; } };
}
const item = (value) => ({ value, status: 'answered', checkedAt: null });
function work(id, value) { return { weeks: { 'week-24': { days: { monday: { submittedAt: null, sheets: { 'math-mon': { items: { [id]: item(value) } } } } } } } }; }
function put(s, id, value) { return { ...s, dailyWork: work(id, value) }; }
function items(s) { return s.dailyWork.weeks['week-24'].days.monday.sheets['math-mon'].items; }

// A1, A7: a null or damaged main read cannot erase track or PIN.
{
  const d = storage(); let current = put({ ...emptyStore(), track: 'standard', parent: { ...emptyStore().parent, pinHash: 'hash' } }, '1', 'A');
  saveCore(current); d.nullOnce(); current = commit(current, (s) => s).store;
  assert.equal(current.track, 'standard'); assert.equal(current.parent.pinHash, 'hash');
  d.data.delete(KEY); assert.equal(refreshed(current)?.track, 'standard');
}
// A2, A3: preserve missing memory items after a failed write and a second tab's save.
{
  const d = storage(); const base = { ...emptyStore(), track: 'standard' };
  saveCore(put(base, '1', 'A')); const memory = put(base, '2', 'B');
  d.fail(KEY); assert.equal(commit(memory, (s) => s).core.ok, false); d.fail(KEY, false);
  saveCore(put(base, '3', 'C')); const result = commit(memory, (s) => s);
  assert.equal(items(result.store)['2'].value, 'B'); assert.equal(items(result.store)['3'].value, 'C');
}
// A2b: an answer typed while the save fails survives the next refresh and the next save; a cleared answer stays cleared.
{
  const d = storage(); const base = { ...emptyStore(), track: 'standard' };
  let current = put(base, '1', null); saveCore(current);
  d.fail(KEY);
  const typed = commit(current, (s) => put(s, '1', 4)); assert.equal(typed.core.ok, false); current = typed.store;
  assert.equal(items(current)['1'].value, 4);
  d.fail(KEY, false);
  assert.equal(items(refreshed(current))['1'].value, 4, 'refresh must not drop the unsaved answer');
  current = commit(current, (s) => s).store;
  assert.equal(items(current)['1'].value, 4, 'the next save keeps and writes the answer');
  assert.equal(JSON.parse(d.data.get(KEY)).dailyWork.weeks['week-24'].days.monday.sheets['math-mon'].items['1'].value, 4);
  // cleared while the save fails: the old saved value must not come back
  d.fail(KEY);
  const cleared = commit(current, (s) => put(s, '1', null)); assert.equal(cleared.core.ok, false); current = cleared.store;
  d.fail(KEY, false);
  assert.equal(items(refreshed(current))['1'].value, null, 'a cleared answer stays cleared after refresh');
  current = commit(current, (s) => s).store;
  assert.equal(JSON.parse(d.data.get(KEY)).dailyWork.weeks['week-24'].days.monday.sheets['math-mon'].items['1'].value, null);
  // once a save succeeds nothing stays pinned: another tab's newer value now wins again
  saveCore(put(base, '1', 9));
  assert.equal(items(refreshed(current))['1'].value, 9, 'after a good save an unsaved edit no longer overrides storage');
}
// A4: failed main write keeps backup and restores ink after retry fails.
{
  const d = storage(); const s = put({ ...emptyStore(), track: 'standard' }, '1', 'A');
  saveCore(s); const backup = d.data.get(BACKUP_KEY); d.data.set(INK, 'ink'); d.fail(KEY);
  assert.equal(saveCore(s).ok, false); assert.equal(d.data.get(BACKUP_KEY), backup); assert.equal(d.data.get(INK), 'ink');
}
// A5, A6: backup keeps prior answers and restores track/PIN/history; old backup works.
{
  const d = storage(); const s = put({ ...emptyStore(), track: 'guided', parent: { ...emptyStore().parent, pinHash: 'hash', pinSalt: 'salt' }, history: { '2026-12-14': { iso: '2026-12-14', status: 'complete', weekId: 'week-24', dayKey: 'monday', updatedAt: '2026-12-14T12:00:00.000Z' } } }, '1', 'A');
  saveCore(s); saveCore({ ...emptyStore(), track: null }); d.data.delete(KEY);
  const restored = load(); assert.equal(restored.track, 'guided'); assert.equal(restored.parent.pinHash, 'hash'); assert.equal(items(restored)['1'].value, 'A');
  assert.ok(restored.history['2026-12-14']);
  d.data.set(BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), dailyWork: work('1', 'A') })); assert.equal(items(load())['1'].value, 'A');
}
// File round trip and add-only restore.
{
  storage(); const base = put({ ...emptyStore(), track: 'standard', parent: { ...emptyStore().parent, pinHash: 'secret' } }, '1', 'A');
  const file = buildBackupFile(base, new Date().toISOString(), 'https://example.test');
  assert.ok(!JSON.stringify(file).includes('secret')); assert.equal(validateBackupFile({ ...file, version: 2 }), null);
  assert.equal(items(restoreBackupFile(emptyStore(), file))['1'].value, 'A');
  assert.equal(items(restoreBackupFile(put(base, '1', 'B'), file))['1'].value, 'B');
}
console.log('daily safe save passed');
