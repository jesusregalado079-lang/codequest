// A grown-up who marks every item Correct finishes the day, even if the boy never tapped "I'm done".
// Real report (younger son, Wednesday): the grown-up entered that the work was done and the calendar kept
// showing the half circle ("In progress"). Wednesday is the one day with no math: three CodeQuest questions plus
// a typed Bible answer, and the "I'm done" button stays off until every one of them is typed. If one is left
// blank (or he just never taps it) the day was never handed in, and Save graded the answers without finishing it.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

class MemoryStorage {
  #data = new Map();
  getItem(key) { return this.#data.has(key) ? this.#data.get(key) : null; }
  setItem(key, value) { this.#data.set(key, String(value)); }
  removeItem(key) { this.#data.delete(key); }
  clear() { this.#data.clear(); }
}
globalThis.localStorage = new MemoryStorage();

const { createParentState, gradeDailyWork, renderParent, saveSummary } = await import('../src/daily/parent-view.js');
const { dayStatus } = await import('../src/daily/calendar.js');
const { sheetsForDay } = await import('../src/daily/sheet-view.js');
const { storedDay } = await import('../src/cq/daily-work/daily-work-ui.js');
const { DAILY_WORK } = await import('../src/cq/daily-work/content.js');
const hub = await import('../src/cq/daily-work/daily-work-parent.js');

const WEEK = 'week-20';
const NOW = Date.parse('2026-11-25T20:00:00Z');
const SAVE_AT = '2026-11-25T20:00:00.000Z';
const DATES = { monday: '2026-11-23', tuesday: '2026-11-24', wednesday: '2026-11-25', thursday: '2026-11-26', friday: '2026-11-27' };
const modelValue = (item) => {
  if (item.kind === 'numeric' || item.kind === 'multiple-choice') return item.answer;
  if (item.kind === 'box') return item.answer.map(String);
  if (item.kind === 'fill-blank') return [...item.answer];
  if (item.kind === 'scale') return '3';
  return 'I built a loop and it worked.';
};
function answered(track, dayKey, { valueFor = modelValue, submittedAt = null, status = () => 'answered' } = {}) {
  const week = DAILY_WORK[track].weeks[WEEK];
  const sheets = {};
  for (const sheet of sheetsForDay(week, dayKey)) {
    sheets[sheet.id] = { items: Object.fromEntries(sheet.items.map((item) => [item.id, { value: valueFor(item), status: status(item), checkedAt: null }])) };
  }
  return { track, parent: { pinHash: 'x', pinSalt: 'y', failCount: 0, lockUntil: 0, unlockedUntil: NOW + 60000, resets: [] },
    dailyWork: { weeks: { [WEEK]: { days: { [dayKey]: { submittedAt, sheets } } } } },
    drawings: {}, history: {}, blockFills: {}, payday: { sessions: [] } };
}
// Exactly what the app's Save button does: read every pressed grade button, then grade. `press` taps buttons first.
function pressSave(store, dayKey, press = () => {}) {
  const state = createParentState(); state.selectedDay = dayKey;
  const doc = new JSDOM(renderParent(store, state, DATES[dayKey], NOW)).window.document;
  press(doc);
  const choices = {};
  doc.querySelectorAll('[data-action="daily-parent-grade"][aria-pressed="true"]').forEach((b) => { choices[b.dataset.gradeKey] = b.dataset.choice; });
  return { doc, graded: gradeDailyWork(store, WEEK, dayKey, choices, SAVE_AT) };
}
const sheetsOf = (track, dayKey) => sheetsForDay(DAILY_WORK[track].weeks[WEEK], dayKey);
const statusOf = (store, track, dayKey) => dayStatus(storedDay(store, WEEK, dayKey), sheetsOf(track, dayKey));
const submittedOf = (store, dayKey) => storedDay(store, WEEK, dayKey).submittedAt;

// 1. The reported case, on every day and both tracks: everything answered, never handed in, plain Save -> done.
for (const track of ['guided', 'standard']) {
  for (const dayKey of Object.keys(DATES)) {
    const store = answered(track, dayKey);
    assert.equal(statusOf(store, track, dayKey), 'in-progress', `${track} ${dayKey}: before Save it is in progress`);
    const { graded } = pressSave(store, dayKey);
    assert.equal(statusOf(graded, track, dayKey), 'complete', `${track} ${dayKey}: Save on fully answered work that was never handed in shows the day done`);
    assert.equal(submittedOf(graded, dayKey), SAVE_AT, `${track} ${dayKey}: the Save time is the hand-in time`);
    assert.equal(saveSummary(graded, WEEK, dayKey), `Saved. ${dayKey[0].toUpperCase()}${dayKey.slice(1)} is all done and has its green check.`);
  }
}

// 2. A hand-in time that already exists is never replaced.
{
  const store = answered('guided', 'wednesday', { submittedAt: '2026-11-25T15:00:00.000Z' });
  const { graded } = pressSave(store, 'wednesday');
  assert.equal(submittedOf(graded, 'wednesday'), '2026-11-25T15:00:00.000Z', 'an existing hand-in time is kept');
  assert.equal(statusOf(graded, 'guided', 'wednesday'), 'complete');
}

// 3. One answer left blank (so the button could never turn on): Save marks the typed ones, leaves the blank one
//    alone, does NOT finish the day, and says exactly why.
{
  const blankLearned = (item) => (item.id === 'learned' ? null : modelValue(item));
  const store = answered('guided', 'wednesday', { valueFor: blankLearned, status: (item) => (item.id === 'learned' ? 'unanswered' : 'answered') });
  const { graded } = pressSave(store, 'wednesday');
  assert.equal(submittedOf(graded, 'wednesday'), null, 'a day with an unmarked item is not finished');
  assert.notEqual(statusOf(graded, 'guided', 'wednesday'), 'complete');
  const line = saveSummary(graded, WEEK, 'wednesday');
  assert.match(line, /^Saved\. 1 item is not marked Correct yet, so Wednesday has no green check\./, line);
  assert.match(line, /Tap Correct or Incorrect on it, then Save again\.$/);
  // ...and the grown-up taps Correct on that blank one: the day finishes.
  const second = pressSave(store, 'wednesday', (doc) => {
    const blank = [...doc.querySelectorAll('.cqd-check-item')].find((li) => /Not answered/.test(li.textContent));
    assert.ok(blank, 'the blank item is listed');
    blank.querySelector('[data-choice="correct"]').setAttribute('aria-pressed', 'true');
  });
  assert.equal(statusOf(second.graded, 'guided', 'wednesday'), 'complete', 'tapping Correct on the blank one finishes the day');
  assert.equal(submittedOf(second.graded, 'wednesday'), SAVE_AT);
}

// 4. An Incorrect answer sends the day back: not finished, not stamped, and the line says so.
{
  const store = answered('guided', 'wednesday');
  const { graded } = pressSave(store, 'wednesday', (doc) => {
    const first = doc.querySelector('.cqd-check-item');
    first.querySelector('[data-choice="correct"]').setAttribute('aria-pressed', 'false');
    first.querySelector('[data-choice="wrong"]').setAttribute('aria-pressed', 'true');
  });
  assert.equal(statusOf(graded, 'guided', 'wednesday'), 'needs-fixes');
  assert.equal(submittedOf(graded, 'wednesday'), null, 'a day with an Incorrect answer is not stamped as handed in');
  assert.match(saveSummary(graded, WEEK, 'wednesday'), /^Saved\. 1 answer was sent back to fix, so Wednesday has no green check yet\.$/);
}

// 5. A day with nothing answered stays untouched by Save.
{
  const store = answered('guided', 'wednesday', { valueFor: () => null, status: () => 'unanswered' });
  const { graded } = pressSave(store, 'wednesday');
  assert.equal(submittedOf(graded, 'wednesday'), null);
  assert.equal(statusOf(graded, 'guided', 'wednesday'), 'not-started');
}

// 6. Wrong math still comes back suggested Incorrect, so a wrong answer can never be waved through by the new rule.
{
  const store = answered('guided', 'tuesday', { valueFor: (item) => (item.kind === 'numeric' ? Number(item.answer) + 1 : modelValue(item)) });
  const { graded } = pressSave(store, 'tuesday');
  assert.equal(submittedOf(graded, 'tuesday'), null, 'wrong math is not finished by Save');
  assert.equal(statusOf(graded, 'guided', 'tuesday'), 'needs-fixes');
}

// 7. The line is shown on the page after Save, and only when there is one.
{
  const store = answered('guided', 'wednesday');
  const state = createParentState(); state.selectedDay = 'wednesday';
  assert.equal(new JSDOM(renderParent(store, state, DATES.wednesday, NOW)).window.document.querySelector('.cqd-save-note'), null, 'no line before a Save');
  state.saveMessage = 'Saved. Wednesday is all done and has its green check.';
  const note = new JSDOM(renderParent(store, state, DATES.wednesday, NOW)).window.document.querySelector('.cqd-save-note');
  assert.equal(note.textContent, 'Saved. Wednesday is all done and has its green check.');
  assert.equal(note.getAttribute('role'), 'status');
}

// 8. The PC hub's Check work uses the same rule (its grading is a separate copy).
{
  const week = DAILY_WORK.guided.weeks[WEEK];
  const sheets = [...week.weekItems, ...week.days.wednesday.sheets];
  const choices = {}; const items = {};
  for (const sheet of sheets) {
    items[sheet.id] = { items: Object.fromEntries(sheet.items.map((item) => { choices[`${sheet.id}/${item.id}`] = 'correct'; return [item.id, { value: modelValue(item), status: 'answered', checkedAt: null }]; })) };
  }
  const cq = { track: 'guided', dailyWork: { weeks: { [WEEK]: { days: { wednesday: { submittedAt: null, sheets: items } } } } } };
  const graded = hub.gradeDailyWork(cq, DAILY_WORK, WEEK, 'wednesday', choices, SAVE_AT);
  assert.equal(storedDay(graded, WEEK, 'wednesday').submittedAt, SAVE_AT, 'hub: all Correct stamps the hand-in time');
  const partial = hub.gradeDailyWork(cq, DAILY_WORK, WEEK, 'wednesday', { ...choices, 'codequest/learned': undefined }, SAVE_AT);
  assert.equal(storedDay(partial, WEEK, 'wednesday').submittedAt, null, 'hub: an item not marked leaves the day unfinished');
  const wrong = hub.gradeDailyWork(cq, DAILY_WORK, WEEK, 'wednesday', { ...choices, 'codequest/learned': 'wrong' }, SAVE_AT);
  assert.equal(storedDay(wrong, WEEK, 'wednesday').submittedAt, null, 'hub: an Incorrect item leaves the day unfinished');
}

console.log('daily Save-finishes-the-day (hand-in) tests passed');
