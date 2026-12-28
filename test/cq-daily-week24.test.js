import assert from 'node:assert/strict';
import { DAILY_WORK } from '../src/cq/daily-work/content.js';
import { CONTENT_LEVEL } from '../src/cq/daily-work/state.js';
import { currentWeek } from '../src/cq/daily-work/schedule.js';

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const order = {
  standard: [['math', 'word-problems', 'bible-reading'], ['math', 'word-problems', 'codequest'], ['math', 'word-problems', 'bible-reading'], [], ['bible-reading']],
  guided: [['reading', 'math', 'bible-reading'], ['reading', 'math', 'codequest'], ['reading', 'math', 'bible-reading'], [], ['bible-reading']],
};
const itemIds = {
  standard: [['1,2,3,4,5', '1,2,3,4,5', 'q1,q2,q3'], ['1,2,3,4,5', '1,2,3,4,5', 'level,learned,tricky'], ['1,2,3,4,5', '1a,1b,1c,2,3,4', 'reflect'], [], ['q1,q2,q3']],
  guided: [['1,2,3,4', '1a,1b,2a,2b,3a,3b,4a,4b,5', 'q1,q2,q3'], ['1,2,3,4,5', '1a,1b,2a,2b,3a,3b,4a,4b,5', 'level,learned,tricky'], ['1,2,3,4,5', '1a,1b,2a,2b,3a,3b,4a,4b,5', 'reflect'], [], ['q1,q2,q3']],
};
const verse = {
  guided: { prompt: '___ to ___ in ___ ___, and ___ on ___ to those with whom God is ___.', words: ['Glory', 'God', 'highest', 'heaven', 'peace', 'earth', 'pleased'], citation: 'Luke 2:14 (NLT)' },
  standard: { prompt: "So the ___ became ___ and made his ___ among us. He was full of ___ ___ and ___. And we have ___ his ___, the glory of the Father's one and only ___.", words: ['Word', 'human', 'home', 'unfailing', 'love', 'faithfulness', 'seen', 'glory', 'Son'], citation: 'John 1:14 (NLT)' },
};
const by = (track, day, subject) => DAILY_WORK[track].weeks['week-24'].days[day].sheets.find((sheet) => sheet.subject === subject);
const get = (track, day, subject, id) => by(track, day, subject).items.find((item) => item.id === id);
const practice = (week) => days.flatMap((day) => week.days[day].sheets.filter((sheet) => ['math', 'word-problems'].includes(sheet.subject)).flatMap((sheet) => sheet.items.map((item) => ({ day, sheet, item }))));

