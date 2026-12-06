# Ashwick: project notes (state at 23 Oct 2026, afternoon)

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

- **Folders (moved 26 Oct):** everything lives in `~/Projects/engine___/`: `engine` (main worktree, detached),
  `engine-plan` (worktree, branch `master`, **the active one since 24 Oct**: all new work lands here, not pushed),
  `engine-world` (worktree, detached at the old `world` tip, where runs up to 21 Oct and the Chronicles came from),
  `engine-archive` (old run folders), `claude_make_no_mistakes` (Uri's log viewer). Other branches (`narrative-lab`,
  `authority-wiring`, `die-faster`, `fold`) are behind `master`; `rename-player` is merged.
- **Labs:** `python3 serve.py 8765` in `engine-plan/sim2d`. Open `http://localhost:8765`. The World switch is in Settings.
- **Live map of test runs:** `python3 livemap.py` in `engine-plan/sim2d` → `http://localhost:8791` (Tailscale too). Every
  headless run from any checkout shows there as it goes (they write to `~/.cache/ashwick-live`; `--live=false` for none).
- **Headless:** `node births-headless.js --days=2 --seed=13 [flags]`. Useful flags: `--food`, `--martinmas=N`, `--plan-log`
  (each planner call to runs/<out>-plans.jsonl), `--play=DIR`, `--viable` (off), `--world`,
  `--minds`, `--lore`, `--lore-small`, `--kin-hear=false`, `--pc-weight=`, `--aggression=`,
  `--households= --adults=`, `--cool=750`, `--replay=runs/x.json` (no LLM, seconds), `--timing`,
  plus any model param as `--rule.param=value`.
- **Runs:** `runs/*.json` are gitignored. Long runs are kept in `runs/keep/` (long-a: 40 days,
  long-b: 26 days). Analysis tools are `tests/storyline.py`, `tests/threads.py`,
  `tests/threadlog.py`, `tests/storylines.mjs`.
- **Tests (mechanical, no LLM):** `node tests/minds/standing.mjs`, `node tests/minds/ledger.mjs`,
  `node tests/world/world.mjs`, `tests/minds/{viable,side,against,emptyplot,deadwrong}.mjs`, `tests/memes/{memes,death}.mjs`,
  `tests/food/{mechanics,setting,crime,dryrun}.mjs`. With the LLM also: `tests/food/buygrain.mjs`, `tests/memes/{stakes,taste,
  embeds}.mjs`, `tests/minds/{evidence,helps,alignment}.mjs`, `tests/interest/pressure.mjs runs/x.json` (selection pressure on a
  run), `tests/memes/tastepredict.mjs`, `tests/minds/planners.sh` (planner candidates). Players for play runs:
  `tests/play/naive.mjs`, `tests/play/agent.mjs` (with `--play=DIR --play-every=30`). These need the LLM: `tests/minds/gone.mjs` (6/7), `tests/minds/bench.mjs`,
  `tests/extractor/*`, `tests/topic/topic.mjs`, `tests/chat/*`.
- **Models** (Ollama 0.40.7, upgraded 21 Oct; `OLLAMA_NUM_PARALLEL=2`, flash attention, q8_0 KV cache in
  `/etc/systemd/system/ollama.service.d/override.conf`): `llama3.2:3b` voices talk and does extraction and the small
  checks; `qwen2.5:7b` is the planner for leaders, the lord and the hungry, the meme family judge, helpsTarget and the
  lord's price (`MIND.planModel`, `MEME.familyJudge`; `PLANNER=model` sets all of them for a test); `mxbai-embed-large`
  for duplicates, meme families, charge and the taste; everything embedded (nomic dropped 21 Oct). On disk for tests: qwen3:4b (thinking build), qwen3:4b-instruct-2507, phi4-mini,
  gemma3:4b; qwen3-embedding:0.6b, embeddinggemma, bge-m3, snowflake-arctic-embed2. A Claude Haiku route for player chat
  is built but untested (no key on the machine).
