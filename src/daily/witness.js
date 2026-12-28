// Witness markers for diagnosing a wipe. The storage report page (diag.html) leaves one tiny marker note, with
// the date it was first placed, in three separate browser storage areas: localStorage, IndexedDB and Cache
// Storage. If saved work later vanishes, which markers survive says what kind of loss it was:
//   all three gone            -> the browser removed everything for this site (or a different/private storage area)
//   localStorage gone only    -> only localStorage was lost (a localStorage fault, or something deleting it)
//   all three present, work gone -> something removed only the work (an app or user action)
// Markers hold only a random id, dates and a visit count. Nothing about the boys, answers or the PIN.
// Each area is independent: a marker is never copied from one area to another, so a partial loss stays visible.

export const WITNESS_KEY = 'codequest-witness-v1';
export const WITNESS_DB = 'codequest-witness';
// The service worker deletes every cache not named codequest-v2 when it updates, so the marker lives in that one.
export const WITNESS_CACHE = 'codequest-v2';
const TIMEOUT_MS = 4000;

const isStamp = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));

function clean(raw) {
  if (!raw || typeof raw !== 'object' || !isStamp(raw.plantedAt)) return null;
  return { id: typeof raw.id === 'string' ? raw.id.slice(0, 24) : '', plantedAt: raw.plantedAt,
    lastSeenAt: isStamp(raw.lastSeenAt) ? raw.lastSeenAt : raw.plantedAt,
    visits: Number.isInteger(raw.visits) && raw.visits > 0 ? raw.visits : 1 };
}

function withTimeout(promise, label) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} did not answer in ${TIMEOUT_MS / 1000} seconds`)), TIMEOUT_MS); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// Core logic, independent of the browser: `area` is { read(): Promise<record|null>, write(record): Promise<void> }.
// Reads first (that is the evidence), then places or refreshes the marker. Never throws.
export async function visitArea(area, nowIso, newId) {
  const result = { found: false, plantedAt: null, lastSeenAt: null, visits: 0, error: null, wrote: false };
  let existing = null;
  try { existing = clean(await withTimeout(area.read(), 'reading')); } catch (error) { result.error = `could not read: ${String(error && error.message).slice(0, 80)}`; }
  if (existing) Object.assign(result, { found: true, plantedAt: existing.plantedAt, lastSeenAt: existing.lastSeenAt, visits: existing.visits });
  const next = existing
    ? { ...existing, lastSeenAt: nowIso, visits: existing.visits + 1 }
    : { id: newId, plantedAt: nowIso, lastSeenAt: nowIso, visits: 1 };
  try { await withTimeout(area.write(next), 'writing'); result.wrote = true; } catch (error) { result.error = `${result.error ? `${result.error}; ` : ''}could not write: ${String(error && error.message).slice(0, 80)}`; }
  return result;
}

export function localStorageArea(ls) {
  return {
    read: async () => JSON.parse(ls.getItem(WITNESS_KEY)),
    write: async (record) => { ls.setItem(WITNESS_KEY, JSON.stringify(record)); },
  };
}

const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error || new Error('request failed')); });

export function indexedDbArea(factory) {
  const open = () => new Promise((resolve, reject) => {
    const req = factory.open(WITNESS_DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('m'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('open failed'));
    req.onblocked = () => reject(new Error('open blocked'));
  });
  return {
    read: async () => { const db = await open(); try { return (await request(db.transaction('m', 'readonly').objectStore('m').get('marker'))) || null; } finally { db.close(); } },
    write: async (record) => {
      const db = await open();
      try { await request(db.transaction('m', 'readwrite').objectStore('m').put(record, 'marker')); } finally { db.close(); }
    },
  };
}

export function cacheArea(cacheStorage, baseUrl) {
  const url = new URL('witness-marker', baseUrl).href;
  return {
    read: async () => { const cache = await cacheStorage.open(WITNESS_CACHE); const res = await cache.match(url); return res ? res.json() : null; },
    write: async (record) => {
      const cache = await cacheStorage.open(WITNESS_CACHE);
      await cache.put(url, new Response(JSON.stringify(record), { headers: { 'content-type': 'application/json' } }));
    },
  };
}

export async function visitWitnesses(areas, nowIso, newId) {
  const out = {};
  for (const name of Object.keys(areas)) out[name] = areas[name] ? await visitArea(areas[name], nowIso, newId) : { found: false, plantedAt: null, lastSeenAt: null, visits: 0, error: 'not available in this browser', wrote: false };
  return out;
}

export function witnessLines(witness) {
  const w = witness || {};
  const label = { localStorage: 'localStorage', indexedDb: 'IndexedDB', cache: 'Cache Storage' };
  const lines = ['MARKERS THIS PAGE LEAVES (so a later wipe can be classified)'];
  for (const name of ['localStorage', 'indexedDb', 'cache']) {
    const r = w[name];
    if (!r) { lines.push(`  ${label[name]}: not checked`); continue; }
    if (r.found) lines.push(`  ${label[name]}: FOUND, first placed ${r.plantedAt}, last seen ${r.lastSeenAt}, ${r.visits} earlier visit(s)${r.error ? ` | ${r.error}` : ''}`);
    else lines.push(`  ${label[name]}: NONE FOUND (placed just now)${r.error ? ` | ${r.error}` : ''}`);
  }
  const found = ['localStorage', 'indexedDb', 'cache'].filter((n) => w[n] && w[n].found);
  if (!found.length) lines.push('  none of the three existed before this visit: this is the first visit to this page here, or the browser removed everything.');
  else if (found.length < 3) lines.push(`  only ${found.map((n) => label[n]).join(' and ')} survived from an earlier visit: a partial loss.`);
  else lines.push('  all three survived from an earlier visit.');
  return lines;
}