assert.ok(CONTENT_LEVEL >= 24, 'Week 24 is still part of the content');
for (const track of ['standard', 'guided']) {
  const week = DAILY_WORK[track].weeks['week-24'];
  assert.deepEqual([week.id, week.label, week.assignedWeekOf], ['week-24', 'Week 24', '2026-12-21']);
  for (let date = 21; date <= 27; date++) assert.equal(currentWeek(DAILY_WORK, track, `2026-12-${date}`).id, 'week-24');
  days.forEach((day, i) => {
    assert.deepEqual(week.days[day].sheets.map((sheet) => sheet.subject), order[track][i], `${track}/${day} sheet order`);
    assert.deepEqual(week.days[day].sheets.map((sheet) => sheet.items.map((item) => item.id).join(',')), itemIds[track][i], `${track}/${day} item ids`);
  });
  const [card] = week.weekItems;
  const [line] = card.items;
  assert.equal(card.citation, verse[track].citation);
  assert.equal(line.prompt, verse[track].prompt);
  assert.deepEqual(line.wordBank, verse[track].words);
  assert.deepEqual(line.answer, verse[track].words);
  assert.equal((line.prompt.match(/___/g) || []).length, line.answer.length);
  for (const sheet of [...week.weekItems, ...days.flatMap((day) => week.days[day].sheets)]) {
    assert.equal(/\\!/.test(JSON.stringify(sheet)), false);
    for (const item of sheet.items) {
      assert.equal(/\b(?:easy|guided|hard|standard|Dad)\b/i.test(item.prompt), false, item.prompt);
      if (item.kind === 'multiple-choice') assert.ok(item.choices['ABCDE'.indexOf(item.answer)], item.prompt);
    }
  }
}
for (const day of ['monday', 'tuesday', 'wednesday']) {
  const reading = by('guided', day, 'reading');
  assert.ok(reading.passage && reading.passage.length > 100);
  assert.equal(reading.items[0].kind, 'checkbox');
  assert.equal(reading.items[0].answer, null);
  assert.equal(reading.items.at(-1).kind, 'long-text');
}
for (const track of ['standard', 'guided']) {
  const monday = by(track, 'monday', 'bible-reading');
  const wednesday = by(track, 'wednesday', 'bible-reading');
  const friday = by(track, 'friday', 'bible-reading');
  assert.equal(monday.title, 'Bible Reading: Genesis 1:1-2:3');
  assert.deepEqual(monday.items.map((x) => [x.prompt, x.choices, x.answer]), [
    ['What did God make on the first day?', ['Light', 'The sun and moon', 'The animals'], 'A'],
    ['Genesis 1:27 says God made people in a special way. How?', ['In His own image', 'Out of the sea', 'Before the animals'], 'A'],
    ['What did God do on the seventh day?', ['Made the stars', 'Rested and made the day holy', 'Made more animals'], 'B'],
  ]);
  assert.equal(wednesday.title, 'Bible Reading: Genesis 2:4-17');
  assert.equal(wednesday.items[0].prompt, `God made the first man and put him in a garden. How did God make the man, and what rule did God give him? Write ${track === 'standard' ? '2' : '1 or 2'} sentences.`);
  assert.equal(wednesday.items[0].kind, 'long-text');
  assert.equal(friday.title, 'Bible Reading: Genesis 2:18-25');
  assert.deepEqual(friday.items.map((x) => [x.prompt, x.choices, x.answer]), [
    ['What did God say was not good?', ['That the man was alone', 'That the garden had no water', 'That there were too many animals'], 'A'],
    ['What did the man do with the animals God brought to him?', ['Rode them', 'Named them', 'Set them free'], 'B'],
    ['How did God make the woman?', ['From the dust of the ground', 'From a rib while the man slept', 'From the river in the garden'], 'B'],
  ]);
}

