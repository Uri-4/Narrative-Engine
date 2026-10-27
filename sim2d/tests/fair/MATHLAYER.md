# The math layer, audited (queue item 10, 26 Oct)

The unvoiced exchange: every encounter between two villagers passes beliefs without a word being written. Read in the code
(src/village.js tick, src/sim.js step, src/models/evidence.js) and measured on a run with no voicing and no model
(births-headless, the village's flags, `--chance=0`, no minds, seed 5, 2 days: runs/math-d0.json).

## How a belief passes
- **Who meets.** Code, by place: outdoors by nearness (`RATES.outdoorTalk`), indoors as a pool per building (home, tavern, manor,
  mill), the Sunday sermon one to many, and whoever seeks someone out for a plan. In a small test village (17 adults, tests/fair/mathlayer.mjs):
  about 250-300 encounters a day, most in the street and at home; 192 different pairs had met by day 3.
- **What is said.** The speaker passes one story on the question that came up, picked by its weight raised to the power 3
  (`sharpness`), so nearly always their main story; with chance 0.1 (`news`) a story they first heard in the last 3 days.
  A retelling is garbled with chance 0.05 (`mutate`): its value shifts a little, its root stays, so it stays on the same side.
- **How it lands.** The listener adds weight to that story: less the more of it they already hold (`saturation`), more if they
  held it long ago (`priming`), more for a doubt heard from several different people (`chorus`), much less against a question's
  communal answer (`communalHold` 0.15), more for a listener hungry for news. Who the teller is does not enter, beyond chorus.
- **How it fades.** Two traces: a fast one halving in 3 days, a slow one in 90 days, the slow showing at a quarter of its weight
  (`visibility`). A losing story keeps its counts: it is never removed, it sinks.
- **What they believe.** Per question, the story with the most weight (with its family's pull, and since 26 Oct dissonance across
  the story's other questions); conviction = its share × (1 − e^(−total/3)); under `minVoice` 0.3 of weight, no view at all.

## What it does, measured
- **It carries more than talk, but not overwhelmingly.** 693 beliefs taken in over 2 days through the exchange (about 350 a day
  for 28 villagers); a full run voices about 95 talks a day. Many encounters pass nothing: the speaker holds nothing on the
  question that came up.
- **It spreads, it never splits.** With no voiced talk, every question had one version (the world's news: wild hogs on five
  strips) and the exchange took each from 3 holders to 30-38 in a day. Nothing in it makes a counter-view: garbling keeps the
  side, and the first-hearing doubt (`doubtFirst`) is only on questions born in talk. **Every side and every argument in Ashwick
  is born in voiced talk, 5% of encounters.** Alone, the math layer is a uniform haze.
- **It held contradictions.** Each question settles on its own, so one story told over many questions did not hang together in
  anyone's head: on seed 17 33 of the top story's 35 holders held both sides of it at once (tests/fair/sides.mjs). Dissonance
  (26 Oct, `MEME.lineage.dissonance`) is the fix, to be tested on runs.
- **It knows no one.** A story lands the same from a friend or an enemy. Relational uptake (Uri, 26 Oct, approved as a test)
  would scale the listener's gain by their own relation to the teller, heard.js's seemWith and seemAgainst feeding it.
- **`fit` is dead.** It is 0, and it could not work: appeal.js tagAppeal is never called, so no claim has appeal tags. The
  approved test is charge at birth, in a call that already happens, met by the listener's temperament in code.

## What this means for the loop
Sides can only come from talk, and talk is rare: the math layer can carry a side once born, and (with dissonance) keep each
villager on one side of a story, but it cannot make one. Two levers follow, both approved as tests: let the exchange carry
relation (who you hear it from), and let a story's charge meet the listener's temperament. Either could make the unvoiced layer
sort villagers into sides on its own. Both are to be run as arms, with dissonance, measured by holders on both sides of a story
(sides.mjs), dominant-view splits per question, and goals per event.

## Dissonance on runs (27 Oct, one run a side, a first read)
Holders on both sides of a story, day 1: seed 5 off 14 of 122 (top story 14 of 39), on 11 of 115 (top 4 of 35); seed 7 off 17 of
128 (top 16 of 40), on 4 of 161 (top 1 of 39). Stories with two camps of 3+ holding one side only: 0 and 0 off, 0 and 2 on: the
stories were one-sided before it and are after. It removes most contradiction at no cost seen yet; whether minds still change is
not measured. Different runs grow different stories, so this is suggestive, not settled.
