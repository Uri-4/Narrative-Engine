# Ashwick: project notes (state at 17 Oct 2026)

A handover document. If the laptop dies or a new session starts cold, start here. `README.md`
covers how to run the belief lab; this file covers what the project is for, what exists now,
how it got here, what's still open, and how Uri and Claude split the work.

---

## 1. What this is

Ashwick is a medieval village sim. The goal is an **emergent narrative layer**, where beliefs,
rumours, goals, plotlines, feuds, deaths and a village's shared story come out of the sim running
instead of being written by hand. Uri's original brief is `../NARRATIVE_LAYER_BRIEF.md`. The
3D Three.js engine in the repo root (`engine.js`, `world.js`, `npc.js`, …) is the eventual home.
All current work is in **`sim2d/`**, a 2D pixel rebuild made for fast iteration (29 Sep).

Layers, bottom to top:

| layer | what it does | files |
|---|---|---|
| Village | map, households, schedules, who meets whom. Knows nothing about beliefs | `map.js`, `village.js` |
| Belief rules | what a meeting does to beliefs. 4 rules run side by side on the same meetings | `models/*.js`, `sim.js` |
| Births | a fraction of meetings are voiced by an LLM; new claims are pulled out and born as beliefs | `births.js`, `catalogue.js` |
| Questions | claims are sorted into questions the village argues over (by meaning, via embeddings) | `births.js`, `claims.js` |
| Minds | mood, one goal at a time, next step, plotlines (group goals), leader standing, pushback, fracturing | `minds.js` |
| Ledger | what actually happened, who knows it (did/there/saw/heard). Setting = only what ~everyone knows | `ledger.js` |
| World | bodies, health, creatures (hogs), deeds (harm/drive out), sickness, births, deaths, burials, raids | `world/world.js` |
| Player | chat with villagers, grudges, player's name, player's narrative weight, fighting | `chat.js`, `pcname.js`, `main.js` |

Three layers of "truth" (Uri's rule): **setting** = real events only; **communal beliefs** = "what
everyone in Ashwick says"; **individual beliefs**. Belief never becomes setting.

---

## 2. Roles: who decides what

- **Uri owns meaning.** Content, lore, what counts as interesting, thresholds that shape the story,
  which model to use, whether a behaviour exists at all.
- **Claude builds mechanism**, marks every meaning-bearing number or text as `PLACEHOLDER` in the
  code, and makes behaviours toggles so Uri can switch them off.
- Claude doesn't settle open design forks on its own; it proposes, tests, and reports.
- Style Uri asked for: plain language, short replies, one step at a time, rapid tests (replays and
  2-day runs) over long sims, check in before big builds.
- Uri tests by playing the lab and sending quick feedback (often pasted chats or cards). Each note
  becomes one small commit.

### Hard rules from Uri (still in force)
- Never handle the Wi-Fi password or the Anthropic API key. The key goes in
  `~/.config/anthropic/key`, and only Uri puts it there.
- Ollama stays on `127.0.0.1:11434`. `serve.py` proxies only `POST /ollama/api/chat`,
  `/ollama/api/embed` and `/claude/messages`.
- Don't reload Uri's own lab tab. Browser tests only in tabs Claude opens.
- "Try not to brick my computer": run long jobs under `nice`/`ionice`/`timeout`. Use `--cool=750`
  on LLM runs. Uri accepted CPU temps in the 90s.
- Never push. Commits are local, end with the Co-Authored-By / Claude-Session lines.
- Uri's own uncommitted edits in the repo root (`engine.js`, `llm.js`, `player.js`) are his.
  Don't commit them. (One commit swept them in by mistake, `git commit -a`. Uri was told and
  offered an undo, with no answer yet.)

---

## 3. Where things are

- **Branches:** `narrative-lab` (main worktree `~/Projects/engine`) and `world` (worktree
  `~/Projects/engine-world`). They are currently the **same commit** (`d1d90bf`). After each commit
  on narrative-lab: `cd ../engine-world && git merge --ff-only narrative-lab`. `master` is the
  old pre-lab base. `~/Projects/engine-long` is a detached worktree used for the stopped long-b
  run (it can be removed).
- **Labs:** `python3 serve.py 8765` in `engine/sim2d` (main) and `python3 serve.py 8766` in
  `engine-world/sim2d`. Open `http://localhost:8765`. The World switch is in Settings.
