// Storage for the dedicated Daily Work page — its own localStorage key, deliberately separate from
// codequest-v1 (the PC hub's profile store). Not because the two could ever collide (this page lives
// on a different device entirely) but so opening the PC app's own pages on the same iPad browser,
// if that ever happens, never reads or writes the wrong blob. This is a small, standalone store: no
// profiles, no gear, no lessons — just which boy's content this iPad shows, the parent PIN, the
// dailyWork answer state (using state.js normalization), and each sheet's saved drawing.
import { CONTENT_LEVEL, emptyDailyWorkState, normalizeDailyWork } from '../cq/daily-work/state.js';
import { isValidDay, isValidIso } from '../cq/iso.js';
import { emptyPayday, normalizePayday } from '../payday/state.js';
import { emptyChores, normalizeChores } from './chores.js';

const KEY = 'codequest-daily-v1';
export const BACKUP_KEY = 'codequest-daily-backup-v1';
const level = (value) => Number.isInteger(value) && value >= 0 ? value : 0;
export function savedContentLevel() {
  try { return level(JSON.parse(localStorage.getItem(KEY))?.contentLevel); } catch { return 0; }
}
// Drawings live under their own key. Answers (KEY) are small and must ALWAYS save; ink is big scratch
// work and best-effort. localStorage's ~5MB is shared per origin (Safari counts UTF-16, so roughly half
// that in characters), so ink is budgeted and is the first thing dropped when space runs out.
const INK_KEY = 'codequest-daily-ink-v1';
const TRACKS = ['guided', 'standard'];
const MAX_DRAWING_CHARS = 900000; // hard ceiling when reading a saved drawing back
export const MAX_SCRATCH_CHARS = 120000;
const INK_BUDGET = 1000000; // total characters of drawings kept on disk, across every sheet

const object = (value) => value && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) ? value : {};
const safeKey = (value) => typeof value === 'string' && value.length > 0 && value.length <= 100
  && value !== '__proto__' && value !== 'constructor' && value !== 'prototype';
const isScratchKey = (value) => /~s~[a-z0-9][a-z0-9-]*$/.test(value);
export function scratchDrawingKey(sheetId, problemId) {
  if (!safeKey(sheetId) || !safeKey(problemId) || !/^[a-z0-9-]+$/.test(problemId)) return null;
  const key = `${sheetId}~s~${problemId}`;
  return safeKey(key) ? key : null;
}

function defaultParent() {
  return { pinHash: null, pinSalt: null, failCount: 0, lockUntil: 0, unlockedUntil: 0, resets: [] };
}

function normalizeParent(value) {
  const p = object(value);
  return {
    pinHash: typeof p.pinHash === 'string' ? p.pinHash : null,
    pinSalt: typeof p.pinSalt === 'string' ? p.pinSalt : null,
    failCount: Number.isInteger(p.failCount) && p.failCount >= 0 ? p.failCount : 0,
    lockUntil: Number.isFinite(p.lockUntil) && p.lockUntil > 0 ? p.lockUntil : 0,
    unlockedUntil: Number.isFinite(p.unlockedUntil) && p.unlockedUntil > 0 ? p.unlockedUntil : 0,
    resets: Array.isArray(p.resets) ? p.resets.filter((t) => typeof t === 'string').slice(-10) : [],
  };
}

// One drawing per (week, day, sheet): a data: URL string, or null once cleared. Same defensive
// shape-rebuilding as state.js's own normalizer — never trust nested localStorage content blindly.
function normalizeDrawings(value) {
  const source = object(value);
  const weeks = {};
  Object.keys(source).forEach((weekId) => {
    if (!safeKey(weekId)) return;
    const days = {};
    const sourceDays = object(source[weekId]);
    Object.keys(sourceDays).forEach((dayKey) => {
      if (!safeKey(dayKey)) return;
      const sheets = {};
      const sourceSheets = object(sourceDays[dayKey]);
      Object.keys(sourceSheets).forEach((sheetId) => {
        if (!safeKey(sheetId)) return;
        const v = sourceSheets[sheetId];
        if (typeof v === 'string' && v.startsWith('data:image/') && v.length <= (isScratchKey(sheetId) ? MAX_SCRATCH_CHARS : MAX_DRAWING_CHARS)) sheets[sheetId] = v;
      });
      if (Object.keys(sheets).length) days[dayKey] = sheets;
    });
    if (Object.keys(days).length) weeks[weekId] = days;
  });
  return weeks;
}

