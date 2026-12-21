// Parent grading mode for the dedicated iPad page. Deliberately NOT built on daily-work-parent.js —
// that module imports progress.js (the PC hub's codequest-v1 store plus its whole character/gear
// schema) just to reach its PIN helpers, and pulling that transitively into this page would defeat
// the entire point of giving it its own small, isolated bundle. Grading semantics are duplicated
// here in full (gradeSuggestion/gradeDailyWork) rather than imported, same call as pin.js and
// calendar.js's dayStatus — this page never touches progress.js at all, even unused.
import { DAILY_WORK } from '../cq/daily-work/content.js';
import { currentWeek, weekdayKey } from '../cq/daily-work/schedule.js';
import { paydaySummaryHtml } from '../payday/summary.js';
import { moneyPlanReminderDismissed } from './store.js';
import { canPayExactly, choiceLabel, coinCounts, coinSummary, coinTotal, displayValue, money, storedDay, storedItem } from '../cq/daily-work/daily-work-ui.js';
import { checkParentPin, hasParentPin, parentUnlocked, recentPinResets, setParentPin } from './pin.js';
import { dayStatus } from './calendar.js';
import { sheetsForDay } from './sheet-view.js';
import { answerCount, countText } from './backup-file.js';
import { choreWaitingCount, renderChoresParent } from './chores-parent.js';

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function createParentState() {
  return { open: false, selectedDay: null, pinMessage: '', resetting: false,
    view: 'work', choresView: 'check', weekMonday: null, day: null, choreMessage: '', backupMessage: '', saveMessage: '' };
}

export function gradeSuggestion(item, value) {
  if (item.kind === 'box') return Array.isArray(value) && Array.isArray(item.answer) && [0, 1, 2, 3, 4].every((index) => typeof value[index] === 'string' && value[index] !== '' && Number(value[index]) === item.answer[index]);
  if (item.kind === 'numeric') return Number(value) === Number(item.answer);
  if (item.kind === 'multiple-choice') return value === item.answer;
  if (item.kind === 'fill-blank') {
    return Array.isArray(value) && Array.isArray(item.answer) && value.length === item.answer.length
      && value.every((entry, index) => entry === item.answer[index]);
  }
  if (item.kind === 'coin-total' && item.targetCents !== null && item.targetCents !== undefined) {
    const counts = coinCounts(value);
    if (coinTotal(counts) !== item.targetCents) return false;
    // "Trade a $1 bill so you can pay this tithe": the coins must ALSO be able to make the tithe exactly.
    if (Number.isInteger(item.payCents) && !canPayExactly(counts, item.payCents)) return false;
    // "...and include at least one dime": a required coin.
    if (item.mustHave && (counts[item.mustHave.denom] || 0) < (item.mustHave.min || 1)) return false;
    return true;
  }
  // A count-the-pile answer is authored in CENTS; the kid is told to type DOLLARS ("1.25"), so accept that, and
  // also the same amount typed in cents ("125"). Anything else is for the grown-up to look at.
  if (item.kind === 'coin-total' && item.pile) {
    const typed = Number(value);
    if (value === null || value === '' || !Number.isFinite(typed)) return false;
    return Math.round(typed * 100) === item.answer || typed === item.answer;
  }
  return null;
}

function answerText(item, value) {
  if (item.kind === 'checkbox') return value === 'checked' ? 'Tapped' : 'Not tapped yet';
  if (value === null || value === undefined) return 'Not answered';
  if (item.kind === 'coin-total' && item.targetCents !== null && item.targetCents !== undefined) return coinSummary(coinCounts(value));
  if (item.kind === 'multiple-choice') return choiceLabel(item, value) || displayValue(value);
  return displayValue(value);
}

function choiceKey(sheetId, itemId) {
  return `${sheetId}/${itemId}`;
}

