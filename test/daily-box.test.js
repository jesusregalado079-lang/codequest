import assert from 'node:assert/strict';
import { box } from '../src/cq/daily-work/content.js';
import { dailyWorkHtml, ready, storedDay, updateDailyWork } from '../src/cq/daily-work/daily-work-ui.js';
import { renderSheetArticle, scratchProblemGroups, applyDailyAction } from '../src/daily/sheet-view.js';
import { gradeSuggestion as parentGrade, renderParent, createParentState } from '../src/daily/parent-view.js';
import { gradeSuggestion as hubGrade } from '../src/cq/daily-work/daily-work-parent.js';
import { emptyStore, saveCore, load } from '../src/daily/store.js';

const disk = new Map();
globalThis.localStorage = { getItem: (key) => disk.get(key) ?? null, setItem: (key, value) => disk.set(key, value), removeItem: (key) => disk.delete(key) };
const expected = (a, b) => { const [at, ao, bt, bo] = [a - a % 10, a % 10, b - b % 10, b % 10]; return [at * bt, at * bo, ao * bt, ao * bo, a * b]; };
for (const [a, b] of [[12, 13], [24, 35], [47, 36], [86, 47], [10, 10], [99, 99]]) assert.deepEqual(box('3', 'Multiply', a, b, 'parts').answer, expected(a, b));
for (const args of [[9, 12, 'parts'], [12, 100, 'parts'], [12.5, 13, 'parts'], [12, 13, 'bad'], [12, 13, 'hints']]) assert.throws(() => box('3', 'Multiply', ...args));
assert.throws(() => box('3', 'Multiply', 12, 13, 'parts', null, ['x']));
const hints = ['Tens × tens', 'Tens × ones', 'Ones × tens', 'Ones × ones'];
const item = (mode, a = 24, b = 35) => box('3', 'Multiply these numbers', a, b, mode, 'SECRET PARENT NOTE', mode === 'hints' ? hints : undefined);
const sheet = (i) => ({ id: 'math', subject: 'math', title: 'Math', intro: null, example: null, items: [i] });
const week = (i) => ({ id: 'week-19', label: 'Week 19', assignedWeekOf: '2026-11-16', weekItems: [], days: Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map((day) => [day, { sheets: [sheet(i)] }])) });
const content = (i) => ({ guided: { weeks: { 'week-19': week(i) } } });
const blankDay = { sheets: {}, submittedAt: null };
const render = (i, value = null) => renderSheetArticle(week(i), 'monday', sheet(i), value === null ? blankDay : { sheets: { math: { items: { 3: { value, status: 'answered' } } } } }, false);
for (const mode of ['hints', 'parts', 'blank']) {
  const html = render(item(mode));
  assert.equal((html.match(/data-kind="box"/g) || []).length, mode === 'blank' ? 9 : 5);
  for (const label of ['Top left box', 'Top right box', 'Bottom left box', 'Bottom right box', 'Add the four boxes']) assert.ok(html.includes(label));
  assert.equal(html.includes('Tens × tens'), mode === 'hints');
  assert.ok(!html.includes('SECRET PARENT NOTE'));
  assert.ok(!html.includes('840'));
  assert.equal(/\b(easy|hard|guided|standard|Jesse|Dad|UNSURE|INTENTIONAL REPEAT)\b/i.test(html), false);
}
const one = render(item('parts'), ['1', '2', '3', '4', '5']);
const two = render(item('parts'), ['6', '7', '8', '9', '10']);
assert.equal(one.replace(/value="[^"]*"/g, 'value="X"'), two.replace(/value="[^"]*"/g, 'value="X"'));
const group = scratchProblemGroups(sheet(item('parts')));
assert.deepEqual(group, [{ id: '3', lastIndex: 0 }]);
const html = render(item('parts'));
assert.equal((html.match(/data-scratch-id="3"/g) || []).length, 1);
assert.ok(html.indexOf('Add the four boxes') < html.indexOf('data-scratch-id="3"'));
const data = { week: 'week-19', day: 'monday', sheet: 'math', item: '3' };
const sheets = [{ ...sheet(item('blank')), items: [{ ...item('blank'), sheetId: 'math' }] }];
let state = { track: 'guided', dailyWork: { weeks: {} } };
for (let index = 0; index < 4; index++) state = applyDailyAction(state, 'daily-input', { ...data, index }, String(index + 1), '2026-11-16T12:00:00.000Z', content(item('blank')));
assert.equal(ready(storedDay(state, 'week-19', 'monday'), sheets), false);
state = applyDailyAction(state, 'daily-input', { ...data, index: 4 }, '840', '2026-11-16T12:00:00.000Z', content(item('blank')));
assert.equal(ready(storedDay(state, 'week-19', 'monday'), sheets), true);
state = applyDailyAction(state, 'daily-input', { ...data, index: 5 }, '999', '2026-11-16T12:00:00.000Z', content(item('blank')));
assert.equal(ready(storedDay(state, 'week-19', 'monday'), sheets), true);
state = applyDailyAction(state, 'daily-input', { ...data, index: 0 }, '', '2026-11-16T12:00:00.000Z', content(item('blank')));
assert.equal(ready(storedDay(state, 'week-19', 'monday'), sheets), false);
const correct = ['600', '100', '120', '20', '840'];
for (const grade of [parentGrade, hubGrade]) {
  assert.equal(grade(item('blank'), [...correct, '999', '', '', '']), true);
  assert.equal(grade(item('blank'), ['0600', '0100', '0120', '020', '0840']), true);
  assert.equal(grade(item('blank'), ['601', ...correct.slice(1)]), false);
  assert.equal(grade(item('blank'), [...correct.slice(0, 4), '841']), false);
}
assert.equal(updateDailyWork(state, 'daily-input', { ...data, kind: 'box', index: 0 }, '6a0!0').dailyWork.weeks['week-19'].days.monday.sheets.math.items['3'].value[0], '600');
const savedStore = (values) => {
  const store = emptyStore();
  store.track = 'guided';
  store.dailyWork.weeks['week-19'] = { days: {} };
  store.dailyWork.weeks['week-19'].days.monday = { sheets: { math: { items: { 3: { value: values, status: 'answered', checkedAt: null } } } }, submittedAt: null };
  return store;
};
for (const values of [correct, [...correct, '20', '4', '30', '5'], [null, '', '120', '20', '840']]) {
  assert.equal(saveCore(savedStore(values)).ok, true);
  assert.deepEqual(load().dailyWork.weeks['week-19'].days.monday.sheets.math.items['3'].value, values);
}
assert.equal(saveCore(savedStore(['1', 2, '3', '4', '5'])).ok, true);
assert.equal(load().dailyWork.weeks['week-19'].days.monday.sheets.math.items['3'].value, null);
assert.equal(saveCore({ ...emptyStore(), track: 'guided', dailyWork: { weeks: { 'week-19': { days: { monday: { sheets: { math: { items: {} } }, submittedAt: null } } } } } }).ok, true);
assert.deepEqual(load().dailyWork.weeks['week-19'].days.monday.sheets.math.items, {});
const hub = dailyWorkHtml({ track: 'guided', dailyWork: { weeks: {} } }, { content: content(item('parts')), todayIso: '2026-11-16' });
assert.equal((hub.match(/data-kind="box"/g) || []).length, 5);
const parentStore = { ...savedStore(correct), parent: { ...emptyStore().parent, unlockedUntil: Date.now() + 60000 } };
const parentHtml = renderParent(parentStore, createParentState(), '2026-11-16', Date.now(), content(item('blank')));
for (const label of ['Top left', 'Top right', 'Bottom left', 'Bottom right', 'Total', 'not marked', 'SECRET PARENT NOTE']) assert.ok(parentHtml.includes(label), label);
console.log('daily-box ok');
