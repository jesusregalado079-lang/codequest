import { CONTENT_LEVEL } from '../cq/daily-work/state.js';
import { DAILY_WORK } from '../cq/daily-work/content.js';
import { currentWeek } from '../cq/daily-work/schedule.js';
import { itemMeta, storedDay } from '../cq/daily-work/daily-work-ui.js';
import { MAX_SCRATCH_CHARS, blockFillFor, dismissMoneyPlanReminder, celebrationSeen, choresOf, commit, drawingFor, historyFor, load, markCelebrationSeen, refreshed, saveDrawing, savedContentLevel, scratchDrawingKey, setBlockFill, snapshotHistory, withChores, withTrack } from './store.js';
import { addCustomJob, addEntry, addSavingsUse, confirmDay, confirmWeek, exportChores, importChores, monthKey, monthPageEditable, parseMoneyInput, payWeek, removeCustomJob, removeEntry, removeSavingsUse, reopenWeek, saveMonthPage, saveWeekMath, setEntryPrice, setEntryStatus, setJobActive, setJobPrice, setSavingsStatus, weekDates, weekMathEditable, weekMonday } from './chores.js';
import { renderChores } from './chores-view.js';
import { choreSheetBounds, renderChoreSheet } from './chores-sheet-view.js';
import { moneyMonthFields, moneyPageBounds, renderMoneyPage } from './money-page-view.js';
import { blockPlan, nextFill } from './blocks.js';
import { currentWeekSnapshots, renderCalendar, renderVerseScreen } from './calendar.js';
import { applyDailyAction, dayComplete, dayReady, dayReopened, renderSheetArticle, sheetsForDay } from './sheet-view.js';
import { attachDrawing, closedLayoutHeight, hasVisibleInk, loadDrawing, sizeCanvas } from './drawing.js';
import { createDailyMotion } from './motion.js';
import { celebrationForSheet, celebrationHtml, trophyButtonHtml } from './celebration.js';
import { act as paydayReduce, newSession as newPayday } from '../payday/session.js';
import { abandonOpen, actOnOpen, addSession, openSession } from '../payday/state.js';
import { renderPayday } from '../payday/view.js';
import { buildBackupFile, validateBackupFile, restoreBackupFile, countText, trackName } from './backup-file.js';
import { lockParent, parentUnlocked, resetParentPin } from './pin.js';
import {
  RESET_PHRASE, checkDailyParentPin, createParentState, gradeDailyWork, renderParent, saveSummary, setDailyParentPin,
} from './parent-view.js';

const app = document.getElementById('app');
const motion = createDailyMotion(app);
let store = load();
let route = { screen: 'calendar', dayKey: null, sheetIndex: 0 };
let choreDay = null;
let choreSheetMonday = weekMonday(todayIso());
let moneyMonth = monthKey(todayIso());
let choreMessage = '';
let parentState = createParentState();
let drawingController = null;
const openScratch = new Set();
const scratchControllers = new Map();
const scratchLoads = new WeakMap();
const scratchKey = (week, day, sheet, problem) => `${week}|${day}|${sheet}|${problem}`;
let shownSheet = null;
let pinPending = false;
let parentSession = 0;
let pickerBackupMessage = '';
let pendingBackup = null;
let openCelebrationMessage = null;
let celebrationReturnFocus = null;
// 'Show me the blocks' taps (Thursday-style demo-on-demand problems). Kept for this visit only: reload and the demo is closed again.
const revealedBlocks = new Set();
const revealKey = (week, day, sheet, item) => `${week}|${day}|${sheet}|${item}`;
// The Payday Helper: a payday he has not typed an amount for yet lives only here; once he has, it is saved with the rest.
let paydayDraft = null;
let paydayAsk = false; // the "Start a new payday?" question is showing
let paydayDoneId = null; // the payday he just finished stays on screen until he starts a new one

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function chorePrice(value) {
  const raw = String(value ?? '').trim();
  if (!/^(?:\d{1,4})(?:\.\d{1,2})?$/.test(raw)) return null;
  const [dollars, fraction = ''] = raw.split('.');
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  return cents <= 100000 ? cents : null;
}

function writeParentChores(apply, success) {
  const checked = apply(choresOf(store));
  if (checked.error) { parentState.choreMessage = checked.error; render(); return; }
  let writeError = '';
  persist((s) => {
    const result = apply(choresOf(s));
    if (result.error) { writeError = result.error; return s; }
    return withChores(s, () => result);
  });
  parentState.choreMessage = writeError || success || '';
  render();
}