// `content` defaults to the shipped DAILY_WORK; it exists so tests can grade inline items.
export function gradeDailyWork(store, weekId, dayKey, choices, nowIso, content = DAILY_WORK) {
  const week = content[store.track] && content[store.track].weeks && content[store.track].weeks[weekId];
  if (!week || !DAY_KEYS.includes(dayKey)) return store;
  const selected = choices || {};
  const next = JSON.parse(JSON.stringify(store.dailyWork || { weeks: {} }));
  const weeks = next.weeks || (next.weeks = {});
  const storedWeek = weeks[weekId] || (weeks[weekId] = { days: {} });
  const days = storedWeek.days || (storedWeek.days = {});
  const day = days[dayKey] || (days[dayKey] = { sheets: {}, submittedAt: null });
  const savedSheets = day.sheets || (day.sheets = {});
  sheetsForDay(week, dayKey).forEach((sheet) => {
    const savedSheet = savedSheets[sheet.id] || (savedSheets[sheet.id] = { items: {} });
    const savedItems = savedSheet.items || (savedSheet.items = {});
    (sheet.items || []).forEach((item) => {
      const choice = selected[choiceKey(sheet.id, item.id)];
      if (choice !== 'correct' && choice !== 'wrong') return;
      const prior = savedItems[item.id] || { value: null, status: 'unanswered', checkedAt: null };
      savedItems[item.id] = choice === 'correct'
        ? { ...prior, status: 'correct', checkedAt: nowIso }
        : { ...prior, value: null, status: 'wrong', checkedAt: nowIso };
    });
  });
  // A grown-up who marks every item Correct has finished the day, even if the boy never tapped "I'm done"
  // (that button stays off until every answer is typed, with nothing telling him which one is missing).
  // Before this the day sat on "In progress" with every answer green and never got its check.
  const daySheets = sheetsForDay(week, dayKey);
  const allCorrect = daySheets.some((sheet) => (sheet.items || []).length > 0)
    && daySheets.every((sheet) => (sheet.items || []).every((item) => ((savedSheets[sheet.id].items || {})[item.id] || {}).status === 'correct'));
  if (allCorrect && !day.submittedAt) day.submittedAt = nowIso;
  return { ...store, dailyWork: next };
}

// One plain line after Save, so a day that still has no green check says why. Parent-only text.
export function saveSummary(store, weekId, dayKey, content = DAILY_WORK) {
  const week = content[store.track] && content[store.track].weeks && content[store.track].weeks[weekId];
  if (!week || !DAY_KEYS.includes(dayKey)) return '';
  const sheets = sheetsForDay(week, dayKey);
  const saved = storedDay(store, weekId, dayKey);
  const name = dayKey.charAt(0).toUpperCase() + dayKey.slice(1);
  if (dayStatus(saved, sheets) === 'complete') return `Saved. ${name} is all done and has its green check.`;
  const items = sheets.reduce((all, sheet) => all.concat(sheet.items || []), []);
  const statusOf = (item) => storedItem(saved, item.sheetId, item.id).status;
  const sentBack = items.filter((item) => statusOf(item) === 'wrong').length;
  if (sentBack) return `Saved. ${sentBack} answer${sentBack === 1 ? ' was' : 's were'} sent back to fix, so ${name} has no green check yet.`;
  const open = items.filter((item) => statusOf(item) !== 'correct').length;
  return `Saved. ${open} item${open === 1 ? ' is' : 's are'} not marked Correct yet, so ${name} has no green check. Tap Correct or Incorrect on ${open === 1 ? 'it' : 'each'}, then Save again.`;
}

export async function setDailyParentPin(store, pin, again, now) {
  if (pin !== again) return { store, ok: false, message: 'Those PINs do not match.' };
  try {
    const nextStore = await setParentPin(store, pin, now);
    return { store: nextStore, ok: true, message: '' };
  } catch {
    return { store, ok: false, message: 'Use exactly 4 digits.' };
  }
}

export async function checkDailyParentPin(store, pin, now) {
  try {
    const result = await checkParentPin(store, pin, now);
    if (result.ok) return { store: result.store, unlocked: true, message: '' };
    return {
      store: result.store,
      unlocked: false,
      message: result.lockedMs
        ? `Too many tries — wait ${Math.ceil(result.lockedMs / 1000)} seconds`
        : `Wrong PIN — ${result.triesLeft} tries left before a 1-minute wait`,
    };
  } catch {
    return { store, unlocked: false, message: 'Could not check the PIN. Please try again.' };
  }
}

// What the grown-up must type to clear a forgotten PIN. It is shown on screen on purpose: this is a guard against a
// stray tap, not a lock. The protection is that every reset is logged and shown at the top of Parent Mode.
export const RESET_PHRASE = 'RESET MY PIN';

