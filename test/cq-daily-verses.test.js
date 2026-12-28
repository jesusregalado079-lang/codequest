import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { weekVerse } from '../src/daily/sheet-view.js';

// Memory verse ledger (Jesse, 2026-12-08): never give a verse, or any part of one, that either boy already had.
// Overlap = same book and chapter with intersecting verse numbers, in any other week, for either boy.
// The only exception on record is Week 19, when both boys had the Ten Commandments together.
const SAME_WEEK_OK = new Set(['week-19']);
// A declared repeat week gives the same boy the same verse as the week it repeats. Week 25 repeats Week 24 (Jesse,
// 2026-12-27: the boys did not get to Week 24, so they have not had these verses yet).
const REPEAT_OF = { 'week-25': 'week-24' };
const REF = /((?:[1-3] )?[A-Z][a-z]+) (\d+):(\d+)(?:-(\d+))?/;

const entries = [];
for (const track of ['guided', 'standard']) {
  for (const [weekId, week] of Object.entries(DAILY_WORK[track].weeks)) {
    const sheet = (week.weekItems || []).find((s) => s.subject === 'memory-verse');
    if (!sheet) {
      assert.equal(week.breakWeek, true, `${track} ${weekId} has no memory verse and is not a break week`);
      continue;
    }
    const match = REF.exec(sheet.citation);
    assert.ok(match, `${track} ${weekId}: cannot read a Bible reference from "${sheet.citation}"`);
    const from = Number(match[3]);
    entries.push({ track, weekId, citation: sheet.citation, book: match[1], chapter: Number(match[2]), from, to: match[4] ? Number(match[4]) : from });
    // The card the boy sees must be a real verse: no blanks left in it.
    assert.equal(/___/.test(weekVerse(week).html), false, `${track} ${weekId}: verse card still shows blanks`);
  }
}
assert.ok(entries.length >= 20, `expected at least 20 recorded verses, found ${entries.length}`);

for (let i = 0; i < entries.length; i++) {
  for (let j = i + 1; j < entries.length; j++) {
    const a = entries[i], b = entries[j];
    if (a.book !== b.book || a.chapter !== b.chapter) continue;
    if (a.from > b.to || b.from > a.to) continue;
    const sameWeek = a.weekId === b.weekId;
    if (a.track === b.track && a.citation === b.citation && (REPEAT_OF[a.weekId] === b.weekId || REPEAT_OF[b.weekId] === a.weekId)) continue;
    assert.ok(sameWeek && SAME_WEEK_OK.has(a.weekId) && a.citation === b.citation,
      `Verse repeat: ${a.track} ${a.weekId} "${a.citation}" overlaps ${b.track} ${b.weekId} "${b.citation}". Pick a verse neither boy has had (see docs/computer-quest/memory-verses.md).`);
  }
}

// The ledger doc must list every week and every verse, so planners can check it before choosing.
const doc = fs.readFileSync(new URL('../docs/computer-quest/memory-verses.md', import.meta.url), 'utf8');
const weekIds = [...new Set(entries.map((e) => e.weekId))];
for (const weekId of weekIds) {
  const label = `| Week ${weekId.split('-')[1]} |`;
  const row = doc.split('\n').find((line) => line.startsWith(label));
  assert.ok(row, `memory-verses.md has no row for ${weekId}`);
  for (const entry of entries.filter((e) => e.weekId === weekId)) {
    assert.ok(row.includes(entry.citation.replace(/ \(NLT\)$/, '')), `memory-verses.md row for ${weekId} is missing ${entry.citation}`);
  }
}

console.log(`Memory verse ledger: ${entries.length} verses, no repeats, doc in sync`);