// A day's status, snapshotted under its real calendar date the moment it was last computed from
// LIVE content — independent of `dailyWork`, and deliberately not read through state.js's
// normalizeDailyWork(), which drops older stored weeks absent from CURRENT content.js
// (content genuinely gets replaced month to month, see doc §0a "Calendar history"). Without this
// separate snapshot, "go back and see what they did" would silently break the moment a month's
// content rotates out, since the underlying per-item answers for that week get garbage-collected
// by design. This only ever stores a coarse status + which week/day produced it, never item-level
// answers — plenty for a calendar to color a past day in, not a way to review the actual work.
const HISTORY_STATUSES = ['not-started', 'in-progress', 'awaiting-check', 'needs-fixes', 'complete'];
const MAX_HISTORY_ENTRIES = 400; // ~18 months of weekdays; oldest entries drop first past this

function normalizeHistory(value) {
  const source = object(value);
  const entries = Object.keys(source).filter(isValidDay).map((iso) => {
    const entry = object(source[iso]);
    return {
      iso,
      status: HISTORY_STATUSES.includes(entry.status) ? entry.status : null,
      weekId: safeKey(entry.weekId) ? entry.weekId : null,
      dayKey: safeKey(entry.dayKey) ? entry.dayKey : null,
      updatedAt: isValidIsoStamp(entry.updatedAt) ? entry.updatedAt : iso,
    };
  }).filter((entry) => entry.status && entry.weekId && entry.dayKey);
  entries.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const history = {};
  entries.slice(0, MAX_HISTORY_ENTRIES).forEach((entry) => { history[entry.iso] = entry; });
  return history;
}

// Which blocks a kid has tapped on a percent problem's block bar — visual working-out only, never
// the graded answer (that's the number he types, kept in dailyWork). Its own bucket so a re-render or
// reload doesn't lose his picture, without touching the shared per-item answer shape. Keyed
// week -> day -> sheet -> item -> how many blocks (0..MAX_BLOCK_FILL) are filled, left to right.
const MAX_BLOCK_FILL = 50;

function normalizeBlockFills(value) {
  const weeks = {};
  const source = object(value);
  Object.keys(source).forEach((weekId) => {
    if (!safeKey(weekId)) return;
    const days = {};
    const sourceDays = object(source[weekId]);
    Object.keys(sourceDays).forEach((dayKey) => {
      if (!safeKey(dayKey)) return;
      const sheets = {};
      const sourceSheets = object(sourceDays[dayKey]);
      Object.keys(sourceSheets).forEach((sheetId) => {
        if (!safeKey(sheetId)) return;
        const items = {};
        const sourceItems = object(sourceSheets[sheetId]);
        Object.keys(sourceItems).forEach((itemId) => {
          const n = sourceItems[itemId];
          if (safeKey(itemId) && Number.isInteger(n) && n > 0 && n <= MAX_BLOCK_FILL) items[itemId] = n;
        });
        if (Object.keys(items).length) sheets[sheetId] = items;
      });
      if (Object.keys(sheets).length) days[dayKey] = sheets;
    });
    if (Object.keys(days).length) weeks[weekId] = days;
  });
  return weeks;
}