function resetGateHtml(state) {
  return `<section class="cqd-parent-gate"><h1>Reset grown-up PIN</h1>
    <p>This clears the PIN so you can choose a new one. Nothing the boys did is lost. The reset is shown at the top of Parent Mode so you can see if anyone else did it.</p>
    <label class="cqd-field"><span>Type <b>${RESET_PHRASE}</b> to continue</span><input class="cqd-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" data-parent-pin="phrase" aria-label="Type ${RESET_PHRASE}"></label>
    <p class="cqd-parent-error" aria-live="polite">${esc(state.pinMessage || '')}</p>
    <button type="button" class="cqd-button cqd-primary" data-action="daily-parent-reset">Reset PIN</button>
    <p><button type="button" class="cqd-link-button" data-action="daily-parent-reset-back">← Back</button></p></section>`;
}

// "The grown-up PIN was reset on ..." for the last 30 days, so a PIN a kid cleared is never a surprise.
function pinResetNotice(store, now = Date.now()) {
  const resets = recentPinResets(store, now);
  if (!resets.length) return '';
  return `<p class="cqd-pin-notice" role="status">⚠️ The grown-up PIN was reset on ${esc(resets.map((time) => new Date(time).toLocaleString()).join(', '))}. If that was not you, someone else may have changed it.</p>`;
}

function recoveryNotice(store, now = Date.now()) {
  const recent = (Array.isArray(store.recoveries) ? store.recoveries : []).filter((entry) => {
    const time = Date.parse(entry?.at);
    return Number.isFinite(time) && time <= now && now - time <= 30 * 86400000 && Array.isArray(entry.weeks);
  });
  if (!recent.length) return '';
  const entry = recent[recent.length - 1];
  // 'week-0' marks the boy, PIN and calendar history coming back (no answers), not a real week.
  const weekIds = entry.weeks.filter((id) => id !== 'week-0');
  const weeks = weekIds.map((id) => `Week ${String(id).replace(/^week-/, '')}`).join(', ');
  const what = [weekIds.length ? `Saved answers for ${weeks}` : '', weekIds.length < entry.weeks.length ? `${weekIds.length ? 'and this' : 'This'} iPad's settings (which boy, the PIN and the calendar colors)` : ''].filter(Boolean).join(' ');
  return `<p class="cqd-pin-notice" role="status">${esc(what)} were restored from this iPad's backup copy on ${esc(new Date(entry.at).toLocaleString())}. Something had emptied this iPad's saved data, so check that nothing is missing.</p>`;
}

function parentNotices(store, now) { return pinResetNotice(store, now) + recoveryNotice(store, now); }

function pinGateHtml(store, state) {
  if (state.resetting) return resetGateHtml(state);
  if (!hasParentPin(store)) {
    return `<section class="cqd-parent-gate"><h1>Set a grown-up PIN</h1>
    <p>Choose a 4-digit PIN. This is a simple kids-only boundary, not a password.</p>
    <label class="cqd-field"><span>New 4-digit PIN</span><input class="cqd-input" type="password" inputmode="numeric" maxlength="4" data-parent-pin="new" aria-label="New 4 digit PIN"></label>
    <label class="cqd-field"><span>Confirm PIN</span><input class="cqd-input" type="password" inputmode="numeric" maxlength="4" data-parent-pin="again" aria-label="Confirm 4 digit PIN"></label>
    <p class="cqd-parent-error" aria-live="polite">${esc(state.pinMessage || '')}</p>
    <button type="button" class="cqd-button cqd-primary" data-action="daily-parent-set-pin">Save PIN</button></section>`;
  }
  const remaining = Math.max(0, store.parent.lockUntil - Date.now());
  const locked = remaining > 0;
  return `<section class="cqd-parent-gate"><h1>Grown-ups only</h1>
    <label class="cqd-field"><span>4-digit PIN</span><input class="cqd-input" type="password" inputmode="numeric" maxlength="4" data-parent-pin="enter" aria-label="4 digit PIN" ${locked ? 'disabled' : ''}></label>
    <p class="cqd-parent-error" aria-live="polite">${esc(locked ? `Too many tries — wait ${Math.ceil(remaining / 1000)} seconds` : state.pinMessage || '')}</p>
    <button type="button" class="cqd-button cqd-primary" data-action="daily-parent-enter-pin" ${locked ? 'disabled' : ''}>Enter</button>
    <p><button type="button" class="cqd-link-button" data-action="daily-parent-forgot">Forgot PIN?</button></p></section>`;
}

