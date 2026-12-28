# Computer Quest — Daily Work (design contract)

Status: **revised 2026-09-22 — moving off the shared PC.** §§0–8 below (v1, "approved... go ahead") shipped and is live at commit `a0557fa` as a tab in the CodeQuest hub. Jesse has now asked for a different shape entirely (§0a). v1 is kept below as a record of what shipped and because its content/schema layer (§§1–3) is fully reused, not because it's still the target design for the kid-facing side.
Grounded in a real sample: `Grade5_Week11_Packet_PRINT.pdf` (10yo, Week 11). §0a supersedes the "same shared Windows PC, one tab" framing below.

## 0a. Revision 2026-09-22 — a dedicated page per boy, on his own iPad
Each boy gets his **own dedicated iPad** (not shared, always available — confirmed 2026-09-22), iOS 27. Daily Work moves **off** the CodeQuest hub/Windows PC entirely and becomes its own page, reached directly, not through Gear/Wardrobe/Trader/Quests/Typing. The rest of Computer Quest (character, gear, lessons, battle, typing) stays exactly as shipped, on the Windows PC, completely unaffected — this is a clean split, not a merge. Because it's a dedicated device, there's no profile picker on this page and no cross-device sync to build — confirmed explicitly, reopening that question isn't needed (Jesse: "they'll have a dedicated machine... let's build it the way I'm saying").

**What changes for the kid, concretely (his own words, 2026-09-22):**
- Opening the page lands on a **calendar**, not straight into today's work.
- Tapping a day opens that day.
- A day **auto-marks done** once finished — no separate "submit" ceremony to notice.
- Each **sheet is its own full page** ("appears the same as the sheet"), not several sheets stacked in one scroll — closer to the original PDF's one-page-per-subject feel (§1), including its light, paper-like look rather than the CQ hub's dark theme, since this page no longer needs to visually match tabs it no longer sits next to.
- Kids can **both** type into the existing fields (numbers, word bank, coins — all unchanged, all reused) **and** actually **write/draw on the page itself** to show their work, finger or Apple Pencil — a real new capability, confirmed explicitly over "just typed, styled like the sheet" (2026-09-22: "i want them to be able to do both").

**Why a dedicated page instead of the hub:** the hub's per-boy Computer Quest identity (gear, gems, character) has nothing to do with worksheets, and the new calendar-first, one-sheet-per-page, draw-anywhere shape doesn't fit a tab panel. Keeping it as its own page also means it can be genuinely modern (next section) instead of constrained by the rest of the app's old-device caution.

**iOS 27 changes a real constraint, not just a preference.** This whole codebase has carried old-iPad-Safari caution since a real incident (the "World 2 glitch" — an `.at()` call broke a lesson on an old iPad; `test/syntax-compat.test.js` still guards `src/ui`, `src/engine`, `src/blocks`, `src/levels`, `src/cq` against ES2021+ syntax because of it). `src/pro/` is already exempt from that scan because it's a separately-shipped, modern-only surface. **The new Daily Work page is exempt the same way, for the same reason, now confirmed by a real device check (iOS 27) rather than assumed:** write it modern, no defensive syntax avoidance, use `Pointer Events` + `<canvas>` for the drawing layer freely — iOS 27 Safari supports all of it natively. Its own directory stays out of `syntax-compat.test.js`'s `DIRS`/`FILES` list, mirroring `src/pro/`'s exemption exactly (see §8b).

### Calendar (the new landing screen)
Each tile shows a status, using the **same priority order** as the parent tracker's `dayStatus()` (`daily-work-parent.js`) — *not started / in progress / awaiting check / needs fixes / complete* — just shown directly to the kid instead of hidden behind the parent PIN, and as of the iPad page it's its own copy (`src/daily/calendar.js`'s `dayStatus()`, duplicated not imported — see §8c step 1's note on why) rather than a literal reuse of the hub's function. Showing "needs fixes" to the kid directly is fine here — it's exactly the information he needs to act on, and it's already true information, not a grading reveal (see the neutrality rule below, which is unaffected).

**2026-09-22 revision — a full month grid, not just the current week.** Jesse: he wants the boys to be able to "go back and see what they did for the months as they go by." The calendar is now a real Sunday-first month grid (`buildMonth()`) with prev/next navigation (capped 12 months back, 1 month forward — there's never future content to look ahead to). Only the real calendar week containing **today** is ever live/clickable (computed directly from today's date via `realWeekDates()`, independent of any week's `assignedWeekOf`, which live content doesn't currently set); every other cell is either read-only (a past/future day, not part of today's live content) or blank (a weekend, where nothing is ever scheduled).

**Why history needed its own storage, not just `dailyWork`:** content genuinely rotates month to month (only one week has ever existed in `content.js` at a time), and `state.js`'s `normalizeDailyWork()` — deliberately, for the hub — drops any stored week whose id isn't in the *current* `DAILY_WORK` content. Left alone, that would silently erase a month's worth of history the moment its content got replaced. `src/daily/store.js` gained a separate `history` bucket, keyed by real ISO date (not week/day ids), storing only a coarse status snapshot (never item-level answers) — `snapshotHistory()`/`historyFor()`, capped at 400 entries (~18 months of weekdays). `app.js` snapshots the current real week into history on every calendar render (`snapshotToday()`, an upsert, not a log) — that's what makes "today's" status still show correctly once next month's content replaces this week's.

A historical day is **never clickable** — its content doesn't exist anymore to page through or answer, only its last-known status is shown. The memory-verse reference card (see "Memory verse" under Manipulatives below) moved off the calendar's body — no room for it inline on a full month grid — into its own screen (`renderVerseScreen()`), reached via a button (`data-action="open-verse"`).

**Groundwork for next month, explicitly:** `buildMonth(store, year, month, todayIso)` takes any year/month, not just the current one — nothing about the grid itself is hardcoded to September 2026. The calendar section carries `data-month`/`data-season` attributes (season derived from a plain month→season table) for CSS to theme against, and a reserved `.cqd-mascot` container for a kid-friendly avatar/robot companion — both intentionally left for the visual pass (see the P13 ticket, ledger 2026-09-22) rather than hardcoded here.

### One sheet, one page
Inside a day: each of that day's own `Sheet`s (in order — **not** the week's Memory Verse sheet, which moved to the calendar screen as an ungraded reference card, 2026-09-22, see below) is its own full page — `intro`/`example`/`citation`/items exactly as already authored (§3, unchanged), styled closer to the original PDF's card language (colored subject header bar, gold dashed worked-example box) on a light, paper-toned page rather than the CQ hub's dark navy. Simple next/back paging between a day's sheets, not one long scroll. All the existing item-kind renderers (numeric, fill-blank, scale, short/long-text, the real coin-total interactive) are reused as-is — this is a new page shell and visual skin around proven, tested logic, not a rewrite of it.

### Manipulatives — coins this week, more subjects coming (added 2026-09-22)
Jesse, after the first visual pass: "when he counts the money that its put into a jar and tallied up, the idea is that im trying to teach him how to distinguish the coins hell need to make a certain amount of money up" (guided track) and "for the older one we just want his percentages to be interactive if possible" (standard track), plus explicitly: coins are this week's content only — dollar amounts and other math concepts are coming in future weeks and will need the same hands-on treatment. Three things shipped from this:

