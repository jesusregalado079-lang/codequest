// Read-only storage report for the Daily Work page (opened from diag.html). It describes what this browser
// really holds for this site so a wipe can be diagnosed from facts: which keys exist, when this iPad's saved
// store was first created, what was last saved, and whether the browser's other storage (service worker caches,
// IndexedDB) is older than the page data. It never changes saved data, never shows answer text or the PIN, and
// sends nothing anywhere. Deliberately independent of store.js and the normalizer, so it still works when those
// are the thing that is broken.
import { witnessLines } from './witness.js';

const text = (value, max = 80) => String(value ?? '').replace(/\s+/g, ' ').slice(0, max);
const isStamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
const stamp = (value) => (isStamp(value) ? value : null);
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);

function parse(raw) {
  if (raw === null || raw === undefined) return { state: 'absent' };
  try { return { state: 'ok', value: JSON.parse(raw) }; } catch (error) { return { state: 'unreadable', error: text(error && error.message, 60) }; }
}

function answered(item) {
  if (!plain(item)) return false;
  const value = item.value;
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.some((entry) => entry !== null && entry !== undefined && entry !== '');
  return true;
}

// One line per week: how many answers and which days were handed in. Walks the raw JSON defensively.
function weekLines(dailyWork) {
  const weeks = plain(dailyWork) && plain(dailyWork.weeks) ? dailyWork.weeks : {};
  const ids = Object.keys(weeks).sort((a, b) => (Number(a.replace(/\D/g, '')) || 0) - (Number(b.replace(/\D/g, '')) || 0));
  if (!ids.length) return ['  weeks with saved work: none'];
  return ids.map((id) => {
    const days = plain(weeks[id]) && plain(weeks[id].days) ? weeks[id].days : {};
    let count = 0;
    const handed = [];
    Object.keys(days).forEach((day) => {
      const sheets = plain(days[day]) && plain(days[day].sheets) ? days[day].sheets : {};
      Object.values(sheets).forEach((sheet) => {
        Object.values(plain(sheet) && plain(sheet.items) ? sheet.items : {}).forEach((item) => { if (answered(item)) count += 1; });
      });
      if (plain(days[day]) && days[day].submittedAt) handed.push(`${day.slice(0, 3)} ${text(days[day].submittedAt, 16)}`);
    });
    return `  ${text(id, 20)}: ${count} answer(s)${handed.length ? `; handed in: ${handed.join(', ')}` : '; nothing handed in'}`;
  });
}

function historyLine(history) {
  const dates = plain(history) ? Object.keys(history).sort() : [];
  if (!dates.length) return '  calendar history: none';
  const latest = dates.map((d) => stamp(history[d] && history[d].updatedAt)).filter(Boolean).sort().pop();
  return `  calendar history: ${dates.length} day(s), ${dates[0]} to ${dates[dates.length - 1]}${latest ? `; last updated ${latest}` : ''}`;
}

function mainLines(label, parsed, rawLength) {
  const lines = [label];
  if (parsed.state === 'absent') return [...lines, '  NOT PRESENT'];
  if (parsed.state === 'unreadable') return [...lines, `  PRESENT BUT UNREADABLE (${rawLength} characters): ${parsed.error}`];
  const data = parsed.value;
  if (!plain(data)) return [...lines, `  present, but not an object (${typeof data})`];
  lines.push(`  size: ${rawLength} characters`);
  lines.push(`  fields: ${Object.keys(data).slice(0, 24).join(', ') || 'none'}`);
  lines.push(`  which boy: ${text(data.track) || 'not chosen'}`);
  lines.push(`  content level: ${text(data.contentLevel) || 'none'}`);
  if ('storageStartedAt' in data) lines.push(`  THIS STORAGE WAS FIRST CREATED: ${stamp(data.storageStartedAt) || 'invalid'}`);
  if ('savedAt' in data) lines.push(`  last saved: ${stamp(data.savedAt) || 'invalid'}`);
  if ('lastBackupFileAt' in data) lines.push(`  last backup file saved: ${stamp(data.lastBackupFileAt) || 'invalid'}`);
  const parent = plain(data.parent) ? data.parent : {};
  lines.push(`  parent PIN set: ${parent.pinHash ? 'yes' : 'no'}${Array.isArray(parent.resets) && parent.resets.length ? `; PIN reset at ${parent.resets.map((t) => text(t, 24)).join(', ')}` : ''}`);
  lines.push(...weekLines(data.dailyWork));
  lines.push(historyLine(data.history));
  if (Array.isArray(data.recoveries) && data.recoveries.length) {
    lines.push(`  automatic recoveries from the backup copy: ${data.recoveries.map((r) => `${text(r && r.at, 24)} (${Array.isArray(r && r.weeks) ? r.weeks.join(' ') : '?'})`).join('; ')}`);
  } else lines.push('  automatic recoveries from the backup copy: none recorded');
  return lines;
}

function keyList(ls) {
  const rows = [];
  try {
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i);
      let size = '?';
      try { size = String((ls.getItem(key) || '').length); } catch { /* unreadable */ }
      rows.push({ key: text(key, 60), size });
    }
  } catch (error) { return { error: text(error && error.message, 60), rows }; }
  return { rows };
}

function otherKeyLine(ls, row) {
  let shape = '';
  try {
    const parsed = parse(ls.getItem(row.key));
    if (parsed.state === 'ok' && plain(parsed.value)) shape = `; fields: ${Object.keys(parsed.value).slice(0, 8).join(', ')}`;
  } catch { /* skip */ }
  return `  ${row.key} (${row.size} characters)${shape}`;
}