function trackerHtml(store, week, selectedDay) {
  return `<div class="cqd-tracker" aria-label="This week's Daily Work status">${DAY_KEYS.map((dayKey) => {
    const state = storedDay(store, week.id, dayKey);
    const status = dayStatus(state, sheetsForDay(week, dayKey));
    return `<button type="button" class="cqd-tracker-day cqd-status-${status} ${selectedDay === dayKey ? 'is-selected' : ''}" data-action="daily-parent-day" data-day="${dayKey}" aria-pressed="${selectedDay === dayKey}"><strong>${dayKey.slice(0, 3)}</strong></button>`;
  }).join('')}${store.track === 'guided' ? `<button type="button" class="cqd-tracker-day cqd-tracker-payday ${selectedDay === 'payday' ? 'is-selected' : ''}" data-action="daily-parent-day" data-day="payday" aria-pressed="${selectedDay === 'payday'}"><strong>Payday</strong></button>` : ''}</div>`;
}

// Parent-only line for a tithe build: can these exact coins pay the tithe? (Never shown to the kid.)
function titheLine(item, value) {
  if (item.kind !== 'coin-total' || !Number.isInteger(item.payCents) || value === null || value === undefined) return '';
  const ok = canPayExactly(coinCounts(value), item.payCents);
  return `<p class="cqd-check-tithe">Tithe ${esc(money(item.payCents))}: these coins <strong>${ok ? 'can' : 'cannot'}</strong> pay it exactly.</p>`;
}

// Parent-only line for a multiple-choice item: the correct choice, spelled out. (Never shown to the kid.)
function correctChoiceLine(item) {
  const label = item.kind === 'multiple-choice' ? choiceLabel(item, item.answer) : null;
  return label ? `<p class="cqd-check-correct"><strong>Correct choice:</strong> ${esc(label)}</p>` : '';
}

function boxCheckHtml(item, value) {
  const saved = Array.isArray(value) ? value : [];
  const labels = ['Top left', 'Top right', 'Bottom left', 'Bottom right', 'Total'];
  const rows = labels.map((label, index) => {
    const typed = typeof saved[index] === 'string' && saved[index] !== '' ? saved[index] : '—';
    const right = typed !== '—' && Number(typed) === item.answer[index];
    return `<li><strong>${label}:</strong> ${esc(typed)} / ${esc(item.answer[index])} <span>${right ? 'Right' : 'Wrong'}</span></li>`;
  }).join('');
  const parts = item.box.mode === 'blank' ? `<p class="cqd-check-answer">Parts (not marked): ${['Side tens', 'Side ones', 'Top tens', 'Top ones'].map((label, index) => `${label}: ${esc(saved[index + 5] || '—')}`).join(' · ')}</p>` : '';
  return `<ul class="cqd-box-check">${rows}</ul>${parts}`;
}

function checkedItemHtml(sheet, item, state) {
  const suggestion = gradeSuggestion(item, state.value);
  const key = choiceKey(sheet.id, item.id);
  // Typed sentences, the level he reached and the 1-to-5 ratings have no answer to check automatically.
  // Once answered they start on Correct, like a right math answer, so Save finishes the day; tap
  // Incorrect to send one back. (Left unpicked, Save skipped them and the day never showed done.)
  const answered = state.value !== null && state.value !== undefined && state.value !== '';
  const neutral = suggestion === null;
  const correctChecked = state.status === 'correct' || (state.status !== 'wrong' && (suggestion === true || (neutral && answered)));
  const wrongChecked = state.status === 'wrong' || (state.status !== 'correct' && suggestion === false);
  return `<li class="cqd-check-item"><p class="cqd-check-prompt">${esc(item.prompt)}</p>
    ${item.kind === 'box' ? boxCheckHtml(item, state.value) : item.kind === 'checkbox' ? `<p class="cqd-check-answer">${answerText(item, state.value)}</p>` : `<p class="cqd-check-answer"><strong>Answer:</strong> ${esc(answerText(item, state.value))}</p>`}
    ${correctChoiceLine(item)}${titheLine(item, state.value)}${item.parentNote ? `<p class="cqd-check-note"><strong>For you:</strong> ${esc(item.parentNote)}</p>` : ''}
    ${neutral ? `<p class="cqd-muted">${answered ? 'No right answer to check here. It starts on Correct; tap Incorrect to send it back.' : 'No automatic suggestion — you decide.'}</p>` : `<p class="cqd-suggestion">Suggested: ${suggestion ? 'Correct' : 'Incorrect'}</p>`}
    <div class="cqd-grade" role="group" aria-label="Grade this item">
      <button type="button" data-action="daily-parent-grade" data-choice="correct" data-grade-key="${esc(key)}" aria-pressed="${correctChecked}">Correct</button>
      <button type="button" data-action="daily-parent-grade" data-choice="wrong" data-grade-key="${esc(key)}" aria-pressed="${wrongChecked}">Incorrect</button>
    </div>
    ${state.checkedAt ? `<p class="cqd-muted">Checked ${esc(new Date(state.checkedAt).toLocaleString())}</p>` : ''}</li>`;
}