- **Coin jar + tally marks** (`src/daily/sheet-view.js`'s `coinJar()`/`tallyMarks()`, guided track's build-the-amount coin items). A jar fills and tally marks (groups of 5) count up as coins are tapped. **Its fill level is a function of coin COUNT against a fixed visual cap, deliberately never money-in vs. the target amount** — a fill gauge tied to the target would be exactly the live correctness comparison the coin interactive was built to avoid (§ neutrality rule, unchanged). This is a real constraint on any future fill-gauge-style manipulative too: cap-based, never answer-based.
- **100-square percent-shading grid** (`src/daily/sheet-view.js`'s `percentGridItem()`, standard track's percent items — `content.js` gained a small additive `unit: 'percent'` field on the relevant items, read only by this page; the hub's own renderer never looks at it and is unaffected). One big tappable surface (not 100 individual buttons — both physically impossible at a legible size and unnecessary), tap/click anywhere to shade up to that row/col via a dedicated `daily-percent-set` action (`updateDailyWork` gained a 2-line additive branch reusing `daily-scale`'s existing "store a plain number" write). Only items with an integer answer get the grid (87.5% can't be shaded on a 100-square grid) — the one non-integer item this week stays a plain numeric input.
- **Memory verse → ungraded reference card, not a daily quiz.** Originally the verse was a `fill-blank` item repeated inside every day's paged flow (answer it fresh five times a week to unblock submit). Jesse's read: it's for a Friday recitation to him, not graded homework — "something they come back to." Now `sheetsForDay()` (`src/daily/sheet-view.js`) excludes the week's `weekItems` sheet entirely from the gated/paged/graded flow, and a separate `weekVerse()` function reconstructs the full correct verse text (blanks filled with their answers, highlighted) for a standing card on the calendar screen (`.cqd-verse-card`). Never blocks any day's submit, never appears in parent mode's check-work list, never graded. This change is isolated to `src/daily/` — the still-shipped-but-soon-to-be-removed PC hub tab's own rendering is untouched.

**Standing direction for future weeks:** coins are one instance of a general pattern — a hands-on manipulative that visualizes a quantity being built up, with genuinely reusable underlying mechanics (a fill gauge, a tally counter, a shading grid) rather than one bespoke widget per math concept. Dollar amounts are the next concrete one Jesse named. See the P12 animation/groundwork ticket (ledger, 2026-09-22) for what got generalized vs. left coin-specific.

**P12 (2026-09-22, Codex gpt-6-astra) shipped the actual groundwork, verified by the lead:** `src/daily/manipulatives.js` — `quantityVessel({count,cap,label,skin})` (the jar is now a `skin` on a generic fill gauge — a future bill-stack manipulative supplies its own skin/CSS custom properties, no new fill logic), `tallyMarks()`, `shadeCells()` (the percent grid's cell renderer, reusable for any N-cell field). `src/daily/motion.js` — `createDailyMotion(root)`, a presentation-only capture/re-render/animate bridge that never reads or writes app state. Full extension contract (how to wire in a new manipulative, what NOT to do — e.g. don't reuse the `.cqd-percent-grid` class for a non-percent field) is written out in `.foreman/scratch/result-P12-animation.md`; read that before building the next manipulative rather than re-deriving the pattern from the CSS.

### The drawing layer
A full-page `<canvas>` overlaid on each sheet — a **page-level scratch layer**, not a new item kind tied to one question, closer to real paper's margins than a form field. Kids write/draw anywhere on the sheet with a finger or Apple Pencil (`Pointer Events`: `pointerdown`/`pointermove`/`pointerup`, unified across touch/pencil/mouse — no separate touch-event handling needed on iOS 27). Shipped toolset (2026-09-22, `src/daily/drawing.js`): pen, eraser (`destination-out`, wider than the pen) and Clear (2026-09-23: the eraser was added after a real need — switching Type/Draw meant scrolling to the top of a long sheet, so the Type/Draw + Pen/Eraser toolbar is now `position: sticky` at the top of the sheet; sticky rather than bottom-fixed because the iPad keyboard moves fixed-bottom bars). No undo. Since the canvas sits on top of the same page as the typed fields, a Type/Draw mode switch decides which one receives taps at a time (canvas `pointer-events:none` in Type mode, `auto` in Draw mode) — otherwise ink strokes would eat taps meant for inputs, or vice versa; the ink itself stays visible on the page in both modes. Saved as a compressed image (`canvas.toDataURL('image/webp')` at a capped, non-retina resolution to keep it small) alongside that sheet's item state, restored on reopen. A day's "done" status is still driven purely by the existing `ready()` logic (every typed/tapped item answered) — the drawing layer is supplementary context for the parent to look at, never something the app scores or requires a minimum amount of.
**The neutrality rule still applies in full:** nothing about the drawing layer may hint whether an answer is right — it has no relationship to any item's `answer`/`targetCents` at all, it's pure ungraded scratch space. A drawn/written item is reviewed by the parent the same way free-text already is: the parent looks, the parent decides — no new grading logic, no auto-suggestion attempted on ink.

### Storage
Its own localStorage key (e.g. `codequest-daily-v1`), separate from `codequest-v1` — not because they'd collide (different device, different browser entirely) but so the same URL opened anywhere never risks reading or writing the wrong blob. Reuses `content.js`/`state.js`/`schedule.js` unchanged (pure data/logic, no hub coupling). One-time setup on first open per iPad: which boy's content (`guided` vs `standard` track) — asked once, stored locally, never asked again, since the device is his. Setting a parent PIN the first time follows the exact same flow already built (`hasParentPin`/`checkParentPin`/`setParentPin` from `progress.js`) — parent-mode checking happens right there on the iPad, since that's where the data lives now.

**Save finishes the day (2026-11-23).** Younger son's Wednesday never got its green check: the grown-up marked everything Correct and the calendar stayed on the half circle ("In progress"). Cause: a day only counts as done when it was handed in AND every item is Correct, and Wednesday (no math: three CodeQuest questions plus one typed Bible answer) is the day the boy most often never hands in, because "I'm done" stays off until every answer is typed and nothing says which one is missing. Fix in `parent-view.js` and the hub's `daily-work-parent.js` `gradeDailyWork`: if, after a Save, every item of the day is Correct and there is no hand-in time yet, the Save time becomes the hand-in time. A day with any unmarked or Incorrect item is NOT finished. `saveSummary()` puts one parent-only line above Save saying either "all done" or exactly why there is no check yet (N items not marked Correct / N sent back). Guarded by `test/daily-parent-handin.test.js` (mutation-checked); browser: `.foreman/scratch/browser/wed-nosubmit.cjs`.

### Saved answers: stale pages and the backup copy

An older Safari page used to drop answers for weeks absent from its own content when it saved anything. That erased a newer week while leaving the track and parent PIN intact. The current normalizer keeps up to eight unknown newer weeks, and a page refuses to save when the saved `contentLevel` exceeds its own content level; it shows a Reload alert. Each successful answer save writes a second copy to `codequest-daily-backup-v1` alongside the main `codequest-daily-v1` key. Since the 2026-12-20 hardening that copy is add-only: it is the new answers plus anything the previous backup held that the new answers lack, so a save can never make the backup smaller, and a failed write never deletes it. The app itself never deletes an answer key (clearing an answer stores an empty value, which wins over the backup); a test that deletes a key by hand will see it come back from the backup. Reads restore from the backup by filling missing week, day, sheet, and item keys only; existing answers, including null values and parent marks, win. `contentLevel` is the greater of the page's highest authored week and the level already saved. Close all Safari tabs on both iPads before a new week goes live.

### Safer saving and backup file (2026-12-20)

The older son's saved work vanished twice. An audit (static code review, real-browser multi-tab and old-build tests, iPad Safari research, date and track tests, and a model-based fuzz harness) found no app code that deletes both saved copies, so the likely cause is Safari or iPadOS resetting or hiding the site's storage (a Private tab, another Safari Profile, a Home Screen icon, "Clear History and Website Data", or low-disk eviction). The backup key lives in the same localStorage, so it cannot survive that. The hardening, in `src/daily/store.js`: one parse of main per save and a rebase onto the latest saved copy that adds this tab's answers add-only; a rebase never writes a null track or a default PIN over real ones; a failed main write retries once after freeing ink, puts the ink back if the retry fails, and never deletes the backup; the backup also carries track, PIN state (not the PIN itself after a recorded reset) and history. Harness: `.foreman/scratch/week24/audit/fuzz/` (`node known.mjs --search 300`).

Parent Mode has a Backup section (`src/daily/backup-file.js`, handlers in `app.js`). "Save a backup file" opens the iPad share sheet with a JSON file (or downloads it) so it can go to Files, Mail or Drive. The file holds answers, track, history, block fills, chores and payday data, but no drawings and no PIN. "Restore from a backup file" validates the file, shows what is inside and which iPad it is for, and then only ADDS what is missing: it never changes an existing answer or the PIN, and a restored iPad asks for a new PIN. The boy picker also offers restore when no track is saved. Safari can wipe a site's storage; only a file kept outside Safari survives that.

**Failed saves never throw an answer away.** `store.js` remembers every edit whose write to this iPad failed (storage full or blocked) in a per-page `unsaved` map. Until a save works, those edits win over the older saved copy, so an answer typed during a failed save does not vanish on the next refresh or save, and an answer the child cleared does not come back. The map empties after any successful write. Edits made in two open tabs are still resolved by "the latest saved copy wins; a tab only adds items the copy is missing"; the fuzz harness still shows rare two-tab races under injected storage faults (a hand-in time, the same answer typed in two tabs, a read glitch hiding a newer page's unknown items). None lose an answer in a single tab.

**Weekly backup reminder.** At the top of Parent Mode a short note shows when this iPad has answers and no backup file was saved in the last 7 days (or ever). It disappears after "Save a backup file". The Backup section also shows the answer and week counts ("13 answers across 1 week") and the date this iPad's storage started, so an iPad that suddenly says "since today" is a sign storage was reset.

**Save reliability (2026-09-23) — answers must never fail to save.** A parent reported the check-work page showing "not answered" for work the boy had done. Reproduced in a real browser against the deployed build, three separate ways: (1) *the check page opened on today, not on the day that needed checking* — on a Wednesday with only Monday submitted, every item read "Not answered" while the answers were in fact saved (the most likely cause of the report); (2) a stale second tab wrote its old copy of the whole store over newer answers; (3) when localStorage was full, `setItem` threw, nothing was saved, and nothing told anyone. Fixes, all in `src/daily/`: `store.js` `commit(current, change, opts)` is the one write path — it applies each change to the LATEST saved answers (not the tab's stale in-memory copy), never throws, and returns `{ core, ink }`; the in-memory copy is used as the base only if the saved one is missing/unreadable or the last save failed, so nothing typed is lost; `refreshed()` lets a tab adopt newer saved answers (used on render, on `storage` events, and when the tab becomes visible). Drawings moved to their own key `codequest-daily-ink-v1` with a fixed budget (`INK_BUDGET`, oldest sheets evicted first, never the sheet being drawn) and are the first thing dropped when the ~5MB origin quota is full, so scratch work can never block answers; a store saved by the earlier version (drawings inside the answers blob) migrates on `load()`, drawings first. `drawing.js` `encodeInk()` caps one saved frame (Safari cannot encode WebP and returns a much bigger PNG). If even that fails, `app.js` shows a neutral fixed banner ("This iPad is not saving right now...") and keeps the answers in memory, retrying on every later change. `navigator.storage.persist()` is requested best-effort. `parent-view.js` `suggestedDay()` opens check-work on the latest day waiting for a parent, else today if it has work, else the latest day with any work; an empty day names the days that do have work. The PC hub (`src/progress.js`) already re-reads before every write and its lesson UI already reports failed saves, so it needed no change. Guarded by `test/daily-page.test.js` (quota-limited storage, two-tab, wiped storage, migration, ink budget, `suggestedDay`) and the browser suite's `persistence` and `migration` sections (`.foreman/scratch/browser/daily-regression.cjs`).

## 0. Why this exists (v1 — shipped, superseded for the kid-facing side by §0a)
The printer broke. Jesse used to get a weekly packet from a separate session and print it for the boys. Two changes happen at once: it goes digital (a real tab in CodeQuest, on-screen instead of paper), and the content itself is now authored directly in this project instead of a separate PDF-generating session — no document handoff, no transcribing (§2). Jesse still tells the lead what each week should cover per boy; the lead writes the actual items straight into the schema below. Kids do the day's work on-screen, Jesse checks it in a locked parent mode from the same PC, wrong answers bounce back for the kid to fix, and a tracker shows whether a day got done at all.

## 1. Reference shape (from the one real sample so far)
Not a flat "2 generic sheets/day." The Week 11 PDF Jesse sent is now the *pacing and tone reference* for everything authored going forward (§2), not a document that keeps arriving — worked example before problems, "now you try" numbered lists, harder as the week goes, Friday mixed review:

- **Memory Verse** — one item, not tied to a weekday. A Bible verse with blanks, a word bank (e.g. "press", "prize"), then "write it 2 times — try the last one from memory." Sits at the top of the week.
- **Monday / Thursday / Friday** — a **Math** sheet + a **Word Problems** sheet. Each has a short method reminder, one or two worked examples, then a **"Now you try!"** list of 4–5 numbered problems ending in a blank line. Every one of these is free-typed (a number or "12%"), never multiple choice.
- **Tuesday / Wednesday** — a **Math** sheet + a **CodeQuest** sheet: "play CodeQuest for 15–20 minutes," then 3 questions — which level you reached (free text), 1–2 sentences on what you built or learned (free text), and a 1–5 "how tricky" rating (not right/wrong, just a number).
- **Coins/money (younger boy)** — his own real Week 11 packet (`Grade4_Week11_Packet.pdf`), read in full 2026-09-22: a coin-value review row Monday, then coin-combination practice all week (single combos → crossing $1 with bills → two-ways-required → messy amounts like 84¢ → mixed review), plus fixed-pile word problems ("you have 3 dimes and 4 pennies, how much?"). This packet was generated but never delivered — the printer broke first — so it's the actual current week for him, not a future one. Needs a real on-screen interactive per Jesse's choice, not just a typed word problem — see the `coin-total` item kind in §3.

So the second sheet's *subject* changes by day, and Memory Verse doesn't belong to any single day at all. The data model below reflects that instead of assuming a fixed 2-slot shape.

**Answer keys:** the packet shows no answers. The lead computes the correct value for every numeric item when authoring the week (confirmed with Jesse — no separate answer-key document exists). Free-text and rating items have no "correct" value; the parent judges them.

**Handwriting items:** "write it 2 times" doesn't translate to typing. The digital version keeps the fill-in-the-blank part of Memory Verse and drops the copy-it-twice instruction. If Jesse still wants the handwriting rep, that stays a paper/notebook thing outside the app.

**Nice overlap:** Tuesday/Wednesday's CodeQuest sheet is about this same app. "Which level did you reach" is a candidate to pull from the boy's real save data later instead of him retyping it — noted as a fast-follow, not built in v1.

## 2. Weekly authoring — done here, not a separate session
**Confirmed 2026-09-22:** no more separate PDF-generating session, no document handoff. Each week, for each boy, Jesse tells the lead what to cover — topics, skill focus, grade level, anything to reinforce from last week — the same kind of brief he'd have given that other session. The lead writes the week directly into the data shape below (worked examples, problem wording, numeric answer keys) and commits + pushes it, the same way lesson content in `pack1.js` was authored from Jesse's description. **Jesse stays the one deciding what gets taught and when; the lead does the writing.** No self-serve authoring UI in v1 — a later add if the back-and-forth becomes a bottleneck.

Jesse also handed over the full context brief the old session ran on. Everything about ITS pipeline is retired — no Python/wkhtmltopdf, no duplex-print blank-page trick, no color-printer or OCR-verification concerns; none of that applies once the output is on-screen, not paper. What carries forward is the **standing content rules**, unchanged by the delivery method:

- **Ask how last week landed, per boy, before planning the next one.** Never ramp difficulty blind.
- **Plan a week in text first, get Jesse's go-ahead, then author it.** Never build a week on spec.
- **Every Math/Word-Problems sheet opens with a worked example** (a fully solved model problem) before any practice problems. Not optional.
- **Full instructional paragraphs** explaining *why* a method works, not short one-liners.
- **No answer key ever shown to the kid** — already satisfied by the app's own design (nothing is marked correct/wrong until a parent checks it in §5).
- **CodeQuest days: 2 per week per son, replacing a Word-Problems slot, not adding to the pile.** Not fixed to Tuesday/Wednesday specifically — that's just what's been used so far.
- **Chore-price reference** (both grades, for realistic word problems): take out trash $0.75 · vacuum/sweep $1.00 · wipe counters $0.75 · set/clear table $0.50 · tidy living room $1.00 · unload groceries $0.75 · clean litter box $0.50 · load/unload dishwasher $0.75 · help make dinner $1.00 · foot massage for Mom $2.00 · laundry fold/put away $1.50 (G4) / full wash-dry-fold $2.50 (G5) · say memory verse from memory $1.50 (changed for Week 12; "water the plants" is off the list). A separate Give/Save/Spend + chore-calendar system uses these too — out of scope here unless Jesse says otherwise.

## 2a. Week 11 standard track, Tuesday to Friday — re-authored 2026-09-23
The 10-year-old finished Monday (the old fixed 100-square grid on every problem) and stalled: the jump from "percent of 100" to "6 out of 8" was too big, and he was still not breaking a problem into smaller pieces. Monday stays as it was. Tuesday to Friday were rewritten as one ramp built on a **block bar that fits each question** (`src/daily/blocks.js`): 6 out of 8 draws 8 blocks (12.5% each); a big whole is grouped into friendly blocks (3 out of 12 is 4 blocks of 3, 25% each; wholes up to 10 get one block per item, otherwise the block count is 4, 5, 10 or 20 where the numbers divide cleanly). The same three steps every time: count the blocks in the whole, find what ONE block is worth (100 divided by the block count), count the blocks you have and multiply. How much the bar labels for him fades by weekday, authored per item as `help`: Tuesday `all` (every block labeled, running total read out — deliberately close to a worked example), Wednesday `unit` (only what one block is worth), Thursday `clues` (one or two randomly chosen blocks labeled, seeded by the item id so they are the same on every reload, never the block the answer lands on), Friday `none` (just "the whole is N blocks = 100%"). He still TYPES the percent; the blocks are working-out only, saved separately (`store.blockFills`) and never graded. Neutrality holds: `blockView` never reads `item.answer` or what he typed, so nothing on his screen says right or wrong (tested). Each Tue-Fri math sheet opens with a plain-language intro and a worked example (Friday sheets intentionally have none). "X% of a number" problems are dropped this week so the skill is learned as "part out of whole" first; they can return once it clicks. The guided track (younger son) is unchanged.

## 2b. Week 12 — imported from Jesse's own plan, 2026-09-27
Jesse planned Week 12 in another session and pasted the plan verbatim (`.foreman/scratch/week12-plan-source.txt`); the lead typed it into `content.js` (`guided12`, `standard12`, both `assignedWeekOf '2026-09-28'`). Week 11 keeps `'2026-09-21'`; `currentWeek()` (`schedule.js`) picks by date, so **Week 12 replaces Week 11 from Mon 9/28**, and on Saturday/Sunday the week that just ended still shows (catch-up), so unfinished work is not lost over the weekend. Subjects stay Memory Verse (week-level reference screen; the plan's "copy the verse twice" is not built), Math, Word Problems, CodeQuest.

- **Younger son (guided):** verse 2 Corinthians 9:7. Tithe coin-building all week. Each item is a `coin-total` (`targetCents`, `coinSet`) with additive fields: `payCents` (the coins must ALSO be able to pay this amount exactly, checked by `canPayExactly` in `daily-work-ui.js`, a 0/1 subset-sum), `mustHave {denom, min}` (e.g. "include a dime"), and `parentNote` (parent-only model answer). Wed "Can I pay my tithe?" uses yes/no fill-blanks and a one-coin `coinSet` (nickels only). Multiplication and word-problem items are plain numeric/short-text.
- **Older son (standard):** verse Isaiah 40:31. Percent of a whole with one block per item (`perItem: true`, up to 50 blocks, each worth 100 ÷ blocks). Help fades by day through `help`: Mon and Tue `all`, Wed `unit`, Thu `demand` (blocks hidden behind "Show me the blocks"; reveal is session-only and resets on reload), Fri plain typed answers (no bar). No new percent skill was added.
- **Grading:** parent-side suggestions only. Parent check work shows a "Tithe $0.20: these coins can/cannot pay it exactly" line and a "For you:" note; neither ever appears on a kid page (tested). Neutrality rule unchanged: the kid never sees right/wrong.
- **Chore reference change:** "say memory verse from memory" is now $1.50 and "water the plants" was removed.
- **Open flags for Jesse:** 8-problem younger math sheets may be heavy; Thu/Fri word-problem difficulty kept as planned; confirm how Week 11 landed per boy (the older son had only done Monday) before Week 13.
- Tests: `test/cq-daily-week12.test.js`; the coin/tithe answers are re-derived with model coins inside the test, not read from the note text.

## 2c. Week 13 — from the Drive handoff, 2026-10-04
Planned in the Claude desktop app and handed over as the Google Doc `Week 13 plan` in the Drive folder `CodeQuest Plans` (see `docs/computer-quest/planning/`), not pasted. `guided13` / `standard13`, both `assignedWeekOf '2026-10-05'`; Week 12 is untouched and the weekend catch-up shows it Sat/Sun 10/3-10/4. The doc says "build every sheet exactly as written", so wording, answers and parent notes are the doc's (each item's `parentNote` is the plan's "Parent note" column; coin items put the plan's "Answer" column, the model coin set, in front of it).

- **Bible Reading (new subject, both boys, third sheet Mon-Fri):** `subject: 'bible-reading'`, title `Bible Reading: <passage>`, a how-to, no worked example, one `long-text` item (a real writing box; the plan calls it a "short answer", the app's grown-up-judged written answer). No passage text on screen; the boys read from their own Bibles. Own colour and icon in `daily.css` (`[data-subject="bible-reading"]`), otherwise an unknown subject falls back to the Math cross.
- **CodeQuest sheet:** `codeQuest13()` uses the plan's wording (title `CodeQuest Day`); the level is typed as short text and not recorded.
- **Older son:** every Math percent has a think-first line before it (`half-A-of-B`, fill-blank, word bank `more, less`; no problem is exactly half). Help by day: Mon `unit` ("1 block = X%"), Tue `clues` (1-2 labelled blocks, never the answer's block or the last), Wed `none` (bar only), Thu `demand`, Fri plain typing. Block sets of 10, 16, 20, 25, 40, 50.
  - `blocks.js`: `perItem` now also accepts a two-decimal block (`cleanPerItemUnit`), so 16 blocks of 6.25% draw; without `perItem` the old rule (one decimal) is unchanged. 16 blocks sit 8 across (`cols`), so "half" is exactly the first row.
- **Younger son:** tithe builds, restricted trays (two coin types at once), "must include a coin", yes/no, multiplication, money word problems. Count-the-pile items (first use): `pile` coins, answer stored in CENTS, typed in DOLLARS ("1.25"); the parent suggestion accepts the dollars and, tolerantly, the same amount in cents (`gradeSuggestion` in `parent-view.js`).
- **Verses:** Romans 12:2 has three blanks (`weekVerse` is generic over any number); Matthew 5:16 two.
- **Checked against live Weeks 11/12 (the planner could not see them):** no older-son pair repeats Week 12, two repeat Week 11 (`3 out of 10`, `5 out of 20`); no tithe amount, multiplication fact or story name repeats; no worked example is reused as a practice problem. Left as the plan wrote them.
- Tests: `test/cq-daily-week13.test.js` (every answer re-derived: model coins parsed from the notes and checked with `canPayExactly`, yes/no from the coins in the prompt, percents `100*part/whole`, Wednesday leak-proof at every fill, kid pages leak nothing); browser: `daily-regression.cjs week13 week13-complete`.

## 2d. Week 14 — from the Drive handoff, 2026-10-12
Planned in the Claude desktop app and handed over as two Google Docs in the Drive folder `CodeQuest Plans`: `Week 14 plan` (Math, Word Problems, CodeQuest, verses) and `Week 14 Bible reading (updated)` (the third sheet every weekday; it supersedes the plan's older Bible description, and the older Bible doc was trashed). `guided14` / `standard14`, both `assignedWeekOf '2026-10-12'`; Week 13 is untouched and the weekend catch-up shows it Sat/Sun 10/10-10/11. From Mon 10/12 to Sun 10/18 Week 14 shows; Mon 10/19 shows nothing until Week 15 exists. Wording, answers, word banks and parent notes are copied from the docs; the plan's "INTENTIONAL REPEAT" markers stay in grown-up notes and never reach a kid page.

- **Multiple choice (new item kind, see section 3):** Bible Reading Mon, Tue and Thu are three questions with three lettered choices, the same for both boys. The kid taps a card and is never told whether it is right; Parent Mode shows the pick, the correct choice and the note, and a wrong mark clears the pick and reopens that question. With only three choices a retry can be guessed by elimination.
- **Bible Reading (third sheet Mon-Fri, both boys, same passage):** Exodus 1:1-22, 2:1-25, 3:1-22, "4:1-23, then 4:27-31" (4:24-26 left out on purpose), 5:1-23. Wed and Fri are one `long-text` item ("Write 2 sentences." older, "Write 1 or 2 sentences." younger). Helpers `choice()`, `bibleChoice()`; typed days reuse `bibleReading()`.
- **CodeQuest sheet (Tue, Wed):** the plan's text is identical to Week 13, so `codeQuest13()` is reused.
- **Older son (new skill, decimal multiplication):** Mon tenths, Tue hundredths and the ignore-the-point shortcut, Wed decimal times decimal, Thu all together then percent blocks, Fri real life. Lines 1a/1b/1c are separate items kept in order. Wed: a `fill-blank` "bigger, smaller" line before each problem. Thu: estimate lines, and the percent blocks (3 out of 16, 11 out of 40) use `wholeBlocks` with `help: 'unit'` ("1 block = X%"); Fri: 10 out of 16 and 33 out of 40 with `help: 'clues'`. Typed decimals are compared as numbers, so 2.5 = 2.50.
- **Younger son:** Mon/Tue percent as "out of 100" with coins and the money jars (plain typed numbers, no percent sign); Wed-Fri choosing add / subtract / multiply / divide (each story is an operation line from a word bank, then a "Solve it." line), with Week 13 multiplication facts repeated on purpose. Math sheets stay at 7-8 items.
- **Verses:** Ephesians 4:31-32 (three blanks: bitterness, behavior, forgiving); Colossians 3:13 (two: faults, forgave).
- **Checked against live Weeks 11-13:** no story name or percent-block pair repeats; no worked example is reused as a practice problem; the only repeats are the plan's intentional ones.
- Tests: `test/cq-daily-week14.test.js` (decimal products via BigInt, stepped chains, bigger/smaller, percent blocks, coin percents, operation choice and result, Bible multiple choice, kid pages leak nothing) and `test/cq-daily-choice.test.js` (the multiple-choice engine); browser: `daily-regression.cjs week14 week14-complete`.

## 2e. Week 15 — break week, 2026-10-19
From `Week 15 plan` and `Week 15 Bible reading` in Drive. `guided15` / `standard15`, assigned Monday 2026-10-19; Week 14 remains available through Sunday 10/18, Week 15 through Sunday 10/25.

- **Break week:** one Bible Reading sheet each weekday; no Math, Word Problems, CodeQuest, or memory verse. `weekItems` is empty and `breakWeek` is true.
- **Celebration:** first Bible Reading opening triggers a one-time per-boy pop-up. Its exact plan text includes Matthew 7:11, two gift bullets, `Love, Dad`, and `I'm ready!`; a trophy button reopens it during the week.
- **Monday and Tuesday:** Exodus 4:1-23, then 4:27-31, and Exodus 5:1-23 reuse the Week 14 Thursday and Friday sheets exactly, including the app's balanced multiple-choice options.
- **Wednesday:** Daniel 1:1-21, three multiple-choice questions.
- **Thursday:** Daniel 3:1-30, three multiple-choice questions.
- **Friday:** Daniel 6:1-23, then 6:25-28, one typed answer; Daniel 6:24 is omitted on purpose.
- **Both sons:** same passages and multiple-choice questions. Typed prompts end `Write 2 sentences.` for older son and `Write 1 or 2 sentences.` for younger son.
- **Parent review:** every question has a parent note. Correct letters and notes stay off kid sheets; the app does not mark answers for the boy.
- **Tests:** `test/cq-daily-week15.test.js` covers schedule, exact content, Week 14 reuse, celebration blocks, choice lengths, and kid-render isolation. The Week 13/14, choice, daily-work, UI, page, and syntax-compat tests pass.

## 2f. Week 16, 2026-10-26
From Week 16 plan in Drive. guided16 / standard16, assigned Monday 2026-10-26; Week 15 stays available through Sunday 10/25 and Week 16 through Sunday 11/01.

- Normal week: three sheets each weekday, Math first and Bible Reading third. Word Problems is second Monday, Thursday, and Friday; CodeQuest is second Tuesday and Wednesday.
- Older son: decimal multiplication returns through tenths as dimes, hundredths as cents, decimal times decimal, then mixed practice and percent blocks.
- Older son: Monday and Tuesday use stepped lines; Wednesday uses bigger/smaller checks; Thursday's 16- and 40-block bars show one-block values; Friday's bars show a few clues.
- Younger son: multiplication facts build from 2s to 4s, nickels and dimes for 5s and 10s, and 5s plus 2s for 7s. Math stays at seven items Monday through Thursday and eight Friday.
- Younger son: Tuesday includes a seven-nickel count-the-pile item in dollars; Friday includes one coin percent item and an ungraded 1-to-5 confidence scale.
- Both sons: CodeQuest Day on Tuesday and Wednesday reuses the existing three-question sheet.
- Both sons: Bible Reading reuses Week 15's exact Exodus and Daniel sheets, with the track-specific sentence count on typed days.
- Memory verses: Psalm 119:105 (NLT), lamp and light, for younger son; Proverbs 3:5-6 (NLT), trust, understanding and path, for older son.
- Parent notes preserve the plan's INTENTIONAL REPEAT statements. Kid-facing text and rendered sheets do not show parent notes or authoring markers.
- Tests: cq-daily-week16.test.js independently derives answers, checks the 16- and 40-block views, Bible reuse, schedule, verses, and rendered pages. Week 15, Week 14, choice, celebration, daily-work, UI, page, and syntax compatibility tests pass.

## 2g. Week 17, 2026-11-02
From the three Week 17 Drive docs. guided17 / standard17, assigned Monday 2026-11-02; Week 16 remains available through Sunday 11/01, and Week 17 through Sunday 11/08.

- Normal week: Math every weekday; Word Problems Monday, Thursday and Friday; CodeQuest Tuesday and Wednesday.
- Bible Reading appears Monday, Wednesday and Friday only, following the later plan update. Monday and Friday have three multiple-choice questions; Wednesday has one typed response per son.
- Monday reads Exodus 19:1-14, then 19:16-25. Wednesday reads Exodus 20:1-21. Friday reads Matthew 22:34-40, then Luke 10:25-37.
- Older son: percent as decimal multiplication, sales tax, discounts, mixed estimates and Friday independent practice. Percent answers use typing boxes, never shading grids.
- Older son: stepped lines are separate items. Tuesday tax and totals, Wednesday pay-percent and sale-price lines, and Thursday estimate lines are retained as written.
- Younger son: 4s use double-double or five groups minus one; 7s use five groups plus two. Math stays at seven or eight items.
- Both sons: CodeQuest Day reuses the exact three-question sheet from Week 13; their Bible multiple-choice questions and keys match.
- Memory verses: Philippians 4:13 (NLT), Christ and strength, for younger son; Philippians 4:6-7 (NLT), pray, thank and peace, for older son.
- Parent notes preserve INTENTIONAL REPEAT statements. Worked examples omit that marker, and kid pages contain no parent notes.
- Four Bible wrong choices were lengthened for Monday q1/q3 and Friday q1/q2 to meet the answer-length rule; all edits are listed in the K17 report.
- Week 17 test independently derives numeric answers and checks schedule, sheet counts, verses, choice balance, and parent-note isolation. Requested regression and syntax tests pass.

## 2h. Week 18, 2026-11-09
From the Week 18 Drive plan. guided18 / standard18, assigned Monday 2026-11-09; Week 17 remains available through Sunday 11/08, and Week 18 through Sunday 11/15.

- Normal week: Math Monday, Tuesday, Thursday and Friday; Word Problems Monday, Thursday and Friday; CodeQuest Tuesday and Wednesday.
- Wednesday has only CodeQuest then Bible Reading, for both sons.
- Bible Reading reuses the Week 17 builders exactly on Monday, Wednesday and Friday, with no new questions.
- CodeQuest Day reuses the Week 13 three-question sheet on Tuesday and Wednesday.
- Older son: sales tax and discounts with two routes, then mixed up/down decisions, a sale-then-tax chain and Friday independent work.
- Older son's more/less and up/down lines use one-blank word banks. Percent and money answers use numeric typing boxes.
- Younger son: 6s as five groups plus one, 8s as doubled 4s, and 9s as ten groups minus one; Friday mixes the facts.
- Younger son's Word Problems have five stories and seven answer lines on each Word Problems day. Operation choices stay Add, Take away, Multiply.
- Memory verses: 1 John 4:7-8 (NLT), continue, child and knows, for older son; 1 John 4:19 (NLT), loved and first, for younger son.
- Parent notes preserve the plan's INTENTIONAL REPEAT text. Worked examples omit those parentheticals, and kid pages hide parent notes.
- Week 18 test derives arithmetic from prompts, checks schedule and sheet counts, and covers kid render and parent grading.

## 2i. Week 19, 2026-11-16
From the local Week 19 plan and final Jonah Bible Reading wording. guided19 / standard19, assigned Monday 2026-11-16.

- Normal week: Math Monday, Tuesday, Thursday and Friday; Word Problems Monday, Thursday and Friday.
- Wednesday has only CodeQuest then Bible Reading for both sons.
- CodeQuest Day reuses the Week 13 sheet on Tuesday and Wednesday.
- Bible Reading covers Jonah 1:1-17, 2:1-3:10 and 4:1-11 on Monday, Wednesday and Friday.
- Older son practices reading the question before tax, tip and discount calculations; the check lines are cut. Each "What is the question asking for?" line shows the problem first (the plan listed the asking line before the story, so he would have answered it blind).
- Younger son practices one digit times three digit multiplication with the strategy card on each Math sheet.
- Each boy has the same Ten Commandments verse page with ten blanks, one per commandment.
- Parent notes retain intentional repeat details; kid pages hide them.
- Scratch paper is deferred to the next ticket.
- Week 19 tests check independent arithmetic, schedule, Bible wording, grading and kid rendering.

## 2j. Week 20, 2026-11-23
From the local Week 20 plan and final Joseph Bible Reading wording. guided20 / standard20, assigned Monday 2026-11-23.

- Normal week: Math Monday, Tuesday, Thursday and Friday; Word Problems Monday, Thursday and Friday.
- Wednesday has CodeQuest and Bible Reading only for both sons.
- CodeQuest Day reuses the Week 13 sheet on Tuesday and Wednesday.
- Joseph Bible Reading covers Genesis 41 through 45 on all five weekdays this week only.
- Monday, Tuesday and Thursday use three choices; Wednesday and Friday use a written response.
- Wrong Bible choices were lengthened to avoid giving away the right answer by length.
- Older son continues tax, tip and discount work; the check lines are cut, and each question-asking line shows the story first.
- Younger son practices two-digit multiplication with the box method: hints Monday, parts Tuesday and blank parts Thursday.
- Friday has no printed box; scratch paper is available under every Math and Word Problems problem.
- Verses differ: Psalm 107:1 (NLT) for the younger son and 1 Thessalonians 5:16-18 (NLT) for the older son.
- Parent notes retain intentional repeat details; kid pages hide them.

## 2k. Week 21, 2026-11-30
Week 21 reviews Week 20 with all-new Math and Word Problems questions. Both boys keep the same teaching text, worked examples, Bible Reading (Joseph, Genesis 41-45, five days) and Tuesday/Wednesday CodeQuest days. The boys finished Week 20's verses, so Week 21 has new memory verses chosen by Jesse (exact NLT wording): Luke 2:11 for the younger son (3 blanks) and John 3:16 for the older son (5 blanks). The current NLT reads "For this is how God loved the world: He gave his one and only Son...", not the "For God so loved the world that he gave" wording of other translations. Parent notes on the older son's problems keep Week 20's style: how the digits work, the wrong answer a boy may have given, and which spellings of a money answer are fine. The younger son's Thursday Word Problems sheet is now "Market Stories" (`market-stories`). Monday box hints keep the method visible without giving away any box answer.

## 2l. Week 22, 2026-12-07
Week 22 comes from Jesse's Drive plan, titled "Week 21 plan" but numbered Week 22 because Week 21 shipped on 2026-11-30. Older son has a store-owner week: comparing deals, percent off followed by a coupon, and two sales pitches. Younger son uses the box method with parts blank all week and estimates first on Monday. Bible Reading covers Daniel 3 and 6 on Monday, Wednesday, and Friday. Memory verses were first Luke 2:11 (older) and Isaiah 9:6 first sentence (younger); on 2026-12-08 Jesse found them too easy, so they became Isaiah 9:6, whole verse (older, 9 blanks) and Matthew 6:33 (younger, 7 blanks), with no other change to the week. A verse ledger (`docs/computer-quest/memory-verses.md`) and test (`test/cq-daily-verses.test.js`) now stop any verse repeating for either boy. Plan fixes D2-D6 add story context to question lines, complete Monday's sneaker deals, replace three repeated younger-son facts/problems, and change three story names. One more repeat was found while building: Monday's bakery story used the same numbers as a Week 21 box problem (23 × 14), so it now uses 21 trays and 16 rolls (336).

## 2m. Week 23, 2026-12-14
Week 23 comes from Jesse's Drive plans "Week 23 plan" and "Week 23 Bible reading". Bible Reading covers Luke 1:26-38, Luke 1:39-56, and Matthew 1:18-25 on Monday, Wednesday, and Friday. Older son follows the same store-owner plan with new numbers and one line per problem; the step lines are removed. Younger son uses the box method with parts blank and estimates first on Monday. Word Problems return on Wednesday. Jesse chose Isaiah 41:10 (older, 8 blanks) and Matthew 1:21 (younger, 7 blanks) because the verse ledger forbids the plan's repeats. Plan fixes D2-D5 replace a repeated price and percent pair, a repeated warm-up, a repeated Wednesday story, and four repeated names. Two more fixes were found at build: the younger Thursday warm-up `50 × 6` (it repeated Week 21) became `50 × 7`, and "A $80" / "a $8" became "An $80" / "an $8" for the older son. Wednesday's Word Problems get scratch paper like every other Math and Word Problems sheet: the old "no scratch on Wednesday" rule in `sheet-view.js` (from when Wednesday had no Math) was removed, so CodeQuest and Bible Reading are the only Wednesday sheets without it.

## 2n. Week 24, 2026-12-21
Week 24 comes from Jesse's "Week 24 plan" and approved "Week 24 Bible reading". Older son, Grade 5, works on unit price and profit; younger son, Grade 4, reads a passage aloud and then solves story math. The younger son's Reading sheets use the [passage and adult checkbox support](#reading-sheets-passage--adult-checkbox). Each Math and Word Problems problem group has scratch paper.

| Day | Older son | Younger son |
| --- | --- | --- |
| Monday | Math, Word Problems, Bible Reading (Genesis 1:1-2:3) | Reading, Math, Bible Reading (Genesis 1:1-2:3) |
| Tuesday | Math, Word Problems, CodeQuest | Reading, Math, CodeQuest |
| Wednesday | Math, Word Problems, Bible Reading (Genesis 2:4-17) | Reading, Math, Bible Reading (Genesis 2:4-17) |
| Thursday | Day off, no sheets | Day off, no sheets |
| Friday | Bible Reading only (Genesis 2:18-25) | Bible Reading only (Genesis 2:18-25) |

Jesse chose Luke 2:14 (NLT, seven blanks) for the younger son and John 1:14 (NLT, nine blanks) for the older son. They replace the plan's Isaiah 9:6 and Luke 2:11 because both verses were assigned in earlier weeks. `CONTENT_LEVEL` is 24, so pages built before Week 24 are stale.

Plan deviations: Uma → Rory, Vera → Esme, Yara → Orla, Zane → Teo, Xavi → Otto, Tess → Nell, Remy → Jett, Nora → Isla, Sam → Abel, and Ana → Una. The names change in passages, stories, worked examples, and parent notes. Seven older-son number sets also change: Tuesday Math example 2 bike $150 at 10% off → $190 at 10% off (cost $100, profit $71); Tuesday Math skateboard $80 at 25% off → $80 at 30% off (cost $40, profit $16); Tuesday Math backpack regular $90 at 30% off, cost $50 → regular $200 at 30% off, cost $120 (profit $20); Tuesday Word Problems jacket $50 at 40% markup → $50 at 50% markup (selling price $75); Wednesday Math example 1 meal $90 at 10% tip → $50 at 10% tip (total $55); Wednesday Math boots $120 at 15% tax → $180 at 15% tax (total $207); Wednesday Math chair cost $60, regular $110 at 20% off → cost $100, regular $200 at 20% off (profit $60). The revised numbers avoid earlier price and percent pairs. The Drive export's escaped exclamation marks display normally.

## 2o. Week 25, 2026-12-28 (repeat of Week 24)
Jesse asked on 2026-12-27 for a repeat of Week 24 because the boys did not get to it. Week 25 is the same content as Week 24 for both boys, same questions, same Bible readings, same verses (Luke 2:14 younger, John 1:14 older), built in `content.js` by `repeatWeek(...)` from the Week 24 objects with `id: 'week-25'`, `label: 'Week 25'` and `assignedWeekOf: '2026-12-28'`. It has its own week id, so every answer and hand-in starts blank and anything saved under Week 24 stays untouched. `CONTENT_LEVEL` is now 25, so pages built before this change show the stale-page cover until their tab is closed and reopened. Nothing is authored for the week of 2027-01-04 yet, so the calendar is blank from that Monday until a Week 26 is added. The verse test (`test/cq-daily-verses.test.js`) allows exactly this pair through its `REPEAT_OF` table. Test: `test/cq-daily-week25.test.js`.

## 3. Content data shape (per profile)
```
DailyWorkContent = {
  guided: { weeks: { [weekId]: Week } },     // 9yo — same track key lessons.js already uses
  standard: { weeks: { [weekId]: Week } },   // 10yo
}
Week = {
  id: string,                     // Jesse's own week number, e.g. 'week-11' — stable, independent of any calendar date
  label: string,                  // display text, e.g. "Week 11"
  assignedWeekOf: string | null,  // the real Monday's ISO date, set at rollout time when the lead schedules which week shows when — not known/guessed at authoring time
  weekItems: Sheet[],             // not tied to a day — Memory Verse lives here
  days: {
    monday: Day, tuesday: Day, wednesday: Day, thursday: Day, friday: Day,
  },
}

Day = {
  sheets: Sheet[],                // ordered; length and subjects vary by day (see §1) — never assume exactly 2
}
Sheet = {
  id: string,
  subject: string,                 // open label, not a fixed enum: 'math' | 'word-problems' | 'codequest' | 'memory-verse' | ... — future weeks can add Reading/Spelling/Science without a schema change
  title: string,                   // e.g. "Finding the Percent"
  intro: string | null,            // the blue "how to" reminder box, if present
  example: string | null,          // the tan "Worked Example" box, if present
  citation: string | null,         // added during build step 1: scripture reference on a memory-verse sheet, e.g. "Luke 16:10 (NLT)". Optional, omitted (undefined) rather than set to null on every other sheet.
  items: Item[],
}
Item = {
  id: string,
  kind: 'numeric' | 'fill-blank' | 'short-text' | 'long-text' | 'scale' | 'coin-total' | 'multiple-choice' | 'box',
  prompt: string,
  wordBank: string[] | null,       // fill-blank only
  answer: string | number | (string | number)[] | null,  // an array for a multi-blank fill-blank item (Memory Verse has 2 blanks, in order); a single value otherwise. numeric/fill-blank/coin-total: known, computed by the lead. null on short-text/long-text/scale — always parent-judged.
  scaleMax: number | null,         // scale only, e.g. 5
}
```

**Break week and celebration pop-up:** A week may set `breakWeek: true` and leave `weekItems: []` when there is no memory verse. Its `days` still carry the scheduled sheets, such as one `bible-reading` sheet per weekday; those sheets keep the normal answer, submit, and parent-check flow. An optional `celebration: { id, trigger, blocks, button }` opens once per boy when a sheet with `subject === trigger` is first opened during the current week. `blocks` is an ordered array of `{ type: 'p' | 'quote' | 'signoff', text }` or `{ type: 'bullets', items: string[] }`. The button label comes from `button`; the trophy on matching sheets reopens the message. The iPad store records a seen timestamp under the track and celebration `id`.

**`coin-total` (younger boy — a real coin interactive, not a typed word problem, confirmed 2026-09-22):**
```
CoinItem = Item & {
  kind: 'coin-total',
  coinSet: ('penny' | 'nickel' | 'dime' | 'quarter' | 'dollar-bill')[],  // which denominations appear; dollar-bill shows up once an amount crosses $1
  targetCents: number | null,     // set → "build this amount"; null → "here's a pile, find the total"
  pile: { [denom: string]: number } | null,  // fixed coin counts shown, "find the total" mode only
  answer: number,                  // correct total in cents either way, computed by the lead
}
```
Two modes, confirmed against the real Grade 4 Week 11 packet (both boys, coins + percent, fully read 2026-09-22 — the two seed weeks for build step 1):
- **Build the amount** (`targetCents` set) — an unlimited tray of each coin in `coinSet`; the kid taps/drags coins onto their total until they think it matches. `ItemState.value` is a **per-denomination count** (e.g. `{ quarter: 3, dime: 1, penny: 4 }`) — *any* combination that sums to the target is correct, not one fixed "right" set of coins (the packet asks for this explicitly: "there is often more than one way"). Correctness = "does it sum to `targetCents`," never "does it match one specific combination."
- **Count the pile** (`pile` set) — a fixed set of coins is shown, already chosen; the kid is just totaling them up, not choosing anything. `ItemState.value` here is a **plain number**, same as the `numeric` item kind — no per-denomination breakdown to give, since there's nothing to choose.
- **"Show two different ways"** (the packet asks for this on several items) — no new field. Author it as two sibling items sharing the same `targetCents`/`answer`, same as any other pair of items on a sheet.

Either way: **a live running total on screen is fine — that's just reflecting the kid's own actions, same as watching a number while typing it. The app must never auto-compare that total to `targetCents`/`answer` and reveal right or wrong itself.** That stays the parent's call in §5, same as every other item kind — the interactive doesn't get to grade itself just because it's more visual. Exact interaction (tap-to-add vs. real drag-and-drop) is a build-time UI call, not a design fork; noted here only so the schema anticipates it. This makes checking easy in §5 either way: the parent sees the actual coins chosen for a build-the-amount item, or the plain total for a count-the-pile one.
**Box line type:** `box(id, prompt, a, b, mode, parentNote, hints)` makes one numbered area-model multiplication line. `a` runs down the side; `b` runs across the top. Modes: `hints` shows parts and four hints; `parts` shows parts; `blank` lets the kid type the four parts. The saved array holds top left, top right, bottom left, bottom right, total, then optional side tens, side ones, top tens, top ones. Only the first five numbers are required and marked. One scratch-paper area follows the entire line.

**`multiple-choice` (added Week 14 — pick A, B or C):**
```
ChoiceItem = Item & {
  kind: 'multiple-choice',
  choices: string[],               // 2-5 option texts in display order; letters are implied by index (A, B, C ...)
  answer: string,                  // the correct LETTER, e.g. 'A' — parent-only
  parentNote?: string,             // shown only in Parent Mode ("For you:")
}
```
- `ItemState.value` is the picked **letter** (`'B'`) or `null`. Action: `daily-choice` (`data-value="B"`); a letter outside A-E or beyond the item's choice count is ignored. Picking another letter replaces the pick. Any non-null pick counts as answered for submit-readiness.
- Kid page: a `role="radiogroup"` of big tappable cards (`role="radio"`, `aria-checked`), the picked card highlighted. **Neutrality:** the kid markup never reads `answer` or `parentNote` and carries no correctness class or attribute (a test renders the same item with two different answers and compares the HTML byte for byte).
- Grading (§5): Parent Mode shows the pick as `B: <text>`, the `Correct choice: C: <text>` and the note, and pre-suggests Correct when `value === answer`, Incorrect otherwise. Marking Incorrect clears the value and reopens just that item, as for every kind. A locked (already-correct) row shows `B: <text>`.

Per-item state (kid's answer + grading) is stored separately from the content above, so re-authoring next week never touches this week's history. It lives at `cq.dailyWork` **inside each profile**, exactly where `cq.lessons` already lives — content is shared per track, progress is per boy:
```
DailyWorkState = {
  weeks: { [weekId]: { days: { [dayKey]: DayState } } }   // weekId matches Week.id, e.g. 'week-11'
}
DayState = {
  sheets: { [sheetId]: { items: { [itemId]: ItemState } } },
  submittedAt: iso | null,          // set once every item in every sheet for that day has a value
}
ItemState = {
  value: string | number | null,    // the kid's answer
  status: 'unanswered' | 'answered' | 'correct' | 'wrong',
  checkedAt: iso | null,
}
```

## 4. Kid-side flow ("Daily Work" tab) — v1, shipped to the PC hub, superseded by §0a for where kids actually work now
- **Which week is "current" (closes a gap step 1 left open):** if any week in the boy's track has an `assignedWeekOf` whose Mon–Fri span contains today, use it. Otherwise, if exactly one week in that track has `assignedWeekOf: null`, treat it as the live/unscheduled current week regardless of the real calendar (this is Week 11's actual situation right now — authored, not yet calendar-assigned). Zero or more-than-one null-assigned week is an edge case that can't happen yet with one authored week; degrade to a friendly empty state rather than guessing.
- Opens to **today** (real calendar date, via the existing `src/cq/iso.js` strict-date helpers — same pattern the rest of the app already uses), using today's real weekday to pick `week.days[weekday]` once the current week is found above. Weekends: "no work today" state.
- Shows this week's `weekItems` (Memory Verse) alongside today's `sheets`, so it isn't buried on a day the kid skips ahead of.
- Each item renders by `kind`: numeric/short-text/long-text → a text box; fill-blank → the word bank shown as tappable chips plus blanks (mirrors the word-bank style already in the printed page); scale → 1–N buttons.
- Nothing shows red/green while answering — `status` stays `answered`, never `correct`/`wrong`, until a parent checks it. Kids cannot self-mark.
- Once every item across all of today's sheets has a value, the day flips to "ready to check" (`submittedAt` set) and the UI tells the kid to go get a parent.
- A day already fully checked with nothing wrong shows a completed state; the kid can still look back at past days (read-only) through the tracker (§6).

## 5. Parent mode (grading) — the write semantics below are unchanged and fully reused on the new iPad page (§0a); only "where the entry point lives" changed (right there on the boy's iPad, not a hub tab)
Reuses the existing parent PIN logic from `src/progress.js` (`hasParentPin`/`checkParentPin`/`setParentPin` — the exact functions the grown-ups corner already calls) — kids never reach this screen. **Resolved (was TBD):** one boy at a time, matching how the rest of the app is already profile-scoped (parent mode shows whichever boy's profile is currently active in this browser session; checking the other boy means switching profiles first, the same way everything else here already works) — not a cross-profile side-by-side view.
- Entry point sits on the Daily Work tab itself (a small, deliberately low-key "🔒 Parent Mode" control — discoverable, not kid-bait), since that's physically where a parent already is when a kid says "I'm done." Unlocking is a plain in-memory flag: a page reload always asks for the PIN again, same security posture as everything else in this app.
- A "Check work" screen, defaulting to today's weekday, with a day picker to catch up on a day earlier in the current week.
- Each item shows the kid's `value` next to the prompt. Numeric/fill-blank/coin-total items show the computed `answer` (coin-total: the sum of the kid's tapped counts vs. `targetCents`, or the typed total vs. `answer` in pile mode) as a suggested check, pre-marked correct if it matches, fully overridable; short-text/long-text/scale items always start neutral — the parent decides.
- Parent marks each item Correct / Incorrect, then saves. Per item:
  - **Correct** → `status: 'correct'`, `value` unchanged, `checkedAt` set to now.
  - **Incorrect** → `status: 'wrong'` (not `'unanswered'` — `status` is exactly the signal the kid view already keys off to know which items reopen; see `hasFixes()`/the locked-item check in `daily-work-ui.js`), `value: null` (the kid's old wrong answer is cleared, not shown back as a hint), `checkedAt` set to now.
  - `submittedAt` is not touched by grading itself — the existing kid-side edit path already clears it the moment the kid starts fixing a reopened item (`setItem()`'s `hadFixes` check), which is what correctly forces an explicit resubmit rather than the day silently flipping back to "awaiting parent" on its own.
- Kid returns to Daily Work, sees only the flagged (`'wrong'`) items reopened and editable, everything `'correct'` stays locked and shown, fixes just the flagged ones, resubmits, parent rechecks. This loop needs no new state-machine work — `ready()`/`isComplete()`/`hasFixes()`/`view()` in `daily-work-ui.js` already implement it correctly; parent mode only ever needs to WRITE item statuses, never re-derive the day's overall state itself.

## 6. Daily tracker
Calendar-style, per boy: for each weekday, one of *not started / in progress / awaiting check / has items to fix / complete*. This exact `dayStatus()` logic is now also the kid-facing calendar in §0a, not just a parent-only view — the "simplified version on the kid's own tab" idea below shipped as literally the same tracker, not a separate simplified one.

## 7. Open items — resolved 2026-09-22 unless noted
- ~~Exact name for the tab~~ — moot, it's not a tab anymore (§0a).
- How much week history stays visible/browsable versus archived — still open, not urgent with one authored week.
- ~~Both boys' check screens side by side~~ — moot, one iPad each, no shared screen at all (§0a).
- Exact `coin-total` interaction — **resolved and shipped**: tap-to-add/remove/clear, pennies–dollar-bills, real coin sizes/colors. Unchanged by §0a, reused as-is.
- ~~Visual identity fork~~ — **resolved**: the worksheet/print look, per §0a — no longer torn between matching the hub's pixel style, since the page doesn't sit next to that hub anymore.
- Give/Save/Spend + chore-calendar connection — still open, still out of scope unless Jesse asks.

## 8b. Old-device exemption for the new page (see §0a)
`test/syntax-compat.test.js` scans `DIRS = ['src/ui', 'src/engine', 'src/blocks', 'src/levels', 'src/cq']` and a couple of named files for ES2021+ syntax unsafe on old iPad Safari — `src/pro/` is the one existing carve-out, commented in that test as "the grown-ups track, shipped separately." The new Daily Work page's own directory gets the identical carve-out, for the identical reason: a separately-shipped surface, confirmed modern-only (iOS 27), not sharing an origin with anything old-Safari still has to support. Do not add its files to `DIRS`/`FILES`; do add a one-line comment there (matching the existing `src/pro/` one) naming the new directory and why.

## 8a. Visual identity (reference — now the PRIMARY direction for §0a's page, not just a polish-later idea)
From Jesse's print-era brief, confirmed against the real Week 11 PDF:
- **Fonts:** Baloo2 for headers, Nunito for body — both Google Fonts, same as any other web font pull.
- **Card style:** a colored bar across the top — icon in a circle + bold title — rounded card body, a colored dot in the footer.
- **Day badge:** a small colored pill under the top bar reading MONDAY / TUESDAY / etc.
- **Worked example:** always a gold dashed box, always before the practice problems (standing rule, §2).
- **Subject colors, kept exactly as given:** math = blue, reading = purple, writing = green, science = teal, social studies = orange, Spanish = rose, verse = gold, word problems = teal, CodeQuest = green. (Writing/CodeQuest share green and science/word-problems share teal in Jesse's own list — kept as-is, likely never on the same sheet at once.)

This is a different visual language than the rest of CodeQuest's blocky pixel-game look — worksheet-friendly, not game-friendly. **Resolved 2026-09-22:** since the page no longer sits next to the pixel-game hub (§0a), there's no more tab-to-tab consistency to weigh against it — lean fully into this worksheet identity, light/paper-toned background included, for the new page.

## 8. Build order — v1 (shipped to the hub; kept as a record)
1. ✅ Data model + normalize/storage functions + one real authored week (Week 11, both boys) as seed content, tested.
2. ✅ Kid-side hub tab: all item kinds incl. the real coin-total interactive.
3. ✅ Parent-mode grading screen + the fix-and-recheck loop.
4. ✅ Daily tracker.
5. ✅ A small reduced-motion-aware animation pass.
All shipped, commit `a0557fa`, live. Superseded for where kids actually work by the build order below.

## 8c. Build order — the dedicated iPad page (§0a, current target)
1. DONE. New page shell — `daily.html` + `src/daily/app.js`, own `codequest-daily-v1` storage (`src/daily/store.js`, reusing `state.js`'s `normalizeDailyWork`/`emptyDailyWorkState` unchanged for the `dailyWork` field) + the one-time per-iPad track picker + a PIN-set/enter flow. Correction to this line as originally written: the PIN flow is `src/daily/pin.js`, progress.js's exact salt/hash/lockout logic **duplicated, not imported** — progress.js is hardwired to the PC hub's `codequest-v1` key, and importing it (even just for its PIN exports) would've dragged that key's assumptions, plus progress.js's unrelated character/gear schema, into this page's bundle. Same reasoning applied to `dayStatus`/`gradeSuggestion`/`gradeDailyWork` in steps 2 and 5 below.
2. DONE. Calendar landing (`src/daily/calendar.js`) — 5 weekday tiles, `dayStatus()` **duplicated** from `daily-work-parent.js` (not imported — see step 1's note; confirmed empirically worth it: the built page's JS is ~24.5kB gzipped ~8kB, nowhere near `pro.js`/`computer.js`'s size), tap a day to open it.
3. DONE. Per-sheet paged view (`src/daily/sheet-view.js`) — next/back between a day's sheets (including the week-level Memory Verse sheet, which appears first on every day, same as the old stacked view). Fresh markup (the old renderItem/coinItem/etc. are private to daily-work-ui.js and built for a stacked scroll, not a pager) but every exported pure state helper (`updateDailyWork`, `itemMeta`, `storedDay`, `storedItem`, `isComplete`, `hasFixes`, `ready`, coin math) reused unchanged — reskin + repage around proven logic, not a rewrite of it. The worksheet visual identity (§8a) is still Codex's pass, not yet applied — current CSS is a functional placeholder (see §8a note).
4. DONE, scoped down from the original line. The drawing layer (`src/daily/drawing.js`) — canvas per sheet, Pointer Events, pen + Clear, saved+restored as a capped-resolution `image/webp` data URL per (week, day, sheet). No eraser and no undo — not asked for, not built; Clear (whole-page) covers "start over," matching the project's own "don't add features beyond what's needed" convention. Toggled against typing via a Type/Draw mode switch (canvas `pointer-events` off in Type mode, on in Draw mode) rather than the two being simultaneously live, so drawing strokes can't eat taps meant for input fields. Never touches grading/neutrality logic (§0a) — confirmed, drawings are stored data, never read by any suggestion/grading path.
5. DONE, same duplication note as step 1. Parent-mode grading (`src/daily/parent-view.js`) — same write semantics as §5 below (`gradeDailyWork`/`gradeSuggestion` duplicated, not imported, for the same progress.js-isolation reason), reachable right there on the iPad via a "🔒 Parent Mode" link on the calendar screen.
6. NOT YET DONE. Remove the "Daily Work" tab from the CodeQuest hub (`src/cq/ui.js`) — waiting until the Codex visual pass (next) is verified, per this list's own ordering.
7. DONE, landed with step 1 as planned. `syntax-compat.test.js` exemption (§8b).

Verification for steps 1-5: 2 real-browser Playwright scripts (lead's own, not delegated) covering the full kid+parent loop including the reopen/needs-fixes path (wrong item re-editable, correct items genuinely locked) and a drawing save→reload→revisit pixel-level repaint check, plus a new `test/daily-page.test.js` unit file (store normalize + prototype-pollution guards, PIN set/check/lockout/cooldown/reset, `dayStatus`'s state table). Full test chain + build green throughout. Detail in the ledger, 2026-09-22.

### Per-problem scratch paper

On the kid's iPad, Math and Word Problems sheets show a closed `Scratch paper` button after each numbered problem. Items with the same leading number, such as `1a` and `1b`, share one box after the last part; a numbered warm-up line gets its own box. Older slug-ID items each get a box, except Week 13’s authored `half-X` / `X` think-first pair, which shares one box. Each box has Pen, Eraser, and Clear, works with finger or Apple Pencil, and is separate from the page drawing layer. An open box stays open through sheet re-renders, and ink stays saved when the box closes. Scratch drawings use derived sheet keys (`<sheetId>~s~<problem>`) in `codequest-daily-ink-v1`, share the existing oldest-first ink budget, and have a 120,000-character per-box cap. Scratch is absent from Parent Mode and never enters answer or grading state. Existing chores backup files carry chores only; the ink store has no export/import UI.

Page pen pauses and its ink is hidden while any scratch box is open. Draw, Pen, and Eraser close all open boxes before enabling page drawing; boxes also close when the shown sheet or day changes. Re-rendering the same sheet keeps its boxes open.

### Reading sheets (passage + adult checkbox)

A `reading` sheet may include a plain-string `passage` field in its optional `extra` object. Separate story paragraphs with `\n\n`; the story stays visible above the questions on the kid and parent pages. An `Item(id, 'checkbox', prompt)` records that an adult listened to the reading. Tapping it stores the string `'checked'`; tapping again stores `null`. It counts toward submit readiness, but only a parent marks it Correct or Incorrect.

### Money plan from January 2027

Paid chore weeks use their Monday date. Weeks before 2027-01-01 keep Give 10%, Save 20%, Spend 70%. Weeks from 2027-01-04 use Save 20% and Spend 80%, with no Give jar. The Payday Helper uses the current local date. Months before 2027-01 keep their original money page and stored Give entries. Change the new split in `MONEY_SPLIT_2027` in `src/payday/logic.js`. Parent Mode shows a one-time, per-iPad reminder to talk with each boy about his new money plan; dismissing it saves the date.
