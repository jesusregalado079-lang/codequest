import assert from 'node:assert/strict';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { currentWeek } from '../src/cq/daily-work/schedule.js';
import { renderSheetArticle, weekVerse } from '../src/daily/sheet-view.js';
import { gradeSuggestion } from '../src/daily/parent-view.js';

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const clone = (value) => JSON.parse(JSON.stringify(value));
const groups = (sheet) => Object.groupBy(sheet.items, (item) => {
  const match = /^(\d+)/.exec(item.id);
  assert.ok(match, item.id);
  return match[1];
});
const pairs = (track) => {
  const seen = new Set();
  for (const number of [18, 19, 20]) for (const day of days) for (const sheet of DAILY_WORK[track].weeks[`week-${number}`].days[day].sheets) {
    if (!['math', 'word-problems'].includes(sheet.subject)) continue;
    const text = [sheet.example, ...sheet.items.map((item) => item.prompt)].join('\n');
    const regex = track === 'standard' ? /\$(\d+)[^\n]*?(\d+)%/g : /(\d+) × (\d+)/g;
    for (const match of text.matchAll(regex)) {
      const a = Number(match[1]), b = Number(match[2]);
      seen.add(`${a}/${b}`);
      if (track === 'guided') seen.add(`${b}/${a}`);
    }
  }
  return seen;
};
const prior = { standard: pairs('standard'), guided: pairs('guided') };
const round = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const arithmeticNote = (note) => {
  let count = 0;
  for (const match of note.matchAll(/((?:\d+(?:\.\d+)?\s*[×+−-]\s*)+\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)/g)) {
    const [, expression, actual] = match;
    const tokens = expression.split(/\s*([×+−-])\s*/);
    let expected = Number(tokens[0]);
    for (let index = 1; index < tokens.length; index += 2) expected = tokens[index] === '×' ? expected * Number(tokens[index + 1]) : tokens[index] === '+' ? expected + Number(tokens[index + 1]) : expected - Number(tokens[index + 1]);
    assert.equal(Number(actual), round(expected), note);
    count++;
  }
  assert.ok(count > 0, `No checkable arithmetic in note: ${note}`);
};
const target = (prompt) => /final cost/i.test(prompt) ? 'final' : /how much is the tax|how much is the tip|how much do you save/i.test(prompt) ? 'part' : /sale price|how much do you pay/i.test(prompt) ? 'down' : /Route 2: What is (0\.\d+)/i.test(prompt) ? 'down' : /total|Route 2: What is 1\./i.test(prompt) ? 'up' : assert.fail(`Unknown money target: ${prompt}`);
const option = (kind, text) => kind === 'final' ? /final cost after/.test(text) : kind === 'part' ? /the tax|the tip|how much you save/.test(text) : kind === 'down' ? /how much you pay|sale price only/.test(text) : /total price|total with the tip/.test(text);
const checkOlder = (sheet) => {
  const letters = [];
  for (const items of Object.values(groups(sheet))) {
    const choice = items.find((item) => item.kind === 'multiple-choice');
    if (!choice) continue;
    const [story, question] = choice.prompt.split('\n');
    assert.equal(question, 'What is the question asking for?');
    assert.ok(/^An? \$\d+/.test(story), story);
    const priceMatch = /\$(\d+)/.exec(story), rates = [...story.matchAll(/(\d+)%/g)].map((match) => Number(match[1]));
    assert.ok(priceMatch && rates.length >= 1 && rates.length <= 2, story);
    const price = Number(priceMatch[1]), rate = rates[0];
    assert.ok(price >= 20 && price <= 160, story);
    const down = /\b(?:off|sale|discount|coupon)\b/i.test(story.split('Then ')[0]);
    assert.ok(rate >= (down ? 10 : /tip/i.test(story) ? 15 : 4) && rate <= (down ? 50 : /tip/i.test(story) ? 20 : 10), story);
    assert.equal(prior.standard.has(`${price}/${rate}`), false, story);
    const part = round(price * rate / 100), sale = round(price - part), total = round(price + part);
    const final = rates.length === 2 ? round(sale * (1 + rates[1] / 100)) : null;
    if (final !== null) { assert.ok(rates[1] >= 4 && rates[1] <= 10); assert.equal(prior.standard.has(`${sale}/${rates[1]}`), false); }
    assert.equal(choice.choices.length, 3);
    letters.push(choice.answer);
    const typed = items.filter((item) => item.kind === 'numeric');
    assert.ok(typed.length);
    assert.equal(option(target(typed.at(-1).prompt), choice.choices[choice.answer.charCodeAt(0) - 65]), true, story);
    // Parent notes quote the right numbers for the question being asked (Week 20 style: the wrong answer a boy might give).
    const questionLine = story + ' ' + typed.at(-1).prompt;
    const noteFor = choice.parentNote;
    if (final !== null) assert.ok(noteFor.includes(`The sale price (${sale}) is only step 1.`), noteFor);
    else if (/how much do you save/i.test(story)) assert.ok(noteFor.includes(`Paying would be ${sale}.`), noteFor);
    else if (/how much do you pay/i.test(story)) assert.ok(noteFor.includes(`Saving would be ${part}.`), noteFor);
    else if (/how much is the (tax|tip)/i.test(story)) assert.ok(noteFor.includes(`The total would be ${total}.`), noteFor);
    else assert.ok(noteFor.includes(`alone would be ${part}.`), noteFor + ' | ' + questionLine);
    for (const item of typed) {
      const kind = target(item.prompt);
      const expected = kind === 'final' ? final : kind === 'part' ? part : kind === 'down' ? sale : total;
      assert.equal(item.answer, expected, `${sheet.id} ${item.id}`);
      assert.ok([String(expected), expected.toFixed(2)].some((form) => item.parentNote.includes(form)), item.parentNote);
      if (kind === 'part' && !/Route 1/.test(item.prompt)) assert.ok(item.parentNote.includes(`If he types ${down ? sale : total} he answered`), item.parentNote);
      arithmeticNote(item.parentNote);
    }
  }
  if (letters.length >= 3) assert.ok(new Set(letters).size > 1, sheet.id);
};
const checkBox = (item, day) => {
  const match = /^(\d+) × (\d+)/.exec(item.prompt);
  assert.ok(match, item.prompt);
  const a = Number(match[1]), b = Number(match[2]);
  assert.equal(prior.guided.has(`${a}/${b}`), false, item.prompt);
  const at = a - a % 10, bt = b - b % 10;
  const answer = [at * bt, at * (b % 10), (a % 10) * bt, (a % 10) * (b % 10), a * b];
  assert.deepEqual(item.answer, answer);
  assert.deepEqual([item.box.a, item.box.b], [a, b]);
  assert.equal(item.box.mode, { monday: 'hints', tuesday: 'parts', thursday: 'blank' }[day]);
  arithmeticNote(item.parentNote);
  for (const value of answer) assert.ok(item.parentNote.includes(String(value)), item.parentNote);
  const estimate = Math.round(a / 10) * 10 * Math.round(b / 10) * 10;
  assert.ok(item.parentNote.includes(String(estimate)), item.parentNote);
  if (day === 'monday') {
    assert.equal(item.box.hints.length, 4);
    item.box.hints.forEach((hint, index) => {
      if (index < 3) {
        const m = /^(\d+) × (\d+) = (\d+), then add ([12]) zeros?\.$/.exec(hint);
        assert.ok(m, hint);
        assert.equal(Number(m[1]) * Number(m[2]), Number(m[3]));
        assert.equal(Number(m[3]) * 10 ** Number(m[4]), answer[index]);
        assert.equal(answer.slice(0, 4).includes(Number(m[3])), false, hint);
      } else assert.match(hint, /^\d+ × \d+ = \?$/);
      assert.equal(new RegExp(`(?:=|:)\\s*(?:${answer.join('|')}|${a * b})\\b`).test(hint), false, hint);
    });
  } else assert.equal(item.box.hints, null);
};
const checkYounger = (sheet, day) => {
  if (sheet.subject === 'math') {
    for (const item of sheet.items) {
      if (item.kind === 'scale') continue;
      if (item.kind === 'box') { checkBox(item, day); continue; }
      const m = /^(\d+) × (\d+) = \?$/.exec(item.prompt);
      assert.ok(m, item.prompt);
      assert.equal(item.answer, Number(m[1]) * Number(m[2]));
      arithmeticNote(item.parentNote);
      if (Number(item.id) <= 2) {
        const oldFacts = new Set(['10/20', '20/3', '30/20', '40/8', '70/6', '50/40', '30/40', '20/70']);
        assert.equal(oldFacts.has(`${m[1]}/${m[2]}`) || oldFacts.has(`${m[2]}/${m[1]}`), false, item.prompt);
      }
      if (day === 'friday' && Number(item.id) >= 3) {
        assert.equal(prior.guided.has(`${m[1]}/${m[2]}`), false);
        assert.ok(item.parentNote.includes(`Estimate: about ${Math.round(Number(m[1]) / 10) * 10 * Math.round(Number(m[2]) / 10) * 10}.`));
      }
    }
  } else {
    const oldNames = new Set();
    for (const d of days) for (const old of DAILY_WORK.guided.weeks['week-20'].days[d].sheets.filter((s) => s.subject === 'word-problems')) for (const text of [old.example, ...old.items.map((item) => item.prompt)]) for (const m of text.matchAll(/\b([A-Z][a-z]+) (?:has|buys)\b/g)) oldNames.add(m[1]);
    for (const items of Object.values(groups(sheet))) {
      const story = items[0].prompt;
      const numbers = [...story.matchAll(/\b\d+\b/g)].map((m) => Number(m[0]));
      assert.equal(numbers.length, 2, story);
      const [a, b] = numbers;
      const op = /\b(?:uses|spends|gives)\b/.test(story) ? '-' : /\b(?:gets|earns)\b/.test(story) ? '+' : '×';
      const expected = op === '-' ? a - b : op === '+' ? a + b : a * b;
      assert.ok(expected > 0);
      if (op === '×' && a >= 10 && b >= 10 && a < 100 && b < 100) assert.equal(prior.guided.has(`${a}/${b}`), false, story);
      const name = /^([A-Z][a-z]+) has/.exec(story)?.[1];
      if (name) assert.equal(oldNames.has(name), false, name);
      for (const item of items) {
        if (item.kind === 'numeric') { assert.equal(item.answer, expected); arithmeticNote(item.parentNote); assert.ok(item.parentNote.includes(String(expected))); }
        if (item.kind === 'multiple-choice') { assert.deepEqual(item.choices, ['Add', 'Take away', 'Multiply']); assert.equal(item.answer, op === '-' ? 'B' : op === '+' ? 'A' : 'C'); }
      }
    }
  }
};
for (const track of ['standard', 'guided']) {
  const old = DAILY_WORK[track].weeks['week-20'], week = DAILY_WORK[track].weeks['week-21'];
  assert.equal(week.id, 'week-21'); assert.equal(week.label, 'Week 21'); assert.equal(week.assignedWeekOf, '2026-11-30');
  // New memory verses for Week 21 (Jesse picked them 11/29): exact NLT wording, one blank per key word, citation shown.
  const VERSE = {
    guided: { citation: 'Luke 2:11 (NLT)', words: ['Savior', 'born', 'Bethlehem'], text: 'The Savior\u2014yes, the Messiah, the Lord\u2014has been born today in Bethlehem, the city of David!' },
    standard: { citation: 'John 3:16 (NLT)', words: ['loved', 'gave', 'believes', 'perish', 'eternal'], text: 'For this is how God loved the world: He gave his one and only Son, so that everyone who believes in him will not perish but have eternal life.' },
  }[track];
  assert.equal(week.weekItems.length, 1);
  const verse21 = week.weekItems[0];
  assert.equal(verse21.id, 'memory-verse'); assert.equal(verse21.subject, 'memory-verse'); assert.equal(verse21.title, 'Memory Verse');
  assert.equal(verse21.citation, VERSE.citation); assert.equal(verse21.items.length, 1);
  assert.equal(verse21.items[0].kind, 'fill-blank'); assert.equal(verse21.items[0].id, 'verse');
  assert.equal(verse21.items[0].prompt.split('___').length - 1, VERSE.words.length);
  assert.deepEqual(verse21.items[0].wordBank, VERSE.words); assert.deepEqual(verse21.items[0].answer, VERSE.words);
  assert.notDeepEqual(clone(week.weekItems), clone(old.weekItems), 'Week 21 must not repeat last week\'s verse');
  // Rebuilding the blanks from the answers gives the full verse exactly.
  assert.equal(verse21.items[0].prompt.split('___').reduce((out, part, i) => out + (i ? VERSE.words[i - 1] : '') + part, ''), VERSE.text);
  const card = weekVerse(week);
  assert.equal(card.citation, VERSE.citation);
  assert.equal(card.html.replace(/<[^>]+>/g, ''), VERSE.text);
  assert.equal(card.html.includes('___'), false);
  for (let date = 23; date <= 29; date++) assert.equal(currentWeek(DAILY_WORK, track, `2026-11-${date}`).id, 'week-20');
  for (let date = 30; date <= 36; date++) assert.equal(currentWeek(DAILY_WORK, track, date === 30 ? '2026-11-30' : `2026-12-0${date - 30}`).id, 'week-21');
  assert.equal(currentWeek(DAILY_WORK, track, '2026-12-07').id, 'week-22');
  for (const day of days) {
    const sheets = week.days[day].sheets, oldSheets = old.days[day].sheets;
    assert.deepEqual(sheets.map((s) => s.id), oldSheets.map((s) => s.id === 'thanksgiving-stories' ? 'market-stories' : s.id));
    for (let index = 0; index < sheets.length; index++) {
      const sheet = sheets[index], previous = oldSheets[index];
      assert.equal(sheet.subject, previous.subject); assert.equal(sheet.intro, previous.intro); assert.equal(sheet.example, previous.example);
      assert.deepEqual(sheet.items.map((i) => [i.id, i.kind, i.box?.mode, i.box?.hints?.length, i.choices?.length, i.wordBank]), previous.items.map((i) => [i.id, i.kind, i.box?.mode, i.box?.hints?.length, i.choices?.length, i.wordBank]));
      if (!['math', 'word-problems'].includes(sheet.subject)) assert.deepEqual(clone(sheet), clone(previous));
      else track === 'standard' ? checkOlder(sheet) : checkYounger(sheet, day);
      const html = renderSheetArticle(week, day, sheet, { sheets: {}, submittedAt: null }, false, () => 0, () => false);
      assert.equal(/undefined|\\|___/.test(html), false, `${track} ${day} ${sheet.id}`);
      const redacted = { ...sheet, items: sheet.items.map(({ parentNote, answer, ...item }) => item) };
      assert.equal(html, renderSheetArticle(week, day, redacted, { sheets: {}, submittedAt: null }, false, () => 0, () => false));
      for (const item of sheet.items) if (item.kind === 'numeric' || item.kind === 'box') {
        const own = item.kind === 'box' ? item.answer.map(String) : String(item.answer);
        const wrong = item.kind === 'box' ? [...item.answer.slice(0, 4).map(String), String(item.answer[4] + 1)] : String(item.answer + 1);
        assert.equal(gradeSuggestion(item, own), true); assert.equal(gradeSuggestion(item, wrong), false);
      }
    }
  }
}
assert.equal(DAILY_WORK.guided.weeks['week-21'].days.monday.sheets[1].items[1].answer, DAILY_WORK.guided.weeks['week-21'].days.monday.sheets[0].items[2].answer[4]);
console.log('Week 21 registry, shape, arithmetic, notes, no repeats, rendering, grading: passed');