export function blockFillFor(store, weekId, dayKey, sheetId, itemId) {
  const n = ((((object(store.blockFills)[weekId] || {})[dayKey] || {})[sheetId] || {})[itemId]);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

// Returns a new store with one item's filled-block count set (0 removes it).
export function setBlockFill(store, weekId, dayKey, sheetId, itemId, count) {
  // Copies only blockFills: cloning the whole store would also copy every saved drawing on each tap.
  const next = { ...store, blockFills: JSON.parse(JSON.stringify(object(store.blockFills))) };
  const weeks = next.blockFills;
  const days = weeks[weekId] || (weeks[weekId] = {});
  const sheets = days[dayKey] || (days[dayKey] = {});
  const items = sheets[sheetId] || (sheets[sheetId] = {});
  if (Number.isInteger(count) && count > 0) items[itemId] = Math.min(count, MAX_BLOCK_FILL);
  else delete items[itemId];
  return next;
}

export function emptyStore() {
  return { track: null, parent: defaultParent(), dailyWork: emptyDailyWorkState(), drawings: {}, history: {}, blockFills: {}, payday: emptyPayday() };
}

function celebrationKey(track, id) {
  return TRACKS.includes(track) && typeof id === 'string' && /^[a-z0-9-]{1,80}$/.test(id) ? `${track}:${id}` : null;
}

function normalizeCelebrationsSeen(value) {
  const seen = {};
  const source = object(value);
  Object.keys(source).forEach((key) => {
    const separator = key.indexOf(':');
    if (separator < 0 || celebrationKey(key.slice(0, separator), key.slice(separator + 1)) !== key) return;
    if (isValidIsoStamp(source[key])) seen[key] = source[key];
  });
  return seen;
}

export function celebrationSeen(store, track, id) {
  const key = celebrationKey(track, id);
  return !!(key && normalizeCelebrationsSeen(store.celebrationsSeen)[key]);
}

export function markCelebrationSeen(store, track, id, nowIso) {
  const key = celebrationKey(track, id);
  if (!key || !isValidIsoStamp(nowIso)) return store;
  return { ...store, celebrationsSeen: { ...normalizeCelebrationsSeen(store.celebrationsSeen), [key]: nowIso } };
}

export function moneyPlanReminderDismissed(store) { return !!normalizeReminders(store?.reminders).moneyPlan2027?.dismissedAt; }
export function dismissMoneyPlanReminder(store, nowIso) {
  if (!isValidIsoStamp(nowIso)) return store;
  return { ...store, reminders: { ...normalizeReminders(store.reminders), moneyPlan2027: { dismissedAt: nowIso } } };
}
function normalizeReminders(value) {
  const at = object(object(value).moneyPlan2027).dismissedAt;
  return isValidIsoStamp(at) ? { moneyPlan2027: { dismissedAt: at } } : {};
}

function normalizeRecoveries(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => entry && typeof entry === 'object' && isValidIsoStamp(entry.at) && Array.isArray(entry.weeks))
    .map((entry) => ({ at: entry.at, weeks: [...new Set(entry.weeks.filter((id) => typeof id === 'string' && /^week-\d+$/.test(id)))].slice(0, 8) }))
    .filter((entry) => entry.weeks.length).slice(-5);
}

