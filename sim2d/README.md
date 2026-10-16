# Ashwick Belief Lab (2D)

A pixel-art rebuild of the village as a test bench for the narrative layer. The village makes
the encounters and the belief models decide what those encounters *do*. All models run side by
side on the identical encounter stream, so any difference you see comes from the model.

## Run

    python3 serve.py                   # from this folder, then open http://localhost:8765
    node headless.js 20 4 garen        # days, seed, topic: prints each model's village opinion per day
    node births-headless.js --days=12 --seed=1          # LLM-voiced talks that can birth beliefs (needs Ollama)
        --cool=4000                    # pause between voiced talks (keeps a laptop GPU cooler)
        --refined                      # also nudge villagers toward thoughts of their own
        --replay=runs/x.json           # re-inject a recorded run's births without the LLM (seconds)
        --evidence.saturation=1 ...    # any model param; see the lab report for the experimental switches

URL options: `?seed=4&days=12&select=7&paused` fast-forwards on load and selects villager 7.
Dialogue needs Ollama on :11434 (model name is editable under *Model parameters*).

## Files

| file | role |
|---|---|
| `src/map.js` | ASCII map (edit it directly), building/door parsing, BFS pathing |
| `src/village.js` | households, roles, daily schedule, encounter generation. Knows nothing about beliefs |
| `src/scenario.js` | **placeholder** topics, claims and seeding. Meaning lives here and it's yours |
| `src/dispositions.js` | **placeholder** villager temperaments (piety, loyalty, wariness, grievance, credulity) |
| `src/births.js` | belief births: voice a real encounter with the LLM → extract a new claim → dedupe → judge fit → birth |
| `src/catalogue.js` | the overhead layer: every claim, its origin, reinventions, holders; rejected candidates |
| `src/models/*.js` | belief models, one interface: `seed / exchange / tick / view / describe` |
| `src/sim.js` | feeds encounters to every model, records village-level snapshots |
| `src/render.js`, `src/chart.js`, `src/main.js` | pixel renderer, comparison charts, UI |
| `src/llm.js` | villager dialogue voiced from the selected model's belief state |

## Adding a model

Write `src/models/yours.js` exporting `{ id, name, blurb, params, create }` (see `gbp.js`, the
shortest) and add it to `src/models/index.js`. It shows up in the charts, inspector, params and
dialogue automatically.

## Belief births

With *Let conversations create new beliefs* ticked (or via `births-headless.js`), ~5% of adult
conversations are voiced by the LLM while the clock holds. If someone says something new, specific,
and in keeping with their temperament, it enters the catalogue and the inventor starts holding it.
From there it spreads through the normal gossip rules of every model. Full runs are saved to `runs/`.