- **Uri's log viewer:** `~/Projects/engine___/claude_make_no_mistakes/runwatch.py` (read-only, port 8790, also on Tailscale
  <tailscale address>:8790). It parses runs/*.txt, including the `═ plots …` line logged at every planner look.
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

**Births.** About 3–5% of adult meetings get voiced (4 lines, cheap). Each line goes through
extraction (one claim per line), a junk filter in code (vague, sayings, cut off, repeated, a speaker's tag dropped), gist
(≤6 words, kept if close in meaning, nomic 0.75), the duplicate check (mxbai `BIRTH.dupEmbed`, no model call), a meme
family check (mxbai ≥0.78 → the 7B asks same / higher / lower stakes at the next look), and a question match (by meaning,
nomic 0.25; else the LLM writes a new question). Born questions carry a built-in "there's nothing to it" doubt. The
judge, clash, same-claim and gossip checks are off.

**Memetics (19-21 Oct).** Claims are memes in families (a retelling that changes the stakes is a child). Each meme has a
charge from the *taste* (21 Oct): how near it lies to what is wanted, starting from Uri's 700 marks and moving toward what
the player engages with (episodes fade to a floor; returning brings a family back), ranked again at every look. Charge,
novelty and attention pull talk and land harder when heard. Each villager raises a few questions (the forefront). Memes
die: one no one passed on in 2 days, held by 3 or fewer, goes (spared: high taste, a live plot's, the player's, a goal's
source). News lands as hearsay on those who only saw or heard it. tests/interest/pressure.mjs: pressure shows only with a
selective player (t1 60%; the naive player t2, who touched most memes, 53-54%).

**Food (20-21 Oct, `--food`, FARMING.md).** Households hold acres with blight; grain = acres × yield × (1 − blight);
eating, hunger and starving; the food-rent at Martinmas (acres × mouths; the steward takes up to all of it, the rest owed).
Deeds: ask for grain, steal, sell or buy land, buy grain from the lord's hall at his standing price (he sets it at the
first ask, in character, and may change it when he plans; buyers pay it with no model call). The lord and the buyer see
the village's average prices and a placeholder market price (`FOOD.market`, for v2). One line on the village's hunger in
the setting.

**Alignment and crime (21 Oct).** Two traits, law and good, said in plain sentences in the talk, chat, planner and lord
prompts (`ALIGN.style`; tests/minds/alignment.mjs: sentences moved the 3B more than "lawful good"; the 7B barely moves).
Stealing is open to a villager on a day by alignment and grievance through a logistic, against retribution (seen × how
hard the village came down on caught thieves × fear): FOOD.crime, flagged for review.

**Sanity (21 Oct, src/sanity.js).** Shocks the ledger records (a killing, seeing one, a death, kin killed, dead or driven
out, attacked, starving) wear at a villager's mind by temperament; mends toward their own baseline, faster for the steady,
not at all below a floor; about 7% are born odd to mad. Below 0.7 / 0.5 / 0.3 it's in their prompts with what did it.

**The player's engagement (21 Oct).** Only the player's own lines count (not what villagers say back): the taste predicted
Haiku's next pick 68/100 that way against 59. Haiku can play headless runs as a subagent (below).

**The lord (19-21 Oct).** A villager of the manor with a mind and goals (lord.js): decrees come from his goal; he plans
with the 7B, always thinking it through; he sets the hall's grain price.

**Familiarity, names, the alehouse (19-20 Oct).** Each villager grows familiar with the player by exchange (familiar.js)
and less wary of a stranger living among them. Households have place bynames ("of the reed-beds"), never surnames. A
drinking habit sends some to the alehouse of an evening, where drink loosens secrets (drink.js).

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
plot age 0.2. The setting bar falls with intensity (common 0.9 → 0.5 for the most intense), with a bar per kind
(`LEDGER.kindBar`: a death 20% of adults, driven out 25%, sickness 30%, an outcome 40%) and tier 2 (the lord, the priest,
the player: 15%). The setting keeps every known event, oldest first, each with when ("3 days ago"); the latest 6 and any
whose news is still being passed on in full, the rest shortened and grouped. Martinmas and the lord's line follow the sim.
Kin hear of harms and deaths at once (toggle `MIND.kinHear`). The driven out leave at once: no talk, plans or seeking.
A killing or attack is public, but its doer is named in the setting only if half the adults saw it (`LEDGER.doerSeen`);
witnesses keep who did it in their own list, those who heard it have it as rumour, a burial shows only the death.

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

- 19 Oct: goals come from resolve, not handed out; the director's slide down a plot; warmth from talk; speed (two lanes,
  checks in parallel; the fair test: 13.85 → 9.2 s a talk); mxbai duplicates; the memetics core (`ea005d9`), named memes;
  the lord, drink, wit; familiarity; player play-tests p1-p3.
- 20 Oct: player outcomes, play-tests p4-p15; the evidence check and the outcome bar; side aims; the charge anchors and
  the 700 marks; food v1 (FARMING.md), runs f1-f5 and the food fixes; runs don't repeat (Ollama).
- 21 Oct: the viability rule (tested, kept off); meme selection (death, weaker news, junk filter, the taste selector,
  fading to a floor); play runs t1 (Claude as player), t2 (a naive player bot, every 30 sim minutes); the setting (per-kind
  bars, tier 2, Martinmas, the lord's line, history kept and shortened); the lord driven out in t2 and the walk-out fix
  (`672f196`); buying grain from the lord, standing price; alignment and crime; planner calls grouped by model in a look;
  `--plan-log`; the plot line for the log viewer; Ollama upgraded; the planner and embedding comparisons (keep the 7B and
  mxbai; nomic dropped, bars retuned); Haiku as the player (t5, t6: 5 days, ~300k Haiku tokens: hunger → refused grain →
  theft → Aelfwynn attacks Wulfric and is killed → days of suspicion, shifting stories, a confession to the priest);
  sanity (with baselines and a floor); only the player's own lines count as engagement; the doer of a killing kept out
  of the setting unless half saw it.
- 22 Oct: the sweep (sweep-fixes merged); factions rebuilt emergent and the setting as knowledge (facts.js), on branch
  `factions`; noteworthy events and the A/B harness (`--ab`); the thread-following bot as the standard test player.
- 22–23 Oct (speed and the story chain, Claude):
  - *Speed:* a model-affine queue (llm.js `LLM.affinityS`: the loaded model's calls go first, another model waits until its
    in-flight calls end, unless urgent or 30 s old) and embeddings on the CPU while another model holds the card
    (`LLM.embedCpu: 'auto'`). Reloads 179 → 56-91 s a day, but the card is busy all day, so the wall day is talk-bound.
    A sim day went 15.6 → 8.4 min (11 min with dreams on); a player turn 80 → 26 s with the sim running.
  - *Talks in one call* (`BIRTH.turns: 'one-shot'`, default; `--turns=turn-by-turn` the old way): both speakers' parts in one
    prompt, "Name: words" lines. A/B over 63 talks: 142 claims, 58% leaning interesting, against 163 and 34% line by line.
  - *Nudge gates* (`--timing` logs where each widely held belief stops): 22 of 24 believers were "not sure enough" and half
    the beliefs had no actionable aim. MIND.nudgeConviction 0.4 (apart from minConviction), nudgeDrive 0.3: goals 3 → 6.
  - *Entities in code* (Uri: "give entities a name in code"; "no entity list in the prompt"): `entitiesOf(sim)` (villagers,
    households, offices, creatures with their other names, standing factions, the setting's groups and places; rebuilt
    each time), `resolveEntity` finds one in the model's words (its who, then its outcome, then the belief), `tagTarget`
    gives every claim its target at birth (80% with no model call). threadAim asks in plain words with no examples and no
    list (`aimWording 'entities'`, `aimWho 'resolve'`). On 107 real beliefs ~81 targets right, ~14 wrong. In the sim:
    aims kept 18/28 → 33/38 (s13) and 7/18 → 17/20 (s17), nudges 13 → 27, and the first joins since the quote extractor (5).
  - *Noteworthy A/B, rerun on the merged code* (23 Oct, 73 talks): 188 claims vs 153, interesting 55% vs 56%. Three runs:
    a wash. Stays off (Uri).
  - *Merges into world:* curiosity (with authority-wiring) and dreams (the other session, 23 Oct); factions (2d7df53, 23 Oct:
    the ideology question now asked in every aim wording; factionName imported, not hooked, through the import cycle).
  - *The live map* (`livemap.py`, port 8791): any headless run from any checkout, drawn as it goes.
  - *Suite F* (seed 13 only, 2 days, defaults on, old menu planner): 3 plots (2 of 2+, biggest 6), 1 counter-plot, 5 joins,
    4 goals of their own. The "before" for the free-text planner (branch `plan-free`, the other session).
  - *Communal 30 → 1 was the replay, not the code* (23 Oct): a replay runs no minds (0 goals, 0 plots against long-a's 149
    and 28), and plots, deeds and news are most of what the village comes to agree on. long-a replayed on its own code
    (c0da5ad, drift tolerated): 0 communal; on today's: 3, memes on or off (`--meme.on=false`). Compare live runs only.
  - *Factions, first live test* (fac-fert-s13, fertile seed 13, 3 days): no faction; 9 plots (biggest 13), 20 joins, 6 goals
    met, a death (Dunstan, rallying to his wife in Aldred's attack, killed Edric; Aldred and Hild then plotted against him).
    The run file now keeps `ideal` (which beliefs were asked as ideological); a 5-day rerun follows.
  - *The salience bug* (23 Oct, found while tuning the memetic loop): a bare `--salience` was `Number('true')` = NaN, every
    question then weighed NaN, and `rng.weighted` gave the last one every time: in every run with a bare `--salience` (t8 and
    all of 22-23 Oct's) every meeting talked of the newest question only. Organic spread was near nothing; the knobs did nothing.
    Fixed (bare = 1; numeric flags through `N()`; rng.weighted says once when weights aren't numbers). Earlier runs' spread
    numbers are not comparable with later ones.
  - *Memetic loop tuning* (`tests/story/memeloop.py`, t8 replays, 23 Oct): peak share of the village holding one meme as
    their main view, defaults 30% → 75% with recency half-life 4, salience 2, news 0.1, sharpness 3, death after 1 quiet day
    (3 came back, top-10 turnover 0.15 a day). Long runs (plan-free, 3B player, 7 live days) compare it with the defaults.
  - *L1, tuned, 8 days, plan-free + 3B player* (L1t-s13, 23 Oct, 3.5 h): the loop runs end to end (87 families with
    children, deepest 11; 570 went latent, 73 lifted, 5 came back; top-10 turnover 0.20 a day; 21 communal; 10 plots, 9 goals
    met, 3 sickness deaths) but **107 factions**: threadAim's ideology yes/no, asked last after the want, said yes to 220 of 277
    beliefs, and a faction's own news ("X has gathered those who hold that...") formed the next faction, nesting. Fixed
    (3c7eca8): the belief's kind asked first as one of four (`MIND.idealAsk`), and event-born claims are never ideological;
    tests/minds/ideal.mjs 10/11 oughts, 0/28 others. The player (a wandering monk) kept one want all 7 days: its view was
    flooded with faction news and the grain asking at 100%. ~6.4 GPU s a move, ~11 moves and 40-110 GPU s a sim day.
  - *L2, tuned + acting stage, the faction fix* (L2ta-s13, 24 Oct, 3.2 h): 4 of 258 beliefs judged oughts ("Hild owes
    rent, Hild should pay"), none held widely enough: 0 factions. The politics went into plots: "reduce the toll" against
    Aldred formed, split (Hild broke with Oswin), drew a counter-plot (Aldred), re-formed under Werburh and grew to 21; Wulfhere
    had the steward judged guilty over the food-rent; the sickness took Eadburh, Wynflaed, Eadmund. 88 families with children,
    4 came back, turnover 0.21, 10 communal, 9 plots; **0 goals met** (L1: 9; most ended set back 4 times). The player's wants
    moved: getting to know the villagers → the Hale grain → the river → the toll, and it joined Oswin's toll plot. 5.1 GPU s a
    turn, ~60 a sim day.
  - *L4, tuned + acting, seed 7 from day 0* (L4ta-s7, 24 Oct, 3 h): an arc from start to end: Brihtric the steward accused
    over tolls and grain, a plot to punish him and one against it, an investigation, Aldred breaking with Wulfric over how,
    the sickness (Brihtric among the first; Eadburh, Hild, Wigmund die), and on day 7 Werburh proves him innocent. 9 came
    back (most yet), 0 factions (2 oughts), 13 communal, 8 plots (biggest 24), 17 goals met, but 9 of those were dreamed
    ambitions naming no one ("seek clarity", "continue investigating") met at once: dreams now drive a goal only if the
    ambition names someone or something (DREAM.named, namesIn as a thread's aim).
  - *L3, defaults + acting, seed 13* (L3da-s13, 24 Oct): against L2 (tuned, same seed): families with children 78 / 88,
    latent 313 / 458, came back 3 / 4, communal 4 / 10, plots 6 / 9, turnover the same 0.21. Its story: a plan to warn the
    traders, the hogs (Wulfric killed by them), the sickness (Hereward, Leofrun, Hild). **The tuned setup is now the default**
    (a57b4a3: salience 2, MEME.halfLife 4, dieDays 1, evidence news 0.1, sharpness 3).
  - *L5, the new defaults + acting, seed 17 from day 0* (L5ta-s17, 24 Oct, 3 h): the Hale household's hunger (Wynflaed
    barred from the grain store, then fed by Ordgar and Aldred), an investigation of the miller (Ordgar reveals his grain
    secrets), and a fight over Hild's alehouse: a plot to close it, two stands against it, a split (Mildrith broke with Oswin),
    and Edric closes it on day 5; the sickness takes Wigmund, Oswin, Beorn. 15 plots (7 with 2+, the most yet), 76 families
    with children, 5 came back, 8 communal, 0 factions, 7 goals met (the dream gate held: none vague). Two goals met wrongly:
    "gather more herbs" credited by Beorn's death, and "bet you a penny you can't guess what Aldred found out" got through as
    an aim. The player (a wandering cleric): the brewery and the villagers' trust → the miller and Tova → Leofrun and the
    grain shortage; it joined Tova's herbs plot. 5.0 GPU s a turn, 89 turns, ~55 GPU s a sim day.
    Fixed after: a gone villager meets an aim only if named for themselves (bf5bc2d); memeloop.py measures selection among
    talk-born memes too (events reach witnesses by code, so all memes together read negative in every run) and the peak share
    over all agents.
  - *L6, chargePull 2, seed 17* (L6p2-s17, 24 Oct, 3.2 h): the taste's pull on talk 0..2 (was 0.5..1.5). Talk-born selection
    +0.11 (L5 +0.05), plots 23 (9 with 2+), came back 9, communal 10, and the first faction since the fix, on a real ought:
    "Wynflaed is not entitled to grain according to Lord Wulfhere's rules" (Beorn). The story: the stranger and Bebba hunt
    Aldred's debts, Bebba breaks with him, Aldred stands firm with Wulfhere's support, the hunt passes to Cyneburh, Mildrith and
    then Osric (who breaks with Mildrith); a movement to cut the miller's grain grows to five and splits; Wulfric stops
    Wynflaed's grain; the sickness takes Cyneburh and Wulfric. The player (a cleric) asked about grain customs, then took up
    Aldred's debts. 6.4 GPU s a turn, ~70 a sim day. **chargePull 2 is now the default.**
  - *L7, chargePull 2 + all fixes, seed 7* (L7p2-s7, 24 Oct, 2.7 h): against L4 (same seed, pull 1) talk-born selection
    +0.20 / +0.02, so the pull now steers on both seeds; came back 4 / 9, communal 6 / 13, plots 8 / 8 (biggest 23 / 24), goals
    met 5 / 17 (L4's were mostly vague dreams). Its biggest plot ran on a broken aim, "suffers less (Hild the alewife)" (139
    nudges): a sentence about Hild with her name left out. Joined by 4-5 at a time, split twice (Wynflaed broke with Tostig, Aldred
    with Wynflaed), it ended in Wynflaed uncovering the grain shortage and getting food for the Hale household; the sickness took
    Godwin the priest, Eadburh and Wulfrun. Fixed after (58c9ba5): such an aim reads "see Hild the alewife suffer less". The player
    (a merchant) went from Edric's grain troubles to the village's finances to Lord Wulfhere and the grain tax. 5.3 GPU s a turn,
    ~55 a sim day.
  - *chargePull 2, how sure* (24 Oct, a 3-day seed-13 replicate L9p2-s13 and every run cut to its first 3 days): talk-born
    selection pull 1 / pull 2 at 3 days: seed 7 +0.18 / +0.18, seed 17 +0.01 / -0.10, seed 13 -0.09 / +0.02; at 8 days seed 7
    +0.02 / +0.20, seed 17 +0.05 / +0.11. So the gain shows over the whole run and not early, on one run per arm: **kept, not
    settled**. Charge here is each meme's at the end of the run, not when it spread. To settle: 3+ eight-day runs per arm.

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
- **Memetics (Uri, 19 Oct): BUILT** (ea005d9 and after): 1 child memes and families, 2 charge (now the taste), 3 recency, 4
  the forefront, 5 player attention, 6 the lord's decrees from his goal, 7 the tavern and drink. Left: nothing of the seven;
  what's open is how strong the selection is (pressure.mjs). The plan as it was: "Best meme" =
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
  Partly done (19 Oct): goals now form from resolve, which a belief held by a few (`MIND.nudgeShare`) can feed in a
  driven believer, and a stated want counts. Left: a goal shared by a small group from the start (2-3 who talked it over
  forming a plot together), rather than one person forming it and recruiting.
- **FLAGGED by Uri (19 Oct): widen the interest filter (gossip check).** "Blames or secret" misses fear, love,
  grief, ambition, opportunity; "Godwin meets traders" came out dull though it could be suspicious. Proposed
  direction: ask "does this claim create fear, opportunity, suspicion, or conflict?" (BIRTH.gossipCheck).
  Not built yet; check against Uri's marks (tests/interest/marks.json, marking page) when it is.
- Uri's design threads (19 Oct, to discuss/build): story director improvements; belief tiers above "communal"
  (does a tradition ever touch the setting?); ledger/setting/knowledge layers (World / History / Recent /
  ledger / personal knowledge / beliefs; History permanent); leadership challenge + lasting reputation;
  plot endings that change the village.

- **Speed (Uri, 21 Oct, from t2: 103 model loads in 30 min).** (a) *mxbai only*: DONE (21 Oct). tests/memes/embeds.mjs: mxbai
  best on the marks (81%), embeddinggemma close, nomic worst at rewording vs retelling. Retuned on real cases
  (tests/memes/retune.mjs): question sorting 0.25 → 0.19, gist 0.75 → 0.6, plot merging 0.8 → 0.7, plus same people only. (b) *Group calls by model in a look*: DONE (`5e825ff`): the 7B's planners first, then the
  3B's, deeds after; `--timing` logs each look's calls and switches. Not yet measured in a run.
- **Small planner (Uri's call to switch).** runs/planners.txt, runs/planners2.txt (21 Oct). No 4B fits beside llama3.2:3b
  on the 6 GB card with two lanes: loading one unloads the 3B, so they'd still swap; one 4B for everything (talk too) is
  the way to stop swapping (Uri's idea; needs the extractor bench, talk speed and voice checked). Stakes pairs (the family
  judge): qwen2.5:7b 24/26, phi4-mini 15, gemma3:4b 14, qwen3:4b (thinking build) 10; helpsTarget about level (7-8 of 12).
  The plan bench and the qwen3 instruct build: in runs/planners2.txt (the first plan bench used the 3B by mistake).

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

- **Sanity (Uri, 21 Oct, from t6: Wulfric killed Aelfwynn; "a perfect time for him to become deranged"). BUILT**
  (src/sanity.js, tests/minds/sanity.mjs), PLACEHOLDER numbers and words: shocks from the ledger (killing 0.5, seeing a
  killing 0.2, a death 0.1, kin killed 0.35, kin dead 0.25, kin driven out 0.15, attacked 0.15, starving 0.03 a day),
  weighed by nerves (neuroticism) and, for a killing, by how much they care for others (alignment good); mends 0.02 a
  day, 0.04 with kin or a friend, ×0.4 (the most anxious) to ×1.6 (the steadiest); below 0.25 it doesn't mend (Uri). Baselines (Uri: "some people should just be naturally crazy"):
  about 10% (more of the anxious) are born at 0.2-0.65 and mend only back to that; their prompt says how they've always been.
  Seed 13: the priest 0.44, Wulfrun 0.61, the lord 0.21 (mad). Below 0.7, 0.5, 0.3 their prompts say so, with what did it ("Since you killed Aelfwynn,
  you can barely sleep"; "your mind has come loose"), and their mood darkens. No aim or act is set: what they do is the
  model's. Headless logs `═   sanity:` at each day's end. Open for Uri: the numbers, the words, whether derangement
  should also change behaviour in code (wandering at night, refusing company, a confession).

## 7. Open: Claude's queue (handoff, night of 21-22 Oct)

**Done 21 Oct evening and night** (all on `world`, committed, not pushed):
- *Aims and spoken plans:* a spoken plan's words come from the line (plan phrase to the end of its clause), not the model's quote;
  one short clause only; turns of speech, asking the listener, believe/think/hope/wish and I/we/you openings aren't plans.
  tests/minds/planread.mjs (60 real talks, Claude's labels): plans read 8/28 → 26/28, aims with no plan 22/76 → 12/76.
- *Goals must be actionable (Uri's decision, relayed 21 Oct):* an aim that is only a word with someone (speak / talk / ask / tell /
  complain to X) isn't a goal (`TALK_ONLY`; "talk X into…" is); an objective that only has someone knowing another's wish isn't
  taken (`TRIVIAL_OBJ`); "who knows something" dropped from the objective prompt.
- *Claim extraction, `BIRTH.quote` (ON since 22 Oct, Uri; `--quote=false` for the old way):* the extractor copies the words of each claim (one clause,
  ≤15 words), then words it; code drops it as *unsaid* if the words are in no line, are a question (judged on the line's own
  sentence; a trailing tag "…, don't you think?" is a statement), carry a doubt or hedge made certain, a not added or lost (in the
  part the claim comes from), an "I" put on someone else, are under 4 words, or mxbai (Uri's idea) puts claim and words below 0.6
  (I/my/you read as names first). Fresh runs, one sim day each, seed 13, kept claims judged by hand: **~13% bad with quote,
  ~40% without** (q2 / q0); quote keeps fewer claims per talk (~1.2-1.6 vs 2.4); extraction 1.36 s vs 1.18 s a talk.
  Tried and failed first (tests/extractor/README.md): a checker after extraction (3B, 7B, six embedding models, main words, both
  tuned leave-one-out); two passes (pick lines, then word each: 12× slower, no better).
- *Gist:* may not add a charge (dead, killed, thief, betray, witch…) or lose/add a not ("…since Edric and Eadgyth were young" →
  "Edric and Eadgyth are dead").
- *Ledger truth:* the planner's "what happened" may not make up a death (must name someone really dead and agree on how);
  bare-verb news ("Hereswith force him to…") isn't news.
- *Junk claims:* "X is X" and bare "X happened"; a chat message or reply that is all questions no longer stands in whole for a claim
  ("Witchcraft?" → "Hild practices witchcraft"; "did the lord's men take your grain?" → the player's claim that they did).
- *Logs:* a dead family root named "(died)" not "undefined"; "rent due at Martinmas, day N"; side aims shown; each claim's words.
- *Play runs:* a pass needs a reason (`turn.mjs N pass "why"`): t8's day-2 Haiku passed 24/26 turns (reward hacking). Check
  talks vs passes before trusting a play run. **Wilfrith Wanderer is an NPC**; the player is the stranger in the blue cloak.
- *Story suite:* `tests/story/suite.sh LABEL [DAYS] [flags]` (3 seeds × 2 days, the naive bot), `tests/story/score.py` (with a
  rough contradictions column, the lie rule measured: t6 had 1). Overnight: A = 719ecaf (before the aim changes), B = now
  `--quote=false`, C = now (quote on) → `runs/suite-ABC.score`.
- *Measured:* look-grouping works (13/18 looks one switch); the extra qwen↔mxbai switches cost ~30 ms (mxbai runs on the CPU
  beside the 7B, which itself is 13% on the CPU: it doesn't quite fit the 6 GB card).
- *Runs:* t7 (stopped: Wilfrith mix-up), t8 (5 days, Haiku; 4 of 5 days really played).

- *Authority and coercion (Uri, 22 Oct, MUST; src/authority.js, `AUTH`, all numbers PLACEHOLDER; headless `--auth=false` off):*
  at bladepoint ('threaten' deed; player `turn.mjs N "Name" threaten "demand"`): compliance is a chance from force (health,
  plot-fellows near) against nerve (steadiness, grievance, health); they comply without believing; a ledger event with witnesses;
  a grudge (`sim.grudges`) that builds with each threat and nudges them toward making the threatener answer. Powers (`sim.powers`):
  the hall's grain price and the food-rent (gatekeeper: the steward), judging (the priest), the tally (a reeve: none yet); the lord
  holds them at the start. 'command' (holders, or anyone once the lord is gone): to a gatekeeper, take my word on it (they decide
  in character, one call; or at bladepoint); to anyone else, obey my word (loyalty, law, fear, having agreed; each refusal an event
  nudging the holder to enforce); a gatekeeper with no one over them takes the power first. Changes are setting facts ("X collects
  the food-rent at Y's word", kindBar 0.15). Used by: the Martinmas rent, the hall's price. Mad below 0.25.
  tests/authority/authority.mjs (no model). tests/authority/planner.mjs (a few planner calls): the hungry farmer chose steal or
  ask_grain, the steward after the lord's expulsion chose 'convince' 6 of 6, never 'command' (the moves are offered; the choice is
  the model's). **Flagged for later (Uri, relayed):** a whole LLM run to see whether planners pick threaten / command; drive-outs
  made harder (t2 drove the lord out on day 1, f5 had 7 in 4 days); overlays from existing data (bubbles, intent / belief popups,
  status badges); the lab UI for authority and bladepoint (headless only so far).

- *Noteworthy events in the prompt (Uri, 22 Oct; the fix for talk too tame to feed the story; `--noteworthy`, LEDGER.noteworthy,
  off until tested):* "what you know has happened" shows the most noteworthy entries a villager knows of the last 7 days, not
  the newest 5: kind and intensity × nearness (kin, grudge, fondness, their plot) × saw or heard × fading. tests/talk/noteworthy.mjs.
  The A/B harness (`--ab`, BIRTH.ab): each talk voiced again from the same moment the other way, claims read with the quote
  extractor, nothing reaching the sim; tests/talk/ab.py scores both against Uri's 700 marks. Mutation in retelling comes after.
- **Test queue (in order, Uri: keep new builds' testing in order):** (1) the ideology probe (tests/factions/ideal.mjs, calls
  only); (2) the noteworthy A/B, one sim day (done 23 Oct, three runs: a wash; Uri: stays off); (3) a live run of factions
  and facts (merged into world 23 Oct) with noteworthy off.
- *Factions (Uri, 22 Oct; src/factions.js, `--factions=false`), emergent:* a faction is what an ideological belief (how things
  should be, who should hold power, for or against a power or institution: asked inside threadAim, no call of its own) becomes
  once a strong thread's share of the village (MIND.hotShare) holds it for as long as a belief takes to become communal. An
  entity with its own members (whoever holds it), beliefs (the core and the other ideological beliefs most members share), leader
  (the most involved with its beliefs: tellings in talk, leading its plots; deposed when most members come to hold that they
  lead astray, steps down when convinced of it; a few break away), steering (the leader's beliefs and goal press on each member by
  the leader's sway × the member's loyalty, credulity and lack of a view of their own) and secrecy (each member's own, by
  wariness and nerves). Knowledge of it is permeable (facts.js). Nothing written in: no standing or paired factions. Bladepoint
  can force someone in, held by fear alone. tests/factions/factions.mjs (no model), tests/factions/ideal.mjs (calls only: which
  beliefs and plot aims the model calls ideological, for Uri to judge). Open: a belief already in a faction's creed can form its
  own faction too (two near-identical factions); Uri's call.

- *The setting as knowledge (Uri, 22 Oct: "ledger is for events, setting is for knowledge; both permeable"; src/facts.js):* a fact
  is how things stand (who leads a faction, who collects the rent at whose word), with versions; the latest is the truth (the sim
  acts on it), and each villager knows the version they heard: one who hasn't heard of a change still thinks the old way. Those
  in it know at once; others learn it by coming to know an event that carries it (ledger.js know: hearing the news, a slip).
  Common knowledge (known, not kept secret, by FACTS.bar = 0.6 of adults; lore always) goes into everyone's setting; the rest only
  into the prompts of those who know it. **The setting-level filter (`isCommonFact`) is to be reworked (Uri).** Factions' and
  powers' standings are facts now (a power change was known to everyone at once; now to the two in it, then by the news).
  The ledger stays ground truth: only who knows what is permeable. tests/facts/facts.mjs (no model).

**For Uri (decisions):** the labels in tests/minds/plans.json, tests/extractor/said.json and the hand
judgements behind the quote numbers; relayed flags not built: defeat persistence (latent factions, NARRATIVE_LAYER_BRIEF §2),
a broad shared grievance for factions to gather around (t6's 19-member faction gathered around a junk aim that 8148d82 removed),
drive-outs closing unrelated goals ("an aim met by someone leaving is seen as met"). Reference runs (Uri, relayed): t6 best; w14
for opposed factions around one person and story after the turning point.

- *Suite A/B/C (`runs/suite-ABC.score`, 3 seeds × 2 days each; totals A / B / C):* own goals 12 / 9 / 9, joined a plot
  10 / 0 / 7, plots 4 / 2 / 1 (of 2+: 2 / 0 / 1), aims refused 30 / 20 / 16, claims born 842 / 715 / 530, player lines turned
  claims 58 / 16 / 34, deeds 5 / 1 / 3, real minutes a sim day ~11.7 / 9.4 / 9.4. Read: quote does what it was built for (37% fewer
  claims than A, about the share the hand judgements found bad) and costs no time. The aim work (A→B) reads fewer aims (both
  goals and refusals drop by about a third): fewer junk aims, as meant, but plots are so few in 2 days (one per seed at most) that
  plot counts are noise here; a 4-5 day suite would tell. Player claims: A's were mostly scraps the new junk rules drop
  ("Blighted wheat"); some of C's player-origin claims read as the other speaker's words ("Hild asks about the news"): look at
  how a player talk's origin is set before trusting that column.
- *Merged:* `authority` into `world` (mechanical tests all pass, a short live run clean).

- *4-day suite, A4 (old code) vs D4 (world now, quote and authority on; `runs/suite-A4D4.score`), totals:* plots 32 / 15
  (of 2+: 16 / 7), joined a plot 102 / 10, goals met 23 / 12, deeds 22 / 5, deaths 11 / 1, nudges 129 / 54, claims 1765 / 1194.
  Every seed points the same way: **a real drop.** It runs through nudges (A's biggest plots grew from nudges: s17's "pay Lord
  Wulfhere's taxes", 22 members, and 42 "clear X's name" nudges from accusation claims), thefts (9 / 2: D's hungry ask
  another household for grain far more, 35 / 28 ask_grain) and drive-outs (13 / 1; Uri wanted these harder, but not gone).
  No planner chose threaten or command. Running: E4 = world now with `--quote=false --auth=false` (→ `runs/suite-ADE4.score`), to
  tell the aim changes from quote and authority. The question for Uri if quote is the cause: some of A's drama grew from claims
  nobody quite said.

- *E4 (world with `--quote=false --auth=false`; `runs/suite-ADE4.score`), totals A4 / D4 / E4:* plots 32 / 15 / 32 (of 2+: 16 / 7 / 15),
  joined 102 / 10 / 29, goals met 23 / 12 / 26, deeds 22 / 5 / 10, deaths 11 / 1 / 2, nudges 129 / 54 / 106, claims 1765 / 1194 / 1527.
  **Quote and authority together account for the drop in plots and nudges** (Uri's guess: the extractor). Quote drops claims
  nobody quite said, some of them made-up accusations that had been fuel (21-22 Oct: mutation lost at extraction; to come back
  on purpose, in retelling). This suite doesn't split quote from authority (its "another household" wording moved the hungry from
  stealing to asking). The rest (joins, deeds, deaths) is partly the aim work, partly A's mass joins to one plot (42, 44).

**Next:** settle the drop above; a longer suite (4-5 days) to see whether fewer aims means fewer plots; planner split, generating ahead, learning track
(not started, §6).

**Known weak spots:** few goals met in short runs; selection pressure only shows with a selective player over days; the 7B lord
prices without regard to his temper; one run never repeats another (judge by tests or several runs).

**Usage:** this session ran long on Opus. Prefer letting runs and Haiku players work alone and reporting at the end.

## 8. Restarting cold

```
cd ~/Projects/engine___/engine-plan/sim2d && python3 serve.py 8765  # lab (master: the active branch)
ollama serve   # if not already running (127.0.0.1:11434)
node tests/minds/standing.mjs && node tests/minds/ledger.mjs && node tests/world/world.mjs
git log --oneline -15                                       # what changed last
```
Claude's memory for this project: `~/.claude/projects/-home-uri-Projects-engine/memory/` (old path), copied 26 Oct to
`~/.claude/projects/-home-uri-Projects-engine----engine/memory/` for sessions started in `engine___/engine`.
