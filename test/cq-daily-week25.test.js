import assert from 'node:assert/strict';
import { DAILY_WORK, getWeek } from '../src/cq/daily-work/content.js';
import { CONTENT_LEVEL, normalizeDailyWork } from '../src/cq/daily-work/state.js';
import { currentWeek, weekdayKey } from '../src/cq/daily-work/schedule.js';

// Week 25 (2026-12-28) is a repeat of Week 24 for both boys: Jesse's call on 2026-12-27 because they did not get to it.
assert.equal(CONTENT_LEVEL, 25);
const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

for (const track of ['standard', 'guided']) {
  const first = getWeek(track, 'week-24');
  const repeat = getWeek(track, 'week-25');
  assert.ok(first && repeat, `${track} has weeks 24 and 25`);
  assert.deepEqual([repeat.id, repeat.label, repeat.assignedWeekOf], ['week-25', 'Week 25', '2026-12-28']);
  assert.deepEqual([first.id, first.label, first.assignedWeekOf], ['week-24', 'Week 24', '2026-12-21'], 'Week 24 is untouched');

  // Every question, answer, note and verse is exactly Week 24's.
  assert.deepEqual(repeat.weekItems, first.weekItems, `${track} week items`);
  for (const day of days) assert.deepEqual(repeat.days[day], first.days[day], `${track} ${day}`);
  assert.ok(repeat.days.monday.sheets.length > 0 && repeat.days.thursday.sheets.length === 0, `${track} shape: Thursday empty, other days have work`);

  // Dates: Week 24 owns 12/21 to 12/27 (weekend catch-up), Week 25 owns 12/28 to 1/3, and 1/4 has nothing yet.
  for (let day = 21; day <= 27; day += 1) assert.equal(currentWeek(DAILY_WORK, track, `2026-12-${day}`).id, 'week-24', `12/${day}`);
  for (const date of ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']) {
    assert.equal(currentWeek(DAILY_WORK, track, date).id, 'week-25', date);
  }
  assert.equal(currentWeek(DAILY_WORK, track, '2027-01-04'), null, 'no week is authored for 2027-01-04 yet');
  assert.equal(weekdayKey('2026-12-28'), 'monday');
}

// Answers are keyed by week id, so the repeat starts blank and Week 24's saved work is not touched or reused.
const blank = (value) => ({ value, status: 'answered', checkedAt: null });
const saved = { weeks: { 'week-24': { days: { monday: { submittedAt: null, sheets: { 'math-mon': { items: { 1: blank('42') } } } } } } } };
const state = normalizeDailyWork(saved);
assert.ok(state.weeks['week-24'], 'Week 24 answers survive');
assert.equal(state.weeks['week-25'] === undefined || Object.keys(state.weeks['week-25'].days.monday.sheets).length === 0, true, 'Week 25 holds none of them');

console.log('Week 25 (repeat of Week 24): same content, own answers, schedule, level 25: passed');