export function normalize(value, { ink = true } = {}) {
  const s = object(value);
  const dailyWork = normalizeDailyWork(s.dailyWork);
  // The shared normalizer knows authored fill-blank keys, but box lines are added by later weeks.
  // Preserve only their strict numeric-id, five/nine-string shape after its week/day/key checks.
  const rawWeeks = object(object(s.dailyWork).weeks);
  Object.keys(dailyWork.weeks).forEach((weekId) => {
    const rawDays = object(object(rawWeeks[weekId]).days);
    Object.keys(dailyWork.weeks[weekId].days).forEach((dayKey) => {
      const rawSheets = object(object(rawDays[dayKey]).sheets);
      const sheets = dailyWork.weeks[weekId].days[dayKey].sheets;
      Object.keys(sheets).forEach((sheetId) => {
        const rawItems = object(object(rawSheets[sheetId]).items);
        Object.keys(sheets[sheetId].items).forEach((itemId) => {
          if (!/^\d+$/.test(itemId)) return;
          const value = object(rawItems[itemId]).value;
          if (Array.isArray(value) && (value.length === 5 || value.length === 9)
            && value.every((entry) => entry === null || (typeof entry === 'string' && /^\d{0,5}$/.test(entry)))) sheets[sheetId].items[itemId].value = value.slice();
        });
      });
    });
  });
  return {
    track: TRACKS.includes(s.track) ? s.track : null,
    parent: normalizeParent(s.parent),
    dailyWork,
    drawings: ink ? normalizeDrawings(s.drawings) : {},
    history: normalizeHistory(s.history),
    blockFills: normalizeBlockFills(s.blockFills),
    payday: normalizePayday(s.payday),
    ...(Object.prototype.hasOwnProperty.call(s, 'contentLevel') ? { contentLevel: level(s.contentLevel) } : {}),
    ...(Object.prototype.hasOwnProperty.call(s, 'recoveries') ? { recoveries: normalizeRecoveries(s.recoveries) } : {}),
    // Keep the exact legacy empty-store shape until a celebration has actually been recorded.
    ...(Object.prototype.hasOwnProperty.call(s, 'celebrationsSeen') ? { celebrationsSeen: normalizeCelebrationsSeen(s.celebrationsSeen) } : {}),
    // Same rule for chores: an iPad that has never logged one keeps the exact legacy store shape.
    ...(Object.prototype.hasOwnProperty.call(s, 'chores') ? { chores: normalizeChores(s.chores) } : {}),
    ...(Object.prototype.hasOwnProperty.call(s, 'reminders') ? { reminders: normalizeReminders(s.reminders) } : {}),
    ...(isValidIsoStamp(s.storageStartedAt) ? { storageStartedAt: s.storageStartedAt } : {}),
    ...(isValidIsoStamp(s.lastBackupFileAt) ? { lastBackupFileAt: s.lastBackupFileAt } : {}),
  };
}

// localStorage writes can throw (storage full, blocked, private mode). Nothing in here lets that escape:
// callers get { ok } instead, so a failed save can be shown to the user instead of silently losing work.
function trySet(key, json) {
  try { localStorage.setItem(key, json); return true; } catch { return false; }
}

// Add absent items only. A present item, including a cleared value, always wins.
export function mergeDailyWork(primary, fallback, repaired = new Set()) {
  const out = normalize({ dailyWork: primary }, { ink: false }).dailyWork;
  const other = normalize({ dailyWork: fallback }, { ink: false }).dailyWork;
  for (const [weekId, week] of Object.entries(other.weeks)) {
    if (!Object.hasOwn(out.weeks, weekId)) { out.weeks[weekId] = week; repaired.add(weekId); continue; }
    for (const [dayKey, day] of Object.entries(week.days)) {
      const days = out.weeks[weekId].days;
      if (!Object.hasOwn(days, dayKey)) { days[dayKey] = day; repaired.add(weekId); continue; }
      for (const [sheetId, sheet] of Object.entries(day.sheets)) {
        const sheets = days[dayKey].sheets;
        if (!Object.hasOwn(sheets, sheetId)) { sheets[sheetId] = sheet; repaired.add(weekId); continue; }
        for (const [itemId, item] of Object.entries(sheet.items)) {
          if (!Object.hasOwn(sheets[sheetId].items, itemId)) { sheets[sheetId].items[itemId] = item; repaired.add(weekId); }
        }
      }
    }
  }
  return out;
}

function readBackup() {
  try {
    const raw = JSON.parse(localStorage.getItem(BACKUP_KEY));
    if (!raw || typeof raw !== 'object' || !isValidIsoStamp(raw.savedAt)) return null;
    const safe = normalize(raw, { ink: false });
    return { ...safe, hasTrack: Object.hasOwn(raw, 'track'), hasParent: Object.hasOwn(raw, 'parent'), hasHistory: Object.hasOwn(raw, 'history') };
  } catch { return null; }
}

