// Page glue for diag.html: gathers facts from the browser, builds the text report, shows it, and offers Share and
// Copy. Read only: the single write is one temporary test note that is removed again straight away.
import { buildReport } from './diag-report.js';
import { visitWitnesses, localStorageArea, indexedDbArea, cacheArea } from './witness.js';

const PROBE = '__codequest_diag_probe__';
const pathOf = (url) => { try { return new URL(url).pathname; } catch { return String(url); } };
const asIso = (value) => { const t = Date.parse(value || ''); return Number.isNaN(t) ? null : new Date(t).toISOString(); };

async function gather() {
  const input = {
    nowIso: new Date().toISOString(),
    timeZone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } })(),
    localTime: new Date().toString(),
    href: location.href,
    userAgent: navigator.userAgent,
    standalone: navigator.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches),
    cookieEnabled: navigator.cookieEnabled,
    secure: window.isSecureContext,
    cookieCount: document.cookie ? document.cookie.split(';').length : 0,
  };
  try { input.localStorage = window.localStorage; } catch (error) { input.localStorageError = String(error && error.message); }
  if (input.localStorage) {
    try {
      const mark = String(Date.now());
      input.localStorage.setItem(PROBE, mark);
      const back = input.localStorage.getItem(PROBE);
      input.localStorage.removeItem(PROBE);
      input.writeTest = back === mark ? { ok: true } : { ok: false, error: 'wrote a note but read back something different' };
    } catch (error) { input.writeTest = { ok: false, error: String(error && error.message) }; }
  } else input.writeTest = { ok: false, error: input.localStorageError || 'no localStorage' };
  // Markers first: they are read before anything else here writes, because what they show is the evidence.
  try {
    const bytes = new Uint8Array(6); (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(bytes) : bytes.forEach((_, n) => { bytes[n] = Math.floor(Math.random() * 256); });
    const id = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    input.witness = await visitWitnesses({
      localStorage: input.localStorage ? localStorageArea(input.localStorage) : null,
      indexedDb: typeof indexedDB !== 'undefined' ? indexedDbArea(indexedDB) : null,
      cache: window.caches ? cacheArea(window.caches, location.href) : null,
    }, new Date().toISOString(), id);
  } catch { /* the report still shows everything else */ }
  try { input.sessionKeyCount = window.sessionStorage.length; } catch { input.sessionKeyCount = 'unavailable'; }
  try {
    if (navigator.storage && navigator.storage.estimate) input.estimate = await navigator.storage.estimate();
    if (navigator.storage && navigator.storage.persisted) input.persisted = await navigator.storage.persisted();
  } catch (error) { input.estimateError = String(error && error.message); }
  try {
    if (indexedDB && indexedDB.databases) input.indexedDb = await indexedDB.databases();
    else input.indexedDbError = 'listing not supported';
  } catch (error) { input.indexedDbError = String(error && error.message); }
  try {
    if (navigator.serviceWorker) {
      const regs = await navigator.serviceWorker.getRegistrations();
      input.serviceWorkers = regs.map((reg) => ({ scope: reg.scope, state: (reg.active || reg.waiting || reg.installing || {}).state || 'unknown' }));
    }
  } catch { /* leave unknown */ }
  try {
    if (window.caches) {
      input.caches = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        const requests = (await cache.keys()).slice(0, 80);
        const entries = [];
        for (const request of requests) {
          const response = await cache.match(request);
          entries.push({ path: pathOf(request.url), date: asIso(response && response.headers.get('date')) });
        }
        input.caches.push({ name, entries });
      }
    }
  } catch { /* leave empty */ }
  return input;
}

async function main() {
  const pre = document.getElementById('report');
  let report;
  try { report = buildReport(await gather()); } catch (error) { report = `The report could not be built: ${String(error && error.message)}`; }
  pre.textContent = report;
  const status = document.getElementById('status');
  document.getElementById('share').addEventListener('click', async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'CodeQuest storage report', text: report }); status.textContent = 'Shared.'; return; }
    } catch (error) { if (error && error.name === 'AbortError') { status.textContent = 'Share closed.'; return; } }
    try { await navigator.clipboard.writeText(report); status.textContent = 'Copied. Paste it into a message.'; } catch { status.textContent = 'Could not copy. Take a screenshot instead.'; }
  });
  document.getElementById('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(report); status.textContent = 'Copied. Paste it into a message.'; } catch { status.textContent = 'Could not copy. Take a screenshot instead.'; }
  });
}
main();
