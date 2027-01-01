# Ashwick

A medieval village of about 40 people that makes its own story.

Nothing is scripted. There are no quests, no plot beats and no list of events to trigger. The village runs on rules:
people have homes and work, they get hungry, they owe rent to the lord, and they cross paths during the day. When two
of them meet, a small language model writes what they say. Everything else follows from the rules and from what got
said.

The goal is a game world where a story nobody wrote can start with one sentence at the well:

```
something said in talk  →  repeated and spread  →  someone takes it up as a goal
  →  others join or oppose them  →  they act  →  the act becomes news  →  the news is argued over
```

This is a working prototype, built by one designer with an AI assistant. The ideas and the measurements are what
matter here. The rough edges are listed openly [at the end](#known-limitations).

## What it looks like

Every run writes a log of the village as it happens. Here is a stretch from the recorded sample run
([`sample/s5.log`](sample/s5.log)), shortened:

```
── day 0 12:01 · Ealhswith of the ash farm & Hereward of the hollow
   Ealhswith: I mean to hide our grain from that well water and you must guard my store tonight.
   Hereward:  Wynflaed poisoned the water killing Thorne's cow so we cannot trust the well at all.
   Ealhswith: That is why you must watch while I move the seed into earth where no one can see it.
   Hereward:  I will not let you steal my grain while I fear the lord will demand more at Martinmas.
   ✶ news: "Ealhswith of the ash farm went to Hereward of the hollow about the ash farm's store"
   ✦ Hereward of the hollow is afraid
   ⇒ born  Hereward: "He fears the lord will demand more grain at Martinmas ..."
```

- `✶` is news: something that happened, and who saw it.
- `✦` is a change in someone: a mood, a step taken, a plan heard of.
- `⇒` is what the village took away from the talk: a claim that now exists and can be passed on.

Two hours earlier, Hereward told Leofrun that Wynflaed had poisoned the well. By noon the rumour has become a reason
to hide grain and to watch a neighbour. No rule in the code says any of that.

### A run worth reading

[`sample/s13.log`](sample/s13.log) is the best run so far: seed 13, about two sim days, 147 voiced talks. One story
goes all the way round the chain. It starts with a single scolding and ends with plots, an attack and a wish for
revenge:

- **Line 4.** Before dawn, Leofrun tells Beorn he drank at the alehouse when he should have been praying.
- **By noon** the village is talking about it. Leofrun calls people to her house to pray for Beorn. Godgifu gathers
  four others and a plan of her own, and 18 villagers side with her.
- **Line 128.** Godgifu attacks Leofrun, who gets away. Thirteen people know within minutes.
- **That evening,** Hereward, who had joined the plan, turns on it and goes to confront Godgifu. The attack is
  argued over in talk after talk.
- **Day 1.** The villagers' dreams turn to it. Aelfwynn wants revenge on Leofrun for failing to protect Beorn (line
  400), and by evening she is calling people to Leofrun's house "to plan revenge" (line 1362).

The small model slips along the way. Beorn's goal on line 532, for example, gets who attacked whom backwards. The
run's other files are next to it: `s13.json` holds the whole run, and `s13-plans.jsonl` holds every plan the model
wrote. To see how far each story got, run `node tests/fitness.mjs sample/s13`.

## Getting started

