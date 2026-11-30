import assert from 'node:assert/strict';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { currentWeek } from '../src/cq/daily-work/schedule.js';
import { renderSheetArticle, weekVerse } from '../src/daily/sheet-view.js';
import { gradeSuggestion } from '../src/daily/parent-view.js';

const BIBLE = {
  "monday": [
    [
      "q1",
      "Pharaoh had two dreams no one could explain. Who finally remembered Joseph and told Pharaoh about him?",
      "The chief cupbearer",
      "The chief baker of Pharaoh",
      "Potiphar, Joseph's master",
      "A",
      "Genesis 41:9-13. The chief cupbearer is the man whose dream Joseph explained in prison. He remembered Joseph two years later. The baker did not remember Joseph, and Potiphar was Joseph's old master."
    ],
    [
      "q2",
      "Joseph told Pharaoh what the dreams meant. What was coming to Egypt?",
      "A war with a nearby kingdom",
      "Seven years of plenty, then seven years of famine",
      "Seven years of famine, then seven years of plenty",
      "B",
      "Genesis 41:25-32. The seven fat cows and seven full heads of grain are seven years of plenty. The seven thin cows and seven thin heads are seven years of famine. Joseph said the dream came twice because God had firmly decided it (41:32). Joseph also said the answer comes from God (41:16)."
    ],
    [
      "q3",
      "What did Pharaoh do for Joseph?",
      "Sent him home to his father Jacob with many gifts",
      "Kept him in prison until the famine in Egypt was finally over",
      "Put him in charge of all Egypt, second only to Pharaoh",
      "C",
      "Genesis 41:37-44. Pharaoh put Joseph over his palace and all of Egypt. Only the throne stayed greater (41:40). Joseph was 30 years old (41:46). Pharaoh gave him a ring, fine clothes, a gold chain and a chariot (41:42-43)."
    ]
  ],
  "tuesday": [
    [
      "q1",
      "Why did Jacob send ten of his sons to Egypt?",
      "To buy grain, because there was a famine",
      "To visit some old friends who lived in Egypt",
      "To find new land for their sheep and cows",
      "A",
      "Genesis 42:1-3. There was a famine, and Jacob heard there was grain in Egypt. He kept Benjamin at home (42:4)."
    ],
    [
      "q2",
      "Joseph kept one brother tied up in Egypt until the others came back with Benjamin. Which brother?",
      "Reuben",
      "Judah",
      "Simeon",
      "C",
      "Genesis 42:19-24. Joseph had Simeon tied up in front of them and kept him in Egypt. The brothers did not know who Joseph was (42:8). They said this trouble was because of what they did to Joseph (42:21-22), which is useful for Sunday."
    ],
    [
      "q3",
      "On the way home, what did the brothers find in their sacks?",
      "A secret letter from their brother Joseph",
      "Their silver, put back in the sacks",
      "Extra grain as a gift from Pharaoh",
      "B",
      "Genesis 42:25-28, 35. Joseph had their silver put back in each sack. One brother found his at the place they stopped, and the rest found theirs at home. They were afraid, and Jacob grieved and refused to send Benjamin (42:36-38)."
    ]
  ],
  "thursday": [
    [
      "q1",
      "Joseph's steward hid something in Benjamin's sack. What was it?",
      "A secret letter to Jacob",
      "A heavy bag of gold coins",
      "Joseph's silver cup",
      "C",
      "Genesis 44:1-2, 12. Joseph had his silver cup put in the top of Benjamin's sack, along with his grain money. If a boy asks about 44:5 and 44:15, which say Joseph uses the cup to learn things: Joseph was acting a part to test his brothers, and the Bible says it is God who shows Joseph things (see 41:16 and 41:25)."
    ],
    [
      "q2",
      "When the cup was found, what did Joseph say would happen to Benjamin?",
      "He must stay as Joseph's slave",
      "He would pay a big fine",
      "He would go to prison for ten years",
      "A",
      "Genesis 44:17. Joseph said only the one who had the cup would become his slave, and the rest could go home in peace."
    ],
    [
      "q3",
      "Judah begged Joseph to let Benjamin go home. What did Judah offer?",
      "All the silver and gold that he owns",
      "To stay as Joseph's slave instead of Benjamin",
      "To bring Joseph a lot more grain from the land of Canaan",
      "B",
      "Genesis 44:33. Judah said their father would die of grief if Benjamin did not come home (44:30-31), and offered to stay as Joseph's slave in his place. This is the change in Judah, since he was the one who suggested selling Joseph in Genesis 37:26-27. The chapter ends with no answer from Joseph. The answer comes on Friday."
    ]
  ],
  "wednesday": {
    "standard": "Jacob did not want to send Benjamin to Egypt. What made him finally say yes, and what did Joseph do when he saw Benjamin? Write 2 sentences.",
    "guided": "Jacob did not want to send Benjamin to Egypt. What made him finally say yes, and what did Joseph do when he saw Benjamin? Write 1 or 2 sentences.",
    "note": "A good answer says the famine was getting worse and the family needed food (Genesis 43:1-2, 10), and Judah promised to take full responsibility for Benjamin (43:8-9), so Jacob agreed (43:11-14). When Joseph saw Benjamin he was deeply moved, went to another room and wept (43:29-30). One reason Jacob said yes plus Joseph's reaction is enough. If the boys ask: Judah is the brother who suggested selling Joseph in Genesis 37:26-27, and here he offers himself for Benjamin. Joseph still did not tell them who he was (43:31-34)."
  },
  "friday": {
    "standard": "After Joseph told his brothers who he was, what did he say about why everything had happened? And what did Jacob say when he heard Joseph was alive? Write 2 sentences.",
    "guided": "After Joseph told his brothers who he was, what did he say about why everything had happened? And what did Jacob say when he heard Joseph was alive? Write 1 or 2 sentences.",
    "note": "A good answer says Joseph told his brothers not to be upset or angry with themselves, because God sent him ahead of them to save lives during the famine (Genesis 45:5-8). Jacob at first could not believe it, and then said his son Joseph was still alive and he would go to see him before he died (45:26-28). One thing Joseph said plus what Jacob said is enough. If the boys ask: \"God sent me\" means God used even what the brothers did to bring good. Genesis 50:20 says this again next week."
  }
};
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const SUBJECTS = [
  ['math', 'word-problems', 'bible-reading'],
  ['math', 'codequest', 'bible-reading'],
  ['codequest', 'bible-reading'],
  ['math', 'word-problems', 'bible-reading'],
  ['math', 'word-problems', 'bible-reading'],
];
const COUNTS = {
  standard: [[11, 6, 3], [11, 3, 3], [3, 1], [9, 7, 3], [9, 8, 1]],
  guided: [[5, 7, 3], [5, 3, 3], [3, 1], [5, 7, 3], [7, 7, 1]],
};
const REFS = { monday: 'Genesis 41:1-57', tuesday: 'Genesis 42:1-38', wednesday: 'Genesis 43:1-34', thursday: 'Genesis 44:1-34', friday: 'Genesis 45:1-28' };
const STRATEGY = 'Strategy card. 4s: double the 2s, or 5 groups minus 1 group. 6s: 5 groups plus 1 group. 7s: 5 groups plus 2 groups. 8s: double the 4s. 9s: 10 groups minus 1 group.\n\n';
const BIBLE_HOWTO = (ref, multiple) => `Open your own Bible to ${ref} and read it out loud to a grown-up. Reading out loud makes you slow down and notice what is really happening. Then ${multiple ? 'answer the three questions below by picking the best answer for each one. If you are not sure, go back to your Bible and look again.' : 'answer the question below in your own words. Using your own words shows that you understood it, so you do not need to copy the verses.'}`;
const cents = (value) => { const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value)); assert.ok(match, String(value)); return BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0')); };
const groups = (sheet) => Object.groupBy(sheet.items, (item) => item.id.match(/^\d+/)[0]);
const boxExpected = {
  monday: { 3: [100, 40, 10, 4, 154], 4: [200, 10, 60, 3, 273], 5: [200, 60, 20, 6, 286] },
  tuesday: { 3: [600, 100, 120, 20, 840], 4: [600, 210, 40, 14, 864], 5: [1200, 320, 30, 8, 1558] },
  thursday: { 3: [1200, 480, 60, 24, 1764], 4: [2100, 350, 120, 20, 2590], 5: [3200, 560, 240, 42, 4042] },
};
const target = (prompt) => {
  if (/How much (?:is the tax|is the tip|do you save)/i.test(prompt)) return 'part';
  if (/final cost/i.test(prompt)) return 'final';
  if (/Route 2: What is 1\.|What is the total|total with the tip/i.test(prompt)) return 'up';
  if (/Route 2: What is 0\.|How much do you pay|sale price/i.test(prompt)) return 'down';
  assert.fail('unknown target: ' + prompt);
};
const optionFor = (kind, option) => {
  const s = option.toLowerCase();
  return kind === 'part' ? /the tax|the tip|how much you save/.test(s) : kind === 'up' ? /the total price|the total with the tip/.test(s) : kind === 'down' ? /how much you pay|the sale price only/.test(s) : /final cost after/.test(s);
};
const older = (sheet) => {
  for (const [key, items] of Object.entries(groups(sheet))) {
    const typed = items.filter((item) => item.kind === 'numeric');
    if (!typed.length) continue;
    const choice = items.find((item) => item.kind === 'multiple-choice');
    assert.ok(choice, sheet.title + ' ' + key);
    const [story, question] = choice.prompt.split('\n');
    assert.equal(question, 'What is the question asking for?');
    assert.ok(/^A |^An /.test(story) && story.endsWith('?'), story);
    const priceMatch = /\$(\d+)/.exec(story), rateMatch = /(\d+)%/.exec(story);
    assert.ok(priceMatch && rateMatch, story);
    const price = BigInt(priceMatch[1]) * 100n, rate = BigInt(rateMatch[1]);
    const down = /\b(?:off|sale|discount|coupon)\b/i.test(story.split('Then ')[0]);
    const part = price * rate / 100n;
    const sale = price * (100n - rate) / 100n;
    const total = price * (100n + rate) / 100n;
    for (const item of typed) {
      const kind = target(item.prompt);
      let expected = kind === 'part' ? part : kind === 'up' ? total : sale;
      if (kind === 'final') {
        const rates = [...story.matchAll(/(\d+)%/g)].map((match) => BigInt(match[1]));
        assert.equal(rates.length, 2);
        expected = sale * (100n + rates[1]) / 100n;
      }
      assert.equal(cents(item.answer), expected, sheet.title + ' ' + item.id);
    }
    if (typed.some((item) => /Route 2:/.test(item.prompt))) assert.equal(cents(typed.at(-1).answer), cents(typed.at(-2).answer));
    assert.equal(optionFor(target(typed.at(-1).prompt), choice.choices[choice.answer.charCodeAt(0) - 65]), true, sheet.title + ' ' + key);
    for (const item of items.filter((entry) => entry.kind === 'fill-blank')) {
      assert.deepEqual(item.wordBank, ['up', 'down']);
      assert.deepEqual(item.answer, [down ? 'down' : 'up']);
      assert.equal(item.prompt.includes('___'), false);
    }
    assert.deepEqual(items.map((item) => item.id), items.map((_, index) => key + String.fromCharCode(97 + index)));
  }
};
const operation = (story) => /\b(?:gives?|spends?|uses?)\b/i.test(story) ? 'B' : /\b(?:gets?|earns?)\b.*\bmore\b/i.test(story) ? 'A' : 'C';
const younger = (sheet, day) => {
  if (sheet.subject === 'math') {
    assert.ok(sheet.intro.startsWith(STRATEGY));
    for (const item of sheet.items) {
      if (item.kind === 'scale') { assert.equal(item.scaleMax, 5); continue; }
      const match = /^(\d+) × (\d+)/.exec(item.prompt); assert.ok(match, item.prompt);
      const a = BigInt(match[1]), b = BigInt(match[2]);
      if (item.kind === 'numeric') assert.equal(BigInt(item.answer), a * b, day + ' ' + item.id);
      else {
        assert.equal(item.kind, 'box');
        const [at, ao, bt, bo] = [a - a % 10n, a % 10n, b - b % 10n, b % 10n];
        const expected = [at * bt, at * bo, ao * bt, ao * bo, a * b].map(Number);
        assert.deepEqual(item.answer, expected);
        assert.deepEqual(item.answer, boxExpected[day][item.id]);
        assert.deepEqual([item.box.a, item.box.b], [Number(a), Number(b)]);
        assert.equal(item.box.mode, { monday: 'hints', tuesday: 'parts', thursday: 'blank' }[day]);
        if (day === 'monday') {
          assert.equal(item.box.hints.length, 4);
          // Hints show the method, never the box's answer: the three tens-boxes say the small product then "add N zeros"
          // (no result after it); the ones box is just "x * y = ?".
          item.box.hints.forEach((hint, index) => {
            if (index < 3) {
              const m = hint.match(/^(\d+) × (\d+) = (\d+), then add (\d) zeros?\.$/);
              assert.ok(m, `hint ${index}: ${hint}`);
              assert.equal(Number(m[1]) * Number(m[2]), Number(m[3]), hint);
              assert.equal(Number(m[3]) * 10 ** Number(m[4]), expected[index], hint);
              assert.equal(m[4] === '1', /zero\.$/.test(hint), hint);
            } else {
              const m = hint.match(/^(\d+) × (\d+) = \?$/);
              assert.ok(m, `hint ${index}: ${hint}`);
              assert.equal(Number(m[1]) * Number(m[2]), expected[index], hint);
            }
            assert.equal(new RegExp(`(?:=|:)\\s*${expected[index]}\\b`).test(hint), false, `hint gives away the answer: ${hint}`);
          });
          assert.equal(item.prompt.includes('Hints:'), false);
        } else assert.equal(item.box.hints, null);
      }
    }
  } else {
    for (const [key, items] of Object.entries(groups(sheet))) {
      const story = items.find((item) => /\b(?:has|packs)\b/i.test(item.prompt))?.prompt;
      assert.ok(story, sheet.title + ' ' + key);
      const numbers = [...story.matchAll(/\b\d+\b/g)].map((match) => BigInt(match[0]));
      assert.equal(numbers.length, 2, story);
      const op = operation(story);
      const expected = op === 'A' ? numbers[0] + numbers[1] : op === 'B' ? numbers[0] - numbers[1] : numbers[0] * numbers[1];
      for (const item of items.filter((entry) => entry.kind === 'numeric')) assert.equal(BigInt(item.answer), expected, sheet.title + ' ' + item.id);
      const choice = items.find((item) => item.kind === 'multiple-choice');
      if (choice) {
        assert.deepEqual(choice.choices, ['Add', 'Take away', 'Multiply']);
        assert.equal(choice.answer, op);
        assert.ok(choice.prompt.endsWith('What do you need to do?'));
      }
    }
  }
};
const forbidden = /\b(?:easy|hard|guided|standard|Jesse|Dad|UNSURE|INTENTIONAL REPEAT)\b/i;
for (const track of ['standard', 'guided']) {
  const week = DAILY_WORK[track].weeks['week-20'];
  assert.equal(week.id, 'week-20'); assert.equal(week.label, 'Week 20'); assert.equal(week.assignedWeekOf, '2026-11-23');
  assert.equal('breakWeek' in week, false); assert.equal('celebration' in week, false);
  assert.equal(currentWeek(DAILY_WORK, track, '2026-11-22').id, 'week-19');
  for (const date of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']) assert.equal(currentWeek(DAILY_WORK, track, date).id, 'week-20');
  assert.equal(currentWeek(DAILY_WORK, track, '2026-11-30').id, 'week-21');
  assert.deepEqual(DAYS.map((day) => week.days[day].sheets.map((sheet) => sheet.subject)), SUBJECTS);
  assert.deepEqual(DAYS.map((day) => week.days[day].sheets.map((sheet) => sheet.items.length)), COUNTS[track]);
  const words = track === 'guided' ? ['thanks', 'good', 'forever'] : ['joyful', 'praying', 'thankful', 'circumstances', 'will'];
  const verse = week.weekItems[0];
  assert.equal(week.weekItems.length, 1); assert.equal(verse.id, 'memory-verse'); assert.equal(verse.title, 'Memory Verse');
  assert.equal(verse.subject, 'memory-verse'); assert.equal(verse.items.length, 1);
  assert.equal(verse.citation, track === 'guided' ? 'Psalm 107:1 (NLT)' : '1 Thessalonians 5:16-18 (NLT)');
  assert.equal(verse.items[0].prompt, track === 'guided' ? 'Give ___ to the LORD, for he is ___! His faithful love endures ___.' : "Always be ___. Never stop ___. Be ___ in all ___, for this is God's ___ for you who belong to Christ Jesus.");
  assert.equal(verse.items[0].prompt.split('___').length - 1, words.length);
  assert.deepEqual(verse.items[0].wordBank, words); assert.deepEqual(verse.items[0].answer, words);
  assert.equal(weekVerse(week).citation, verse.citation);
  for (const day of DAYS) for (const sheet of week.days[day].sheets) {
    assert.equal(new Set(sheet.items.map((item) => item.id)).size, sheet.items.length);
    if (['math', 'word-problems'].includes(sheet.subject)) {
      assert.ok(sheet.example, sheet.title); assert.ok(sheet.intro);
      assert.equal(/^\d+\. /m.test(sheet.example), false);
      assert.equal(sheet.example.includes('INTENTIONAL REPEAT'), false);
      track === 'standard' ? older(sheet) : younger(sheet, day);
    }
    if (sheet.subject === 'codequest') assert.deepEqual(sheet, DAILY_WORK[track].weeks['week-19'].days.tuesday.sheets[1]);
    if (sheet.subject === 'bible-reading') {
      const multiple = ['monday', 'tuesday', 'thursday'].includes(day);
      assert.equal(sheet.title, 'Bible Reading: ' + REFS[day]);
      assert.equal(sheet.intro, BIBLE_HOWTO(REFS[day], multiple));
      if (multiple) {
        assert.equal(sheet.items.length, 3);
        sheet.items.forEach((item, index) => {
          const row = BIBLE[day][index];
          assert.deepEqual([item.id, item.prompt, ...item.choices, item.answer, item.parentNote], row);
          const rightIndex = item.answer.charCodeAt(0) - 65;
          const right = item.choices[rightIndex].length;
          const wrong = Math.max(...item.choices.filter((_, i) => i !== rightIndex).map((choice) => choice.length));
          assert.ok(right * 10 <= wrong * 12 && right * 10 >= wrong * 7, day + ' ' + item.id);
        });
      } else {
        assert.equal(sheet.items.length, 1); assert.equal(sheet.items[0].id, 'reflect'); assert.equal(sheet.items[0].kind, 'long-text');
        assert.equal(sheet.items[0].prompt, BIBLE[day][track]); assert.equal(sheet.items[0].parentNote, BIBLE[day].note);
      }
    }
    const kidText = [sheet.title, sheet.intro || '', sheet.example || '', ...sheet.items.flatMap((item) => [item.prompt, ...(item.choices || []), ...(item.wordBank || []), ...(item.box?.hints || [])])].join(' ');
    assert.equal(forbidden.test(kidText), false, day + ' ' + sheet.title);
    assert.equal(kidText.includes('\\'), false, day + ' ' + sheet.title);
    const html = renderSheetArticle(week, day, sheet, { sheets: {}, submittedAt: null }, false, () => 0, () => false);
    const withoutNotes = { ...sheet, items: sheet.items.map(({ parentNote, ...item }) => item) };
    assert.equal(html, renderSheetArticle(week, day, withoutNotes, { sheets: {}, submittedAt: null }, false, () => 0, () => false));
    for (const item of sheet.items) {
      assert.ok(item.parentNote, sheet.title + ' ' + item.id);
      assert.notEqual(item.unit, 'percent');
      assert.deepEqual((item.wordBank || []).filter((word) => word === 'more' || word === 'less'), []);
    }
  }
}
const olderMoney = DAILY_WORK.standard.weeks['week-20'].days.monday.sheets[0].items.find((item) => item.id === '1c');
assert.equal(gradeSuggestion(olderMoney, '6.60'), false);
assert.equal(gradeSuggestion({ ...olderMoney, answer: 6.6 }, '6.60'), true);
assert.equal(gradeSuggestion({ ...olderMoney, answer: 6.6 }, '6.6'), true);
const decimalMoney = DAILY_WORK.standard.weeks['week-20'].days.monday.sheets[1].items.find((item) => item.id === '1b');
assert.equal(decimalMoney.answer, 8.4); assert.equal(gradeSuggestion(decimalMoney, '8.40'), true); assert.equal(gradeSuggestion(decimalMoney, '8.4'), true);
const box = DAILY_WORK.guided.weeks['week-20'].days.tuesday.sheets[0].items.find((item) => item.id === '3');
assert.equal(gradeSuggestion(box, ['600', '100', '120', '20', '840']), true);
assert.equal(gradeSuggestion(box, ['600', '100', '120', '20', '841']), false);
console.log('Week 20 source, arithmetic, structure, schedule, render, and grading: passed');