function mergeBackup(main) {
  const backup = readBackup();
  if (!backup) return main;
  const core = main || normalize(null, { ink: false });
  const repaired = new Set();
  core.dailyWork = mergeDailyWork(core.dailyWork, backup.dailyWork, repaired);
  if (!moneyPlanReminderDismissed(core) && moneyPlanReminderDismissed(backup)) { core.reminders = backup.reminders; repaired.add('week-0'); }
  if (!core.track && backup.hasTrack && backup.track) { core.track = backup.track; repaired.add('week-0'); }
  if (!core.parent.pinHash && !core.parent.resets.length && backup.hasParent && backup.parent.pinHash) { core.parent = backup.parent; repaired.add('week-0'); }
  if (!Object.keys(core.history).length && backup.hasHistory && Object.keys(backup.history).length) { core.history = backup.history; repaired.add('week-0'); }
  if (repaired.size) core.recoveries = normalizeRecoveries([...(core.recoveries || []),
    { at: new Date().toISOString(), weeks: [...repaired] }]);
  return main || repaired.size ? core : null;
}

function readMain() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return raw === null ? null : normalize(raw, { ink: false });
  } catch { return null; }
}

export function readCore() { return mergeBackup(readMain()); }

function readInk() {
  try { return normalizeDrawings(JSON.parse(localStorage.getItem(INK_KEY))); } catch { return {}; }
}

function mergeDrawings(base, top) {
  const out = {};
  [base, top].forEach((source) => Object.keys(source).forEach((weekId) => {
    out[weekId] = out[weekId] || {};
    Object.keys(source[weekId]).forEach((dayKey) => {
      out[weekId][dayKey] = { ...(out[weekId][dayKey] || {}), ...source[weekId][dayKey] };
    });
  }));
  return out;
}

const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const weekNumber = (weekId) => Number((String(weekId).match(/\d+$/) || [0])[0]);

// Oldest dates first; within a day, scratch leaves before the page drawing.
function inkEntries(drawings) {
  const entries = [];
  Object.keys(drawings).forEach((weekId) => Object.keys(drawings[weekId]).forEach((dayKey) => Object.keys(drawings[weekId][dayKey]).forEach((sheetId) => {
    entries.push({ weekId, dayKey, sheetId, url: drawings[weekId][dayKey][sheetId] });
  })));
  return entries.sort((a, b) => weekNumber(a.weekId) - weekNumber(b.weekId)
    || DAY_ORDER.indexOf(a.dayKey) - DAY_ORDER.indexOf(b.dayKey)
    || Number(isScratchKey(b.sheetId)) - Number(isScratchKey(a.sheetId))
    || (a.sheetId < b.sheetId ? -1 : 1));
}

// Drawings trimmed to INK_BUDGET, oldest first, protecting keys named by `keep`.
function fitInk(drawings, keep) {
  const entries = inkEntries(drawings);
  let total = entries.reduce((sum, entry) => sum + entry.url.length, 0);
  const isKept = (entry) => keep && entry.weekId === keep[0] && entry.dayKey === keep[1]
    && (entry.sheetId === keep[2] || entry.sheetId === keep[3]);
  const dropped = new Set();
  for (const entry of entries) {
    if (total <= INK_BUDGET) break;
    if (isKept(entry)) continue;
    dropped.add(entry);
    total -= entry.url.length;
  }
  const fitted = {};
  entries.forEach((entry) => {
    if (dropped.has(entry)) return;
    fitted[entry.weekId] = fitted[entry.weekId] || {};
    fitted[entry.weekId][entry.dayKey] = fitted[entry.weekId][entry.dayKey] || {};
    fitted[entry.weekId][entry.dayKey][entry.sheetId] = entry.url;
  });
  return fitted;
}