const dayName = (dayKey) => dayKey.charAt(0).toUpperCase() + dayKey.slice(1);

function dayStatuses(store, week) {
  return DAY_KEYS.map((dayKey) => ({ dayKey, status: dayStatus(storedDay(store, week.id, dayKey), sheetsForDay(week, dayKey)) }));
}

// The day the check-work page opens on. Opening on today is wrong once a kid is behind: on a Wednesday
// with only Monday done, that showed "Not answered" for everything. So: a day waiting on a parent comes
// first (the latest one), then today if it has work, then the latest day with any work, then today.
export function suggestedDay(store, week, todayIso) {
  const rows = dayStatuses(store, week);
  const waiting = rows.filter((row) => row.status === 'awaiting-check');
  if (waiting.length) return waiting[waiting.length - 1].dayKey;
  const todayKey = weekdayKey(todayIso);
  const today = rows.find((row) => row.dayKey === todayKey);
  if (today && today.status !== 'not-started') return todayKey;
  const started = rows.filter((row) => row.status !== 'not-started');
  if (started.length) return started[started.length - 1].dayKey;
  return today ? todayKey : 'monday';
}

function checkWorkHtml(store, state, todayIso, content, now = Date.now()) {
  const week = currentWeek(content, store.track, todayIso);
  if (!week) return `${parentNotices(store, now)}<section class="cqd-empty"><h1>No Daily Work yet</h1></section>${store.track === 'guided' ? `<section class="cqd-parent">${paydaySummaryHtml(store.payday)}</section>` : ''}`;
  const showPayday = store.track === 'guided' && state.selectedDay === 'payday';
  const selectedDay = showPayday ? 'payday' : DAY_KEYS.includes(state.selectedDay) ? state.selectedDay : suggestedDay(store, week, todayIso);
  state.selectedDay = selectedDay;
  // The Payday Helper checks itself, so its tab is a read-only summary: no sheets, no Save button.
  if (showPayday) {
    return `<section class="cqd-parent"><header class="cqd-calendar-head"><span class="cqd-eyebrow">PARENT MODE · ${esc(week.label.toUpperCase())}</span><h1>Check work</h1></header>
    ${parentNotices(store, now)}${trackerHtml(store, week, selectedDay)}
    ${paydaySummaryHtml(store.payday)}</section>`;
  }
  const sheets = sheetsForDay(week, selectedDay);
  const saved = storedDay(store, week.id, selectedDay);
  const others = dayStatuses(store, week).filter((row) => row.dayKey !== selectedDay && row.status !== 'not-started');
  const emptyHint = dayStatus(saved, sheets) === 'not-started' && others.length
    ? `<div class="cqd-empty-hint"><span>Nothing is saved for ${dayName(selectedDay)} yet. Work is saved for:</span><span class="cqd-empty-hint-days">${others.map((row) => `<button type="button" class="cqd-empty-day" data-action="daily-parent-day" data-day="${row.dayKey}">${dayName(row.dayKey)}</button>`).join(' ')}</span></div>` : '';
  return `<section class="cqd-parent"><header class="cqd-calendar-head"><span class="cqd-eyebrow">PARENT MODE · ${esc(week.label.toUpperCase())}</span><h1>Check work</h1></header>
    ${parentNotices(store, now)}${trackerHtml(store, week, selectedDay)}
    <p class="cqd-muted">${saved.submittedAt ? `Submitted ${esc(new Date(saved.submittedAt).toLocaleString())}` : 'Not submitted yet. You can still check any item.'}</p>
    ${emptyHint}
    ${sheets.length ? sheets.map((sheet) => `<article class="cqd-sheet cqd-check-sheet" data-subject="${esc(sheet.subject)}"><h3>${esc(sheet.title)}</h3>${sheet.passage ? `<section class="cqd-passage" aria-label="Story">${sheet.passage.split('\n\n').map((paragraph) => `<p>${esc(paragraph)}</p>`).join('')}</section>` : ''}<ol class="cqd-check-items">${sheet.items.map((item) => checkedItemHtml(sheet, item, storedItem(saved, sheet.id, item.id))).join('')}</ol></article>`).join('') : '<p class="cqd-muted">No work for this day.</p>'}
    ${state.saveMessage ? `<p class="cqd-save-note" role="status">${esc(state.saveMessage)}</p>` : ''}
    <div class="cqd-actions"><button type="button" class="cqd-button cqd-primary" data-action="daily-parent-save" data-week="${esc(week.id)}" data-day="${selectedDay}">Save</button></div></section>`;
}