- **Headless:** `node births-headless.js --days=2 --seed=13 [flags]`. Useful flags: `--world`,
  `--minds`, `--lore`, `--lore-small`, `--kin-hear=false`, `--pc-weight=`, `--aggression=`,
  `--households= --adults=`, `--cool=750`, `--replay=runs/x.json` (no LLM, seconds), `--timing`,
  plus any model param as `--rule.param=value`.
- **Runs:** `runs/*.json` are gitignored. Long runs are kept in `runs/keep/` (long-a: 40 days,
  long-b: 26 days). Analysis tools are `tests/storyline.py`, `tests/threads.py`,
  `tests/threadlog.py`, `tests/storylines.mjs`.
- **Tests (mechanical, no LLM):** `node tests/minds/standing.mjs`, `node tests/minds/ledger.mjs`,
  `node tests/world/world.mjs`. These need the LLM: `tests/minds/gone.mjs` (6/7), `tests/minds/bench.mjs`,
  `tests/extractor/*`, `tests/topic/topic.mjs`, `tests/chat/*`.
- **Models:** Ollama `llama3.2:3b` (voicing, extraction, judges) and `nomic-embed-text`
  (sorting by meaning). `qwen2.5:7b` was tried: about 3× slower, subtler. A Claude Haiku route for
  player chat is built but untested (no key on the machine).
- **Lab report** (Claude Doc): https://claude.ai/code/artifact/57cde695-8198-4a39-b091-f297a0cd1b3b
  has findings through 16 Oct. It doesn't yet cover minds/ledger/world in depth.
- **Gossip marking page:** https://claude.ai/artifact/DHitKS4R5KZRgwF2xbXRxK

### Config objects (every knob lives in one of these)
`BIRTH` + `PROMPTS` (births.js) · `MIND` + `DEEDS` (minds.js) · `LEDGER` (ledger.js) ·
`WORLD` (world/world.js) · `GRUDGE` (chat.js) · `PCNAME` (pcname.js) · `LORE` (lore.js) ·
`RATES`, `NAMES` (village.js) · `TRAITS` (dispositions.js) · `SCENARIO`/`RICH`/`EMPTY`/`LORE_SMALL`
(scenario.js) · `LLM` (llm.js) · `STORY_DEFAULTS` (main.js: lab defaults).

---

## 4. How each piece works (short)

**Births.** About 3–4% of adult meetings get voiced (4 lines, cheap). Each line goes through
extraction (one claim per line), gist (≤6 words, kept if close in meaning), dedupe (meaning ≥0.7
→ LLM same-check), and a question match (by meaning, 0.3; else the LLM writes a new question).
Born questions carry a built-in "there's nothing to it" doubt. The judge and clash checks are
off. The gossip check ("blames or secret", dull claims born weak) is on but **flagged to
rethink**: it was never checked against Uri's marks.

**Story director.** It decides which meetings get voiced. If two people who hold opposite answers
to a hot question meet (≥15% of the village firmly cares, both conviction >0.3), that meeting is
voiced 6× as often and is about that question. With minds on, meetings that carry out someone's
plan step are voiced, and people with goals raise them (boosted by standing). The 6× and 15% are
placeholders.

**Director, 19 Oct.** The 6× goal boost slides down a plot (`MIND.voiceSlide` 0.5): the leader, or someone
with a goal of their own, gets all of it; members get 0.5, 0.25, … by rank of how hard they hold the plot's
question. Before this, one plot's 10 members took 85% of voiced talk (w20).

**Goal formation, 19 Oct (Uri: "much more likely, at belief and mood levels and in conversation").** Nudges
(beliefs held by ≥10%, driven believers) gather *resolve* every look by the holder's drive; anger or grief
adds more (`MIND.moodResolve`), a want the mind read finds in what they said (`wants_done`, must name
someone) adds `MIND.wantGain`; at `MIND.resolve` 1.2 the aim is theirs (2-3 looks for a driven believer).
It fades without the nudge. Saying a plan out loud is still the quick way. Why: w21 had 0 goals for 6 of 8
days; the spoken-plan read fires ~1 in 150 reads.

