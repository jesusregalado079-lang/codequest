import assert from 'node:assert/strict';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { currentWeek } from '../src/cq/daily-work/schedule.js';
import { renderSheetArticle, weekVerse } from '../src/daily/sheet-view.js';
import { gradeSuggestion } from '../src/daily/parent-view.js';

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const priorCodeQuest = DAILY_WORK.standard.weeks['week-21'].days.tuesday.sheets[1];
const ids = {
  standard: [
    ['which-deal-saves-more', 'you-own-the-store', 'bible-reading'],
    ['percent-off-then-a-coupon', 'codequest'],
    ['codequest', 'bible-reading'],
    ['read-decide-then-solve', 'your-first-sales-pitch'],
    ['read-it-then-show-what-you-know', 'your-own-sales-pitch', 'bible-reading'],
  ],
  guided: [
    ['the-box-method-estimate-first', 'store-stories-equal-groups', 'bible-reading'],
    ['the-box-method-bigger-numbers', 'codequest'],
    ['codequest', 'bible-reading'],
    ['the-box-method-now-without-a-box', 'market-stories'],
    ['show-what-you-know', 'show-what-you-know-stories', 'bible-reading'],
  ],
};
const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const number = (text, label) => {
  const m = /\d+(?:\.\d+)?/.exec(text);
  assert.ok(m, `Cannot parse ${label}: ${text}`);
  return Number(m[0]);
};
const groups = (items) => {
  const result = new Map();
  for (const item of items) {
    const m = /^(\d+)/.exec(item.id);
    assert.ok(m, `Cannot group ${item.id}`);
    if (!result.has(m[1])) result.set(m[1], []);
    result.get(m[1]).push(item);
  }
  return [...result.values()];
};
const noteMath = (note) => {
  assert.equal(typeof note, 'string');
  let count = 0;
  for (const m of note.matchAll(/((?:\d+(?:\.\d+)?\s*[×+−-]\s*)+\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)/g)) {
    const tokens = m[1].split(/\s*([×+−-])\s*/);
    let value = Number(tokens[0]);
    for (let i = 1; i < tokens.length; i += 2) {
      const next = Number(tokens[i + 1]);
      value = tokens[i] === '×' ? value * next : tokens[i] === '+' ? value + next : value - next;
    }
    assert.equal(Number(m[2]), round(value), note);
    count++;
  }
  assert.ok(count, `No parseable arithmetic in note: ${note}`);
};
const matchPair = (text) => {
  const m = /(\d+)\s*×\s*(\d+)/.exec(text);
  assert.ok(m, `Cannot parse factors: ${text}`);
  return [Number(m[1]), Number(m[2])];
};
const checkGuidedMath = (sheet) => {
  for (const item of sheet.items) {
    if (item.kind === 'scale') continue;
    if (/^Estimate first\./.test(item.prompt)) {
      const m = /^Estimate first\. Round (\d+) to the nearest ten and (\d+) to the nearest ten/.exec(item.prompt);
      assert.ok(m, item.prompt);
      const estimate = Math.round(Number(m[1]) / 10) * 10 * Math.round(Number(m[2]) / 10) * 10;
      assert.equal(item.answer, estimate);
      assert.ok(item.parentNote.includes(String(estimate)));
    } else {
      const [a, b] = matchPair(item.prompt);
      if (item.kind === 'box') {
        const at = a - a % 10, bt = b - b % 10;
        const expected = [at * bt, at * (b % 10), (a % 10) * bt, (a % 10) * (b % 10), a * b];
        assert.deepEqual(item.answer, expected);
        assert.deepEqual([item.box.a, item.box.b, item.box.mode, item.box.hints], [a, b, 'blank', null]);
        const noteParts = [...item.parentNote.matchAll(/(\d+) × (\d+) = (\d+)/g)];
        assert.ok(noteParts.length >= 4, item.parentNote);
        for (let i = 0; i < 4; i++) {
          assert.equal(Number(noteParts[i][1]) * Number(noteParts[i][2]), expected[i], item.parentNote);
          assert.equal(Number(noteParts[i][3]), expected[i], item.parentNote);
        }
        assert.ok(item.parentNote.includes(`= ${expected[4]}.`), item.parentNote);
      } else {
        assert.equal(item.kind, 'numeric');
        assert.equal(item.answer, a * b, item.prompt);
      }
      if (/Estimate: about (\d+)/.test(item.parentNote)) {
        const estimate = Math.round(a / 10) * 10 * Math.round(b / 10) * 10;
        assert.equal(number(/Estimate: about (\d+)/.exec(item.parentNote)[1], 'estimate'), estimate, item.parentNote);
      }
    }
    noteMath(item.parentNote);
  }
};
const checkGuidedStories = (sheet) => {
  for (const group of groups(sheet.items)) {
    const story = group[0].prompt;
    const nums = [...story.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
    assert.equal(nums.length, 2, `Cannot parse story: ${story}`);
    const operation = /\b(?:gives|spends|uses)\b/i.test(story) ? '-' : /\b(?:gets|earns|finds)\b/i.test(story) ? '+' : '×';
    const expected = operation === '-' ? nums[0] - nums[1] : operation === '+' ? nums[0] + nums[1] : nums[0] * nums[1];
    for (const item of group) {
      if (item.kind === 'numeric') {
        assert.equal(item.answer, expected, `${sheet.id} ${item.id}`);
        noteMath(item.parentNote);
        assert.ok(item.parentNote.includes(String(expected)), item.parentNote);
      } else {
        assert.equal(item.kind, 'multiple-choice');
        assert.deepEqual(item.choices, ['Add', 'Take away', 'Multiply']);
        assert.equal(item.answer, { '+': 'A', '-': 'B', '×': 'C' }[operation]);
      }
    }
  }
};
const checkStandard = (sheet) => {
  for (const group of groups(sheet.items)) {
    if (group.every((item) => ['long-text', 'short-text'].includes(item.kind))) continue;
    const story = group.map((item) => item.prompt).find((p) => /\$\d+/.test(p));
    if (!story) {
      assert.ok(group.every((item) => ['long-text', 'short-text'].includes(item.kind)), `Cannot parse ${sheet.id} ${group[0].id}`);
      continue;
    }
    const price = number(/\$\d+/.exec(story)[0], 'price');
    const rateMatch = /(\d+)%\s*(off|tax|tip)/i.exec(story);
    assert.ok(rateMatch || /buy 2, get 1 free/.test(story), `Cannot parse deal: ${story}`);
    const rate = rateMatch ? Number(rateMatch[1]) : null;
    const saved = rate === null ? price * 2 : round(price * rate / 100);
    const sale = rate === null ? price * 2 : round(price - saved);
    const total = rate === null ? price * 2 : round(price + saved);
    const couponMatch = /\$(\d+) coupon/.exec(group.map((item) => item.prompt).join(' '));
    const coupon = couponMatch ? Number(couponMatch[1]) : 0;
    const deals = [...story.matchAll(/Deal ([AB]) is (\d+)% off|Deal ([AB]) is \$(\d+) off/g)];
    const dealSavings = Object.fromEntries(deals.map((m) => [m[1] || m[3], m[2] ? round(price * Number(m[2]) / 100) : Number(m[4])]));
    for (const item of group) {
      if (item.kind === 'multiple-choice' && item.prompt === 'Which deal saves more?') {
        assert.deepEqual(item.choices, ['Deal A', 'Deal B', 'They save the same']);
        assert.deepEqual(Object.keys(dealSavings).sort(), ['A', 'B'], story);
        assert.equal(item.answer, dealSavings.A > dealSavings.B ? 'A' : dealSavings.B > dealSavings.A ? 'B' : 'C');
        assert.ok(item.parentNote.includes(String(dealSavings.A)) && item.parentNote.includes(String(dealSavings.B)), item.parentNote);
      } else if (item.kind === 'numeric') {
        const prompt = item.prompt;
        const expected = /Deal [AB] save|customer save/i.test(prompt) ? (/Deal B save/i.test(prompt) ? dealSavings.B : /Deal A save/i.test(prompt) ? dealSavings.A : saved)
          : /final price|customer pay|what do you pay/i.test(prompt) && coupon ? sale - coupon
          : /total/i.test(prompt) ? total
          : /save/i.test(prompt) ? saved
          : /better deal/i.test(prompt) ? price - Math.max(...Object.values(dealSavings))
          : sale;
        assert.equal(item.answer, round(expected), `${sheet.id} ${item.id}: ${prompt}`);
        noteMath(item.parentNote);
        assert.ok(item.parentNote.includes(String(round(expected))), item.parentNote);
      } else if (item.kind === 'multiple-choice') {
        assert.ok(item.prompt.includes('\nWhat is the question asking for?'), item.prompt);
        assert.ok(item.prompt.split('\n')[0].length > 20, item.prompt);
        assert.equal(item.choices.length, 3);
      } else assert.ok(['long-text', 'short-text', 'fill-blank'].includes(item.kind), item.kind);
    }
  }
};

for (const track of ['standard', 'guided']) {
  const week = DAILY_WORK[track].weeks['week-22'];
  assert.equal(week.id, 'week-22');
  assert.equal(week.label, 'Week 22');
  assert.equal(week.assignedWeekOf, '2026-12-07');
  for (let d = 7; d <= 13; d++) assert.equal(currentWeek(DAILY_WORK, track, `2026-12-${String(d).padStart(2, '0')}`).id, 'week-22');
  for (let d = 30; d <= 36; d++) assert.equal(currentWeek(DAILY_WORK, track, d === 30 ? '2026-11-30' : `2026-12-0${d - 30}`).id, 'week-21');
  const verse = track === 'standard'
    ? { text: 'For a child is born to us, a son is given to us. The government will rest on his shoulders. And he will be called: Wonderful Counselor, Mighty God, Everlasting Father, Prince of Peace.', words: ['child', 'son', 'given', 'government', 'shoulders', 'Wonderful', 'Mighty', 'Everlasting', 'Peace'], citation: 'Isaiah 9:6 (NLT)' }
    : { text: 'Seek the Kingdom of God above all else, and live righteously, and he will give you everything you need.', words: ['Seek', 'Kingdom', 'above', 'righteously', 'give', 'everything', 'need'], citation: 'Matthew 6:33 (NLT)' };
  assert.equal(week.weekItems.length, 1);
  assert.deepEqual(week.weekItems[0].items[0].wordBank, verse.words);
  assert.deepEqual(week.weekItems[0].items[0].answer, verse.words);
  assert.equal(weekVerse(week).citation, verse.citation);
  assert.equal(weekVerse(week).html.replace(/<[^>]+>/g, ''), verse.text);
  for (let index = 0; index < days.length; index++) {
    const day = days[index], sheets = week.days[day].sheets;
    assert.deepEqual(sheets.map((s) => s.id), ids[track][index]);
    for (const sheet of sheets) {
      if (sheet.subject === 'codequest') assert.deepEqual(sheet, priorCodeQuest);
      if (sheet.subject === 'bible-reading') {
        assert.equal(sheet.title, `Bible Reading: ${{ monday: 'Daniel 3:1-30', wednesday: 'Daniel 6:1-15', friday: 'Daniel 6:16-23, then 6:25-28' }[day]}`);
        assert.equal(sheet.items.length, day === 'wednesday' ? 1 : 3);
        for (const item of sheet.items) {
          assert.equal(item.kind, day === 'wednesday' ? 'long-text' : 'multiple-choice');
          if (day !== 'wednesday') assert.equal(item.choices.length, 3);
        }
        if (day === 'monday') {
          assert.deepEqual(sheet.items.map((item) => item.answer), ['B', 'C', 'B']);
          assert.deepEqual(sheet.items.map((item) => item.choices[Number(item.answer.charCodeAt(0) - 65)]), ['Bow down to the statue when the music plays', 'God can save us, but even if He does not, we will not bow', 'Four men walking in the fire, not tied up and not hurt']);
        }
        if (day === 'friday') {
          assert.deepEqual(sheet.items.map((item) => item.answer), ['A', 'B', 'C']);
          assert.deepEqual(sheet.items.map((item) => item.choices[Number(item.answer.charCodeAt(0) - 65)]), ['Has your God been able to save you from the lions?', "God sent an angel to shut the lions' mouths", "That people should honor and fear Daniel's God, the living God"]);
        }
        if (day === 'wednesday') assert.equal(sheet.items[0].prompt, `The officials were jealous of Daniel. What trick did they use on King Darius, and what did Daniel do when he heard about the new law? ${track === 'standard' ? 'Write 2 sentences.' : 'Write 1 or 2 sentences.'}`);
      }
      if (sheet.subject === 'math') track === 'guided' ? checkGuidedMath(sheet) : checkStandard(sheet);
      if (sheet.subject === 'word-problems') track === 'guided' ? checkGuidedStories(sheet) : checkStandard(sheet);
      const html = renderSheetArticle(week, day, sheet, { sheets: {}, submittedAt: null }, false, () => 0, () => false);
      assert.equal(/undefined|\\|___/.test(html), false, `${track} ${day} ${sheet.id}`);
      const redacted = { ...sheet, items: sheet.items.map(({ answer, parentNote, ...item }) => item) };
      assert.equal(html, renderSheetArticle(week, day, redacted, { sheets: {}, submittedAt: null }, false, () => 0, () => false));
      for (const item of sheet.items) if (item.kind === 'numeric' || item.kind === 'box') {
        const own = item.kind === 'box' ? item.answer.map(String) : String(item.answer);
        const wrong = item.kind === 'box' ? [...own.slice(0, 4), String(item.answer[4] + 1)] : String(item.answer + 1);
        assert.equal(gradeSuggestion(item, own), true, `${track} ${day} ${item.id}`);
        assert.equal(gradeSuggestion(item, wrong), false, `${track} ${day} ${item.id}`);
      }
    }
    if (day === 'wednesday') assert.deepEqual(sheets.map((s) => s.subject), ['codequest', 'bible-reading']);
  }
}
const zeroBox = DAILY_WORK.guided.weeks['week-22'].days.tuesday.sheets[0].items.find((item) => item.id === '5');
assert.equal(gradeSuggestion(zeroBox, ['1000', '350', '0', '0', '1350']), true);
// Mutation probes: a wrong answer and a wrong number in a parent note must be caught.
const fact = DAILY_WORK.guided.weeks['week-22'].days.friday.sheets[0].items[0];
assert.throws(() => checkGuidedMath({ items: [{ ...fact, answer: fact.answer + 1 }] }), /AssertionError/);
assert.throws(() => checkGuidedMath({ items: [{ ...fact, parentNote: fact.parentNote.replace('= 18', '= 19') }] }), /AssertionError/);
const rendered = JSON.stringify([DAILY_WORK.standard.weeks['week-22'], DAILY_WORK.guided.weeks['week-22']]);
assert.equal(/80 × 7|40 × 60|29 × 34|\bCal\b|\bDina\b|\bQuin\b/.test(rendered), false);
assert.match(DAILY_WORK.standard.weeks['week-22'].days.monday.sheets[0].items[1].prompt, /Deal A is 40% off\. Deal B is \$25 off\./);
const oldPairs = { standard: new Set(), guided: new Set() };
const oldNames = new Set();
for (const track of ['standard', 'guided']) for (let weekNumber = 11; weekNumber <= 21; weekNumber++) {
  const week = DAILY_WORK[track].weeks[`week-${weekNumber}`];
  for (const day of days) for (const sheet of week.days[day].sheets) {
    if (!['math', 'word-problems'].includes(sheet.subject)) continue;
    for (const item of sheet.items) {
      for (const m of item.prompt.matchAll(track === 'standard' ? /\$(\d+)[^\n]*?(\d+)%/g : /(\d+) × (\d+)/g)) {
        oldPairs[track].add(`${m[1]}/${m[2]}`);
        if (track === 'guided') oldPairs[track].add(`${m[2]}/${m[1]}`);
      }
      if (track === 'guided') for (const m of item.prompt.matchAll(/\b([A-Z][a-z]+) (?:has|buys)\b/g)) oldNames.add(m[1]);
    }
  }
}
for (const track of ['standard', 'guided']) for (const day of days) for (const sheet of DAILY_WORK[track].weeks['week-22'].days[day].sheets) {
  if (!['math', 'word-problems'].includes(sheet.subject)) continue;
  for (const item of sheet.items) {
    for (const m of item.prompt.matchAll(track === 'standard' ? /\$(\d+)[^\n]*?(\d+)%/g : /(\d+) × (\d+)/g)) {
      assert.equal(oldPairs[track].has(`${m[1]}/${m[2]}`), false, `${track} repeat: ${item.prompt}`);
    }
    if (track === 'guided') for (const m of item.prompt.matchAll(/\b([A-Z][a-z]+) (?:has|buys)\b/g)) assert.equal(oldNames.has(m[1]), false, `Name repeat: ${m[1]}`);
    if (track === 'guided' && sheet.subject === 'word-problems' && /\b(?:Each|each)\b/.test(item.prompt)) {
      const numbers = [...item.prompt.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
      assert.equal(numbers.length, 2, item.prompt);
      if (numbers.every((n) => n >= 10 && n < 100)) assert.equal(oldPairs.guided.has(`${numbers[0]}/${numbers[1]}`), false, `Story pair repeat: ${item.prompt}`);
    }
  }
}
console.log('Week 22 registry, structure, verses, arithmetic, notes, rendering, grading: passed');