function parentChoreAction(button, action) {
  if (route.screen !== 'parent' || !parentUnlocked(store, Date.now())) return;
  if (action === 'chores-view-work') { parentState.view = 'work'; parentState.choreMessage = ''; parentState.backupMessage = ''; render(); return; }
  if (action === 'chores-view-chores') { parentState.view = 'chores'; parentState.choresView = 'check'; render(); return; }
  if (parentState.view !== 'chores') return;
  if (action === 'chores-jobs' || action === 'chores-check') {
    parentState.choresView = action === 'chores-jobs' ? 'jobs' : 'check';
    parentState.choreMessage = ''; render(); return;
  }
  if (action === 'chores-export-backup') {
    const backup = exportChores(store, new Date().toISOString());
    if (backup.error) { parentState.backupMessage = backup.error; render(); return; }
    const name = `codequest-chores-${store.track === 'guided' ? 'younger' : 'older'}-${todayIso()}.json`;
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = name;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    parentState.backupMessage = `Backup file saved (${name}). Keep it somewhere safe, like your Google Drive.`;
    render(); return;
  }
  if (action === 'chores-import-backup') {
    const file = app.querySelector('[data-chores-backup-file]')?.files?.[0];
    const mode = app.querySelector('[data-chores-backup-replace]')?.checked ? 'replace' : 'merge';
    if (!file) { parentState.backupMessage = 'Choose a JSON backup file first.'; render(); return; }
    if (file.size > 2 * 1024 * 1024 || !(/\.json$/i.test(file.name) || file.type === 'application/json')) {
      parentState.backupMessage = 'Choose a JSON backup file under 2 MB.'; render(); return;
    }
    const session = parentSession;
    file.text().then((content) => {
      if (session !== parentSession || route.screen !== 'parent' || !parentUnlocked(store, Date.now())) return;
      let backup;
      try { backup = JSON.parse(content); } catch { parentState.backupMessage = 'This backup file is not valid JSON.'; render(); return; }
      const result = importChores(choresOf(store), backup, mode, store.track);
      if (result.error) { parentState.backupMessage = result.error; render(); return; }
      let writeError = '';
      persist((s) => {
        const latest = importChores(choresOf(s), backup, mode, s.track);
        if (latest.error) { writeError = latest.error; return s; }
        return withChores(s, () => latest);
      });
      parentState.backupMessage = writeError || `Added ${result.added} jobs, skipped ${result.skipped}.`;
      render();
    }).catch(() => { parentState.backupMessage = 'Could not read that backup file.'; render(); });
    return;
  }
  if (parentState.choresView === 'jobs') {
    if (action === 'chores-toggle-job') {
      const job = button.dataset.id;
      const active = button.getAttribute('aria-pressed') !== 'true';
      writeParentChores((chores) => setJobActive(chores, job, active), `${active ? 'On' : 'Off'} for future jobs.`);
    } else if (action === 'chores-remove-job') {
      writeParentChores((chores) => removeCustomJob(chores, button.dataset.id), 'Job removed from the list.');
    } else if (action === 'chores-add-job') {
      const cents = chorePrice(app.querySelector('[data-custom-price]')?.value);
      if (cents === null) { parentState.choreMessage = 'Enter a price from $0 to $1000.'; render(); return; }
      const name = app.querySelector('[data-custom-name]')?.value || '';
      const es = app.querySelector('[data-custom-es]')?.value || '';
      const icon = app.querySelector('[data-custom-icon]')?.value || '⭐';
      const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      writeParentChores((chores) => addCustomJob(chores, { id, name, es, icon, cents }), 'Job added.');
    }
    return;
  }
  if (action === 'chores-prev-week' || action === 'chores-next-week') {
    const date = new Date(`${parentState.weekMonday}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + (action === 'chores-prev-week' ? -7 : 7));
    parentState.weekMonday = date.toISOString().slice(0, 10);
    parentState.day = weekDates(parentState.weekMonday).includes(todayIso()) ? todayIso() : parentState.weekMonday;
    parentState.choreMessage = ''; render(); return;
  }
  if (action === 'chores-day') {
    if (weekDates(parentState.weekMonday).includes(button.dataset.date)) { parentState.day = button.dataset.date; parentState.choreMessage = ''; render(); }
    return;
  }
  const monday = parentState.weekMonday;
  const day = parentState.day;
  const nowIso = new Date().toISOString();
  if (action === 'chores-savings-approve' || action === 'chores-savings-decline') {
    writeParentChores((chores) => setSavingsStatus(chores, button.dataset.id, action === 'chores-savings-approve' ? 'approved' : 'declined', nowIso), 'Savings decision saved.');
  } else if (action === 'chores-entry-status' || action === 'chores-remove-entry' || action === 'chores-set-entry-price') {
    const entry = choresOf(store).entries[button.dataset.id];
    if (!entry || weekMonday(entry.date) !== monday) return;
    if (action === 'chores-entry-status') {
      writeParentChores((chores) => setEntryStatus(chores, entry.id, button.dataset.status, nowIso), 'Job checked.');
    } else if (action === 'chores-remove-entry') {
      writeParentChores((chores) => removeEntry(chores, entry.id, { by: 'parent' }), 'Job removed.');
    } else {
      const cents = chorePrice(app.querySelector(`[data-entry-price="${entry.id}"]`)?.value);
      if (cents === null) { parentState.choreMessage = 'Enter a price from $0 to $1000.'; render(); return; }
      writeParentChores((chores) => setEntryPrice(chores, entry.id, cents), 'Price set.');
    }
  } else if (action === 'chores-confirm-day') {
    const result = confirmDay(choresOf(store), day, nowIso);
    writeParentChores((chores) => confirmDay(chores, day, nowIso), result.error ? '' : `Day checked. ${result.skipped} unpriced ${result.skipped === 1 ? 'job' : 'jobs'} skipped.`);
  } else if (action === 'chores-confirm-week') {
    const result = confirmWeek(choresOf(store), monday, nowIso);
    writeParentChores((chores) => confirmWeek(chores, monday, nowIso), result.error ? '' : `Week checked. ${result.skipped} unpriced ${result.skipped === 1 ? 'job' : 'jobs'} skipped.`);
  } else if (action === 'chores-add-entry') {
    const jobId = app.querySelector('[data-chores-add-job]')?.value;
    const otherName = app.querySelector('[data-chores-other-name]')?.value;
    const cents = jobId === 'other' ? chorePrice(app.querySelector('[data-chores-other-price]')?.value) : null;
    if (jobId === 'other' && cents === null) { parentState.choreMessage = 'Enter a price from $0 to $1000.'; render(); return; }
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    writeParentChores((chores) => {
      const added = addEntry(chores, { track: store.track, date: day, todayIso: todayIso(), jobId, otherName, by: 'parent', nowIso, id });
      return added.error || jobId !== 'other' ? added : setEntryPrice(added.chores, id, cents);
    }, 'Job added.');
  } else if (action === 'chores-pay-week') {
    writeParentChores((chores) => payWeek(chores, monday, nowIso), 'Week marked paid.');
  } else if (action === 'chores-reopen-week') {
    writeParentChores((chores) => reopenWeek(chores, monday), 'Week reopened.');
  }
}

const today = new Date();
let viewedMonth = { year: today.getFullYear(), month: today.getMonth() };
const MIN_MONTHS_BACK = 12; // how far into history the boys can look back, from today
const MAX_MONTHS_FORWARD = 1; // never more than "next month" — there is no future content to show

// Every write goes through here. The change is applied to the latest saved answers (see store.js's
// commit), and a failed save is shown to the kid instead of being lost silently.
let saveOk = true;

function showSaveAlert() {
  let alert = document.getElementById('cqd-save-alert');
  if (!alert) {
    alert = document.createElement('div');
    alert.id = 'cqd-save-alert';
    alert.className = 'cqd-save-alert';
    alert.setAttribute('role', 'alert');
    alert.innerHTML = '<span class="cqd-save-alert-icon" aria-hidden="true">!</span><span class="cqd-save-alert-copy"><strong>This iPad is not saving right now.</strong><span>Keep this page open and tell a grown-up before you close it.</span></span>';
    document.body.appendChild(alert);
  }
  alert.hidden = saveOk;
}

function showStaleAlert() {
  let alert = document.getElementById('cqd-stale-alert');
  if (!alert) {
    alert = document.createElement('div');
    alert.id = 'cqd-stale-alert';
    alert.className = 'cqd-stale-alert';
    alert.setAttribute('role', 'alertdialog');
    alert.setAttribute('aria-modal', 'true');
    alert.innerHTML = '<strong>This page is out of date.</strong><span>Close it and open Daily Work again so nothing gets lost.</span><button type="button" class="cqd-button cqd-primary">Reload</button>';
    alert.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(alert);
  }
  alert.hidden = savedContentLevel() <= CONTENT_LEVEL;
  return !alert.hidden;
}

function persist(change, options) {
  const result = commit(store, change, options);
  store = result.store;
  if (result.core) { saveOk = result.core.ok; if (result.core.stale) showStaleAlert(); else showSaveAlert(); }
}

// Pulls in answers another tab saved since this one loaded (never replacing unsaved ones).
function syncStore() {
  const latest = refreshed(store);
  if (latest) store = latest;
}

// Folds the current real week's live status into history under real calendar dates, so it
// survives once this week's content eventually rotates out (see store.js's snapshotHistory).
// Only writes when a day's status actually changed, so simply looking at the calendar never
// rewrites (and can never overwrite) saved answers.
function snapshotToday() {
  const iso = todayIso();
  const changed = currentWeekSnapshots(store, iso).filter((entry) => {
    const saved = historyFor(store, entry.iso);
    return !saved || saved.status !== entry.status || saved.weekId !== entry.weekId || saved.dayKey !== entry.dayKey;
  });
  if (!changed.length) return;
  persist((s) => changed.reduce((next, entry) => snapshotHistory(next, entry.iso, entry.weekId, entry.dayKey, entry.status), s));
}

function detachDrawing() {
  if (drawingController) { drawingController.detach(); drawingController = null; }
  scratchControllers.forEach((controller) => controller.detach());
  scratchControllers.clear();
}

function trackPickerHtml() {
  return `<section class="cqd-track-picker">
    <h1>Whose iPad is this?</h1>
    <p>Pick the quest line for this iPad. You only need to do this once — ask a grown-up to change it later.</p>
    <div class="cqd-track-options">
      <button type="button" class="cqd-button cqd-primary" data-action="pick-track" data-track="guided"><span class="cqd-track-number" aria-hidden="true">9</span><span class="cqd-track-label">Age 9 <small>Daily worksheets</small></span><span class="cqd-track-arrow" aria-hidden="true">→</span></button>
      <button type="button" class="cqd-button cqd-primary" data-action="pick-track" data-track="standard"><span class="cqd-track-number" aria-hidden="true">10</span><span class="cqd-track-label">Age 10 <small>Daily worksheets</small></span><span class="cqd-track-arrow" aria-hidden="true">→</span></button>
    </div>
    <p><button type="button" class="cqd-link-button" data-action="daily-backup-restore">Restore from a backup file</button><input type="file" accept=".json,application/json" data-daily-backup-file aria-label="Backup file"></p><p role="status">${pickerBackupMessage}</p>${pendingBackup ? '<button type="button" class="cqd-button" data-action="daily-picker-restore-confirm">Add missing work</button>' : ''}
  </section>`;
}

function sheetScreenHtml() {
  const week = currentWeek(DAILY_WORK, store.track, todayIso());
  if (!week || !route.dayKey) { route = { screen: 'calendar', dayKey: null, sheetIndex: 0 }; return renderCalendar(store, todayIso(), viewedMonth.year, viewedMonth.month); }
  const allSheets = sheetsForDay(week, route.dayKey);
  if (!allSheets.length) { route = { screen: 'calendar', dayKey: null, sheetIndex: 0 }; return renderCalendar(store, todayIso(), viewedMonth.year, viewedMonth.month); }
  const index = Math.min(Math.max(0, route.sheetIndex), allSheets.length - 1);
  route.sheetIndex = index;
  const dayState = storedDay(store, week.id, route.dayKey);
  const completed = dayComplete(dayState, allSheets);
  const reopened = dayReopened(dayState, allSheets);
  const sheet = allSheets[index];
  const message = celebrationForSheet(week, sheet);
  const nav = `<div class="cqd-sheet-nav"><button type="button" class="cqd-link-button" data-action="back-to-calendar">← This week</button>${message ? trophyButtonHtml() : ''}</div>`;
  if (dayState.submittedAt && completed) {
    return `${nav}<section class="cqd-empty cqd-finished"><h1>All done, great job!</h1><p>Your parent checked everything for ${route.dayKey}.</p></section>`;
  }
  if (dayState.submittedAt && !reopened) {
    return `${nav}<section class="cqd-empty"><h1>Nice work!</h1><p>Waiting for a parent to check it.</p></section>`;
  }
  const pager = allSheets.length > 1
    ? `<div class="cqd-pager">
        <button type="button" class="cqd-button" data-action="prev-sheet" ${index === 0 ? 'disabled' : ''}>‹ Prev</button>
        <span class="cqd-pager-middle"><span class="cqd-pager-count">Sheet ${index + 1} of ${allSheets.length}</span><span class="cqd-pager-dots" aria-hidden="true">${allSheets.map((s, i) => `<span class="cqd-dot ${i === index ? 'is-current' : ''}"></span>`).join('')}</span></span>
        <button type="button" class="cqd-button" data-action="next-sheet" ${index === allSheets.length - 1 ? 'disabled' : ''}>Next ›</button>
      </div>` : week.breakWeek === true || (!(week.weekItems || []).length && sheet.subject === 'bible-reading')
    ? '<div class="cqd-pager cqd-pager-single"><span class="cqd-pager-count">Sheet 1 of 1</span></div>' : '';
  const ready = dayReady(dayState, allSheets);
  return `${nav}
    ${reopened ? '<p class="cqd-reopen">A parent sent back a few answers to fix. Your finished answers are locked.</p>' : ''}
    <div class="cqd-drawing-toolbar" role="toolbar" aria-label="Worksheet tools">
      <div class="cqd-mode-toggle" role="group" aria-label="Type or draw">
        <button type="button" class="cqd-mode-btn is-active" data-action="set-mode" data-mode="type" aria-pressed="true">⌨️ Type</button>
        <button type="button" class="cqd-mode-btn" data-action="set-mode" data-mode="draw" aria-pressed="false">✏️ Draw</button>
      </div>
      <div class="cqd-tool-toggle" role="group" aria-label="Drawing tool">
        <button type="button" class="cqd-tool-btn is-active" data-action="set-tool" data-tool="pen" aria-pressed="true">✏️ Pen</button>
        <button type="button" class="cqd-tool-btn" data-action="set-tool" data-tool="eraser" aria-pressed="false">◻ Eraser</button>
      </div>
      <button type="button" class="cqd-link-button cqd-clear-drawing" data-action="clear-drawing">Clear drawing on this page</button>
    </div>
    <div class="cqd-sheet-wrap">
      <div class="cqd-sheet-stage${[...openScratch].some((key) => key.startsWith(`${week.id}|${route.dayKey}|${sheet.id}|`)) ? ' has-scratch-open' : ''}" data-mode="type">
        ${renderSheetArticle(week, route.dayKey, sheet, dayState, reopened, (item) => blockFillFor(store, week.id, route.dayKey, sheet.id, item.id), (item) => revealedBlocks.has(revealKey(week.id, route.dayKey, sheet.id, item.id)), (problem) => ({ open: openScratch.has(scratchKey(week.id, route.dayKey, sheet.id, problem)), ink: !!drawingFor(store, week.id, route.dayKey, scratchDrawingKey(sheet.id, problem)) }))}
        <canvas class="cqd-ink" aria-label="Draw here to show your work"></canvas>
      </div>
    </div>
    ${pager}
    <div class="cqd-actions"><button type="button" class="cqd-button cqd-primary" data-action="daily-submit" data-week="${week.id}" data-day="${route.dayKey}" ${ready ? '' : 'disabled'}>I’m done — go get a parent!</button></div>`;
}

function currentCelebration() {
  if (route.screen !== 'sheet') return null;
  const week = currentWeek(DAILY_WORK, store.track, todayIso());
  const sheet = week && sheetsForDay(week, route.dayKey)[route.sheetIndex];
  return celebrationForSheet(week, sheet);
}

function showCelebration(message, focusTarget) {
  if (!message || openCelebrationMessage) return;
  openCelebrationMessage = message;
  celebrationReturnFocus = focusTarget || app.querySelector('[data-action="open-celebration"]') || app.querySelector('[data-action="back-to-calendar"]');
  app.insertAdjacentHTML('beforeend', celebrationHtml(message));
  app.querySelector('[data-action="close-celebration"]').focus({ preventScroll: true });
}

function closeCelebration() {
  if (!openCelebrationMessage) return;
  persist((s) => markCelebrationSeen(s, store.track, openCelebrationMessage.id, new Date().toISOString()));
  openCelebrationMessage = null;
  app.querySelector('.cqd-celebration-overlay')?.remove();
  if (celebrationReturnFocus?.isConnected) celebrationReturnFocus.focus({ preventScroll: true });
  celebrationReturnFocus = null;
}

function showFirstCelebration() {
  const message = currentCelebration();
  if (message && !celebrationSeen(store, store.track, message.id)) showCelebration(message);
}

function setupDrawing() {
  detachDrawing();
  const canvas = app.querySelector('.cqd-ink');
  const stage = app.querySelector('.cqd-sheet-stage');
  if (!canvas || !stage) return;
  const week = currentWeek(DAILY_WORK, store.track, todayIso());
  const allSheets = week ? sheetsForDay(week, route.dayKey) : [];
  const sheet = allSheets[route.sheetIndex];
  if (!week || !sheet) return;
  const rect = stage.getBoundingClientRect();
  const openPanelHeights = [...stage.querySelectorAll('.cqd-scratch-panel:not([hidden])')]
    .map((panel) => panel.getBoundingClientRect().height + parseFloat(getComputedStyle(panel).marginTop || 0));
  const height = closedLayoutHeight(rect.height, openPanelHeights);
  sizeCanvas(canvas, { getBoundingClientRect: () => ({ width: rect.width, height }) });
  loadDrawing(canvas, drawingFor(store, week.id, route.dayKey, sheet.id));
  drawingController = attachDrawing(canvas, {
    onStroke: (dataUrl) => { persist((s) => saveDrawing(s, week.id, route.dayKey, sheet.id, dataUrl), { core: false, ink: true, keep: [week.id, route.dayKey, sheet.id] }); },
  });
  app.querySelectorAll('.cqd-scratch-panel:not([hidden])').forEach((panel) => setupScratch(panel, week, sheet));
}

function setupScratch(panel, week, sheet) {
  const problem = panel.closest('[data-scratch-id]')?.dataset.scratchId;
  const key = scratchDrawingKey(sheet.id, problem);
  const canvas = panel.querySelector('canvas');
  const paper = panel.querySelector('.cqd-scratch-paper');
  if (!key || !canvas || !paper) return;
  // A fresh controller always starts on the pen, so the tool buttons must say so too.
  panel.querySelectorAll('[data-action="scratch-tool"]').forEach((choice) => choice.setAttribute('aria-pressed', String(choice.dataset.scratchTool === 'pen')));
  const dayKey = route.dayKey;
  const loadNumber = (scratchLoads.get(panel) || 0) + 1;
  scratchLoads.set(panel, loadNumber);
  sizeCanvas(canvas, paper);
  loadDrawing(canvas, drawingFor(store, week.id, dayKey, key), () => scratchLoads.get(panel) === loadNumber && !panel.hidden).then(() => {
    if (!canvas.isConnected || panel.hidden || scratchLoads.get(panel) !== loadNumber) return;
    scratchControllers.set(problem, attachDrawing(canvas, {
      maxChars: MAX_SCRATCH_CHARS,
      onStroke: (dataUrl) => persist((s) => saveDrawing(s, week.id, dayKey, key, hasVisibleInk(canvas) ? dataUrl : null), { core: false, ink: true, keep: [week.id, dayKey, key, sheet.id] }),
    }));
  });
}

function paydayCurrent() {
  const done = paydayDoneId && store.payday.sessions.find((session) => session.id === paydayDoneId);
  return done || openSession(store.payday) || paydayDraft || (paydayDraft = newPayday(new Date().toISOString(), todayIso()));
}

const KID_CHORE_ERROR = 'That did not work. Ask a grown-up.';

// One tap in the Payday Helper. The rules live in src/payday/session.js; this only saves the result.
function paydayAct(action) {
  const now = new Date().toISOString();
  try {
    if (openSession(store.payday)) {
      persist((s) => ({ ...s, payday: actOnOpen(s.payday, action, now) }));
    } else {
      const next = paydayReduce(paydayDraft || newPayday(now, todayIso()), action, now);
      if (next.earned !== null && next.screen !== 'earn') { persist((s) => ({ ...s, payday: addSession(s.payday, next) })); paydayDraft = null; } else paydayDraft = next;
    }
  } catch (error) {
    console.error(error);
  }
  const top = store.payday.sessions[0];
  if (top && top.screen === 'done') paydayDoneId = top.id;
  render();
  return true;
}

const paydayText = (key) => { const input = app.querySelector(`[data-payday-input="${key}"]`); return input ? input.value : ''; };

function handlePayday(button, action) {
  const piece = button.dataset.piece;
  const simple = {
    'payday-handed-done': 'handed-done', 'payday-change-amount': 'change-amount', 'payday-pieces-clear': 'pieces-clear', 'payday-change-pieces': 'change-pieces',
    'payday-recap-yes': 'recap-yes', 'payday-jars-next': 'jars-next', 'payday-replace-done': 'replace-done', 'payday-replace-cancel': 'replace-cancel',
    'payday-jar-done': 'jar-done', 'payday-jar-next': 'jar-next', 'payday-dismiss': 'dismiss', 'payday-grownup-ok': 'grownup-ok',
  };
  if (simple[action]) return paydayAct({ type: simple[action] });
  switch (action) {
    case 'payday-earn-submit': return paydayAct({ type: 'earn-submit', text: paydayText('earn') });
    case 'payday-add-answer': return paydayAct({ type: 'add-answer', text: paydayText('add') });
    case 'payday-spend-answer': return paydayAct({ type: 'spend-answer', text: paydayText('spend') });
    case 'payday-piece-plus': return paydayAct({ type: 'piece-adjust', id: piece, delta: 1 });
    case 'payday-piece-minus': return paydayAct({ type: 'piece-adjust', id: piece, delta: -1 });
    case 'payday-replace-plus': return paydayAct({ type: 'replace-adjust', id: piece, delta: 1 });
    case 'payday-replace-minus': return paydayAct({ type: 'replace-adjust', id: piece, delta: -1 });
    case 'payday-tray-add': return paydayAct({ type: 'tray-add', jar: button.dataset.jar });
    case 'payday-tray-remove': return paydayAct({ type: 'tray-remove', jar: button.dataset.jar });
    case 'payday-can': return paydayAct({ type: 'can-answer', value: button.dataset.value });
    case 'payday-pick': return paydayAct({ type: 'pick-piece', id: piece });
    case 'payday-jar-add': return paydayAct({ type: 'jar-add', id: piece });
    case 'payday-jar-remove': return paydayAct({ type: 'jar-remove', id: piece });
    case 'payday-spend-add': return paydayAct({ type: 'spend-add', id: piece });
    case 'payday-spend-remove': return paydayAct({ type: 'spend-remove', id: piece });
    case 'payday-new': paydayDraft = newPayday(new Date().toISOString(), todayIso()); paydayDoneId = null; paydayAsk = false; render(); return undefined;
    case 'payday-restart': paydayAsk = true; render(); return undefined;
    case 'payday-restart-no': paydayAsk = false; render(); return undefined;
    case 'payday-restart-yes':
      paydayAsk = false;
      persist((s) => ({ ...s, payday: abandonOpen(s.payday) }));
      paydayDraft = newPayday(new Date().toISOString(), todayIso());
      render();
      return undefined;
    default: return undefined;
  }
}

// Keep unsaved page fields through a savings action or a page save.
function renderKeepingMoneyDrafts(selectors) {
  const drafts = selectors.flatMap((selector) => [...app.querySelectorAll(selector)].map((input) => {
    const week = input.closest('[data-money-week]');
    const key = input.dataset.moneyWeekField;
    const target = week ? `[data-money-week="${week.dataset.moneyWeek}"] [data-money-week-field="${key}"]`
      : input.dataset.moneyMonth ? `[data-money-month="${input.dataset.moneyMonth}"]` : selector;
    return [target, input.value];
  }));
  render();
  for (const [selector, value] of drafts) { const input = app.querySelector(selector); if (input) input.value = value; }
}
const PAGE_DRAFT = ['input[data-money-month]', '[data-money-week-field]'];
const SAVINGS_DRAFT = ['[data-money-savings-cents]', '[data-money-savings-why]'];

function render(motionIntent) {
  syncStore();
  const week = route.screen === 'sheet' && currentWeek(DAILY_WORK, store.track, todayIso());
  const sheet = week && sheetsForDay(week, route.dayKey)[route.sheetIndex];
  const nextShownSheet = sheet ? `${store.track}|${week.id}|${route.dayKey}|${sheet.id}` : null;
  if (nextShownSheet !== shownSheet) {
    openScratch.clear();
    shownSheet = nextShownSheet;
  }
  const previousVisuals = motion.capture(motionIntent);
  if (!store.track) { app.innerHTML = trackPickerHtml(); }
  else if (route.screen === 'parent') {
    const now = Date.now();
    app.innerHTML = `<div class="cqd-parent-exit"><button type="button" class="cqd-link-button" data-action="daily-parent-exit">← Exit Parent Mode</button>${parentUnlocked(store, now) ? '<button type="button" class="cqd-parent-lock" data-action="daily-parent-lock">🔒 Lock now</button>' : ''}</div>${renderParent(store, parentState, todayIso(), now)}`;
  }
  else if (route.screen === 'sheet') { app.innerHTML = sheetScreenHtml(); setupDrawing(); }
  else if (route.screen === 'chores') { app.innerHTML = renderChores(store, todayIso(), choreDay || todayIso(), choreMessage); }
  else if (route.screen === 'chore-sheet') { app.innerHTML = renderChoreSheet(store, todayIso(), choreSheetMonday); }
  else if (route.screen === 'money') {
    const bounds = moneyPageBounds(store, todayIso());
    if (moneyMonth < bounds.earliest || moneyMonth > bounds.latest) moneyMonth = bounds.latest;
    app.innerHTML = renderMoneyPage(store, todayIso(), moneyMonth);
  }
  else if (route.screen === 'payday') {
    app.innerHTML = renderPayday(paydayCurrent(), { confirmRestart: paydayAsk });
  }
  else if (route.screen === 'verse') {
    const verse = renderVerseScreen(store, todayIso());
    if (verse) app.innerHTML = `<div class="cqd-sheet-nav"><button type="button" class="cqd-link-button" data-action="back-to-calendar">← This week</button></div>${verse}`;
    else { route = { screen: 'calendar', dayKey: null, sheetIndex: 0 }; app.innerHTML = renderCalendar(store, todayIso(), viewedMonth.year, viewedMonth.month); }
  }
  else {
    snapshotToday();
    app.innerHTML = `${renderCalendar(store, todayIso(), viewedMonth.year, viewedMonth.month)}<div class="cqd-parent-entry"><button type="button" class="cqd-link-button" data-action="daily-parent-open">🔒 Parent Mode</button></div>`;
  }
  motion.play(previousVisuals, `${store.track || 'picker'}/${route.screen}/${route.dayKey || ''}/${route.sheetIndex}/${viewedMonth.year}-${viewedMonth.month}`);
}

function setSheetMode(mode) {
  const stage = app.querySelector('.cqd-sheet-stage');
  if (!stage || (mode !== 'type' && mode !== 'draw')) return;
  stage.dataset.mode = mode;
  app.querySelectorAll('.cqd-mode-btn').forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function closeScratchBox(box, week, sheet) {
  const problem = box.dataset.scratchId;
  const panel = box.querySelector('.cqd-scratch-panel');
  const button = box.querySelector('[data-action="scratch-toggle"]');
  if (!panel || panel.hidden || !button) return;
  scratchLoads.set(panel, (scratchLoads.get(panel) || 0) + 1);
  scratchControllers.get(problem)?.detach();
  scratchControllers.delete(problem);
  panel.hidden = true;
  openScratch.delete(scratchKey(week.id, route.dayKey, sheet.id, problem));
  button.setAttribute('aria-expanded', 'false');
  button.innerHTML = `Scratch paper${drawingFor(store, week.id, route.dayKey, scratchDrawingKey(sheet.id, problem)) ? '<span aria-hidden="true"> ✎</span>' : ''}`;
  if (!openScratch.size) app.querySelector('.cqd-sheet-stage')?.classList.remove('has-scratch-open');
}

function closeAllScratch() {
  const week = currentWeek(DAILY_WORK, store.track, todayIso());
  const sheet = week && sheetsForDay(week, route.dayKey)[route.sheetIndex];
  if (!sheet) return;
  app.querySelectorAll('[data-scratch-id]').forEach((box) => closeScratchBox(box, week, sheet));
}

async function saveDailyBackup() {
  if (route.screen !== 'parent' || !parentUnlocked(store, Date.now())) return;
  try {
    const now = new Date().toISOString();
    const backup = buildBackupFile(store, now, location.origin);
    const name = `codequest-daily-${trackName(store.track)}-${todayIso()}.json`;
    const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Daily Work backup' });
    } else {
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = name;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    persist((s) => ({ ...s, lastBackupFileAt: now }));
    parentState.dailyBackupMessage = 'Backup file ready. Keep it somewhere safe.';
  } catch (error) {
    parentState.dailyBackupMessage = error && error.name === 'AbortError'
      ? 'The backup file was not saved because the share sheet was closed.'
      : 'Could not save a backup file. Please try again.';
  }
  render();
}

async function readDailyBackup() {
  const picker = !store.track;
  if (!picker && (route.screen !== 'parent' || !parentUnlocked(store, Date.now()))) return;
  const file = app.querySelector('[data-daily-backup-file]')?.files?.[0];
  const message = (value) => { if (picker) pickerBackupMessage = value; else parentState.dailyBackupMessage = value; render(); };
  if (!file || file.size >= 2 * 1024 * 1024 || !/\.json$/i.test(file.name)) { message('Choose a JSON backup file under 2 MB.'); return; }
  try {
    const backup = validateBackupFile(JSON.parse(await file.text()));
    if (!backup) { message('This is not a valid Daily Work backup file.'); return; }
    if (picker) {
      pendingBackup = backup;
      pickerBackupMessage = `File saved ${new Date(backup.savedAt).toLocaleString()}: ${countText(backup.dailyWork)} for the ${trackName(backup.track)} iPad. Tap Add missing work to restore.`;
    } else { parentState.pendingBackup = backup; parentState.crossTrackConfirmed = false; parentState.dailyBackupMessage = ''; }
    render();
  } catch { message('Could not read that backup file. Nothing was changed.'); }
}

function onClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button || !app.contains(button)) return;
  const action = button.dataset.action;

  if (action === 'close-celebration') { closeCelebration(); return; }
  if (openCelebrationMessage) return;
  if (action === 'open-celebration') { showCelebration(currentCelebration(), button); return; }
  if (action.indexOf('chores-') === 0) { parentChoreAction(button, action); return; }

  if (action === 'daily-picker-restore-confirm' && pendingBackup && !store.track) { persist((s) => restoreBackupFile(s, pendingBackup)); pendingBackup = null; pickerBackupMessage = saveOk ? 'Missing work added.' : 'Could not save restored work. Keep this page open.'; render(); return; }
  if (action === 'daily-backup-save') { saveDailyBackup(); return; }
  if (action === 'daily-backup-restore') { readDailyBackup(); return; }
  if (action === 'daily-restore-confirm') {
    if (!parentState.pendingBackup) return;
    if (parentState.pendingBackup.track !== store.track && !parentState.crossTrackConfirmed) {
      parentState.crossTrackConfirmed = true; render(); return;
    }
    const file = parentState.pendingBackup;
    persist((s) => restoreBackupFile(s, file));
    parentState.pendingBackup = null;
    parentState.dailyBackupMessage = saveOk ? 'Missing work added from backup file.' : 'Could not save restored work. Keep this page open.';
    render(); return;
  }
  if (action === 'pick-track') {
    persist((s) => withTrack(s, button.dataset.track));
    render();
    return;
  }
  if (action === 'open-day') {
    detachDrawing();
    route = { screen: 'sheet', dayKey: button.dataset.day, sheetIndex: 0 };
    render();
    showFirstCelebration();
    return;
  }
  if (action === 'back-to-calendar') {
    detachDrawing();
    route = { screen: 'calendar', dayKey: null, sheetIndex: 0 };
    render();
    return;
  }
  if (action === 'open-chores') {
    detachDrawing();
    choreDay = todayIso();
    choreMessage = '';
    route = { screen: 'chores', dayKey: null, sheetIndex: 0 };
    render();
    return;
  }
  if (action === 'open-chore-sheet' && route.screen === 'chores') {
    choreSheetMonday = weekMonday(todayIso());
    route = { screen: 'chore-sheet', dayKey: null, sheetIndex: 0 };
    render();
    return;
  }
  if (action === 'chore-sheet-week' && route.screen === 'chore-sheet') {
    const monday = button.dataset.monday;
    const { earliest, latest } = choreSheetBounds(store, todayIso());
    if (weekMonday(monday) !== monday || monday < earliest || monday > latest) return;
    choreSheetMonday = monday;
    render();
    return;
  }
  if (action === 'open-money') {
    detachDrawing();
    moneyMonth = monthKey(todayIso());
    route = { screen: 'money', dayKey: null, sheetIndex: 0 };
    render(); return;
  }
  if (action === 'money-month' && route.screen === 'money') {
    const bounds = moneyPageBounds(store, todayIso());
    const target = button.dataset.month;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(target || '') || target < bounds.earliest || target > bounds.latest) return;
    moneyMonth = target; render(); return;
  }
  if (action === 'money-save' && route.screen === 'money') {
    const current = todayIso();
    const month = moneyMonth;
    const chores = choresOf(store);
    const monthValues = {};
    let anyMonth = false;
    if (monthPageEditable(chores, month, current)) {
      for (const [key, , kind] of moneyMonthFields) {
        const raw = app.querySelector(`[data-money-month="${key}"]`)?.value;
        if (raw === undefined && key === 'totalGivenCents' && month >= '2027-01') { monthValues[key] = chores.months?.[month]?.[key] ?? null; continue; }
        if (raw === undefined) return;
        if (kind === 'text') {
          monthValues[key] = raw;
          if (raw.trim()) anyMonth = true;
          if (raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().length > 80) {
            app.querySelector('[data-money-status]').textContent = 'Type each amount like 4.25.'; return;
          }
        } else {
          monthValues[key] = raw.trim() === '' ? null : parseMoneyInput(raw);
          if (raw.trim()) anyMonth = true;
          if (raw.trim() && monthValues[key] === null) {
            app.querySelector('[data-money-status]').textContent = 'Type each amount like 4.25.'; return;
          }
        }
      }
    }
    const weekValues = [];
    for (const row of app.querySelectorAll('[data-money-week]')) {
      const monday = row.dataset.moneyWeek;
      if (!weekMathEditable(chores, monday, current)) continue;
      const values = {};
      let any = false;
      for (const key of ['totalCents', 'giveCents', 'saveCents', 'spendCents']) {
        const raw = row.querySelector(`[data-money-week-field="${key}"]`)?.value;
        if (raw === undefined && key === 'giveCents' && monday >= '2027-01-01') { values[key] = chores.math?.[monday]?.[key] ?? null; continue; }
        if (raw === undefined) return;
        values[key] = raw.trim() === '' ? null : parseMoneyInput(raw);
        if (raw.trim()) any = true;
        if (raw.trim() && values[key] === null) {
          app.querySelector('[data-money-status]').textContent = 'Type each amount like 4.25.'; return;
        }
      }
      if (any) weekValues.push([monday, values]);
    }
    if (!anyMonth && !weekValues.length) { app.querySelector('[data-money-status]').textContent = 'Nothing to save yet.'; return; }
    const nowIso = new Date().toISOString();
    const apply = (source) => {
      let next = source;
      if (anyMonth) {
        const result = saveMonthPage(next, month, monthValues, { todayIso: current, nowIso });
        if (result.error) return result;
        next = result.chores;
      }
      for (const [monday, values] of weekValues) {
        const result = saveWeekMath(next, monday, values, { todayIso: current, nowIso });
        if (result.error) return result;
        next = result.chores;
      }
      return { chores: next };
    };
    if (apply(chores).error) { app.querySelector('[data-money-status]').textContent = 'Type each amount like 4.25.'; return; }
    let failed = false;
    persist((latest) => { const result = apply(choresOf(latest)); if (result.error) { failed = true; return latest; } return withChores(latest, () => result); });
    renderKeepingMoneyDrafts(SAVINGS_DRAFT);
    app.querySelector('[data-money-status]').textContent = failed ? 'Type each amount like 4.25.' : 'Saved.';
    return;
  }
  if (action === 'money-savings-add' && route.screen === 'money') {
    if (moneyMonth !== monthKey(todayIso())) return;
    const amount = app.querySelector('[data-money-savings-cents]')?.value;
    const why = app.querySelector('[data-money-savings-why]')?.value?.trim() || '';
    const cents = parseMoneyInput(amount);
    if (cents === null || cents < 1 || !why || why.length > 120) {
      app.querySelector('[data-money-savings-status]').textContent = 'Type how much and what it was for.'; return;
    }
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const apply = (source) => addSavingsUse(source, { date: todayIso(), todayIso: todayIso(), cents, why, nowIso: new Date().toISOString(), id });
    if (apply(choresOf(store)).error) { app.querySelector('[data-money-savings-status]').textContent = 'Type how much and what it was for.'; return; }
    let failed = false;
    persist((latest) => { const result = apply(choresOf(latest)); if (result.error) { failed = true; return latest; } return withChores(latest, () => result); });
    renderKeepingMoneyDrafts(PAGE_DRAFT);
    app.querySelector('[data-money-savings-status]').textContent = failed ? 'Type how much and what it was for.' : 'Sent to a grown-up.';
    return;
  }
  if (action === 'money-savings-remove' && route.screen === 'money') {
    if (moneyMonth !== monthKey(todayIso())) return;
    const apply = (source) => removeSavingsUse(source, button.dataset.id, { todayIso: todayIso() });
    if (apply(choresOf(store)).error) return;
    persist((latest) => { const result = apply(choresOf(latest)); return result.error ? latest : withChores(latest, () => result); });
    renderKeepingMoneyDrafts([...PAGE_DRAFT, ...SAVINGS_DRAFT]); return;
  }
  if (action === 'chore-day' && route.screen === 'chores') {
    const date = button.dataset.date;
    if (!weekDates(weekMonday(todayIso())).includes(date) || date > todayIso()) return;
    choreDay = date;
    choreMessage = '';
    render();
    return;
  }
  if ((action === 'chore-add' || action === 'chore-add-other' || action === 'chore-remove') && route.screen === 'chores') {
    const current = todayIso();
    if (choreDay !== current || button.dataset.date !== current) return;
    const otherName = action === 'chore-add-other' ? app.querySelector('[data-chore-other]')?.value : undefined;
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const apply = (chores) => action === 'chore-remove'
      ? removeEntry(chores, button.dataset.id, { by: 'kid', todayIso: current })
      : addEntry(chores, { track: store.track, date: button.dataset.date, todayIso: current,
        jobId: action === 'chore-add-other' ? 'other' : button.dataset.job, otherName, by: 'kid', nowIso: new Date().toISOString(), id });
    const checked = apply(choresOf(store));
    if (checked.error) { choreMessage = KID_CHORE_ERROR; render(); return; }
    let writeError = '';
    persist((s) => {
      const result = apply(choresOf(s));
      if (result.error) { writeError = KID_CHORE_ERROR; return s; }
      return withChores(s, () => result);
    });
    choreMessage = writeError;
    render();
    return;
  }
  if (action === 'prev-sheet' || action === 'next-sheet') {
    route.sheetIndex += action === 'prev-sheet' ? -1 : 1;
    render();
    showFirstCelebration();
    return;
  }
  if (action === 'set-mode') {
    if (button.dataset.mode === 'draw') closeAllScratch();
    setSheetMode(button.dataset.mode);
    return;
  }
  if (action === 'scratch-toggle' || action === 'scratch-tool' || action === 'scratch-clear') {
    if (route.screen !== 'sheet') return;
    const week = currentWeek(DAILY_WORK, store.track, todayIso());
    const sheet = week && sheetsForDay(week, route.dayKey)[route.sheetIndex];
    const box = button.closest('[data-scratch-id]');
    const problem = box?.dataset.scratchId;
    const key = sheet && scratchDrawingKey(sheet.id, problem);
    if (!key || !['math', 'word-problems'].includes(sheet.subject)) return;
    const panel = box.querySelector('.cqd-scratch-panel');
    if (action === 'scratch-toggle') {
      const openKey = scratchKey(week.id, route.dayKey, sheet.id, problem);
      if (panel.hidden) {
        setSheetMode('type');
        panel.hidden = false;
        openScratch.add(openKey);
        app.querySelector('.cqd-sheet-stage')?.classList.add('has-scratch-open');
        button.setAttribute('aria-expanded', 'true');
        button.textContent = 'Scratch paper';
        setupScratch(panel, week, sheet);
      } else {
        closeScratchBox(box, week, sheet);
      }
      return;
    }
    const controller = scratchControllers.get(problem);
    if (!controller) return;
    if (action === 'scratch-clear') { controller.clear(); return; }
    const tool = button.dataset.scratchTool;
    if (tool !== 'pen' && tool !== 'eraser') return;
    controller.setTool(tool);
    panel.querySelectorAll('[data-action="scratch-tool"]').forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
    return;
  }
  if (action === 'set-tool') {
    const tool = button.dataset.tool;
    if (!drawingController || (tool !== 'pen' && tool !== 'eraser')) return;
    closeAllScratch();
    drawingController.setTool(tool);
    app.querySelectorAll('.cqd-tool-btn').forEach((choice) => {
      const active = choice.dataset.tool === tool;
      choice.classList.toggle('is-active', active);
      choice.setAttribute('aria-pressed', String(active));
    });
    setSheetMode('draw');
    return;
  }
  if (action === 'clear-drawing') {
    closeAllScratch();
    if (drawingController) drawingController.clear();
    return;
  }
  if (action === 'open-payday') {
    detachDrawing();
    paydayAsk = false;
    paydayDoneId = null;
    route = { screen: 'payday', dayKey: null, sheetIndex: 0 };
    render();
    return;
  }
  if (action.indexOf('payday-') === 0) { handlePayday(button, action); return; }
  if (action === 'open-verse') {
    if (!renderVerseScreen(store, todayIso())) return;
    route = { screen: 'verse', dayKey: null, sheetIndex: 0 };
    render('open-verse');
    return;
  }
  if (action === 'prev-month' || action === 'next-month') {
    const delta = action === 'prev-month' ? -1 : 1;
    const next = new Date(Date.UTC(viewedMonth.year, viewedMonth.month + delta, 1));
    const monthsFromToday = (next.getUTCFullYear() - today.getFullYear()) * 12 + (next.getUTCMonth() - today.getMonth());
    if (monthsFromToday < -MIN_MONTHS_BACK || monthsFromToday > MAX_MONTHS_FORWARD) return;
    viewedMonth = { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    render();
    return;
  }

  if (action.indexOf('daily-parent-') === 0) {
    if (action === 'daily-parent-money-plan-dismiss') { persist((s) => dismissMoneyPlanReminder(s, new Date().toISOString())); render(); return; }
    if (action === 'daily-parent-open') { detachDrawing(); parentSession += 1; parentState = createParentState(); parentState.open = true; route = { screen: 'parent', dayKey: null, sheetIndex: 0 }; render(); return; }
    if (action === 'daily-parent-exit') { parentSession += 1; parentState = createParentState(); route = { screen: 'calendar', dayKey: null, sheetIndex: 0 }; render(); return; }
    if (action === 'daily-parent-lock') { parentSession += 1; persist((s) => lockParent(s)); parentState = createParentState(); route = { screen: 'calendar', dayKey: null, sheetIndex: 0 }; render(); return; }
    if (action === 'daily-parent-set-pin') {
      if (pinPending) return;
      const pin = app.querySelector('[data-parent-pin="new"]');
      const again = app.querySelector('[data-parent-pin="again"]');
      const session = parentSession;
      pinPending = true;
      setDailyParentPin(store, pin ? pin.value : '', again ? again.value : '').then((result) => {
        if (result.store.parent !== store.parent) persist((s) => ({ ...s, parent: result.store.parent }));
        pinPending = false;
        if (session !== parentSession || route.screen !== 'parent') return;
        parentState.pinMessage = result.message;
        render();
      });
      return;
    }
    if (action === 'daily-parent-enter-pin') {
      if (pinPending) return;
      const pin = app.querySelector('[data-parent-pin="enter"]');
      const session = parentSession;
      pinPending = true;
      checkDailyParentPin(store, pin ? pin.value : '').then((result) => {
        if (result.store.parent !== store.parent) persist((s) => ({ ...s, parent: result.store.parent }));
        pinPending = false;
        if (session !== parentSession || route.screen !== 'parent') return;
        parentState.pinMessage = result.message;
        render();
      });
      return;
    }
    if (action === 'daily-parent-forgot') { parentState.resetting = true; parentState.pinMessage = ''; render(); return; }
    if (action === 'daily-parent-reset-back') { parentState.resetting = false; parentState.pinMessage = ''; render(); return; }
    if (action === 'daily-parent-reset') {
      // Clears only the PIN (and a lockout). Answers, grades and drawings are untouched; the reset is logged and shown in Parent Mode.
      const phrase = app.querySelector('[data-parent-pin="phrase"]');
      if (!phrase || phrase.value.trim().replace(/\s+/g, ' ').toUpperCase() !== RESET_PHRASE) { parentState.pinMessage = `Type ${RESET_PHRASE} exactly, then tap Reset PIN.`; render(); return; }
      persist((s) => resetParentPin(s));
      parentState.resetting = false;
      parentState.pinMessage = 'The PIN is cleared. Choose a new 4-digit PIN.';
      render();
      return;
    }
    if (action === 'daily-parent-day') { parentState.selectedDay = button.dataset.day; parentState.saveMessage = ''; render(); return; }
    if (action === 'daily-parent-grade') {
      const key = button.dataset.gradeKey;
      app.querySelectorAll(`[data-grade-key="${key}"]`).forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
      return;
    }
    if (action === 'daily-parent-save') {
      const choices = {};
      app.querySelectorAll('[data-action="daily-parent-grade"][aria-pressed="true"]').forEach((choice) => { choices[choice.dataset.gradeKey] = choice.dataset.choice; });
      persist((s) => gradeDailyWork(s, button.dataset.week, button.dataset.day, choices, new Date().toISOString()));
      parentState.saveMessage = saveSummary(store, button.dataset.week, button.dataset.day);
      render();
      return;
    }
    return;
  }

  if (action === 'daily-block-reveal') {
    const data = { week: button.dataset.week, day: button.dataset.day, sheet: button.dataset.sheet, item: button.dataset.item };
    const item = itemMeta(DAILY_WORK, store.track, data);
    if (!item || item.help !== 'demand') return;
    revealedBlocks.add(revealKey(data.week, data.day, data.sheet, data.item));
    render();
    const first = app.querySelector(`.cqd-block-bar [data-item="${CSS.escape(data.item)}"]`);
    if (first) first.focus({ preventScroll: true });
    return;
  }

  if (action === 'daily-block-fill') {
    // The block count comes from the authored problem, never from the DOM, so a tampered attribute
    // can't store a nonsense fill.
    const data = { week: button.dataset.week, day: button.dataset.day, sheet: button.dataset.sheet, item: button.dataset.item };
    const item = itemMeta(DAILY_WORK, store.track, data);
    const plan = item && blockPlan(item.part, item.whole, item.perItem === true);
    if (!plan) return;
    const next = nextFill(blockFillFor(store, data.week, data.day, data.sheet, data.item), Number(button.dataset.block), plan.count);
    persist((s) => setBlockFill(s, data.week, data.day, data.sheet, data.item, next));
    render();
    return;
  }

  if (action.indexOf('daily-') === 0) {
    // daily-check uses this same persist path as daily-scale; updateDailyWork reads its current value.
    const data = { week: button.dataset.week, day: button.dataset.day, sheet: button.dataset.sheet, item: button.dataset.item, index: button.dataset.index, denom: button.dataset.denom };
    if (action === 'daily-submit' && !dayReadyForSubmit()) return;
    const value = action === 'daily-word' ? button.dataset.word : (action === 'daily-scale' || action === 'daily-choice') ? button.dataset.value : null;
    persist((s) => applyDailyAction(s, action, data, value, new Date().toISOString()));
    render();
  }
}

function dayReadyForSubmit() {
  const week = currentWeek(DAILY_WORK, store.track, todayIso());
  if (!week || !route.dayKey) return false;
  const sheets = sheetsForDay(week, route.dayKey);
  return sheets.length > 0 && dayReady(storedDay(store, week.id, route.dayKey), sheets);
}

function onInput(event) {
  const input = event.target.closest('[data-action="daily-input"]');
  if (!input || !app.contains(input)) return;
  if (input.dataset.kind === 'box') {
    // Strip non-digits (pasted text, stray symbols) and cap at 5 digits, keeping the caret where the boy was typing.
    const raw = input.value;
    const clean = raw.replace(/\D/g, '').slice(0, 5);
    if (clean !== raw) {
      const caret = typeof input.selectionStart === 'number' ? Math.min(raw.slice(0, input.selectionStart).replace(/\D/g, '').length, clean.length) : clean.length;
      input.value = clean;
      if (input.setSelectionRange) input.setSelectionRange(caret, caret);
    }
  }
  const data = { week: input.dataset.week, day: input.dataset.day, sheet: input.dataset.sheet, item: input.dataset.item, index: input.dataset.index };
  persist((s) => applyDailyAction(s, 'daily-input', data, input.value, new Date().toISOString()));
  const submit = app.querySelector('[data-action="daily-submit"]');
  if (submit) submit.disabled = !dayReadyForSubmit();
}

// The percent grid is one big interactive surface, not 100 separate buttons (see sheet-view.js's
// percentGridItem) — a tap anywhere sets the shaded count from its row/col position. Kept as its
// own listener rather than folded into onClick since it isn't a button and reads coordinates, not
// a dataset value.
function onGridClick(event) {
  const grid = event.target.closest('.cqd-percent-grid');
  if (!grid || !app.contains(grid)) return;
  const rect = grid.getBoundingClientRect();
  const col = Math.min(9, Math.max(0, Math.floor((event.clientX - rect.left) / (rect.width / 10))));
  const row = Math.min(9, Math.max(0, Math.floor((event.clientY - rect.top) / (rect.height / 10))));
  const count = row * 10 + col + 1;
  const data = { week: grid.dataset.week, day: grid.dataset.day, sheet: grid.dataset.sheet, item: grid.dataset.item };
  persist((s) => applyDailyAction(s, 'daily-percent-set', data, count, new Date().toISOString()));
  render();
}

// Safari can adjust the visual viewport again after focus when the keyboard opens. Keep the
// focused answer below the sticky tools in both the initial focus and that later resize.
function keepFocusedAnswerVisible() {
  const field = document.activeElement;
  if (!field || !field.matches('.cqd-sheet-stage input, .cqd-sheet-stage textarea') || !app.contains(field)) return;
  const toolbar = app.querySelector('.cqd-drawing-toolbar');
  if (!toolbar) return;
  const overlap = toolbar.getBoundingClientRect().bottom + 12 - field.getBoundingClientRect().top;
  if (overlap > 0) window.scrollBy(0, -overlap);
}

function checkFocusedAnswer() { requestAnimationFrame(keepFocusedAnswerVisible); }

// Another tab (or this one, restored from the background) may have saved answers meanwhile. Nothing is
// ever lost either way, because writes merge onto the latest saved copy; this just keeps the screen current.
// The sheet screen is left alone so a refresh never steals focus from an answer being typed.
function refreshScreen() {
  if (route.screen === 'calendar') render();
  else syncStore();
}
window.addEventListener('storage', refreshScreen);
window.addEventListener('pageshow', (event) => { if (event.persisted) refreshScreen(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { showStaleAlert(); refreshScreen(); }
  else if (!saveOk) persist((s) => s); // one more try to save anything typed while storage was full
});
showStaleAlert();
// Ask Safari not to clear this site's saved answers when the iPad is short on space (best effort).
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* optional */ }

// Enter in a Payday Helper answer box presses that screen's main button.
app.addEventListener('keydown', (event) => {
  if (openCelebrationMessage) {
    if (event.key === 'Escape') { event.preventDefault(); closeCelebration(); }
    else if (event.key === 'Tab') { event.preventDefault(); app.querySelector('[data-action="close-celebration"]')?.focus(); }
    return;
  }
  if (event.key !== 'Enter' || !event.target.matches || !event.target.matches('[data-payday-input]')) return;
  event.preventDefault();
  const main = app.querySelector('.pd-actions .cqd-primary[data-action]');
  if (main) handlePayday(main, main.dataset.action);
});
app.addEventListener('click', onClick);
app.addEventListener('change', (event) => {
  const input = event.target;
  if (!input.matches?.('[data-job-price]') || route.screen !== 'parent' || parentState.view !== 'chores'
    || parentState.choresView !== 'jobs' || !parentUnlocked(store, Date.now())) return;
  const cents = chorePrice(input.value);
  if (cents === null) { parentState.choreMessage = 'Enter a price from $0 to $1000.'; render(); return; }
  writeParentChores((chores) => setJobPrice(chores, input.dataset.jobPrice, cents), 'Price saved for future jobs.');
});
app.addEventListener('click', onGridClick);
app.addEventListener('input', onInput);
app.addEventListener('focusin', checkFocusedAnswer);
if (globalThis.visualViewport) globalThis.visualViewport.addEventListener('resize', checkFocusedAnswer);
render();
