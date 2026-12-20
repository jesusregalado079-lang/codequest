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
console.log('ok — stale alert and Parent Mode recovery notice');
