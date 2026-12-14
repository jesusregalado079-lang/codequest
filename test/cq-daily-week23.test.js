import assert from 'node:assert/strict';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { currentWeek } from '../src/cq/daily-work/schedule.js';
import { renderSheetArticle, weekVerse } from '../src/daily/sheet-view.js';
import { gradeSuggestion } from '../src/daily/parent-view.js';

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const codeQuest = DAILY_WORK.standard.weeks['week-22'].days.tuesday.sheets[1];
const ids = {
  standard: [
    ['which-deal-saves-more', 'you-own-the-store', 'bible-reading'],
    ['percent-off-then-a-coupon', 'codequest'],
    ['store-owner-mix', 'codequest', 'bible-reading'],
    ['decide-then-solve', 'your-first-sales-pitch-again'],
    ['show-what-you-know', 'your-own-sales-pitch-again', 'bible-reading'],
  ],
  guided: [
    ['the-box-method-estimate-first', 'store-stories-equal-groups', 'bible-reading'],
    ['the-box-method-bigger-numbers', 'codequest'],
    ['wednesday-stories', 'codequest', 'bible-reading'],
    ['the-box-method-now-without-a-box', 'market-stories'],
    ['show-what-you-know', 'show-what-you-know-stories', 'bible-reading'],
  ],
};
const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const number = (s, label) => { const m = /\d+(?:\.\d+)?/.exec(s); assert.ok(m, `Cannot parse ${label}: ${s}`); return Number(m[0]); };
const pair = (s) => { const m = /(\d+)\s*×\s*(\d+)/.exec(s); assert.ok(m, `Cannot parse factors: ${s}`); return [Number(m[1]), Number(m[2])]; };
const noteMath = (note) => {
  const matches = [...note.matchAll(/((?:\d+(?:\.\d+)?\s*[×+−-]\s*)+\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)/g)];
  assert.ok(matches.length, `No arithmetic in note: ${note}`);
  for (const m of matches) {
    const tokens = m[1].split(/\s*([×+−-])\s*/);
    let value = Number(tokens[0]);
    for (let i = 1; i < tokens.length; i += 2) value = tokens[i] === '×' ? value * Number(tokens[i + 1]) : tokens[i] === '+' ? value + Number(tokens[i + 1]) : value - Number(tokens[i + 1]);
    assert.equal(Number(m[2]), round(value), note);
  }
};
const checkGuidedMath = (sheet) => {
  for (const item of sheet.items) {
    if (item.kind === 'scale') continue;
    if (item.prompt.startsWith('Estimate first.')) {
      const m = /^Estimate first\. Round (\d+) to the nearest ten and (\d+) to the nearest ten/.exec(item.prompt);
      assert.ok(m, item.prompt);
      const value = Math.round(Number(m[1]) / 10) * 10 * Math.round(Number(m[2]) / 10) * 10;
      assert.equal(item.answer, value); assert.ok(item.parentNote.includes(String(value)));
    } else {
      const [a, b] = pair(item.prompt);
      if (item.kind === 'box') {
        const at = a - a % 10, bt = b - b % 10;
        const expected = [at * bt, at * (b % 10), (a % 10) * bt, (a % 10) * (b % 10), a * b];
        assert.deepEqual(item.answer, expected);
        assert.deepEqual(item.box, { a, b, mode: 'blank', hints: null });
        const parts = [...item.parentNote.matchAll(/(\d+) × (\d+) = (\d+)/g)];
        assert.ok(parts.length >= 4, item.parentNote);
        for (let i = 0; i < 4; i++) {
          assert.equal(Number(parts[i][1]) * Number(parts[i][2]), expected[i], item.parentNote);
          assert.equal(Number(parts[i][3]), expected[i], item.parentNote);
        }
        assert.ok(item.parentNote.includes(`= ${expected[4]}.`), item.parentNote);
      } else { assert.equal(item.kind, 'numeric'); assert.equal(item.answer, a * b, item.prompt); }
      const estimate = /Estimate: about (\d+)/.exec(item.parentNote);
      if (estimate) assert.equal(Number(estimate[1]), Math.round(a / 10) * 10 * Math.round(b / 10) * 10, item.parentNote);
    }
    noteMath(item.parentNote);
  }
};
const checkGuidedStories = (sheet) => {
  let story = null, expected = null, operation = null;
  for (const item of sheet.items) {
    if (!/^[1-5]b$/.test(item.id)) {
      const nums = [...item.prompt.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
      assert.equal(nums.length, 2, item.prompt);
      story = item.prompt;
      operation = /\b(?:gives|spends|uses)\b/i.test(story) ? '-' : /\b(?:gets|earns|finds)\b/i.test(story) ? '+' : '×';
      expected = operation === '-' ? nums[0] - nums[1] : operation === '+' ? nums[0] + nums[1] : nums[0] * nums[1];
    }
    assert.ok(story, item.id);
    if (item.kind === 'multiple-choice') {
      assert.deepEqual(item.choices, ['Add', 'Take away', 'Multiply']);
      assert.equal(item.answer, { '+': 'A', '-': 'B', '×': 'C' }[operation]);
    } else {
      assert.equal(item.kind, 'numeric'); assert.equal(item.answer, expected, `${sheet.id} ${item.id}`);
      assert.ok(item.parentNote.includes(String(expected)), item.parentNote);
      noteMath(item.parentNote);
    }
  }
};
const checkStandard = (sheet) => {
  for (const item of sheet.items) {
    if (['long-text', 'short-text'].includes(item.kind)) continue;
    const p = item.prompt;
    const price = number(/\$\d+(?:\.\d+)?/.exec(p)?.[0], 'price');
    const deals = [...p.matchAll(/Deal ([AB]) is (?:(\d+)% off|\$(\d+) off)/g)];
    const savings = Object.fromEntries(deals.map((m) => [m[1], m[2] ? round(price * Number(m[2]) / 100) : Number(m[3])]));
    if (deals.length) assert.deepEqual(Object.keys(savings).sort(), ['A', 'B'], p);
    if (item.kind === 'multiple-choice') {
      assert.deepEqual(item.choices, ['Deal A', 'Deal B', 'They save the same']);
      assert.equal(item.answer, savings.A > savings.B ? 'A' : savings.B > savings.A ? 'B' : 'C');
      assert.ok(item.parentNote.includes(String(savings.A)) && item.parentNote.includes(String(savings.B)));
      continue;
    }
    assert.equal(item.kind, 'numeric', item.kind);
    let expected;
    const bundle = /buy (\d+), get 1 free/i.exec(p);
    const rate = /(\d+)% (off|tax|tip)/i.exec(p);
    const coupon = /\$(\d+) coupon/.exec(p);
    assert.ok(bundle || rate || deals.length, `Cannot parse ${p}`);
    if (bundle) expected = price * Number(bundle[1]);
    else if (deals.length) expected = price - Math.max(savings.A, savings.B);
    else if (/how much (?:does the customer |do you )?save/i.test(p)) expected = round(price * Number(rate[1]) / 100);
    else if (rate[2] === 'tax' || rate[2] === 'tip') expected = round(price * (1 + Number(rate[1]) / 100));
    else expected = round(price * (1 - Number(rate[1]) / 100)) - (coupon ? Number(coupon[1]) : 0);
    assert.equal(item.answer, round(expected), `${sheet.id} ${item.id}: ${p}`);
    noteMath(item.parentNote);
    assert.ok(item.parentNote.includes(String(round(expected))), item.parentNote);
  }
};
for (const track of ['standard', 'guided']) {
  const week = DAILY_WORK[track].weeks['week-23'];
  assert.equal(week.id, 'week-23'); assert.equal(week.label, 'Week 23'); assert.equal(week.assignedWeekOf, '2026-12-14');
  for (let d = 14; d <= 20; d++) assert.equal(currentWeek(DAILY_WORK, track, `2026-12-${d}`).id, 'week-23');
  for (let d = 7; d <= 13; d++) assert.equal(currentWeek(DAILY_WORK, track, `2026-12-${String(d).padStart(2, '0')}`).id, 'week-22');
  const verse = track === 'standard'
    ? { text: "Don't be afraid, for I am with you. Don't be discouraged, for I am your God. I will strengthen you and help you. I will hold you up with my victorious right hand.", words: ['afraid', 'with', 'discouraged', 'God', 'strengthen', 'help', 'hold', 'victorious'], citation: 'Isaiah 41:10 (NLT)' }
    : { text: 'And she will have a son, and you are to name him Jesus, for he will save his people from their sins.', words: ['she', 'son', 'name', 'Jesus', 'save', 'people', 'sins'], citation: 'Matthew 1:21 (NLT)' };
  assert.equal(week.weekItems.length, 1);
  assert.deepEqual(week.weekItems[0].items[0].wordBank, verse.words);
  assert.deepEqual(week.weekItems[0].items[0].answer, verse.words);
  assert.equal(weekVerse(week).citation, verse.citation);
  assert.equal(weekVerse(week).html.replace(/<[^>]+>/g, '').replaceAll('&#39;', "'"), verse.text);
  for (let i = 0; i < days.length; i++) {
    const day = days[i], sheets = week.days[day].sheets;
    assert.deepEqual(sheets.map((s) => s.id), ids[track][i]);
    if (day === 'wednesday') assert.deepEqual(sheets.map((s) => s.subject), ['word-problems', 'codequest', 'bible-reading']);
    for (const sheet of sheets) {
      if (sheet.subject === 'codequest') assert.deepEqual(sheet, codeQuest);
      if (sheet.subject === 'bible-reading') {
        assert.equal(sheet.title, `Bible Reading: ${{ monday: 'Luke 1:26-38', wednesday: 'Luke 1:39-56', friday: 'Matthew 1:18-25' }[day]}`);
        assert.equal(sheet.items.length, day === 'wednesday' ? 1 : 3);
        for (const item of sheet.items) { assert.equal(item.kind, day === 'wednesday' ? 'long-text' : 'multiple-choice'); if (day !== 'wednesday') assert.equal(item.choices.length, 3); }
        if (day === 'wednesday') assert.ok(sheet.items[0].prompt.endsWith(track === 'standard' ? 'Write 2 sentences.' : 'Write 1 or 2 sentences.'));
        else assert.deepEqual(sheet.items.map((x) => x.answer), day === 'monday' ? ['B', 'B', 'B'] : ['A', 'B', 'A']);
      }
      if (sheet.subject === 'math') track === 'guided' ? checkGuidedMath(sheet) : checkStandard(sheet);
      if (sheet.subject === 'word-problems') track === 'guided' ? checkGuidedStories(sheet) : checkStandard(sheet);
      const html = renderSheetArticle(week, day, sheet, { sheets: {}, submittedAt: null }, false, () => 0, () => false);
      assert.equal(/undefined|\\|___/.test(html), false, `${track} ${day} ${sheet.id}`);
      const redacted = { ...sheet, items: sheet.items.map(({ answer, parentNote, ...rest }) => rest) };
      assert.equal(html, renderSheetArticle(week, day, redacted, { sheets: {}, submittedAt: null }, false, () => 0, () => false));
      for (const item of sheet.items) if (['numeric', 'box'].includes(item.kind)) {
        const own = item.kind === 'box' ? item.answer.map(String) : String(item.answer);
        const wrong = item.kind === 'box' ? [...own.slice(0, 4), String(item.answer[4] + 1)] : String(item.answer + 1);
        assert.equal(gradeSuggestion(item, own), true, `${track} ${day} ${item.id}`);
        assert.equal(gradeSuggestion(item, wrong), false, `${track} ${day} ${item.id}`);
      }
    }
  }
}
const standard = DAILY_WORK.standard.weeks['week-23'], guided = DAILY_WORK.guided.weeks['week-23'];
const practice = (week) => days.flatMap((d) => week.days[d].sheets.filter((s) => ['math', 'word-problems'].includes(s.subject)).flatMap((s) => s.items.map((item) => ({ day: d, sheet: s, item }))));
assert.equal(practice(standard).some(({ item }) => /What is the question asking for\?/.test(item.prompt)), false);
assert.deepEqual(practice(standard).filter(({ item }) => /[a-z]$/.test(item.id)).map(({ day, sheet, item }) => `${day}/${sheet.subject}/${item.id}`), ['thursday/word-problems/1a', 'thursday/word-problems/1b', 'friday/word-problems/3a', 'friday/word-problems/3b']);
assert.equal(standard.days.friday.sheets[1].items.find((x) => x.id === '3a').kind, 'short-text');
assert.equal(/60 × 30|16 rows|\$110 game system/.test(practice(guided).concat(practice(standard)).map((x) => x.item.prompt).join(' ')), false);
assert.equal(/\b(?:Gwen|Hank|Lena|Mia)\b/.test(JSON.stringify(guided)), false);
const oldPairs = { standard: new Set(), guided: new Set() }, oldNames = new Set();
const norm = (a, b) => [Number(a), Number(b)].sort((x, y) => x - y).join('/');
for (const track of ['standard', 'guided']) for (let n = 11; n <= 22; n++) for (const { item, sheet } of practice(DAILY_WORK[track].weeks[`week-${n}`])) {
  const p = item.prompt;
  if (track === 'standard') for (const m of p.matchAll(/\$(\d+)[^\n]*?(\d+)%/g)) oldPairs.standard.add(`${m[1]}/${m[2]}`);
  else {
    for (const m of p.matchAll(/(\d+)\s*×\s*(\d+)/g)) oldPairs.guided.add(norm(m[1], m[2]));
    if (sheet.subject === 'word-problems' && /\b[Ee]ach\b/.test(p)) { const nums = [...p.matchAll(/\b\d+\b/g)].map((m) => m[0]); if (nums.length === 2) oldPairs.guided.add(norm(...nums)); }
    for (const m of p.matchAll(/\b([A-Z][a-z]+) (?:has|buys)\b/g)) oldNames.add(m[1]);
  }
}
for (const track of ['standard', 'guided']) for (const { item, sheet, day } of practice(DAILY_WORK[track].weeks['week-23'])) {
  const p = item.prompt;
  if (track === 'standard' && ['numeric', 'multiple-choice'].includes(item.kind)) for (const m of p.matchAll(/\$(\d+)[^\n]*?(\d+)%/g)) assert.equal(oldPairs.standard.has(`${m[1]}/${m[2]}`), false, `Repeat: ${p}`);
  else {
    for (const m of p.matchAll(/(\d+)\s*×\s*(\d+)/g)) if (!(day === 'monday' && sheet.subject === 'math' && item.id === '1' && norm(m[1], m[2]) === '40/50')) assert.equal(oldPairs.guided.has(norm(m[1], m[2])), false, `Repeat: ${p}`);
    if (sheet.subject === 'word-problems' && /\b[Ee]ach\b/.test(p)) { const nums = [...p.matchAll(/\b\d+\b/g)].map((m) => m[0]); assert.equal(nums.length, 2, p); assert.equal(oldPairs.guided.has(norm(...nums)), false, `Story repeat: ${p}`); }
    for (const m of p.matchAll(/\b([A-Z][a-z]+) (?:has|buys)\b/g)) assert.equal(oldNames.has(m[1]), false, `Name repeat: ${m[1]}`);
  }
}
// Mutation probes exercise the independent answer and note assertions without changing source data.
const fact = guided.days.tuesday.sheets[0].items[0];
assert.throws(() => checkGuidedMath({ items: [{ ...fact, answer: fact.answer + 1 }] }), /AssertionError/);
assert.throws(() => checkGuidedMath({ items: [{ ...fact, parentNote: fact.parentNote.replace('= 64', '= 65') }] }), /AssertionError/);
console.log('Week 23 registry, structure, verses, arithmetic, notes, rendering, grading: passed');
