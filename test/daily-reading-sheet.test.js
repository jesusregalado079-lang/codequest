import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Day, Item, Sheet, Week } from '../src/cq/daily-work/content.js';
import { dayStatus } from '../src/daily/calendar.js';
import { applyDailyAction, dayReady, renderSheetArticle, scratchProblemGroups, sheetsForDay } from '../src/daily/sheet-view.js';
import { createParentState, gradeDailyWork, renderParent } from '../src/daily/parent-view.js';
import { BACKUP_KEY, commit, emptyStore, load } from '../src/daily/store.js';
import { dailyParentHtml } from '../src/cq/daily-work/daily-work-parent.js';
import { dailyWorkHtml, storedDay, storedItem } from '../src/cq/daily-work/daily-work-ui.js';

const disk = new Map();
globalThis.localStorage = {
  getItem: (key) => disk.get(key) ?? null,
  setItem: (key, value) => disk.set(key, String(value)),
  removeItem: (key) => disk.delete(key),
};
const now = '2026-12-14T12:00:00.000Z';
const day = 'monday';
const hostile = '<img src=x onerror="bad()">';
const prompt = `An adult listened ${hostile} while I read.`;
const passage = `The fox met a bird ${hostile}.\n\nThey read a book & went home.`;
const choice = (id, question, choices, answer) => Item(id, 'multiple-choice', question, { choices, answer });
const sheet = Sheet('story', 'reading', 'The Fox and the Bird', 'Read the story aloud.', null, [
  Item('listened', 'checkbox', prompt, { parentNote: 'Ask who listened.' }),
  choice('first', 'Who met the bird?', ['The fox', 'A cat'], 'A'),
  choice('second', 'What did they read?', ['A map', 'A book'], 'B'),
  Item('retell', 'long-text', 'Tell the story in your own words.'),
], { passage });
const days = Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map((key) => [key, Day(key === day ? [sheet] : [])]));
const week = Week('week-23', 'Reading fixture', [], days);
const content = { guided: { weeks: { 'week-23': week } } };
const sheets = sheetsForDay(week, day);
const base = { ...emptyStore(), track: 'guided', parent: { ...emptyStore().parent, unlockedUntil: Date.now() + 60000 } };
const data = (item) => ({ week: week.id, day, sheet: sheet.id, item });
const savedDay = (store) => storedDay(store, week.id, day);
const value = (store, item) => storedItem(savedDay(store), sheet.id, item).value;
const kid = (store, reopened = false) => renderSheetArticle(week, day, sheet, savedDay(store), reopened, () => 0, () => false);
const parent = (store) => renderParent(store, { ...createParentState(), selectedDay: day }, '2026-12-14', Date.now(), content);

assert.deepEqual(scratchProblemGroups(sheet), []);
assert.match(readFileSync(new URL('../src/daily/daily.css', import.meta.url), 'utf8'), /\.cqd-sheet\[data-subject="reading"\].*--subject-icon:/);
assert.equal(kid(base).includes('Scratch paper'), false);
assert.match(kid(base), /data-subject="reading"/);
assert.match(kid(base), /<section class="cqd-passage" aria-label="Story"><p>The fox met a bird/);
assert.match(kid(base), /<\/p><p>They read a book &#38; went home\.<\/p><\/section>/);
assert.match(kid(base), /data-action="daily-check" aria-pressed="false"/);
assert.equal(kid(base).includes(hostile), false);
assert.equal(kid(base).includes('Ask who listened.'), false);
assert.equal(kid(base).includes('Correct choice:'), false);
assert.equal(kid(base).includes('A book'), true, 'choice text is visible, answer key is not');
assert.equal(parent(base).includes(hostile), false);
assert.match(parent(base), /They read a book &#38; went home/);
assert.match(parent(base), /Not tapped yet/);
assert.match(parent(base), /Ask who listened/);
assert.doesNotMatch(parent(base), /<strong>Answer:<\/strong> Not tapped yet/);
assert.equal(dayReady(savedDay(base), sheets), false);

let result = commit(base, (store) => applyDailyAction(store, 'daily-check', data('listened'), null, now, content));
assert.equal(result.core.ok, true);
let current = result.store;
assert.equal(value(current, 'listened'), 'checked');
assert.equal(dayStatus(savedDay(current), sheets), 'in-progress');
assert.match(kid(current), /data-action="daily-check" aria-pressed="true"/);
assert.match(parent(current), /Tapped/);
assert.equal(value(load(), 'listened'), 'checked');
assert.equal(JSON.parse(disk.get(BACKUP_KEY)).dailyWork.weeks['week-23'].days.monday.sheets.story.items.listened.value, 'checked');
result = commit(current, (store) => applyDailyAction(store, 'daily-check', data('listened'), null, now, content));
current = result.store;
assert.equal(value(current, 'listened'), null);
assert.equal(value(load(), 'listened'), null);
assert.equal(dayReady(savedDay(current), sheets), false);

for (const [item, action, answer] of [['first', 'daily-choice', 'A'], ['second', 'daily-choice', 'B'], ['retell', 'daily-input', 'They read a book.']]) {
  result = commit(current, (store) => applyDailyAction(store, action, data(item), answer, now, content));
  current = result.store;
}
assert.equal(dayReady(savedDay(current), sheets), false);
current = commit(current, (store) => applyDailyAction(store, 'daily-check', data('listened'), null, now, content)).store;
assert.equal(dayReady(savedDay(current), sheets), true);
const unchecked = structuredClone(current);
unchecked.dailyWork.weeks['week-23'].days.monday.sheets.story.items.listened.value = 'other';
assert.equal(dayReady(savedDay(unchecked), sheets), false, 'only checked satisfies checkbox readiness');
assert.equal(value(load(), 'listened'), 'checked');
const erased = JSON.parse(disk.get('codequest-daily-v1'));
delete erased.dailyWork.weeks['week-23'].days.monday.sheets.story.items.listened;
disk.set('codequest-daily-v1', JSON.stringify(erased));
assert.equal(value(load(), 'listened'), 'checked', 'missing item restored from automatic backup');

const graded = gradeDailyWork(current, week.id, day, { 'story/listened': 'correct' }, now, content);
assert.match(kid(graded, true), /Locked, already correct/);
assert.doesNotMatch(kid(graded, true), /data-action="daily-check"/);
assert.match(kid(graded, true), /Tapped/);
const completed = gradeDailyWork(current, week.id, day, Object.fromEntries(sheet.items.map((item) => [`story/${item.id}`, 'correct'])), now, content);
assert.equal(dayStatus(savedDay(completed), sheets), 'complete');
assert.doesNotThrow(() => dailyWorkHtml(current, { content, todayIso: '2026-12-14' }));
assert.match(dailyWorkHtml(current, { content, todayIso: '2026-12-14' }), /cq-dw-passage/);
assert.match(dailyWorkHtml(current, { content, todayIso: '2026-12-14' }), /type="checkbox"/);
assert.doesNotThrow(() => dailyParentHtml(current, { content, todayIso: '2026-12-14', state: { unlocked: true, selectedDay: day } }));
assert.match(dailyParentHtml(current, { content, todayIso: '2026-12-14', state: { unlocked: true, selectedDay: day } }), /Tapped/);
assert.equal(dailyWorkHtml(current, { content, todayIso: '2026-12-14' }).includes(hostile), false);
console.log('Daily reading sheet passage, checkbox, store, backup, parent, hub: passed');
