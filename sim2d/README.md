# Ashwick

A medieval village of about 40 people that makes its own story. Nothing in it is scripted: no quests, no plot
beats, no list of events. A small local language model voices some of the villagers' talks; everything else is
rules. The aim is a game world where a story the designer never wrote can start in one sentence said at a
well, spread, turn into a plan, and come back as news.

This folder is the working prototype. It is research code written fast by one designer with an AI assistant,
and it is offered for review as that: the ideas and the measurements are the point, and the rough parts are
listed at the end rather than hidden.

## Try it, in three steps of rising cost

**1. The tests (10 seconds, needs only node 18.19+).** No model, no network, no dependencies to install.

    node doctor.mjs      # says what this machine has and lacks
    npm test             # 73 test scripts, each in its own process, with the network cut off

**2. The lab page (needs python3).** The village on a map, with the belief models charted side by side.

    python3 serve.py     # then open http://localhost:8765/?seed=4&days=3

Walking about (WASD) and the belief charts need no model. To play it, with villagers who answer you and talk
among themselves, it needs Ollama and the two models of step 3:

    ./lab.sh             # starts a model server as demo.sh does, then prints the address to open

The address it prints ends in `&game`: play mode, where the map fills the window, the camera follows you and
only people near you are named, with a tag over the head of anyone doing or suffering something (`[Hungry]`,
`[Convincing]`, `[Fighting]`; `src/status.js`). A button switches to the lab's charts and panels. Walk up to a villager and
press E to talk. While you talk, buttons in the talk box give them a coin, a bushel or a cut of meat of yours; the bar at
the bottom left calls a gathering at a place and hour, which those in earshot hear and the rest hear of as news. What you tell them is kept as a claim and can spread. A game day is 16 minutes. Talks within 10 tiles of
you are always voiced; the rest are drawn by lottery within a budget of model time (`src/budget.js`), and if
the talks near you outrun it the clock slows, never below half speed. Keep the page in a visible window:
a hidden or covered tab is throttled by the browser and the village crawls. The speed box can run days in
seconds, but at those speeds almost nothing is voiced or planned.

**3. A village run with voiced talk (needs Ollama, about 4 GB of models, ideally a 6 GB GPU).**

    ollama pull qwen3.5:4b && ollama pull mxbai-embed-large
    ./demo.sh            # 15 minutes of wall time, seed 5; ./demo.sh 30 13 for 30 minutes of seed 13
    tail -f runs/demo/s5.log

Every model call is local. `demo.sh` starts its own Ollama server on port 11500 for the run and stops it
after, for a reason worth knowing: Ollama's runner keeps answered prompts in host RAM, up to 8 GB by default,
and this workload (thousands of calls, each a different prompt) fills it. On the 16 GB laptop this was built
on, the runner was killed for memory three minutes into a run. With `LLAMA_ARG_CACHE_RAM=256` it holds
steady near 0.7 GB.

No GPU to hand? `sample/` holds one recorded run of that same script: read `sample/s5.log`.

## What to look at in a run

The log is the product. A stretch of it reads like this (`⇒` is what the claim reader made of each line):

    ── day 0 18:23 · Edric of the cottages & Wynflaed Hereward's wife · t9 · BORN
       Edric: I mean to tell Wynflaed and Hereward to hide my five bushels of grain from the Reeve's store now.
       Wynflaed: You stole that grain while we are all starving, so you must repay it by Martinmas.
       ✶ news: "Edric of the cottages went to Wynflaed Hereward's wife about the stolen grain" (seen by ...)
       ⇒ born      Wynflaed Hereward's wife: "While Edric's family is currently secure, a loss of land would ..."
       ⇒ restated  Wynflaed Hereward's wife: "Edric stole the grain and owes repayment."  ≈ n3

The thing being built is this chain, and a run is judged by tracing it:

    a sentence said in talk → kept as a claim → retold and spread → taken up by someone as a goal
      → others join or oppose (a plot) → they act → the act is news → the news is argued over in new talk

`node tests/digest.mjs runs/demo/s5` counts the links for a run; `runs/demo/s5-plans.jsonl` has every
planning prompt and the model's answer, word for word.

## How it is built

Plain JavaScript modules, no build step, no packages. The same code runs in the browser (the lab) and in node
(headless runs and tests). All randomness goes through one seeded generator (`src/rng.js`).