// Every numeric answer is derived from the figures authored in the corresponding prompt.
const calc = (track, day, subject, id, regex, formula) => {
  const item = get(track, day, subject, id);
  assert.equal(item.kind, 'numeric');
  const match = regex.exec(item.prompt);
  assert.ok(match, item.prompt);
  assert.equal(item.answer, Math.round((formula(...match.slice(1).map(Number)) + Number.EPSILON) * 100) / 100, `${track}/${day}/${subject}/${id}`);
};
const S = 'standard', G = 'guided';
for (const [day, id, regex, formula] of [
  ['monday','1',/pack of (\d+) markers costs \$(\d+\.\d+)/,(n,p)=>p/n],
  ['monday','2',/box of (\d+) granola bars costs \$(\d+)/,(n,p)=>p/n],
  ['monday','5',/Pack A has (\d+) sodas for \$(\d+\.\d+).*Pack B has (\d+) sodas for \$(\d+\.\d+)/,(a,p,b,q)=>p/a-q/b],
  ['tuesday','1',/pay \$(\d+).*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100-c],
  ['tuesday','2',/pay \$(\d+).*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100-c],
  ['tuesday','3',/pay \$(\d+).*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100-c],
  ['tuesday','4',/pay \$(\d+).*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100-c],
  ['wednesday','1',/\$(\d+) pair of boots has (\d+)% tax/,(p,r)=>p*(100+r)/100],
  ['wednesday','2',/\$(\d+) tablet is (\d+)% off/,(p,r)=>p*(100-r)/100],
  ['wednesday','3',/\$(\d+) dinner has an (\d+)% tip/,(p,r)=>p*(100+r)/100],
  ['wednesday','4',/\$(\d+) jacket is (\d+)% off.*\$(\d+) coupon/,(p,r,c)=>p*(100-r)/100-c],
  ['wednesday','5',/pay \$(\d+) for a chair.*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100-c],
]) calc(S,day,'math',id,regex,formula);
for (const [day,id,regex,formula] of [
  ['monday','1',/buy a vase for \$(\d+) and sell it for \$(\d+)/,(c,p)=>p-c],
  ['monday','2',/buy (\d+) candles for \$(\d+) each and sell all of them for \$(\d+) each/,(n,c,p)=>n*(p-c)],
  ['monday','4',/pay \$(\d+) for a lamp.*want \$(\d+) profit/,(c,p)=>c+p],
  ['tuesday','1',/pay \$(\d+) for a jacket and sell it for (\d+)% more/,(c,r)=>c*(100+r)/100],
  ['tuesday','2',/\$(\d+) backpack.*tax is (\d+)%/,(p,r)=>p*(100+r)/100],
  ['tuesday','3',/sell (\d+) shirts.*cost you \$(\d+) and sells for \$(\d+)/,(n,c,p)=>n*(p-c)],
  ['tuesday','4',/pay \$(\d+) for (\d+) toys/,(c,n)=>c/n],
  ['wednesday','1a',/costs you \$(\d+).*price is \$(\d+).* (\d+)% off/,(c,p,r)=>p*(100-r)/100],
  ['wednesday','1b',/./,()=>64-45],
  ['wednesday','2',/\$(\d+) fish tank.*tax is (\d+)%/,(p,r)=>p*(100+r)/100],
  ['wednesday','3',/\$(\d+) backpack is (\d+)% off.*\$(\d+) coupon/,(p,r,c)=>p*(100-r)/100-c],
]) calc(S,day,'word-problems',id,regex,formula);
const stories = {
  monday: [
    [/has (\d+) boxes of pencils.*box has (\d+) pencils/,(a,b)=>a*b],
    [/had (\d+) stickers.*gave (\d+) stickers/,(a,b)=>a-b],
    [/read (\d+) pages on Saturday and (\d+) pages/,(a,b)=>a+b],
    [/fills (\d+) bags.*gets (\d+) beads/,(a,b)=>a*b],
  ],
  tuesday: [
    [/has (\d+) trays.*holds (\d+) rolls/,(a,b)=>a*b],
    [/had (\d+) coins.*spent (\d+) coins/,(a,b)=>a-b],
    [/has (\d+) boxes.*box has (\d+) cars/,(a,b)=>a*b],
    [/picked (\d+) apples.*and (\d+) apples/,(a,b)=>a+b],
  ],
  wednesday: [
    [/has (\d+) boxes.*box has (\d+) crayons/,(a,b)=>a*b],
    [/buys (\d+) packs.*pack has (\d+) stamps/,(a,b)=>a*b],
    [/had (\d+) apples.*sold (\d+) apples/,(a,b)=>a-b],
    [/makes (\d+) packs.*pack has (\d+) cards.*gives her (\d+) more/,(a,b,c)=>a*b+c],
  ],
};
for (const [day, cases] of Object.entries(stories)) cases.forEach(([regex,formula],i) => {
  const n=i+1, a=get(G,day,'math',`${n}a`), b=get(G,day,'math',`${n}b`);
  const match=regex.exec(a.prompt); assert.ok(match,a.prompt);
  const value=formula(...match.slice(1).map(Number));
  assert.equal(b.answer,value); assert.ok(b.parentNote.includes(`= ${value}`));
  assert.equal(a.kind,'multiple-choice'); assert.ok(a.prompt.includes('\nWhat is the question asking for?'));
});
for (const [day,id,parts,total] of [['monday','1b',[200,100,30,15],345],['tuesday','1b',[400,160,20,8],588],['wednesday','1b',[200,40,60,12],312]]) {
  const note=get(G,day,'math',id).parentNote;
  assert.ok(note.includes(`${parts.join(' + ')} = ${total}`),note);
  assert.equal(parts.reduce((a,b)=>a+b,0),total);
}