You need [Node 18.19+](https://nodejs.org) and Python 3. There is nothing to install: no packages and no build step.

```sh
git clone https://github.com/Uri-4/Narrative-Engine.git
cd Narrative-Engine/sim2d
node doctor.mjs           # checks what this machine has and what it's missing
```

Then choose how far to go:

| | What you get | What it needs | Command |
|---|---|---|---|
| **1. Tests** | 73 checks of the rules, about 10 seconds | Node only | `npm test` |
| **2. The map** | The village on a map: walk around, watch beliefs spread on the charts | Python 3 | `python3 serve.py`, then open <http://localhost:8765/?seed=4&days=3> |
| **3. Play** | Villagers who talk to each other and to you | Ollama + models (below) | `./lab.sh`, then open the address it prints |
| **4. A full run** | A 15-minute village run with no browser, written to a log | Ollama + models | `./demo.sh`, then `tail -f runs/demo/s5.log` |

For steps 3 and 4, install [Ollama](https://ollama.com) and pull the two models (about 4 GB in total). A 6 GB graphics
card is ideal. It runs without one, just slowly.

```sh
ollama pull qwen3.5:4b && ollama pull mxbai-embed-large
```

Everything runs on your machine. Nothing is sent anywhere.

## Playing

`./lab.sh` opens in **play mode**. You are a stranger arriving in the village, and you live under the same rules as
everyone else.

| Key or control | What it does |
|---|---|
| **W A S D** | Walk |
| **E** | Talk to the villager in front of you |
| **Space** | Let time run, or pause it |
| Buttons in the talk box | Give them a coin, a bushel of grain or a cut of meat |
| Bar at the bottom left | Call a gathering at a place and an hour |
| Button at the top right | Switch to the lab view: charts, panels and the inside of each villager's head |

What you tell people is remembered and can spread like anything else. A gathering you call is heard by whoever is in
earshot, and the rest of the village hears of it as news. Tags over people's heads, like `[Hungry]` or `[Fighting]`,
show who is doing or suffering something.

A game day lasts 16 minutes. Talks near you are always voiced. Talks further away are voiced when there is time to
spare, and when there isn't, the clock slows down (never below half speed) rather than skip what's happening around
you.

Two tips:

- **Keep the tab visible.** Browsers slow down hidden tabs, and the village will crawl.
- The speed box can run days in seconds, but at that speed almost nothing gets voiced or planned.

## How it works

The split is deliberate. **Rules decide what can happen and what follows from it. The model only speaks, chooses and
reads, always in character.**

- **The village** (`village.js`, `map.js`, `calendar.js`) gives everyone a home, work and a daily round, and decides
  who meets whom and when. It uses no model.
- **Belief spread** (`sim.js`, `models/`, `memes.js`, `catalogue.js`) decides how a claim passes from one person to
  another when they meet. Four different models of this run side by side on the same meetings, so they can be
  compared. It uses no model.
- **The world** (`world/`, `food.js`, `property.js`, `goods.js`, `authority.js`, `appointments.js`, `ledger.js`)
  tracks bodies, grain, coin, meat, land, deeds, gatherings, and a ledger of what actually happened and who saw it.
  It uses the model only occasionally.
- **Talk** (`births.js`, `prompts4b*.js`, `retell.js`) has the model write a meeting as dialogue. Each line is then
  read for a claim, and claims that mean the same thing are merged.
- **Minds** (`minds.js`, `standing.js`, `heard.js`) hold each villager's mood, goals and plots. A villager plans its
  next step in its own words. That plan is then matched to something the world can actually do: go, tell, give,
  take, threaten, gather, and so on.
- **The player** (`chat.js`, `play.js`, `main.js`) is you, under the same rules.
- **Plumbing** (`llm.js`, `budget.js`, `serve.py`) keeps a single queue to the model server, caches answers, and
  retries if the server restarts.

All the code is plain JavaScript modules. The same code runs in the browser and in Node. All randomness comes from one
seeded generator (`src/rng.js`), so a seed always gives the same village.

The principles behind these choices are in [`../CLAUDE.md`](../CLAUDE.md).

## Reading a run

A headless run (`./demo.sh`, or `./demo.sh 30 13` for 30 minutes on seed 13) writes three files to `runs/demo/`:

- `s5.log`: the village as it happens, in the format shown above. To follow one thread, pick a name from the news and
  search for it: `grep -n "Edric" runs/demo/s5.log`.
- `s5.json`: the whole run as data.
- `s5-plans.jsonl`: every planning prompt and every answer from the model, word for word.

Two scripts measure a run:

- `node tests/digest.mjs runs/demo/s5` counts how many times each link of the chain happened.
- `node tests/fitness.mjs runs/demo/s5` follows each story through the chain, from something said to a deed and the
  argument over its news, and shows which stories got furthest.

`demo.sh` starts its own Ollama server on port 11500 and shuts it down afterwards. It does this because Ollama keeps
old answers in memory, up to 8 GB by default. Thousands of different prompts fill that up, and on a 16 GB laptop the
server was killed three minutes into a run. The server `demo.sh` starts caps that memory at 256 MB, so it stays at
about 0.7 GB.

## How it's tested

- **Rule tests** (`npm test`; the list is in `tests/offline.txt`) cover the world's mechanics, the ledger, belief
  spread, plots, and the model queue, including recovery when the model server dies. They run offline and give the
  same result every time.
- **Prompt tests** (`tests/fair/`, `tests/minds/threatread/`, `tests/extractor/`) try each prompt change on logged
  cases. The answers are marked by a rule fixed before anyone sees them, tuned on one set, then judged once on a set
  kept aside. [`tests/fair/PLAN.md`](tests/fair/PLAN.md) records every round, including the ones that failed. These
  need the model and are run by hand.
- **Whole-village runs** are the only real test of the chain. They are slow, at 15 to 50 minutes per sim day on a
  6 GB card, so there are few of them. Most comparisons rest on one or two runs.

## Known limitations

- **Short runs only.** No run has gone past about 5 sim days, so it isn't known yet whether the chain keeps itself
  going over weeks.
- **One story can take over.** The first big story tends to dominate the village's talk. Two fixes are in: stories
  that lead nowhere fade, and a story's share of the village is capped by the day it was born. The second spreads
  talk well but slows the sim, and that is still being investigated.
- **The small model slips.** It sometimes speaks as the wrong person, calls the listener by their own name, or garbles
  a sentence. This happens often enough to be counted, but nobody yet measures whether a talk makes sense to a reader.
- **Reading plans into deeds.** A plan written in free words is turned into a deed by a second model call. It used to
  turn plain demands into threats at knifepoint. A separate yes-or-no check for a weapon or a blow brought that to
  zero on the test cases, but a few real threats are still read as something milder.
- **Big and knobby.** `minds.js` is about 200 KB, and there are around 190 tunable values and 90 command-line flags.
  `demo.sh` pins the configuration that is actually in use.
- **Some documents are out of date.** `PROJECT.md` describes an older state of the project. `tests/fair/PLAN.md` and
  the commit history are current.
- **Experiment output gets overwritten.** The experiment scripts write to `runs/` under fixed names, so running one
  again replaces its earlier results.

## Reference

```sh
node headless.js 20 4 garen        # belief models only, no language model: the village's opinions, day by day
python3 serve.py [port]            # the lab; also passes the page's model calls through to Ollama ($OLLAMA_URL)
```

`births-headless.js` runs a village with no browser. It has no `--help`; its flags are listed in the comment at the top
of the file, and `demo.sh` shows the ones in use.

Options for the lab address:

- `?seed=4`: which village.
- `&days=12`: fast-forward 12 days on load.
- `&select=7`: open villager 7.
- `&paused`: start paused.
- `&model=qwen3.5:4b`: the model for every job. The page's own default is `llama3.2:3b`; `./lab.sh` sets this for you.
- `&game`: play mode.

**Adding a belief model:** write `src/models/yours.js` that exports `{ id, name, blurb, params, create }`. The shortest
example is `gbp.js`. Then add it to `src/models/index.js`, and it shows up in the charts, the inspector and the
parameters on its own.