// Saves everything except drawings: track, PIN state, every answer, grades, history, block fills. Small,
// so it should always fit. If storage is full, the saved drawings are dropped to make room (answers
// matter more than scratch work) and the write is retried once. Never throws.
export function saveCore(store) {
  if (savedContentLevel() > CONTENT_LEVEL) return { ok: false, stale: true, evictedInk: false };
  const previous = readMain();
  const normalized = normalize({ ...store, contentLevel: Math.max(CONTENT_LEVEL, previous?.contentLevel || 0) }, { ink: false });
  const { drawings, ...core } = normalized;
  const firstSave = !core.storageStartedAt;
  if (firstSave) core.storageStartedAt = new Date().toISOString();
  const json = JSON.stringify(core);
  let evictedInk = false;
  let ok = trySet(KEY, json);
  if (!ok) {
    let ink = null;
    try { ink = localStorage.getItem(INK_KEY); if (ink !== null) localStorage.removeItem(INK_KEY); } catch { /* best effort */ }
    evictedInk = ink !== null;
    ok = trySet(KEY, json);
    if (!ok && ink !== null) trySet(INK_KEY, ink);
  }
  if (ok) {
    unsaved.clear();
    const old = readBackup();
    const backup = { savedAt: new Date().toISOString(), contentLevel: core.contentLevel,
      dailyWork: mergeDailyWork(core.dailyWork, old?.dailyWork), track: core.track ?? old?.track ?? null,
      parent: { pinHash: core.parent.resets.length ? core.parent.pinHash : core.parent.pinHash ?? old?.parent.pinHash ?? null, pinSalt: core.parent.resets.length ? core.parent.pinSalt : core.parent.pinSalt ?? old?.parent.pinSalt ?? null, resets: core.parent.resets.length ? core.parent.resets : old?.parent.resets || [] },
      history: Object.keys(core.history).length ? core.history : old?.history || {},
      ...(moneyPlanReminderDismissed(core) || moneyPlanReminderDismissed(old) ? { reminders: moneyPlanReminderDismissed(core) ? core.reminders : old.reminders } : {}) };
    trySet(BACKUP_KEY, JSON.stringify(backup));
  }
  return { ok, evictedInk };
}

// Saves drawings only, trimmed to a fixed budget. Best-effort: returns { ok:false } rather than throwing.
export function saveInk(store, keep = null) {
  if (savedContentLevel() > CONTENT_LEVEL) return { ok: false, stale: true };
  return { ok: trySet(INK_KEY, JSON.stringify(fitInk(normalizeDrawings(store.drawings), keep))) };
}

export function save(store) {
  const core = saveCore(store);
  const ink = core.stale ? null : saveInk(store);
  return { ok: core.ok, evictedInk: core.evictedInk, inkOk: ink?.ok ?? false };
}

// Edits whose save failed (storage full or blocked) exist only in this page's memory. Until a save works they
// must beat the older saved copy, or the next refresh or save would quietly throw them away: an answer typed
// during a failed save would vanish, and an answer the child cleared would come back.
const unsaved = new Map();

function noteUnsaved(saved, wanted) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [w, week] of Object.entries(wanted.weeks)) for (const [d, day] of Object.entries(week.days)) {
    const savedDay = saved.weeks[w]?.days[d];
    if (!savedDay || savedDay.submittedAt !== day.submittedAt) unsaved.set(`${w}|${d}||`, { w, d, submittedAt: day.submittedAt });
    for (const [sh, sheet] of Object.entries(day.sheets)) for (const [i, item] of Object.entries(sheet.items)) {
      if (!same(savedDay?.sheets[sh]?.items[i], item)) unsaved.set(`${w}|${d}|${sh}|${i}`, { w, d, sh, i, item });
    }
  }
}

function overlayUnsaved(dailyWork) {
  for (const entry of unsaved.values()) {
    const day = dailyWork.weeks[entry.w]?.days[entry.d];
    if (!day) continue; // a whole missing day is added from memory by the add-only merge
    if (entry.item === undefined) { day.submittedAt = entry.submittedAt; continue; }
    const items = day.sheets[entry.sh]?.items;
    if (items) items[entry.i] = { ...entry.item };
  }
  return dailyWork;
}