**Warmth, 19 Oct (Uri: the model decides if the other's words raise fondness).** After a voiced talk between
two who could grow fond, two yes/no calls (kind? hurtful?) per direction; ±`FOND.talk` 0.15. A talk where
neither addresses the other moves no one (the 3B called plain talk "cooler").

**Speed, 19 Oct.** `llm.js` queues every call; Ollama's default single slot ran 1-4 calls at once at the same
0.55 s a call, so running calls side by side gained nothing until Uri set `OLLAMA_NUM_PARALLEL=2` (with flash
attention and a q8 KV cache): 0.40 s a call. Now `LLM.parallel` 2 lanes; headless `--parallel=N` (default 2)
voices N talks at once while the clock runs, claims checked one talk at a time (`checkTurn`); `--parallel=1
--llm-parallel=1` is the old reproducible way. The same-claim judge and the gossip check are off (they changed
almost nothing). **Fair test** (3 runs each, one sim day, seed 13, wall clock, cool GPU, nothing else running):
old 13.85 s a talk, new 9.2 s, about a third faster. Earlier figures (the 41286d7 commit message, "13.6 → 8.4",
"38%") mixed model time with wall time and were wrong.

**Minds.** One LLM read per speaker per voiced talk gives mood and a stated plan (checked against
quotes). A widely held thread grants a goal ("aim") to driven people (conviction × grievance ×
anger × low loyalty). Goals are outcomes, one objective at a time: got / lost / open, then
re-formed. Uri rejected milestone lists as "hardcoded storylines". Shared goals form
**plotlines** with a leader. Leader standing, pushback, and fracturing are in (a split is
possible, not guaranteed, at most once per 3 days: `fractureGap`). Leaving a goal takes you off
the plotline, the lead passes on, and an empty plotline "came to nothing". The gone don't plan,
and an aim met by someone leaving is seen as met. A vague-aim filter is a growing word list:
**ask Uri** whether an LLM judge should replace it.

**Ledger.** Records events with harm and who knows them. Intensity = harm 0.5 + plot size 0.3 +
plot age 0.2. The setting bar falls with intensity (common 0.9 → 0.5 for the most intense).
Kin hear of harms and deaths at once (toggle `MIND.kinHear`).

**World (switch, off by default).** Creatures and deeds are data, not hard-coded. Hogs forage,
scatter and hide, and attack by the aggression dial. Deeds come from goals (harm, drive out),
refused against kin/allies unless the aim names them. Sickness is bounded (≤3 deaths, a week
apart). Births become full NPCs: no lore until grown, then age 16, and the household's lore.
There's no marriage yet (offered to Uri). The dead are buried next morning and that reaches the
setting. Raids come when adults drop below 75% of the start, with bands ¼–⅜ of the village. They
go house to house for food, fight at the door, and camp by the road at night. Names never repeat.

**Player.** Chats go through the same extractor, so the player can seed rumours at
`MIND.pcWeight`. Villagers know their kin explicitly ("only family"), events they've heard of, and
who is gone. The grudge system: each line is judged pleased/fine/annoyed/angry/furious and scaled
by temper (wariness + grievance + neuroticism). A villager walks off past a point and refuses
until it fades (50%/day). Mood sets reply length. Ages: children talk like children, babies
don't. Telling your name forms a belief "the stranger is called X", and villagers link X to you.
The player can strike creatures (F), be hurt, and black out at the tavern.

**Lab UI.** Fullscreen map, building labels, house click highlights the household, villager card
with live conversation and mind (foldable), draggable persistent chat window, in-game
play/time/walk dials, settings for every toggle above, choice of village size, dismissable errors.

---

## 5. History (one line per milestone)

- 29 Sep: 2D rebuild; 4 belief rules side by side (GBP, relative agreement, mixture, evidence).
- 14 Oct: LLM belief births, catalogue, dispositions, lab report.
- 15 Oct: questions instead of axes; sorting by meaning; communal layer; player chat; gists; lore.
- 15–16 Oct overnight: the amount of voiced talk sets how much story; features set what it's about.
  Cheap 4-line talks became the default.
- 16 Oct: minds layer, ledger, git (baseline `15fc3e3`). Uri's 12-note backlog
  (names, witnessed events, secrets, standing/fracture, hogs, plague/raids, PC weight, …).
- 16–17 Oct: world version. long-a (40 days) showed zombie plotlines → fixed (leave plot, lead
  passes, switch margin). w13/w14 were the best runs. Uri liked **the Hild Cotter story** (w14,
  seed 13: a plot to "stop Hild's interference" drove her out on day 9, and a counter-plot "Hild
  returns home safely" formed).
- 17 Oct evening: Uri played the lab and gave feedback. That led to around 25 commits: setting bar
  by intensity, PC weight, fullscreen/chat UI, half-village lore, grudges, ages, names, attacking
  hogs, burials, raids, household highlight. world was merged into narrative-lab.
- 17–18 Oct night ("keep refining world"): run w16 (seed 17, 3 days: 80 born, no plots yet). Fixes: only a
  married couple bears (wife ≤45, 10-day gap), births at any hour, baby names never repeat, lines opening
  on "there/someone" kept if they name a villager. Next: a 5-day world run once the laptop is plugged in.

---

## 6. Open: waiting on Uri

- **Placeholders to set:** fractureGap, LEDGER.commonIntense + intensity weights, MIND.pcWeight,
  WORLD.aggression, GRUDGE numbers, PCNAME.strength, burial hour, raid shares, birthPerDay, age
  spread, director boost/heat, all lore text.
- **Gossip check:** rethink (his note 3). It hasn't been touched.
- **Vague-aim filter:** word list vs an LLM judge.
- **Marriage / new households** for grown children: offered, not asked for yet.
- Whether to undo the commit that swept in his root edits.
- **Note 9 (write your own setting / procedural generation with chunking) is for version 2.**
- **Note 12 (long runs):** a separate version focused on notes 5, 8, 6 to keep narrative going
  over long runs. Partly done through the world fixes, with no fresh long run since.

- **FLAGGED by Uri (19 Oct, again) for review: the gossip check.** Uri: the main selection should come from
  player attention and the director, not a per-claim interesting/dull gate. See the memetics plan below.
  Scored 19 Oct on the 48 marks (`tests/interest/score.mjs`; Uri: the marks were tentative, the flag stays up):
  the wide check now on (`gossipWide`) passed all 48, so it filters nothing for 2.4 s a talk; the narrow one
  (blame or secret) 36/48; an mxbai classifier fitted to the marks, scored held out, 33/48 with no model call.
  In real runs it found 1 claim dull of 1113 (w21). **Switched off 19 Oct** (`BIRTH.gossipCheck` false) until redesigned.
- **Version 2 or 3 (Uri, 19 Oct): player stats, Oblivion-style, for the social system too** (e.g. persuasion,
  charm, standing). Familiarity (familiar.js, per villager toward the player) is a first piece of it.
- **Version 2 (flagged 19 Oct):** geospreaders (caravans, messengers, bards between settlements); RL on the
  story director; a small model trained only for claim extraction (runs hold thousands of line → claim pairs;
  fastest option, but real setup work, and its labels would be the 3B's own extractions). All wait for v2 with note 9.
- **Memetics plan (Uri, 19 Oct). WAITING FOR HIS GO-AHEAD.** Claims are to be called *memes*. "Best meme" =
  most story-generative, weighted by player attention (other modes possible).
  1. Child memes: a retelling that changes the stakes becomes a child of its parent, tracked as one memetic
     family, so weight is attributed and selected per family. Plain rewordings still merge.
  2. Emotional charge per meme, which sets how readily it is passed on.
  3. Recency bias, which must not smother strong memes or running plots.
  4. A "forefront" cap: how many beliefs each villager actively carries, by age, intelligence (a new trait)
     and their heft in a plot (a new measure).
  5. Player attention = how many times the player engages with a meme (or its family).
  6. Lord's decrees come from the lord's own goal (the lord needs to be a character with a mind).
  7. Tavern: a place where secrets get spilled, for drinkers (a per-person drinking habit).
  Duplicates are caught now by word overlap (≥60% merges, 25-60% asks the model), then embeddings
  (`BIRTH.meaningSame`) with the model deciding.
- **TENTATIVE (Uri, 19 Oct): the quality bar on aims** (`MIND.actionable`). Code first: the aim must name a villager,
  a household or a creature, or it fails with no call. Then the model fills in whom they'd go to first (from the real
  list) and what would change, and code judges that. Test: `tests/minds/actionable.mjs` on 64 real aims from w20-w22
  labelled by Claude by one rule (Uri's anchors: "go get some work done" fails; "drive wild hogs away", "clear Osgyth's
  name" pass). Note: the name rule also fails aims about a thing ("find the cart", "prove salt shortage").
- **FLAGGED by Uri (19 Oct) for review: fondness raised by conversation** (`fondness.js warmth`). After a voiced
  talk between two who could grow fond, two yes/no calls per direction (was the other kind? hurtful?), ±`FOND.talk`
  0.15; no change if neither addresses the other ("you"/name). Questions to review: agreeing about a third person
  reads as "kind" (warms); 0.15 per talk vs 0.06 × chemistry per meeting (talk outweighs chemistry, chemistry
  doesn't scale it); the address gate is a word rule; the prompt wording was tuned on 4-5 test talks only.
- **FLAGGED by Uri (19 Oct): goals must be able to form from one person or a small group.** The 30% bar
  (`MIND.hotShare`) is too weak a gate: w17/w18 had no gossip goals by day 4. Real plots start with 2-3 people.
  Not built yet.
- **FLAGGED by Uri (19 Oct): widen the interest filter (gossip check).** "Blames or secret" misses fear, love,
  grief, ambition, opportunity; "Godwin meets traders" came out dull though it could be suspicious. Proposed
  direction: ask "does this claim create fear, opportunity, suspicion, or conflict?" (BIRTH.gossipCheck).
  Not built yet; check against Uri's marks (tests/interest/marks.json, marking page) when it is.
- Uri's design threads (19 Oct, to discuss/build): story director improvements; belief tiers above "communal"
  (does a tradition ever touch the setting?); ledger/setting/knowledge layers (World / History / Recent /
  ledger / personal knowledge / beliefs; History permanent); leadership challenge + lasting reputation;
  plot endings that change the village.

- **FLAGGED by Uri (21 Oct): upgrade Ollama, then test gemma3:4b as the planner.** `ollama pull gemma3:4b` fails on
  Ollama 0.24.0, most likely because it needs a newer version. Uri will upgrade later. After that, run
  `bash tests/minds/planners.sh gemma3:4b` (VRAM fit beside llama3.2:3b + mxbai, stakes pairs, helps, evidence, plan bench)
  and compare with the qwen2.5:7b / qwen3:4b / phi4-mini results in runs/planners.txt.

- **FLAGGED by Uri (21 Oct) for review: the crime curve and weights** (`FOOD.crime`, food.js `boldness`). Stealing is open to
  a villager on a day with a chance from alignment (good 0.6, law 0.25) and grievance (0.15), through a logistic (k 8, the
  middling at 0.35), weighed against retribution: seen (0.35) × how hard the village came down on caught thieves (the
  ledger), times fear (lawful, anxious). tests/food/crime.mjs shows the curves and the three retribution formulas. Uri chose
  the logistic, to review. Retribution is mild as set: a middling villager goes from 0.28 to 0.24 when every caught thief
  was driven out.

- **FLAGGED by Uri (21 Oct) for later: the learning track.** Not started; for after the small-planner test.
  1. *Planner distillation*: LoRA-fine-tune the small-planner winner (if it fits beside llama3.2:3b; else llama 3B, one
     model) on the 7B's successful plans only (steps that progressed, goals met), then retire the 7B. ~1-3k examples;
     QLoRA on the 6 GB card is tight (or rent a GPU for an hour).
  2. *Logging*: DONE (21 Oct). `--plan-log` writes runs/<out>-plans.jsonl, one planner call per line: who, aim, model,
     prompt, answer, outcome (met / progressed / failed / stalled / open) and the player's attention to its meme family.
  3. *Abliterated or roleplay-tuned 3-4B* for voicing (in-character cruelty, no refusals or softening), and on the
     planner bench (does the "convince" / "clear up the misunderstanding" bias drop?). Count softened or refused lines
     against llama3.2:3b. Judges and extraction stay on normal models. For Steam: voicing is player-facing, so an
     abliterated voice needs our own content filter.
  4. *Learning from the player* (good story = what the player engages with, attention per meme family). No continuous
     weight updates in play (drift, reward hacking, no GPU to spare). (a) Periodic offline preference training (DPO-style)
     on engaged vs ignored pairs, checked on the bench before deploying, versioned with rollback. (b) A safe continuous
     layer: a small library of past plans and lines the player engaged with, retrieved as 1-2 few-shot examples for the
     planner and voicing. No training, easy to undo.

- **FLAGGED by Uri (21 Oct) for later: planning, testing, lies, speed** (relayed). Not started.
  1. *Planner split.* Only complex storylines think ahead: leaders, big plots and the lord keep a deep planner (a few
     objectives ahead, big model, like the deep/standing path). Every single next step is chosen from a menu that code
     builds from real options (move × target × topic the sim can do); the model returns an index and a short reason.
     Kills impossible or vague steps, about 5 output tokens instead of about 100, and a 3B may choose as well as the 7B
     writes. Goals still come from beliefs. Optional cascade: the small model first, code checks (a target, a real move,
     not vague), escalate to the big model only on failure.
  2. *Story regression suite* (Uri wants it explained and built when there's room): about 3 fixed seeds, the same
     settings, 1-2 sim-day runs, then a score table: goals formed / met / failed, plots of 2+, counter-plots, junk aims,
     contradictions (3), reactions to the player, real minutes per sim day. Run before and after each change, compare.
     Several seeds because single runs vary a lot (t2 vs t3). Also the yardstick for hosted models and later training.
  3. *Lie rule* (Uri's distinction): believing or inventing something false is fine; that's gossip, and inventions
     become rumours (beliefs, never the ledger). The problem is only a speaker contradicting their own knowledge (saw the
     burial, says he's alive): detect it against the speaker's ledger knowledge, then block it, or mark it a deliberate
     lie. Lying as a trait: Uri's call, PLACEHOLDER.
  4. *Generating ahead.* When the player walks toward a villager, start the greeting before E is pressed; use idle and
     reading time to voice background talks. The player always has GPU priority. Some wasted calls are accepted.
  5. *OPTIONAL: hosted open models* (Groq / Together / OpenRouter) for fast dev runs. Same weights but higher precision
     than local Q4, so outputs and thresholds may shift; seeds won't reproduce; JSON format needs an adapter; embeddings
     stay local. Check which models are hosted; validate with the suite (2). Needs an API key, which only Uri sets up.
- **v2 (Uri, 21 Oct, confirmed):** chunking; spending voiced talk where the player is (near them, or on what they've
  engaged with). With the other v2 items (seasons, the market, FARMING.md).

## 7. Open: Claude's queue

- Knob sweep plus bug hunt across the project (cheap replays), written into the lab report doc.
  Don't compete with Uri's play for the GPU.
- Update the lab report with minds/ledger/world/player findings.
- Known weak spots: talk-step aims (rare: 3 of 159 real aims are one talk, e.g. "ask Edric about his field failure",
  met in one step; left alone, whether that counts as a goal is Uri's call) (false-rumour aims about the living as gone are now rejected in code: minds.js
  deadWrong, 20 Oct; 1 of 161 real aims, the w12 case), few goals met in short runs, speed (one GPU; Uri: "might need a bigger
  gpu").
- Runs don't repeat (20 Oct): Ollama answers the same prompt and seed differently (prompt cache, q8_0 KV cache), so
  same-seed runs split at the first talk; day-1 voiced talks ran 28–92 over 8 identical runs (p4–p11). Judge a change
  by a focused test (tests/…) or several runs and per-unit measures (s a plan, holders at day's end), not one run
  against another.
- Charge anchor words (MEME.anchors, Uri's call). tests/interest/charge.mjs against the 48 tentative marks, mxbai,
  share of (interesting, dull) pairs ranked right (50 = chance), 20 Oct: now (wrong+danger+love) 62 · wrong 63 ·
  danger 49 · love 34 · grief 33 · hope 47 · pride 55 · ambition 69 · wrong+ambition 64 · wrong+danger+ambition 64.
  Love and grief rank against the marks (what's near them was mostly marked dull); ambition alone ranks best. 48
  marks is few: a few points either way is noise. MODEL=mxbai-embed-large node tests/interest/charge.mjs
- The planner rarely calls a goal met even with the outcome in the holder's memory; the bar is MIND.outcomeBar, Uri's
  call (how hard goals are to win). tests/minds/evidence.mjs, 3 told cases × 3 seeds × both models, plus 3 fresh goals
  (must never be met) and a rumour-only case (should not be), 20 Oct:
    "A clue or a suspicion is not enough." (now)          told met 6/18 (3B 4/9, 7B 2/9) · fresh 0 · rumour 0/6
    "It has come about if the evidence says it happened;   told met 9/18 · fresh 0 · rumour 1/6
     a rumour or a guess is not enough."
    "Say true if what is above says it happened."          told met 9/18 (3B 3/9, 7B 6/9) · fresh 0 · rumour 0/6
  The last helps the 7B (leaders, the lord) most and let no rumour through. Try one: BAR='...' node tests/minds/evidence.mjs

## 8. Restarting cold

```
cd ~/Projects/engine/sim2d && python3 serve.py 8765        # lab
ollama serve   # if not already running (127.0.0.1:11434)
node tests/minds/standing.mjs && node tests/minds/ledger.mjs && node tests/world/world.mjs
git log --oneline -15                                       # what changed last
```
Claude's memory for this project: `~/.claude/projects/-home-uri-Projects-engine/memory/`.
