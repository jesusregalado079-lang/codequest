import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTENT_LEVEL } from '../src/cq/daily-work/state.js';
const source = readFileSync(new URL('../src/daily/app.js', import.meta.url), 'utf8');
const alertSource = source.slice(source.indexOf('function showStaleAlert()'), source.indexOf('\nfunction persist(', source.indexOf('function showStaleAlert()')));
assert.ok(alertSource.startsWith('function showStaleAlert()'));
let savedLevel = 999;
let reloaded = false;
const elements = new Map();
const document = {
  getElementById: (id) => elements.get(id) || null,
  createElement: () => ({ style: {}, setAttribute() {}, querySelector: () => ({ addEventListener: (_, fn) => { document.reload = fn; } }) }),
  body: { appendChild: (element) => elements.set(element.id, element) },
};
const show = new Function('document', 'savedContentLevel', 'CONTENT_LEVEL', 'location', `${alertSource}; return showStaleAlert;`)(document, () => savedLevel, CONTENT_LEVEL, { reload: () => { reloaded = true; } });
assert.equal(show(), true);
const alert = elements.get('cqd-stale-alert');
assert.ok(alert.innerHTML.includes('This page is out of date.') && alert.innerHTML.includes('Close it and open Daily Work again so nothing gets lost.') && alert.innerHTML.includes('Reload'));
document.reload();
assert.equal(reloaded, true);
savedLevel = CONTENT_LEVEL;
assert.equal(show(), false);
assert.equal(alert.hidden, true);
assert.ok(source.includes('if (result.core.stale) showStaleAlert()'));
assert.ok(source.includes("if (document.visibilityState === 'visible') { showStaleAlert();"));

const { emptyStore } = await import('../src/daily/store.js');
const { createParentState, renderParent } = await import('../src/daily/parent-view.js');
const NOW = Date.parse('2026-12-13T12:00:00Z');
const base = emptyStore();
base.track = 'guided';
base.parent.unlockedUntil = NOW + 3600000;
const render = (s) => renderParent(s, createParentState(), '2026-12-13', NOW);
assert.ok(!render(base).includes('restored from this iPad'));
const recent = { ...base, recoveries: [{ at: new Date(NOW - 86400000).toISOString(), weeks: ['week-23'] }] };
assert.ok(render(recent).includes('Saved answers for Week 23 were restored from this iPad'));
const old = { ...base, recoveries: [{ at: new Date(NOW - 31 * 86400000).toISOString(), weeks: ['week-23'] }] };
assert.ok(!render(old).includes('restored from this iPad'));
// Settings-only recovery (boy, PIN, calendar colors) must not print "Week 0".
const settings = { ...base, recoveries: [{ at: new Date(NOW - 86400000).toISOString(), weeks: ['week-0'] }] };
assert.ok(render(settings).includes('settings (which boy, the PIN and the calendar colors) were restored'));
assert.ok(!render(settings).includes('Week 0'));
const both = { ...base, recoveries: [{ at: new Date(NOW - 86400000).toISOString(), weeks: ['week-23', 'week-0'] }] };
assert.ok(render(both).includes('Saved answers for Week 23 and this iPad'));
// Backup reminder at the top of Parent Mode: only once there are answers, and only when no file in 7 days.
const withAnswer = (extra) => ({ ...base, ...extra, dailyWork: { weeks: { 'week-23': { days: { monday: { sheets: { math: { items: { 1: { value: '5', status: 'answered', checkedAt: null } } } }, submittedAt: null } } } } } });
assert.ok(!render(base).includes('data-backup-nudge'), 'no answers, no nudge');
assert.ok(render(withAnswer({})).includes('No backup file has been saved from this iPad yet.'));
assert.ok(!render(withAnswer({ lastBackupFileAt: new Date(NOW - 2 * 86400000).toISOString() })).includes('data-backup-nudge'), 'fresh file, no nudge');
assert.ok(render(withAnswer({ lastBackupFileAt: new Date(NOW - 8 * 86400000).toISOString() })).includes('The last backup file was saved'));
const { countText } = await import('../src/daily/backup-file.js');
assert.equal(countText(withAnswer({}).dailyWork), '1 answer across 1 week');
assert.equal(countText({ weeks: {} }), '0 answers across 0 weeks');
console.log('ok — stale alert and Parent Mode recovery notice');