export function renderParent(store, state, todayIso, now = Date.now(), content = DAILY_WORK) {
  if (!parentUnlocked(store, now)) return pinGateHtml(store, state);
  const count = choreWaitingCount(store);
  const switchHtml = `<div class="cqd-chore-parent-switch" role="group" aria-label="Parent Mode view">
    <button type="button" data-action="chores-view-work" aria-label="Check work" aria-pressed="${state.view !== 'chores'}">Check work</button>
    <button type="button" data-action="chores-view-chores" aria-label="Chores${count ? `, ${count} to check` : ''}" aria-pressed="${state.view === 'chores'}">Chores${count ? ` <span class="cqd-chore-parent-badge">${count} to check</span>` : ''}</button></div>`;
  const pending = state.pendingBackup;
  const confirmation = pending ? `<p>This file was saved ${esc(new Date(pending.savedAt).toLocaleString())}. It has ${countText(pending.dailyWork)} for the ${pending.track === 'guided' ? 'younger' : 'older'} iPad.${pending.track !== store.track ? ' This is a different iPad. Tap again to confirm.' : ''}</p><button type="button" class="cqd-button cqd-primary" data-action="daily-restore-confirm">${pending.track !== store.track && !state.crossTrackConfirmed ? 'Confirm different iPad' : 'Add missing work'}</button>` : '';
  const backup = `<section class="cqd-parent"><h2>Backup</h2><p>Last backup file saved: ${esc(store.lastBackupFileAt ? new Date(store.lastBackupFileAt).toLocaleString() : 'never')}</p><p>Saved on this iPad: ${countText(store.dailyWork)}, storage in use since ${esc(store.storageStartedAt ? new Date(store.storageStartedAt).toLocaleDateString() : 'unknown')}</p><button type="button" class="cqd-button" data-action="daily-backup-save">Save a backup file</button><p><input type="file" accept=".json,application/json" data-daily-backup-file aria-label="Backup file"><button type="button" class="cqd-button" data-action="daily-backup-restore">Restore from a backup file</button></p>${confirmation}<p role="status">${esc(state.dailyBackupMessage || '')}</p></section>`;
  const lastFile = Date.parse(store.lastBackupFileAt);
  const stale = !Number.isFinite(lastFile) || now - lastFile > 7 * 86400000;
  const nudge = stale && answerCount(store.dailyWork) > 0
    ? `<p class="cqd-pin-notice" role="status" data-backup-nudge>${Number.isFinite(lastFile) ? `The last backup file was saved ${esc(new Date(lastFile).toLocaleDateString())}.` : 'No backup file has been saved from this iPad yet.'} Save one now: the Backup section is at the bottom of this page.</p>` : '';
  const moneyReminder = todayIso >= '2027-01-01' && !moneyPlanReminderDismissed(store)
    ? `<section class="cqd-parent cqd-money-reminder"><h2>Talk with him about his new money plan</h2><p>From this year, he no longer gives 10% of his pay. This is a good time to talk with him about why giving matters and help him plan his own Save and Spend. He does not have to give.</p><button type="button" class="cqd-button" data-action="daily-parent-money-plan-dismiss">We talked, hide this</button></section>` : '';
  return `${moneyReminder}${switchHtml}${nudge}${state.view === 'chores' ? `${parentNotices(store, now)}${renderChoresParent(store, state, todayIso)}` : checkWorkHtml(store, state, todayIso, content, now)}${backup}`;
}
