# Ashwick: Uri's principles

Read these before every decision. They outrank speed and convenience. Background: `sim2d/PROJECT.md`, `NARRATIVE_LAYER_BRIEF.md`.

## The thesis
- **"Emergence with surgical AI usage, not just scripting and hardcoding."** Behaviour comes from the sim's own math: belief spread, temperament and dispositions, ledger knowledge, memory, mood.
- **"No hardcoding story elements, only encouraging."** Code makes things possible and nudges, through prompt lines built from sim facts and chances to meet. It never decides an outcome, a reaction, a mood or who loves whom.
- **A character's choice belongs to that character.** It is decided in character, through the model, from their temperament, lore, memory and mood. A dice roll doesn't decide it, and neither does a force-against-nerve formula. Uri rejected "dice deciding a daughter's defiance."
- **New social structures are beliefs that spread**, not gates or thresholds. A plot is a question spread by talk, and holding "for" is joining it.
- **The core is the chain:** a sentence said in talk → retold and spread → taken up as a goal → a plot gathers, splits, meets counter-plots → its acts become news → the news is argued over in new talk. Judge setups by tracing that chain in the run records, not by scorer headlines.
- **Defeated beliefs never just vanish.** They persist as latent pressure.
- **"The restraints favour design."** When something is slow, put fewer and better-placed model calls first. More hardware is never the default answer.
- **The end goal:** "a true open world where you can be or cause to be whatever you wish that is within the bounds of the physics of the game" (Uri, 3 Nov; before: "a true open world agentic non-deterministic RPG"). Ashwick's story engine is its core. Current roadmap: a playable lab, then a tester zip, on a 6 GB GPU minimum.
- **The only bounds are the game's physics.** Physics is what the world can carry out: going somewhere, talking, giving, taking, making, harming, hiding, seeing. What anyone (villager or player) means by an act, and what they want from it, is theirs and unbounded. No menu of intentions or social moves stands between a wish and an act the physics allows. Whatever is in bounds can be done, and its consequences follow from the same rules.

## Who decides what
- **Uri owns meaning:** what a belief, faction, god or threshold *is*; narrative weight; what the player is told; win and end conditions; who in the setting holds what.
- **A new mechanism (a new rule for how something happens) needs Uri's yes before you build it.** Describe it in the engine's own terms. His own proposals are already approved: build them, don't re-ask.
- **Thresholds, weights, placeholders:** set them yourself, mark them PLACEHOLDER, test them on real runs, report.
- **Never resolve an open fork silently.** Surface it, sketch both sides if cheap, and let Uri choose.
- **Decided work:** do it. Don't ask "want me to start?"
- **Something Uri has said clearly:** act on it. Don't hand it back as "your call".

## How to work
- **Everything relates.** After any fix, grep the sibling prompts and modules for the same pattern. Tune knobs together, not one at a time.
- **Check facts in the code and the run data before stating them.** Answer "why did X happen" with a verdict, numbers and examples, not "I'll log it and see".
- **Write to Uri in plain language,** one concept at a time, terms defined, no maths or paper names unless asked.
- **Prompts steer the small model.** Never add hints like "might let it slip". State the character's real stance.

## House rules
- **Only this session works on the sim** and the `~/Projects/engine*` repos.
- **One sim or test at a time.** Every GPU job goes through `ashwick-gpu run <who> "<what>" -- <cmd>`; `ashwick-gpu status` shows who holds the GPU.
  - **Exception (Uri, 14 Dec: "repeal one sim rule for small model only runs"):** small sims on the 4b model only (`tests/small/`) may run several at once, sharing one model server, as one batch under one `ashwick-gpu run`. Big-village runs and other tests stay one at a time.
- **Long jobs** run under `nice`, `ionice -c3` and `timeout`. Every wait has a time limit; if something is stuck, exit and report.
- **No self-matching `pkill -f` or `pgrep -f`.** Use PIDs.
- **Never push.** Uri's uncommitted edits are his.
- **Don't reload Uri's own lab tab.**
- **Never handle the Wi-Fi password or the Anthropic API key.** Only Uri puts the key in `~/.config/anthropic/key`.