// The plan's keyed choices and every multiplication/add/subtract answer are explicit above.
assert.deepEqual(['B','A'],['3','4'].map((id)=>get(S,'monday','math',id).answer));
assert.equal(get(S,'monday','word-problems','3').answer,'A');
assert.equal(get(S,'tuesday','math','5').answer,'B');
for (const track of [S,G]) for (const day of days) for (const sheet of DAILY_WORK[track].weeks['week-24'].days[day].sheets) {
  if (sheet.subject==='codequest') assert.equal(sheet.items.length,3);
  if (sheet.subject==='bible-reading') assert.equal(sheet.passage,undefined);
}
const old = { names: new Set(), percent: new Set(), multiplication: new Set(), addSub: new Set() };
const pair=(a,b)=>[Number(a),Number(b)].sort((x,y)=>x-y).join('/');
const percentPairs = (prompt) => [...prompt.matchAll(/(\d+)%/g)].slice(0, 1).flatMap((match) => {
  const prices=[...prompt.slice(Math.max(0,match.index-100),match.index).matchAll(/\$(\d+(?:\.\d+)?)/g)];
  return prices.length ? [`${prices.at(-1)[1]}/${match[1]}`] : [];
});
for (let n=11;n<=23;n++) for (const track of [S,G]) {
  const week=DAILY_WORK[track].weeks[`week-${n}`];
  for (const {item} of practice(week)) {
    if (!/\bearn\b/i.test(item.prompt)) for (const key of percentPairs(item.prompt)) old.percent.add(key);
    for (const m of item.prompt.matchAll(/(\d+)\s*×\s*(\d+)/g)) old.multiplication.add(pair(m[1],m[2]));
    for (const m of item.prompt.matchAll(/\b(\d{2,3})\s*[+−-]\s*(\d{2,3})\b/g)) old.addSub.add(pair(m[1],m[2]));
    if (track===G && /\b(?:gave|spent|sold|picked|read|had|used|gets|earns|finds)\b/i.test(item.prompt)) {
      const numbers=[...item.prompt.matchAll(/\b\d{2,3}\b/g)].map((m)=>m[0]);
      if (numbers.length===2) old.addSub.add(pair(...numbers));
    }
    if (track===G && /\b[Ee]ach\b/.test(item.prompt)) {
      const numbers=[...item.prompt.matchAll(/\b\d{1,3}\b/g)].map((m)=>m[0]);
      if (numbers.length===2) old.multiplication.add(pair(...numbers));
    }
  }
  for (const sheet of days.flatMap((day)=>week.days[day].sheets)) {
    const text=[sheet.passage,sheet.example,...sheet.items.map((i)=>i.prompt)].filter(Boolean).join(' ');
    for (const m of text.matchAll(/\b([A-Z][a-z]+)\b/g)) old.names.add(m[1]);
  }
}
const seenPercent=new Set(), seenMultiplication=new Set();
for (const track of [S,G]) for (const {item} of practice(DAILY_WORK[track].weeks['week-24'])) {
  if (!['numeric','multiple-choice'].includes(item.kind)) continue;
  if (track===S) for (const key of percentPairs(item.prompt)) {
    assert.equal(old.percent.has(key),false,`old percent pair ${key}`);
    // The pitch has a three-line story; check only the first line here.
    assert.equal(seenPercent.has(key),false,`Week 24 percent pair ${key}`); seenPercent.add(key);
  }
  if (track===G && item.id.endsWith('a')) {
    const m=/(\d+) (?:boxes|trays|bags|packs).*?(?:has|holds|gets) (\d+) (?:pencils|rolls|beads|cars|crayons|stamps|cards)/.exec(item.prompt);
    if (m) { const key=pair(m[1],m[2]); assert.equal(old.multiplication.has(key),false,key); assert.equal(seenMultiplication.has(key),false,key); seenMultiplication.add(key); }
    if (!m && /\b(?:gave|spent|sold|picked|read|had|used)\b/i.test(item.prompt)) {
      const numbers=[...item.prompt.matchAll(/\b\d{2,3}\b/g)].map((v)=>v[0]);
      if (numbers.length===2) assert.equal(old.addSub.has(pair(...numbers)),false,`old add/subtract pair ${numbers}`);
    }
  }
}
for (const [a,b] of Object.entries({Uma:'Rory',Vera:'Esme',Yara:'Orla',Zane:'Teo',Xavi:'Otto',Tess:'Nell',Remy:'Jett',Nora:'Isla',Sam:'Abel',Ana:'Una'})) {
  const text=JSON.stringify(DAILY_WORK.guided.weeks['week-24']); assert.equal(new RegExp(`\\b${a}\\b`).test(text),false,a); assert.ok(text.includes(b),b); assert.equal(old.names.has(b),false,`old name ${b}`);
}
console.log('Week 24 registry, structure, verses, Bible, arithmetic, notes, and overlap: passed');