| layer | files | what it does | model calls |
|---|---|---|---|
| village | `village.js`, `map.js`, `calendar.js` | homes, work, a daily round; who meets whom, when | none |
| belief spread | `sim.js`, `models/*.js`, `memes.js`, `catalogue.js` | four interchangeable models of how a claim passes between two people who meet, run side by side on the same meetings | none |
| the world | `world/world.js`, `food.js`, `property.js`, `goods.js`, `authority.js`, `appointments.js`, `ledger.js` | bodies, grain, coin, meat, land, deeds, meetings and gatherings at a place and hour, and a ledger of what actually happened and who saw it | a few |
| talk | `births.js`, `prompts4b*.js`, `retell.js` | a sampled meeting is written as dialogue; each line is read for a claim; claims are deduplicated by embedding | yes |
| minds | `minds.js`, `standing.js`, `heard.js` | mood, goals, plots; a villager's next step is planned in its own words, then read as one of the world's deeds | yes |
| the player | `chat.js`, `play.js`, `main.js` | you, as a stranger in the village, under the same rules | yes |
| plumbing | `llm.js`, `budget.js`, `serve.py` | one queue to the model server, a cache keyed by request and seed, retry when the server restarts | - |

The division of labour is the design: rules decide what is possible and what follows from an act; the model
is asked only to speak in character, to choose in character, and to read language. `../CLAUDE.md` is the
designer's statement of that, and it is the standard the code is held to.

## How it is tested

- **Rule tests** (`npm test`, the list in `tests/offline.txt`): the world's mechanics, the ledger, spread,
  plots, the model client's queue and its recovery from a dead server. Deterministic, offline.
- **Prompt tests** (`tests/fair/`, `tests/minds/threatread/`, `tests/extractor/`): a prompt change is tried on
  logged cases, labelled by a rule fixed before the new answers are seen, tuned on one set and judged once on
  a held-out set. `tests/fair/PLAN.md` is the running record, including the rounds that failed. These need
  the model and are run one at a time by hand.
- **Whole-village runs** (`births-headless.js`, wrapped by `demo.sh`): the only test of the chain itself.
  They are slow (a sim day is 15 to 50 minutes on a 6 GB card), so there are few of them, and comparisons
  between settings are mostly one run each. That is the weakest part of the evidence.

## Known weak points

Said plainly, so a reviewer need not dig for them:

- **Scale of evidence.** No run longer than about 5 sim days exists. Whether the chain sustains itself over
  weeks is not known.
- **Talk quality.** The 4B model sometimes speaks as the wrong person, addresses the listener by their own
  name, or produces garbled event text ("would not her demand for payment"). Counts are measured; whether a
  talk makes sense to a reader mostly is not.
- **The step reader.** A plan in free words is mapped to a deed by a second model call. Until 10 Nov it turned
  plain demands into knifepoint threats (about 55% of the time on test cases, now about 8%); the fix costs
  some real threats and has had no long run. It also sometimes aims a step at "the wild hogs" when a plan
  names someone by office ("the Reeve").
- **Size and switches.** `minds.js` is 196 KB. There are roughly 190 tunable values, 90 command-line flags and
  about 20 switches left off after experiments. `demo.sh` pins the one configuration that is in use.
- **Silent failure, partly fixed.** A failed model call used to return null with no trace; calls now retry
  through a server restart, are counted and logged, and a run stops with exit 3 after 12 failures in a row.
  Other swallowed errors may remain.
- **Stale documents.** `PROJECT.md` (23 Oct) describes an earlier state. `tests/fair/PLAN.md` and the commit
  log are current.
- **Result files.** Experiment scripts write to `runs/` under fixed names, so re-running one overwrites its
  earlier output.

## Reference

    node headless.js 20 4 garen        # belief models only, no LLM: each model's village opinion per day
    node births-headless.js --help     # there is no --help; the flags are in its header comment and demo.sh
    python3 serve.py [port]            # the lab; also passes the page's model calls through to Ollama ($OLLAMA_URL)

Lab URL options: `?seed=4&days=12&select=7&paused` fast-forwards on load and selects villager 7;
`?model=qwen3.5:4b` puts every model job on that model (the page's own default is `llama3.2:3b`).

Adding a belief model: write `src/models/yours.js` exporting `{ id, name, blurb, params, create }` (see
`gbp.js`, the shortest) and add it to `src/models/index.js`. It appears in the charts, inspector and
parameters automatically.
