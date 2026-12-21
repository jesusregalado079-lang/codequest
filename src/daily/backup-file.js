import { normalize, mergeDailyWork } from './store.js';
import { isValidIso } from '../cq/iso.js';

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const trackName = (track) => track === 'guided' ? 'younger' : 'older';
export { trackName };

export function answerCount(dailyWork) {
  let answers = 0;
  for (const week of Object.values(dailyWork.weeks || {}))
    for (const day of Object.values(week.days || {}))
      for (const sheet of Object.values(day.sheets || {}))
        answers += Object.values(sheet.items || {}).filter((item) => item.value !== null).length;
  return answers;
}
export function weekCount(dailyWork) { return Object.keys(dailyWork.weeks || {}).length; }
// "13 answers across 1 week" with the right singular and plural.
export function countText(dailyWork) {
  const answers = answerCount(dailyWork); const weeks = weekCount(dailyWork);
  return `${answers} ${answers === 1 ? 'answer' : 'answers'} across ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
}

export function buildBackupFile(store, savedAt, origin) {
  const core = normalize(store, { ink: false });
  if (!isValidIso(savedAt) || !['guided', 'standard'].includes(core.track)) throw new Error('Cannot make a backup file.');
  return { format: 'codequest-daily-backup', version: 1, savedAt, origin: String(origin || ''),
    contentLevel: core.contentLevel || 0, track: core.track, dailyWork: core.dailyWork,
    history: core.history, blockFills: core.blockFills,
    ...(Object.hasOwn(core, 'chores') ? { chores: core.chores } : {}),
    ...(Object.hasOwn(store, 'payday') ? { payday: core.payday } : {}) };
}

export function validateBackupFile(raw) {
  if (!object(raw) || raw.format !== 'codequest-daily-backup' || raw.version !== 1
    || !isValidIso(raw.savedAt) || !['guided', 'standard'].includes(raw.track)
    || !object(raw.dailyWork) || !object(raw.dailyWork.weeks)
    || !object(raw.history) || !object(raw.blockFills)
    || !Number.isInteger(raw.contentLevel) || raw.contentLevel < 0
    || typeof raw.origin !== 'string'
    || (Object.hasOwn(raw, 'chores') && !object(raw.chores))
    || (Object.hasOwn(raw, 'payday') && !object(raw.payday))) return null;
  const core = normalize(raw, { ink: false });
  return { ...raw, track: core.track, dailyWork: core.dailyWork, history: core.history,
    blockFills: core.blockFills, ...(Object.hasOwn(raw, 'chores') ? { chores: core.chores } : {}),
    ...(Object.hasOwn(raw, 'payday') ? { payday: core.payday } : {}) };
}

function addAbsent(current, incoming) {
  const out = { ...current };
  for (const [key, value] of Object.entries(incoming)) if (!Object.hasOwn(out, key)) out[key] = value;
  return out;
}

export function restoreBackupFile(current, file) {
  const valid = validateBackupFile(file);
  if (!valid) return null;
  const core = normalize(current);
  return { ...core, track: core.track || valid.track,
    dailyWork: mergeDailyWork(core.dailyWork, valid.dailyWork),
    history: addAbsent(core.history, valid.history),
    blockFills: addAbsent(core.blockFills, valid.blockFills),
    ...(valid.chores ? { chores: core.chores ? { ...core.chores, jobs: { overrides: addAbsent(core.chores.jobs.overrides, valid.chores.jobs.overrides), custom: [...core.chores.jobs.custom, ...valid.chores.jobs.custom.filter((job) => !core.chores.jobs.custom.some((old) => old.id === job.id))] }, entries: addAbsent(core.chores.entries, valid.chores.entries), paid: addAbsent(core.chores.paid, valid.chores.paid), math: addAbsent(core.chores.math, valid.chores.math), savingsUsed: addAbsent(core.chores.savingsUsed, valid.chores.savingsUsed), months: addAbsent(core.chores.months, valid.chores.months) } : valid.chores } : {}),
    ...(valid.payday ? { payday: { ...core.payday, sessions: [...core.payday.sessions, ...valid.payday.sessions.filter((session) => !core.payday.sessions.some((old) => old.id === session.id))] } } : {}) };
}