// The latest readable main wins conflicts. Memory contributes only absent answers.
export function commit(current, change, { core = true, ink = false, keep = null } = {}) {
  const main = readMain();
  if (level(main?.contentLevel) > CONTENT_LEVEL) {
    return { store: current, core: { ok: false, stale: true, evictedInk: false }, ink: null };
  }
  const latest = mergeBackup(main);
  const base = latest ? { ...latest,
    dailyWork: overlayUnsaved(mergeDailyWork(latest.dailyWork, current.dailyWork)),
    track: latest.track ?? current.track,
    parent: !latest.parent.pinHash && current.parent?.pinHash ? current.parent : latest.parent,
    drawings: current.drawings } : current;
  const changed = change(base);
  const next = { ...changed, track: changed.track ?? current.track ?? latest?.track };
  const result = { store: next, core: null, ink: null };
  if (core) result.core = saveCore(next);
  if (result.core?.stale) return { store: current, core: result.core, ink: null };
  if (result.core && !result.core.ok) noteUnsaved(latest?.dailyWork ?? normalize(null, { ink: false }).dailyWork, next.dailyWork);
  if (ink) result.ink = saveInk(next, keep);
  return result;
}

export function refreshed(current) {
  const latest = readCore();
  return latest ? { ...latest, track: latest.track ?? current.track,
    parent: !latest.parent.pinHash && current.parent?.pinHash ? current.parent : latest.parent,
    dailyWork: overlayUnsaved(mergeDailyWork(latest.dailyWork, current.dailyWork)), drawings: current.drawings } : null;
}

// Records (or overwrites) one day's status snapshot. Call this whenever a day's status is computed
// from live content — safe to call every time the calendar renders; it's just an upsert keyed by
// the real date, not an append log.
export function snapshotHistory(store, iso, weekId, dayKey, status) {
  if (!isValidDay(iso) || !HISTORY_STATUSES.includes(status)) return store;
  const next = { ...store, history: { ...object(store.history) } };
  next.history[iso] = { iso, status, weekId, dayKey, updatedAt: new Date().toISOString() };
  return next;
}

export function historyFor(store, iso) {
  return object(store.history)[iso] || null;
}

// Reads the saved store. A store saved before drawings got their own key still has them inside the answers
// blob; those are moved across here (drawings first, so a failed copy never costs the only copy).
export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
  const core = mergeBackup(normalize(raw));
  const legacy = Object.keys(core.drawings).length > 0;
  const loaded = { ...core, drawings: legacy ? mergeDrawings(core.drawings, readInk()) : readInk() };
  if (legacy && savedContentLevel() <= CONTENT_LEVEL && saveInk(loaded).ok) saveCore(loaded);
  return loaded;
}

export function withTrack(store, track) {
  if (!TRACKS.includes(track)) throw new Error('unknown track');
  return { ...store, track };
}

export function choresOf(store) {
  return store.chores || emptyChores();
}

export function withChores(store, fn) {
  const result = fn(choresOf(store));
  if (result && result.error) throw new Error(result.error);
  return result && result.chores ? { ...store, chores: result.chores } : { ...store, chores: result };
}

export function setTrack(track) {
  const s = withTrack(load(), track);
  saveCore(s);
  return s;
}

export function drawingFor(store, weekId, dayKey, sheetId) {
  return ((object(store.drawings)[weekId] || {})[dayKey] || {})[sheetId] || null;
}

// Saves (or, with dataUrl === null, clears) one sheet's drawing without touching anything else —
// mirrors the same narrow-write discipline daily-work-ui.js's setItem() already uses for answers.
export function saveDrawing(store, weekId, dayKey, sheetId, dataUrl) {
  if (!safeKey(weekId) || !safeKey(dayKey) || !safeKey(sheetId)) return store;
  if (dataUrl && isScratchKey(sheetId) && dataUrl.length > MAX_SCRATCH_CHARS) return store;
  const weeks = { ...object(store.drawings) };
  const days = { ...object(weeks[weekId]) };
  const sheets = { ...object(days[dayKey]) };
  if (dataUrl) sheets[sheetId] = dataUrl;
  else delete sheets[sheetId];
  days[dayKey] = sheets;
  weeks[weekId] = days;
  return { ...store, drawings: weeks };
}

export function isValidIsoStamp(value) {
  return isValidIso(value);
}