const DAILY = ['codequest-daily-v1', 'codequest-daily-backup-v1', 'codequest-daily-ink-v1'];

// `input` is plain data gathered by diag.js, so this stays testable without a browser.
export function buildReport(input) {
  const i = input || {};
  const out = [];
  out.push('CODEQUEST STORAGE REPORT (reads the saved work, changes none of it, sends nothing)');
  out.push(`made: ${text(i.nowIso, 40)} | time zone: ${text(i.timeZone, 40)} | local time: ${text(i.localTime, 60)}`);
  out.push(`page: ${text(i.href, 120)}`);
  out.push(`opened as: ${i.standalone ? 'HOME SCREEN APP' : 'normal browser tab (or private tab, see below)'}`);
  out.push(`browser: ${text(i.userAgent, 140)}`);
  out.push(`cookies allowed: ${i.cookieEnabled === false ? 'NO' : 'yes'} | secure page: ${i.secure === false ? 'NO' : 'yes'} | cookies set for this site: ${text(i.cookieCount)}`);
  out.push('');
  out.push('SAVE TEST (writes and removes one temporary note)');
  out.push(`  ${i.writeTest && i.writeTest.ok ? 'works' : `FAILED: ${text(i.writeTest && i.writeTest.error, 80)}`}`);
  out.push('');
  out.push('SITE STORAGE ALLOWANCE');
  if (i.estimate && Number.isFinite(i.estimate.usage)) {
    out.push(`  used ${(i.estimate.usage / 1048576).toFixed(2)} MB of ${(i.estimate.quota / 1048576).toFixed(0)} MB; marked as kept when space is low: ${i.persisted === true ? 'yes' : i.persisted === false ? 'no' : 'unknown'}`);
  } else out.push(`  not available${i.estimateError ? `: ${text(i.estimateError, 60)}` : ''}`);
  out.push('');

  const ls = i.localStorage;
  const keys = ls ? keyList(ls) : { rows: [], error: `localStorage is not available${i.localStorageError ? `: ${text(i.localStorageError, 60)}` : ''}` };
  out.push(`SAVED KEYS FOR THIS SITE: ${keys.rows.length}${keys.error ? ` (problem: ${keys.error})` : ''}`);
  const total = keys.rows.reduce((sum, row) => sum + (Number(row.size) || 0), 0);
  out.push(`  total ${total} characters`);
  out.push('');
  const readRaw = (key) => { try { return ls.getItem(key); } catch (error) { return { threw: text(error && error.message, 60) }; } };
  const describe = (label, key) => {
    if (!ls) return [label, '  CANNOT BE READ: the browser storage is not available'];
    const raw = readRaw(key);
    if (raw && typeof raw === 'object') return [label, `  READING IT THREW AN ERROR: ${raw.threw}`];
    return mainLines(label, parse(raw), (raw || '').length);
  };
  out.push(...describe('DAILY WORK, MAIN COPY (codequest-daily-v1)', DAILY[0]));
  out.push('');
  out.push(...describe('DAILY WORK, BACKUP COPY (codequest-daily-backup-v1)', DAILY[1]));
  out.push('');
  const ink = ls ? readRaw(DAILY[2]) : null;
  out.push(`DRAWINGS (codequest-daily-ink-v1): ${ink && typeof ink === 'string' ? `${ink.length} characters` : 'not present'}`);
  out.push('');
  const others = keys.rows.filter((row) => !DAILY.includes(row.key));
  out.push(`OTHER KEYS FOR THIS SITE (game and other pages): ${others.length}`);
  others.slice(0, 20).forEach((row) => out.push(otherKeyLine(ls, row)));
  out.push('');
  out.push('OTHER BROWSER STORAGE (this is how old this browser data is)');
  out.push(`  session storage keys: ${text(i.sessionKeyCount)}`);
  out.push(`  IndexedDB databases: ${Array.isArray(i.indexedDb) ? (i.indexedDb.length ? i.indexedDb.map((d) => `${text(d.name, 40)} v${text(d.version)}`).join(', ') : 'none') : `unknown${i.indexedDbError ? ` (${text(i.indexedDbError, 50)})` : ''}`}`);
  out.push(`  service worker: ${Array.isArray(i.serviceWorkers) ? (i.serviceWorkers.length ? i.serviceWorkers.map((s) => `${text(s.scope, 80)} ${text(s.state, 20)}`).join('; ') : 'none registered') : 'unknown'}`);
  if (Array.isArray(i.caches) && i.caches.length) {
    i.caches.forEach((cache) => {
      const dates = (cache.entries || []).map((e) => e.date).filter(Boolean).sort();
      out.push(`  cache "${text(cache.name, 40)}": ${(cache.entries || []).length} file(s)${dates.length ? `; oldest copy ${dates[0]}; newest copy ${dates[dates.length - 1]}` : ''}`);
      (cache.entries || []).filter((e) => /daily\.html|\/$|index\.html/.test(e.path || '')).slice(0, 4).forEach((e) => out.push(`    ${text(e.path, 70)} fetched ${text(e.date, 40) || 'unknown'}`));
    });
  } else out.push('  cached files: none');
  out.push('');
  out.push(...witnessLines(i.witness));
  out.push('');
  out.push('HOW TO READ THIS');
  out.push('  THIS STORAGE WAS FIRST CREATED = the day this browser started this iPad\'s saved work. If it is AFTER the work vanished, the browser started over.');
  out.push('  Markers still FOUND while the saved work is gone mean the browser did not remove everything; markers all NONE FOUND mean it did.');
  out.push('  Cached files older than that day also mean only the saved work was lost (they exist only if the game pages were ever opened here).');
  return out.join('\n');
}
