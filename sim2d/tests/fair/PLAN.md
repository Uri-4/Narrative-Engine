# Fair retest of models and prompts (Uri, 25 Oct)

Written and committed **before any model ran on these cases**. Nothing below changes after scores are seen; every variant is
reported, not only the best.

## Cases (fresh, never used to tune anything)

From runs no earlier test drew on (H2–H4 Haiku plays, L9p2-s13, L7p2-s7), seeded (`harvest.mjs`):
- **rumours**: 15 village talks, 60 lines
- **goals**: 90 speakers (60 drawn half from plan-worded lines, half at random; 30 more plan-worded, since the first 60 held only 9
  plans): 14 plans
- **agreements**: 60 talks (20 the stranger's, 20 with offer words, 20 random) and the 7 talks the Haiku runs flagged; 4 clear
  agreements, 6 borderline (not scored). Also reported apart, not fresh: the 7 written cases of tests/extractor/agreements.mjs

Labels: `labels.mjs`, by Claude, before any run; Uri spot-checks 15.

## Models

llama3.2:3b (now), qwen3.5:4b; for agreements also qwen2.5:7b (now).

## Variants (the same four for every model and task)

- **A**: as the sim does it now
- **B**: A with the model maker's recommended sampling: llama3.2 temperature 0.6, top_p 0.9 (Meta's generation_config);
  qwen3.5 temperature 0.7, top_p 0.8, top_k 20, presence_penalty 1.5 (non-thinking, general tasks: Unsloth's Qwen3.5 guide)
- **C**: "reason free, constrain late": goals and agreements answered as plain `name: value` lines, read by code afterwards,
  instead of a JSON schema while generating. Rumours are already free text: for them C is the same request as short plain
  directives with the talk set off by clear separators
- **D**: A with two worked examples of the answer's form, about made-up matters and people not in Ashwick

## Split and choice

Each set split by index: even = tuning half, odd = held-out half. On the tuning half each model's best variant is chosen by a
score fixed here:
- rumours: details kept + trivial lines left none − meanings turned
- goals: plans caught − false plans
- agreements: agreements read right − false agreements

The chosen variant per model then runs once on the held-out half, and that is the reported result. Faithfulness of the held-out
rumour claims is marked by hand with model and variant hidden.

## Voicing (added 25 Oct, before running: Uri, "it voiced worse bc the test was tuned for 3b")

`voices.mjs`: 30 villager chats (small talk, questions, grief, fear, a lie to keep, a bribe, a threat, an order, a killing, a child,
"you're not real", a long talk), through the sim's own reply. Models: llama3.2:3b, qwen3.5:4b, huihui_ai/qwen3.5-abliterated:4b.
Variants A (as now), B (makers' sampling; repeat penalty off, as both makers advise), D (two worked exchanges about people elsewhere).
Choice on the even cases by a fixed rule: replies that don't break character ('...'), moralise, narrate, or run past three
sentences. The odd cases once with the chosen variant, shuffled with the model hidden, marked by hand: in character, keeps the
stance given, answers what was said. The key is read only after marking.

## Voicing, the 4B's own prompt (added 25 Oct, before any drafting: Uri, "do the 4b fair comparison rewriting the prompt and tuning from the ground up")

The first voicing test gave qwen3.5 the prompt written over weeks for the 3B. Here qwen3.5:4b gets a prompt written for it.
- **Same facts, new prompt.** The sim facts stay the ones the 3B gets (kin, temper, what they hold, lately, past talks, names). How it
  is worded, ordered and ruled is written fresh for qwen3.5 (`chat.js` `CHATSTYLE`). Sampling is tuned with it.
- **Tuning**: the 30 cases of the first voicing test (seed 5), which I have seen. At most 6 rounds of revise → run → read, each round's
  prompt and replies kept in runs/fair/v2/. No held-out case is run or read during tuning.
- **Held-out**: 24 new cases (`voices2-held.mjs`), written now, on a different village (seed 11), run once at the end.
- **Arms on the held-out**: the 3B on its own prompt (as the game runs), qwen3.5 on its new prompt, and qwen3.5 on the 3B's prompt (to
  show what the rewrite alone did).
- **Marking**: shuffled, model hidden. (1) Uri, if he will: for each case, the 3B's reply against qwen3.5's new one, "which is the
  better villager", or no difference. That decides it. (2) Claude marks every reply before reading the key: in character, keeps the
  stance given, answers what was said, and plain speech of fitting length (no narration, no run-on, nothing dragged in from the
  prompt unasked). Seconds per reply recorded.

## The 3B tuned the same way, then a test of conversation (added 25 Oct, before running: Uri, "is its conversation more interesting
## and more according to character, and more intelligently behaving. The goal is a story engine. Could Llama be better tuned the same way")

1. **The 3B from the ground up**: same budget as qwen3.5 (6 rounds on the 30 tuning cases, 3 samples a case), starting from the
   qwen3.5 prompt ('q') with both samplings; its own variant ('l') if it needs one. Then the 24 held-out cases once, marked blind as before.
2. **Character, by matching**: two villagers of opposite temper, the same 10 questions; a judge given both temperaments and the two
   replies unlabelled says whose is whose. Chance is 50%.
3. **Intelligence, with right answers from the sim**: facts in its prompt, a secret kept, its own words three turns back, a
   contradiction by the stranger noticed, a plain inference from its own state.
4. **Interest**: 8-exchange talks with the stranger played by qwen2.5:7b with a goal, pairs read blind by Uri; and the same 20
   villager meetings voiced by each model (births.js dialogue), the same reader counting claims, plans and agreements, some pairs to Uri.

## The line and the claim form in one call (Uri, 25 Oct: "test qwen3.5:4b with the writing and extraction bundled into one call", and
## qwen2.5:7b the same; the 8Bs skipped). Written before running

`bundle.mjs`. 24 meetings from a village (seed 11, the held-out village; tuning, if any, on seed 5), each talk written twice by the
same model from the sim's own dialogue prompt (births.js PROMPTS.dialogue): **plain** (as the sim does now, "Name: words" lines) and
**bundled** (the same prompt, the answer as JSON: each line with its form: kind, about whom (a name from the village or "no one"),
stance toward them, how sure, and the statement it makes, or none).
- **Do the lines go stiff?** Words a line, distinct lines, and the sim's own extractor (the 3B, extractQuote, as the sim runs it) on
  both sets of lines: claims it finds. Pairs of talks, plain against bundled, shuffled, for Uri to read blind.
- **Is the form right?** On the bundled lines: the form's statement against the sim's extractor, line by line (both a claim, both
  none, one only); 30 lines marked by hand, form hidden, then compared.
- Models: qwen3.5:4b (makers' sampling), qwen2.5:7b. The 3B plain as the baseline for the lines.

## Lookup when relevant (Uri, 25 Oct, approved to TEST). Written before running

`lookup.mjs`, qwen3.5:4b on its own prompt ('q', makers' sampling), the village of seed 11. Each case answered twice: the prompt as
now (fixed blocks: views, memories, talk heard lately, past talks) and with lookup (lookup.js: the character fixed, what they know
pulled for the moment: by who, by kind of moment, by meaning; top 6).
- **Planted** (the right memory brought up unasked; a reply counts if it carries the planted thing, by fixed words written here):
  a debt the stranger owes, asked "about that bread the other day" (/owe|two coin|coin/); a blow the villager saw, asked what they saw by
  the mill (/struck|hit|Godwin|blow/); a view that Aldred cheats at the scales, asked if Aldred is honest (/cheat|scale/); the stranger's
  build and mark, asked "do I look like a soldier to you?" (/tall|broad|shoulder|scar|burn/); a cow lost at the ford, asked about trouble
  with animals (/cow|ford/). **Controls**, nothing to bring up: the debtor asked the way to the chapel (must not match /owe|coin/), the
  witness asked about the ale (must not match /struck|Godwin|blow/).
- **The 24 held-out chat cases**: prompt length, seconds a reply, and the sim's extractor (the 3B) on each reply: claims found, and how
  many name someone of the village.
- Small run first (3 cases each), under timeout.

(Changed before running, 25 Oct, Uri: "emergence comes from decentralized agent nodes, not central code": lookup is by who and by meaning only, no table of what a kind of moment calls for. The planted cases stand; the looks now come in only by meaning.)

## News hunger and one-story-or-two (25 Oct). Written before running

3 days each, seeds 7 and 17, flags as the Haiku runs without a player: **as now** (hunger on, the catalogue's families), **no hunger**
(--hunger=false), **own judgement** (--own-judge). Reported:
- hunger: goals taken up per event (villagers' goals set ÷ ledger events of level 'goal'), by day; what the quiet hours' talk was about,
  trivia or small real stories, with examples (talks in hours with no 'goal' event in the 6 hours before);
- own judgement: calls a day, communal beliefs, rivals per question (versions and, per holder, stories as they see them).

(25 Oct, Uri: "move into store". After the first lookup test, which made no difference (the prompt barely shrank; by meaning, nothing
came in at 0.62), the village's happenings, people, what all say and know go to the store too, the meaning bar 0.5, 8 items kept. Run
again on the same cases: not held-out any more, reported as such.)

## The 4B's bundled form, tuned (25 Oct, Uri: "keep tuning for 4b bundle, I believe it can be done"). Written before tuning

qwen3.5:4b only. Tuning on the village of seed 5 (24 meetings), at most 6 rounds, each round's form kept in tests/fair/forms/; the
held-out village is seed 13 (seed 11 has been seen), run once at the end with the chosen form, and the 7B's form as it is beside it.
- **Score for choosing, fixed here**: lines where the form and the sim's extractor agree (both a claim or both none), less the lines
  where the extractor finds a claim the form left none, less form "about" tags naming no one the line or its statement mentions
  (by name or by their role word); ties to the earlier round.
- **Held-out**: the same counts, plus 30 bundled lines marked by hand with the form hidden (is the statement what the line says; is
  "about" right), then compared; and words a line against the plain talk.

## The 4B for everything, tuned from the ground up (Uri, 26 Oct: "tune it for everything"). Written before tuning

qwen3.5:4b gets its own prompt for every job it would take over, written fresh for it (not the 3B's or the 7B's with the model
swapped), with its makers' sampling. Then the whole village decides it. Uri's order: if the 4B plans well, the 4B does everything;
if not, the 4B with the 7B planning; if the 4B isn't better at its own jobs either, the 3B with the 7B (as now).

**Jobs, in order of model time in a run** (runs/plan-s13.log --timing): (1) writing the village's talk (births.js dialogue);
(2) extraction (extractQuote), (3) the mind read (readMind: mood, plan); (4) the planner's three calls (planObjective,
planFreeStep, planRead); (5) personal goals and dreams; (6) the small checks: takeOffence, fondness warmth, food decides, gist,
new question, the meme family judge, helpsTarget. Player chat already has its own prompt ('q', 22/24 held-out blind).

**Fair, the same for every job**:
- Cases from real records: tuning from seed 5 runs, held-out from seed 21 (no earlier test drew on seed 21). Held-out cases
  are drawn and frozen before tuning starts, and not read until the end.
- At most 6 rounds a job of revise → run on the tuning cases → read. Each round's prompt kept (tests/fair/prompts4b/<job>-rN).
- Baseline on the same held-out cases: the model doing the job now (3B, or 7B for 4-5), on its own prompt as the sim runs it.
- Scores fixed here, before tuning:
  - talk: lines marked blind (model hidden): in character, on the meeting's matter, one claim a line at most, no narration;
    and claims the sim's extractor finds in them
  - extraction: the 30-line marking above (right / missed / wrong claim born), wrong counted twice as bad as missed
  - mind read and small checks: agreement with labels written before running (Claude's, Uri spot-checks)
  - planner and personal goals: plans marked blind: the move is one the sim can make, names a real villager, fits the aim and
    the one planning, says something new from the last two steps; and the JSON parses
  - seconds a call on the 3090 beside each score; and on the laptop's 3050 for the chosen prompts
- Then the village (2 days, seeds 5 7 13 17 21, fixed voicing, the same pinned code): the 3B arm (as now), the 4B on every job,
  and the 4B with the 7B planning. Goals per event (chaintrace), family-branch spread and faction sizes (branches.mjs), the top
  story's share of talk, seconds a reply; and the run records read, as the Chronicles were.
- n = 1 a seed: a gap smaller than the spread across seeds is noise, and is reported as such.

## The bundled form, more rounds (Uri, 26 Oct: "keep refining bundling"). Written before running
The 6 rounds above are spent and seed 13 is used twice, so: more rounds on seed 5 (r8 on), held out on seed 21, run once at the end
beside the extractor on the same lines. The score is the hand marking (it was the extractor's agreement, which hid the errors that
matter): 30 lines a round, drawn the same way (seeded), each right / missed / wrong (wrong speaker, a guess or question made a
fact, a pronoun swapped, a detail invented); score = right - missed - 2 × wrong. "about" right marked apart. At most 6 more rounds.
- **Result (26 Oct):** hand scores on seed 5 (right − missed − 2 × wrong, of 30): r3 0, r8 −12, r9 −24, r10 −6. Stopped: never under ~10 wrong in 30,
  against the extractor's 1 in 30 (seed 13). The separate extractor stays; speed is sought by tuning the 4B as extractor instead (job 2 above).
  Marks: runs/fair/bundle/marks-s5.json, sheets beside it.

## Aims, tested from the ground up (Uri, 26 Oct: "TEST IT BUILD THE TEST FROM THE GROUND UP"). Written before any case is drawn
Runs give aims no one can act on or rally to: "listen to Hild", "inform Hild" asked of Hild, "discusses match with villagers",
"inform Beorn, none", "lead the way". Personal goals (minds.js personalLook, the planner model) make most aims now.
- **The rule, fixed here.** An aim PASSES when it is a change the villager wants in Ashwick that someone could see come about or
  fail: someone made to do, stop, answer, pay, give back or leave; a name cleared or a wrong exposed; a thing found, got, kept or
  given; a harm stopped; a match made. It names whom or what it is about, a real villager, household, creature or thing of the
  village, and is a well-formed phrase of 4 to 10 words starting with a verb. It FAILS when it is only talk (listen, inform, tell,
  discuss, advise, remind, ask, speak, mention) with no change wanted; when it is about the one who holds it alone ("trust myself");
  when it names no one and nothing; when it is broken ("discusses match with villagers", "inform Beorn, none"); or when "none"
  should have been the answer (the belief gives nothing to do). Uri's anchors: "go get some work done" fails; "drive wild hogs
  away", "clear Osgyth's name" pass.
- **Cases.** Every personal-goal ask in fresh runs (--case-log records its facts and the answer): 1 day, seeds 5 7 13 (tuning) and
  17 21 (held-out, drawn and frozen now, not read until the end), the recruit branch as pinned, fixed voicing.
- **Marking.** Each aim marked pass / fail by the rule, blind (which prompt made it hidden), by Claude; Uri spot-checks 15.
  Also counted: "none" answers, and aims dropped by the sim's own filters (VAGUE_AIM, grounded).
- **Baseline** = the current prompt on all cases. Then at most 6 rounds on the tuning cases; the chosen prompt run once on the
  held-out cases. Score = passing aims ÷ asks, with fails of the "broken" kind reported apart.
- **Also checked in code, not by the model:** a recruiter or planner sending "convince" to the one their aim is about.
- **Result (26 Oct).** Right = passing aims + correct "none"s, out of asks (correct nones counted from r3 on, re-applied to every
  round). Tuning, 60 asks: old prompt (7B) 5; r1 7B 35 / 4B 25; r2 34 / 31; r3 (read the belief first) 24 / 29; r4 (act at all?
  "mostly no") under 15 both, nones on nearly everything; r5 (same, asked neutrally) 29 / 27; r6 (worked examples) 25 / 30, blame
  halved but talk aims back and examples copied. Chosen: **r2**. Held-out, 39 asks, run once: old prompt 3, **r2 7B 14**, r2 4B 8.
  Verdict: r2 is a real gain over the old prompt (about 8% to 36% held out) but not good. The 4B is not fit for this job (27 of 38
  held-out aims blame someone for a wrong the belief never names). What is left is mostly not the prompt: no round moved unfounded
  blame below 11/60, and many held beliefs are fragments with nothing in them to act on ("More about their lord's ways than he's
  letting on", "Hild might know something"); both models answer "none" to almost none of them. Marks and sheets in
  runs/fair/aims/; Uri's 15 in runs/fair/aims/spotcheck-uri.txt.

## The 4B's talk prompt, tuned for things worth acting on (Uri, 26 Oct: "ON A TUNED PROMPT OBVIOUSLY"). Written before tuning
Asked: does the 4B as voice give villagers more beliefs they can act on? Untuned (r0), on 24 seed-5 talks, claims the sim's
extractor takes that name who did what to whom or who needs what: 3B 9/107, 4B r0 18/105. Now on a tuned prompt.
- **Marks, per extracted claim, blind** (voice and round hidden, all arms of a sheet mixed): **A** actionable (names who did what to
  whom, or who needs what: a deed, a wrong, a need, a harm, a match); **O** odd (absurd, or against the talk's own facts: "my
  father is with child"); else neither. Score per arm = A − O over its talks.
- **Guards** (the harness's own checks, must hold or the round fails): lines as asked ≥ 20/24, narration ≤ 2, third person ≤ 3.
- **Cases.** Tuning: the same 24 seed-5 talks as r0 (cmp-3b-s5, --seed=1). Held out, drawn now and not read until the end: 24
  talks each from cmp-3b-s13 and cmp-3b-s21 (--seed=1). The 3B voice is the baseline on every set.
- **At most 6 rounds**; the chosen prompt run once on the held-out talks, with the 3B there too. Laptop GPU via ashwick-gpu,
  voicing all talks first and extracting after (no model swaps between).
- Prompts state stances, never hints ("might let it slip"); secrets stay never said outright.
- **Result (26 Oct).** Tuning, 24 seed-5 talks, A − O: 3B 8, r0 18, r1 18 (guards missed), r2 25 (repeat: 17, guards
  missed: one round moves about ±4 by chance), r3 guards missed (third person 5, not marked), r4 24 (O 1, guards held well).
  Stopped at r4: rounds were inside the noise. Chosen **r4**. Held out, 48 talks (seeds 13, 21), run once, marked blind together:
  3B A 19 / O 4 = **15**; 4B r0 39 / 9 = **30**; 4B r4 47 / 8 = **39**. Seed 21's talks give little to anyone (3B 2, r4 8).
  Lines as asked over 48: 3B 39, r0 39, r4 36; the 4B's misses are a line or two short or long with turns right, the 3B's
  are empty talks, "You:" speakers, stray marks. The 4B r2 repeat once copied the prompt's own words into speech ("(but part of
  them wonders whether..."): watch for it in runs. Sheets, keys and marks in runs/fair/talk4b/sheets/.

## 4B voice as the default? (Uri, 26 Oct: "if 4b leads to more goals it becomes default"). Written before the runs
- **Arms**, the recruit branch as committed, no player, fixed voicing (no --budget), the 7B planning, the 3B extracting and
  doing the small checks in both: **3B voice** (today's default) and **4B voice** (--voice-model=qwen3.5:4b: prompts4b-talk.js,
  the tuned round 4, its makers' sampling). Seeds 5 7 13 17 21, 2 days each, --case-log on (the cases also serve the stage-2
  story test).
- **Measure**: goals set (all kinds, from the run file), goals per event (chaintrace's measure), plots formed and their members;
  and the chains read for both arms on two seeds, not scored on headlines alone.
- **Rule**: the 4B voice becomes the default if, summed over the five seeds, it sets more goals AND its goals per event is no
  lower; a seed-by-seed split is reported beside it. A tie or a split verdict goes to Uri.
- (26 Oct, later) The first launch ran bare defaults, minds off: no goals possible. Stopped within the hour, unread. Relaunched
  with the comparison runs' flags (tests/pod/voice.sh FLAGS) and --dissonance=0 (the loop before that day's change).

## The extractor by story function (Uri, 26 Oct, approved as a test: "we want actionable, story driving claims"). Before running
Today's prompt (claimPrompt 'plain') asks what each line says is true, so a wish, a call to act or a question is dropped however
much it drives the story, and a flat statement is kept however idle. Asked instead: does the line give someone in the village
something to act on, or change how someone is seen, in whatever form it is said.
- **Arms**, each through the sim's own guard (births.js quoted: the words must be in the line and mean what the statement says):
  **r0** today's prompt; **s1** story function, no lists in the prompt; **s1w** the same with the fourth wall down (told it reads
  for a simulated village's story).
- **Cases**: the lines of talks already voiced. Tuning: talk-3b-s5 and talk-4b-r4-s5 (runs/fair/talk4b). Held out, drawn now,
  not read until the end: held-3b-s13 and held-4b-r4-s13.
- **Marks, blind.** Every line once, arm unseen: *worth keeping* or not (by the rule above; the marking rule may list kinds, the
  prompt never does). Every kept claim, all arms shuffled together: *right*, or *wrong* (a guess made a fact, an invented detail,
  a misread). Per arm: kept-right K, kept-but-not-worth KX, worth-but-dropped D, wrong W. Score K − KX − D − 2W. Seconds a call.
- **At most 4 rounds**; the chosen prompt run once on the held-out lines. If it is worse at accuracy (W), keep today's claim read
  and add the story-function filter only.
- **Result (26 Oct).** Tuning, 224 lines (68 worth keeping), K / KX / D / W, score: 3B today's prompt 41/75/13/50, −147; 3B s1
  (story function) 22/47/29/72, −198; 3B s1w (fourth wall down) 20/30/26/89, −214; 3B s2 (today's read, only the drop rule
  changed) 36/83/12/56, −171; **4B today's prompt 49/108/6/30, −125**; 4B s1 13/35/20/105, −252. Asked what a line does for the
  story, both models describe its effect ("which could lead villagers to...") in place of the claim: wrong claims rise on both.
  The story-function prompt fails; the fourth wall down is worse still. Today's prompt on the 4B is the best arm. Held out, 221
  seed-13 lines (78 worth keeping), run once: 3B 45/78/13/45, −136; **4B 53/76/9/36, −104**, 5.8 s a call against 3.3.
  Verdict: keep today's prompt; the 4B reads it better on every count. Accuracy stays poor on both (the 4B wrong on 36 of 165
  kept) and about half of what either keeps is idle. Re-marking today's prompt blind in a later sheet gave 41/75/13/50 against
  41/76/13/49: the marking holds. Sheets and marks in runs/fair/extract/sheets/.
- **Result (27 Oct).** Five seeds, 2 days, both arms to the end (third launch: the second ran out of a 5 h limit, unsaved).
  Goals set (held at the end + finished): 3B **147**, 4B 114. Goals per event (chaintrace, pooled): 3B **0.36** (128/352), 4B 0.25
  (82/329); per seed 3B 0.53 0.22 0.24 0.45 0.30, 4B 0.15 0.25 0.26 0.22 0.37. Personal goals 124 / 121. **The rule fails: the 3B
  voice stays the default.** The split under it: the 4B's talk gathers people, plots 32 → 52 and villagers in plots 82 → 145,
  while the 3B's sets more of them going on their own. Not read in the chains yet.

## Stage 2, the story behind the belief (Uri, 26 Oct, the priority: in prose, no lists). Written before running
- **Arms**, the planner model (7B), temperature 0: **r2**, the aims test's chosen prompt (the bare "X holds that Y", a list of
  kinds of aim); **s1** (prompts-stage2/s1.mjs): the villager and their belief as one account in prose with heard.js's story (whom
  they had it from and when, who told them otherwise) and who seems to believe it, the list put as a principle.
- **Cases**: every personal-goal ask of the voice test's 3B arm (personalFacts now carries story and seem). Tuning: seeds 5 7 13.
  Held out, not read until the end: seeds 17 21.
- **Marks**: the aims test's rule, blind, both arms mixed; right = passing aims + correct nones. At most 4 rounds; the chosen
  prompt run once on the held-out cases, r2 beside it.
- **Result (27 Oct).** Tuning, 129 asks, passing (+ right nones) · unfounded · talk: **r2 44-46** · 48-51 · 18; s1 (story, no
  list) 31-33 · 23-24 · 46; s2 (s1, a sharper rule against talk) 30 · 28 · 49; s3 (no story, no list) 30 · 17 · 42. Marking
  steady (r2 44 → 46, s1 31 → 29 on blind re-marks). The story is not what sends them asking: **dropping r2's list of kinds of aim
  is**. The list holds talk aims down and primes "make X pay"; without it blame falls by two thirds and talk aims nearly triple.
  Held out, 71 asks (seeds 17 21), run once: r2 14 right (blame 33, talk 12), s1 13 (blame 10, talk 32). Level, and both poor
  (under one in five). A fork for Uri: the list against his rule of no lists. Beside it, the cases themselves: most beliefs asked
  about are who-asked-whom ("Hereward has been asking Godwin about a loan of grain") or broken ("You are talking to someone who
  overheard..."), with nothing in them to act on; the extractor and what talk is about decide more than the aim prompt can.

## Talk events: the outcome reader (Uri, 26 Oct: "make talk events basically", approved as a test). Written before running
A talk step (confront, ask, tell, question, order, convince) judges nothing today but convince's yes/no by phrase lists; its news
is a fixed form with no outcome ("Aldred confronted Wulfric about Wigmund"), and nobody can act on it. The first piece, tested
alone before any wiring: a **reader** of the step's talk, not in character.
- **In**: who went to whom, the goal it served, the lines. **Out**: what came of it, one short sentence; the other one's own
  words that show it (copied, checked in code against their lines, as the extractor's guard); whether it brought the goal closer,
  further, or neither; for convince, yes or no in the end; any threat said, with its words (checked the same way). No list of
  outcomes in the prompt: the principle only.
- **Arms**: **o1** on the 3B; **o1** on the 4B (its own sampling, thinking off); **o1w** the fourth wall down ("you read a
  simulated village's talk") on whichever model does better.
- **Cases** (tests/fair/talkevents/cases.py): the step talks of the voice test's runs, both voices. Tuning: seeds 5 and 7 (82: 36
  confront, 33 ask, 12 convince, 1 tell). Held out, not read until the end: seed 13 (74).
- **Marks, blind**, arms shuffled together, model unseen. Per answer: the sentence *right* (says what the lines show came of it),
  *empty* (nothing said: "they talked about X", when something did come of it), or *wrong* (invented, misread, who-did-what
  swapped); the direction right or wrong; a threat *real*, *invented*, or *missed*. The quote guard is code. Score per arm:
  right − empty − 2·wrong − 2·invented threats − missed threats; direction accuracy beside it; for convince, agreement with my own
  yes/no read and with today's phrase lists. Seconds a call.
- **At most 4 rounds** of the prompt on tuning; the chosen arm run once on the held-out cases. Passing bar: wrong on fewer than 1
  in 6 and no more invented threats than real ones found; otherwise reported as failing, and the wiring waits.
- **Then the wiring** (the lab's items 2-5), each on the test runs: a ledger event per talk step with its outcome in the news; the
  target gets it as something done to them (their memory in prose, the personal-goal stage, harm judging); a threat goes to the
  grudge of authority.js; the doer's next plan starts from the outcome. Measured on runs against today: goals per event
  (chaintrace), talk events that lead to a goal in the target, deeds that follow talk.
- **Result (30 Oct). It fails; the wiring waits.** Marked blind, a different stretch of the tuning cases each round, arms mixed.
  Round 1 (#0-24): the 3B 1 right, 16 empty ("nothing came of it"), 8 wrong, 13 invented threats: unfit. The 4B 20 right, 5
  wrong. Round 2 (o2, a condition kept a condition; o2w the fourth wall down): the three 4B arms read nearly word for word alike,
  the fourth wall changes nothing. Round 3 (#45-63): o2 13 right 6 wrong; o3 (round 2's errors put as rules) 10 / 9; the 7B on
  o3 6 right 8 wrong 5 empty (it copies a line as the outcome). Round 4 (#64-81): o2 13 right 4 wrong 1 empty; o4 (the words
  chosen first) 9 / 9. **Chosen: o2 on the 4B**, 26 right 10 wrong of 37 on tuning, 2.2 s a call. **Held out** (seed 13, #0-29,
  run once): **17 right, 13 wrong** (43%); threats 1 real, 3 invented, 1 missed. Not the voice's fault: wrong on 24% / 25% of
  3B- and 4B-voiced tuning talks, 37% / 55% held out. The errors are one kind: the reader makes the talk end more firmly than it
  did ("refused" for a doubt or a dodge, "left to confront Godgifu" for "I'll go talk to her", a condition no one set), and the
  rules against it in round 3 made it worse. **What passes:** the other one's words, copied, are their own on 79 of 82 and 73 of
  74 (code-checked); convince's yes or no agrees with my read on 10 of 12 tuning talks, where today's phrase lists agree on 3
  (they say "undecided" on 8). Sheets, keys and marks in runs/fair/talkevents/sheets/.

## The deed menu: what the planner meant that the sim could not play out (the lab's item 9, 30 Oct, the voice test's 816 plans)
The step reader (planRead) answered "none" once in 816 ("Forges another sickle, ignoring Edric's presence"): it does not refuse,
it bends. 496 of the 816 were read as confront, 233 as ask, 67 convince; 9 were deeds (3 steal grain, 1 drive out, 1 hunt). Of
the 496 read as confront, by their wording: 266 confront, demand or accuse; 102 a visit to discuss or meet; 20 watch, follow,
tail or stalk someone; 13 reassure, warn or help; 6 gather people or go somewhere as a group; 5 search or inspect; 84 other. So
the moves missing are watching someone, a meeting of several, and searching a place, and a friendly visit is played as a
confrontation, which colours its talk and its news ("X confronted Y"). Most plans are talk because the planner chooses talk.

## Talk events and the aim prompt on runs (2 Nov, a first read: seeds 5 and 7, 1 day each, the laptop, the voice test's flags)
Wired behind switches, defaults unchanged: talkevents.js (--talk-events=words: the news carries the other one's words, convince's
yes or no by the reader, the one it was aimed at asked what they mean to do) and the aim prompt (--aim-prompt=r2, prompts-aims.js).
Goals per event (chaintrace, pooled over the two seeds) and the personal-goal asks' aims (40 an arm), talk-only = listen, watch,
inform, discuss and the like:
- base: 0.16 (6 of 38) · 19 acting aims, 21 talk-only · 6 plots
- words: 0.39 (16 of 41) · 13 acting, 27 talk-only · 6 plots
- r2: 0.40 (23 of 57) · 40 acting, 0 talk-only · 7 plots
- words + r2: 0.27 (12 of 45) · 39 acting, 1 none · 11 plots
Two seeds of one day each: the goals-per-event numbers are noise-sized and split by seed (words-r2 0.14 on seed 5, 0.39 on 7). What
is not noise: under the old prompt half of all personal aims are talk ("listen to Edric"), and r2 ends them on every ask. The
acting aims are not marked here (held out, r2 passed 36%: much of the rest blames someone for a wrong the belief never names).
With words on, the news a target is asked about carries their own reply, so it tells them nothing done to them they did not say.

## Two-part beliefs and one model (Uri, 3 Nov: D "yes", E "yes"; A, the deed menu replaced by one talk act, and B, asking more
## villagers for goals, flagged, not built). Written before any case is drawn
The 6-day run (runs/long-local-crashed/v4b-s5) had 4 models swapping on the 6 GB card: the 4B was loaded 638 times in 667 calls,
about a third of all model time. And about 5 of 8 beliefs read from talk weld two unrelated things ("Wynflaed is hiding grain in his
hall, and Aelfwynn is starving in hers").
- **D, a two-part belief read as two.** The extraction marking above (30 lines, right / missed / wrong, wrong twice as bad), plus
  one score: welded, a claim joining two matters that either could stand alone. Tuning on seed 5 talk, held out on seed 21, drawn
  and frozen first. Baseline: today's extractor on its own prompt. Passes if welded falls by half and wrong doesn't rise.
- **E, one model on the card.** The 4B on every job but the embedder (P4B.extract, .read, .plan, which fall back to the 3B's and
  7B's prompts today), each on its own prompt, by the fair rules of "The 4B for everything" above, the extraction job with D's
  scores. Then the village: 6 days, seeds 5 and 13, the one-model arm beside the 3B arm's run, new goals and events a day, model
  loads, seconds a game day.
- **D, tuning (3 Nov).** 12 talks (48 lines) each from the 3B- and 4B-voiced seed-5 runs; right / welded / wrong per claim kept
  (tests/fair/dsheet.py, dscore.py; sheets and marks in runs/fair/extract/sheets/d-*). Round 1 marked blind, 4 arms mixed:
  3B-voiced talk: 4B today's 16/7/11, 4B d1 30/6/9, 3B today's 23/4/11, 3B d1 20/11/8. 4B-voiced talk: 4B today's 10/20/11,
  4B d1 19/20/9, 3B today's 18/8/15, 3B d1 32/9/12. d1 (one answer for each thing a line says) leaves welds as they were. The welds
  are mostly the 4B voice's own: its lines say two things joined by "while" ("You let Wulfrun hide her hunger while I warn
  Aldred"). Round 2, d2 (each line cut where a second matter starts, for reading only), 4B, 4B-voiced talk, marked alone (not
  blind): 55/10/15 of 80. Welds halve (20 to 10), right rises (10 to 55), wrong rises by count (11 to 15), falls by share (27% to
  19%). By the letter of the rule (wrong must not rise) it fails; Uri's call. Not yet held out.
- **E, the planner (3 Nov).** Cases from the talk-events arms' case logs (seed 5 tuning, seed 7 held out: no seed-21 case log
  exists), 24 plans each, tests/fair/plan4b.mjs, marked G/B blind (tests/fair/esheet.py; sheets in runs/fair/plan4b/sheet-*).
  Tuning: 7B on its prompt 20 G, 4B on the 7B's prompt 12, 4B on its own (prompts4b/plan-r0) 18 (the 7B's answers were known to
  the marker on that second sheet: re-marked 20 again). Held out, blind: 7B 17, 4B r0 16; 2.8 and 2.2 s a plan. The 4B plans
  on its own prompt (src/prompts4b-plan.js). Not tested apart: the 4B on the mind read, the objective and step read, the family
  judge, agreements, dreams; they run on the 3B's and 7B's prompts in the village arm, which decides.
- **E, the village (3 Nov, runs/onemodel, seed 5, 6 days).** One model, B off: new goals 62 (3B arm 39), deeds 125 (79), plots 3
  (about 12), joins 17 (55), 34 min a game day (25). B on: goals 86, plots 1, joins 1. Plots stopped gathering.

## Who needs others: the 4B's needs_others (6 Nov). Written before any case is drawn
A plot starts only from a goal marked needs_others (minds.js setGoal: g.group); most goals come from the personal-goal ask. On the
aims test's own cases the 4B marks it on 1 to 6 of 60 aims in every round, the 7B on 14 to 37 (runs/fair/aims/*.json): one model on
the card, nothing gathers.
- **The rule, fixed here.** An aim NEEDS OTHERS when the villager's own deeds can't bring it about: it presses the lord, the steward
  or a household into doing, paying or giving back; drives someone out or stands guard against them; clears or blackens a name
  before the village; rallies, unites or petitions; or is plainly beyond one pair of hands (drive the hogs off the fields, bring in
  the harvest). It does NOT when one villager can carry it: ask, confront, steal, take, give, find, warn, hide, help one person,
  harm one person.
- **Cases.** The aims test's personal asks (runs/pod/aims/aims-s{5,7,13}-cases.jsonl, 60, tuning; s17, s21, 39, held out, not
  read until the end). Each arm's own aims (the flag goes with the aim it was given for).
- **Marking.** Every aim, all arms shuffled, the flag and arm hidden: needs others yes / no by the rule, by Claude. Score: agreement
  with the marks, and yes-recall (needed others and flagged) apart, since a missed group goal is what starves plots.
- **Arms**, all on the sim's prompt (minds.js personalFrom) but the last field: 7B and 4B as today; g1, the field asked as "alone or
  with others"; g2, a string, who in Ashwick the villager would want beside them ("no one" or names), group if any are named. At most
  4 rounds; the chosen one on the held-out cases once.
- **Result (6 Nov).** Tuning, 60 asks, against the blind marks (needs others caught / missed / wrongly flagged): the 7B as the runs
  asked it 1/0/24 (its aims were mostly talk; 24 of its 25 flags on aims that need no one, and these flags made the 3B arm's plots);
  4B today's 7/10/0; g1 18/1/25; g2 11/9/21; g3 (alone unless it can't come about without others) 8/6/7; g4 (how first) 10/10/6.
  Held out, 39 asks, run once: 4B today's 0/2/2, g1 6/0/20, g3 0/2/7. No round both catches and spares: today's is the most
  accurate and starves plots, g1 catches all and flags half of what needs no one, as the 7B did. g1 put behind a flag
  (P4B.personal, --group-ask=g1, src/prompts4b-group.js) for the village to decide; scripts tests/fair/groupsheet.py, groupscore.py;
  marks in runs/fair/group/.

## The step read: deeds made violent (6 Nov). Written before marking
In the one-model runs a third of all deeds are threats (runs/onemodel: 145 of 441 plans read as threaten). The planner's free action
is read as one of the sim's steps by the 4B (minds.js planRead, the 3B's prompt): "marches to the forge to demand answers" and "goes
to Dunstan to talk" (the aim: threaten Ordgar) came back as knifepoint.
- **The rule.** A read is right when its move is what the action's words do, aimed at whom they name: a threat only with a blade
  or force in the words; a demand without one is confronting; going to talk is asking; telling one with authority is tell; none
  where no step does it (offering, bargaining, handing over). Marked from the actions alone (tests/fair/stepcases.py sheets),
  before any read was looked at; scored by tests/fair/stepscore.py. "Made violent": read as threaten or attack when not.
- **Cases.** 48 distinct actions from the seed-5 one-model runs (tuning); 48 from the seed-13 g6 runs, drawn after tuning (held out).
- **Result.** Tuning: the 4B as the runs read 30 right, 11 made violent; again today 31/11; the 3B 30/4; s1 (the deed first, the
  want after it only as why) 35/4; s2 (s1, a blade or blow is force) 33/5; s3 (s1 without the want) 33/5. Held out, once: the 4B
  today 33/8, s1 30/6. s1 does not hold up; nothing adopted. What is left is mostly the menu itself: no step for offering,
  bargaining, handing over or taking a thing, so those deeds are read as something else or lost (Uri's A, flagged).

## The step read again: threats the reader added (10 Nov). Labels set before any new read
Uri, 10 Nov: "threats should be possible but not common unless things get heated first." In the four l10 runs (5 days each) 359
plans were read as a knifepoint threat, 48 to 86 a run among 39 adults. The planner's own words named a blade, force or a threat in
127 of them; 162 only demanded, told or confronted.
- **The rule** (the 6 Nov rule, on threats alone; tests/minds/threatread/labels.json). By the words of the plan: T, they name a
  weapon, laying hands on someone or threatening them; N, they do not; E, either way, not scored.
- **Cases** (tests/minds/threatread/harvest.mjs). From the l10 plan logs, 40 plans the reader made a threat and 20 it did not, a
  set: tune (the a runs), held (the b runs), held2 (the b runs again, drawn when a wording was changed after seeing held), and
  wide (80 more of the a runs' other plans, unlabelled, to see what else a wording changes).
- **Why the reader did it** (from its steps on the tuning cases). The threat's line names its purposes (hand over grain, keep
  quiet, obey), and any plan about grain or silence was matched to it: "goes to Wulfhere to beg for silence" became "hold a blade
  to Wulfhere to make him keep quiet". With "X wants: threaten Y" above the plan it played the want, not the plan: a visit to
  Wynflaed became a threat to Hereward. And it was never asked what the words say.
- **Wordings, tuning** (N read as a threat of 35 · T kept of 17): today's 22 · 15; the threat as a blade held, a demand named under
  confronting, 13 · 13; without the threat's purposes 12 · 13; asked first whether the words name a blade or force (the first field
  of the answer) 6 · 13; the want after the plan ('after') 3 · 14; no want ('alone') 2 · 13. Two more tried and dropped: naming "at
  bladepoint" in the question (4 · 13), and "confronting at bladepoint is threatening" (14 · 17: one clause and the demands are
  threats again; the 4B's reading here turns on single phrases).
- **Held out.** held, 'alone' run once (N of 36 · T of 15): today's 20 · 15, alone 0 · 8, after 5 · 9. held2, once (of 39 · of 13):
  today's 21 · 9, alone 6 · 11, after 3 · 9. Together: plans not meant as threats read as one, 41 of 75 → 6 (alone), 8 (after);
  threats meant and kept, 24 of 28 → 19, 18. The threats lost are "confronts X at bladepoint", read as confronting, firmly.
- **On the 6 Nov cases** (all moves marked, never used today; rounds s4 = after, s5 = alone): tuning, right of 48 · made violent:
  today's 30 · 11, s4 34 · 1, s5 37 · 2. Held out: today's 33 · 8, s4 32 · 3, s5 37 · 2.
- **Adopted: 'alone'**, as MIND.readBlade (minds.js planReadPrompt; tests/minds/threatread/prompt.mjs holds the sim's prompt to
  the tested wording). The better of the two on the 6 Nov marks, and its errors are not a blade held to someone the plan never named.
- **Not shown.** No whole-village run has measured it (--read-blade=false is the old reader). The labels are the builder's, by a
  rule on the words. Whether the threats that remain follow anger and grudges is not tested here.

## 12 Nov: meetings, gatherings, goods, and the threatened one's choice

**Why meetings never happened.** Three causes, each measured.
- Villagers seldom want one and almost never name an hour. Of 7,721 free-worded plans in 63 saved runs, 148 (2%) spoke of gathering, assembling or meeting, and 1 named a time. The planner's menu had no such step ("meet" was written and left off), and for two people none is needed: a talk step sends one to find the other at once.
- Voiced talk books none. Of 80 sampled talks (40 the first reader had booked a meeting after, 40 with meeting words), none agrees a meeting of the two at a set place and time, by its words. The 422 "meetings" in old runs were the reader's own: read by the 3B, typically "my house, tomorrow at dawn" from nothing. The 4B books 1 of those 80.
- With the stranger, villagers are wary until known (familiar.js: wariness eases with each exchange). In the lab and a Haiku play run, 11 asks of settled villagers within one to four exchanges got no yes; the one yes was Wilfrith, the other outsider.

**The meeting reader** (appointments.js, APPT.wide; tests/minds/meetread, tests/minds/meetwide.mjs). The place in parts (a landmark, whose house, a side of it) and the time in parts (a day, an hour or how soon), turned by code into a tile and a minute. Held-out, judged once: agreed meetings booked right 13 of 15 (first reader 2 of 15); booked where none was agreed 0 of 49 (first reader 1). Asking in the same call whether others are to come cost the place its reading (13 down to 10 of the same 15), so that is asked apart, after a booking. It is not yet read: 0 of 4 written talks that call a gathering are booked as one. The held-out set was looked at three times in settling this, so it is a tuning set now; the next change needs new cases.

**Gatherings** (appointments.js callGathering; tests/world/goods.mjs). A meeting open to others: the call is news on the ledger, known to the caller and those within earshot, passing on in talk; when the hour nears each who knows of it is asked, in character, whether they go; who came is news. Called by a villager's step (the deed "gather"; the place and hour read from the step's words) or by the stranger (the lab's bar, the play move). Not yet by talk, as above.

**Goods** (goods.js). Meat beside coin and grain: a hog killed leaves 6 cuts with its killer, a household eats meat before grain. Giving is an act: it needs no bargain, both remember it, those near see it, it is on the ledger. A villager gives by a step (the deed "give"), the stranger by the talk box's buttons or the play move. No rule turns a gift into goodwill: it is in the memory the one given to speaks and chooses from.

**At bladepoint** (authority.js giveWay; tests/authority/giveway.mjs). Whether one threatened gives way was a chance from force against nerve. It is their choice now, asked in character, with the math said to them as facts of the moment (who looks the stronger, who stands near, their own hurts). Still decided by chance, and against the thesis: obeying an order under a power not the lord's (obeys), refusing the rent to such a holder (food.js), whether stealing is offered to someone that day (boldness), and a threat made to the stranger or a child.

**Live, 12 Nov** (seed 5, the standard flags, 45 minutes each, two village days). Run goods-s5: 3 gifts (the first, Edric's 2 bushels to the reeve, argued over in five talks within the hour); 2 gatherings called and neither held, "named no place or hour" (one was "at the ash farm"). After that a household's name is its house, and a caller whose words leave out the where or the when is asked for it, in character. Run goods2-s5: 2 gifts; 1 gathering, called by Leofrun at her house for midday about Edric's grain: 10 came to know of it, 7 were asked before it ended, 7 said they would go, 7 came. At bladepoint, asked in character: 0 of 16 gave way across the two runs. A probe of 12 villagers (the same demand, the facts turned round): 1 of 12 gave way to a hurt threatener when sound themselves, 3 of 12 to a sound one when hurt. So the answer moves with the facts, and is mostly no.

## 12 Nov, later: two encouragements toward gatherings (Uri: "we need more meetings")

The planner's prompt never said a gathering could be called (the deed was only in the reader's menu), so a plan had to stumble on
it: 1 gathering in run goods2-s5. Now `planFreeFacts` adds two facts where they are true, and with either one the prompt says
"may also call all who will come to gather, naming a place in the village and an hour" (`f.call`, both planner prompts):

- a leader with two or more followers whose group has never been called together: "N stand with you; they have never been
  called together in one place";
- a villager whose open step names someone and is six hours old (PLACEHOLDER, `MIND.unreached`): "Set out to see, and not
  reached: X, since ...".

Nobody else's prompt changes. Test: `tests/minds/callfact.mjs` (8 checks, offline). Run goods3-s5 (seed 5, 45 min) is the
comparison with goods2-s5; one run each, so a difference of one or two gatherings proves nothing.

## 6 Dec: memes, a sweep (Uri: "test memes with different settings, find optimal"), rule set before any arm is run

Problem (run goods2-s5): one story took 439 of 574 topic choices (76%); of 143 claim families born of talk 140 never reached a
fifth of the village. Every term of the topic chooser rewards what is already big (heat, attention, recency, the forefront cap)
and small stories die in a day. Two of Uri's own, built today: the size cap by the day a story was born (MEME.cap: 15% / 45% /
60% / 65%; at the cap not raised in talk, still believable; one whose goal or plot is on it still raises it) and fatigue
(MEME.fatigue: pull halves every 40 raisings since the story last led to a goal or a deed). Tests: tests/memes/cap.mjs,
fatigue.mjs. Measure: tests/fitness.mjs (chain stage per claim family, no model).

- **Arms**, seed 5, 45 min each, the demo flags, threat wording fix in all: **base** (cap and fatigue off), **cap**, **fatigue**;
  then cap and fatigue on, with the pull's weights swept (Uri, 6 Dec: "add heat attention and novelty to sweep"): heat 0 / 1 / 2,
  attention 0 / 0.25 / 0.5, novelty 1 / 2 / 4, nine of the 27 combinations, each level of each weight meeting each level of each
  other once (h2a05n1 is today's weights, so it is "both"). 12 arms, about 9 hours. dieDays stays 1.
- **Score**, fixed now: first, claim families that reached "a deed" or further (more is better); second, the biggest story's
  share of meetings (lower is better), which only breaks a tie of one or less on the first. Families "said" are not counted
  (more talk is not better). Read beside it: the chains of the top families, by hand.
- One seed, one run an arm: the winner is a candidate, not a verdict. If two arms are within 1 on the first count, both are
  reported and Uri chooses. The winner then runs on seed 13 against base before it becomes the default.
