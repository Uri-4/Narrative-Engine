# Faction extraction: Uri's labels, the requirements, and the context

Written 22 Oct 2026 for whoever builds or tests the step that decides which beliefs are faction-level ("extraction": picking,
out of all the beliefs villagers hold, the ones a faction can gather around). Code: `src/factions.js` (branch `factions`,
worktree `~/Projects/engine-fac`). Everything below is Uri's unless marked as a finding.

## 1. What a faction is (Uri's requirements, 22 Oct)

- **Emergent.** "A faction should emerge when a communal belief is ideological. About the way a thing should be, who
  should have power, for or against a power or institution." "Don't hardcode opposing factions. Don't hardcode anything."
- **Larger movements, not day-to-day plots.** "Factions should only be larger movements, not day to day plots. Like 'the
  lord's men'." "Factions are close to or are setting tier memes." A faction can be "a reasonable fraction of the village".
- **An entity in code** with its own variables, beliefs and more ("it needs its own variables and beliefs and other things").
- **Leader:** "the one who engages with the faction memes the most plus leads the aims". Others "may depose or convince them
  to step down". The leadership rules are flagged for Uri's review.
- **Steering:** the faction's goals and beliefs "should be able to be steered in part (on a scale) by the leader", but "not a
  set amount. Relate it to relevant variables. That's how this whole circus runs."
- **Splitting** follows the same rules as plot splitting. A member may also leave quietly.
- **Cross loyalty** is allowed: one person may be in several factions. Membership only where the faction agrees with their
  character, or by coercion (bladepoint).
- **Plots and factions** link both ways: a faction can raise plots, and a plot can grow into one.
- **Knowledge is permeable:** "ledger is for events, setting is for knowledge, both should be permeable", e.g. a secret
  faction only its members know of (`src/facts.js`). The ledger stays ground truth.
- **No extra model calls** to form factions ("I would prefer for factions to form without extra model calls"). A question
  may ride on a call that already happens (`threadAim`), or be asked once when a plot forms.
- **Mechanisms go by Uri** before they're built; thresholds and weights are Claude's to set and test.

## 2. The thesis it sits in

Emergence with surgical AI use, not scripting or hardcoding. Behaviour comes from the sim's own math (belief spread,
temperament, ledger knowledge, chances from character). The model is used only where words or judgement are needed. Code
never decides story outcomes, only makes them possible and nudges. In this engine a plot is itself a belief (its "X is right
to…" question spreads by talk; holding "for" is joining), so a faction should also come out of beliefs, not out of gates.

## 3. Uri's labels (the answer key)

| file | lines | what Uri gave |
|---|---|---|
| `faction-level-100.json` | 1–100 | faction-level or not, with the kind (`uri`, `kind_of_faction`) |
| `faction-level-200.json` | 101–200 | yes / maybe / no, with the kind |
| `faction-candidates-300.json` | 301–400 | grade 1–10 (10 = best fit); batches 1 and 4 came back with 19 and 18 grades, so only batches 2, 3 and 5 are lined up (`raw_grades` keeps all) |
| `faction-candidates-400.json` | 401–500 | grade 1–10, with Uri's notes on 452, 462, 474, 485 |

All lines are real beliefs or plot aims from past runs (82 runs in `engine-world/sim2d/runs`). Totals: **69 clearly
faction-level** (21 yes + 48 graded 7 or more), **223 clearly not** (174 no + 49 graded 4 or less), 66 in between (5 maybe, 61
graded 4.5–6.5).

### The kinds Uri named (first two sets)

| kind | examples (line) |
|---|---|
| for or against a power | the lord: "Lord Wulfhere's favor is declining" (29), "see Lord Wulfhere forced to prove demands" (38), "complain to the lord" (42), "Lord Wulfhere does not truly see the poor folk down by the brook" (58), "Lord Wulfhere takes land without a say" (182); pro: "Bebba excuses Lord Wulfhere for taking more food-rent…" (117); after the lord is gone, "loyalists or new rule" (138); the church (155); a person with power: "Saethryth keeps power in hands" (94) |
| a shared threat needing people to act together | hogs (24), drought (25), crime (15 "Wynflaed plans grain theft", 106 "Grain thieves steal from stores"), bandits and raiders (168, 186; 115 maybe) |
| justice in the village's own hands | vigilantes: "see Wynflaed faces justice" (52), "justice served for Wulfric" (112) |
| economic interest | "Wynflaed overworked, underappreciated" (184); 180, 114 maybe |

Not faction-level: one person's wrong or trouble, plain facts about rent and tolls, idle talk, gossip about outsiders.

### What the grades showed (sets 3 and 4)

| grade 8–10 | grade 2 |
|---|---|
| people acting together against power: "Lord Wulfhere's power would be diminished if enough villagers went to him together" (10), "a social upheaval due to accusations of unfair distribution" (9.2) | one act: "Ceolwulf takes food rent unfairly", "Beorn of the fen and 2 others drove Godwin the priest out of Ashwick" |
| the character of a power, either side: "The lord's rule is cruel" (10), "Lord Wulfhere is a just ruler" (9), "Lord's men are corrupt and self-serving" (9) | a prediction or fatalism: "The miller's greed will fail", "The village will always manage to scrape by" |
| the haves and have-nots: "The rich should have more to give" (9), "Lord Wulfhere's rule is unfair to those who have none" (8.5) | outsiders and trade: "The eastern trader will bring riches", "Traders must pay for it" |
| faith as judgement: "God above has been disobeyed" (9), "God's will isn't with us" (9), "The well's iron taste is a sign from God" (8.5) | a family's quarrel: "Wilfrith's salt, family feud" |
| what an institution does to people: "The priest controls the villagers" (9), "The steward is not doing his job because the lord is not protecting the villagers" (9) | a plain fact or one person's view: "The steward tells Wulfhere what the villagers can't afford" |

The sharpest contrast is one steward in two lines: "Ceolwulf takes food rent unfairly" (2, an act) against "Ceolwulf treats
villagers as his subjects unfairly" (6, a relationship). A faction gathers around how power stands toward people, or what
heaven thinks, not around what someone did. Either side counts: loyalists score as high as rebels.

### Notes and open points in the labels

- Uri's notes: 452 "Hild: The villagers deserve better poverty famine" is "either 2 or 8"; 462 "The blight is the devil" is
  "literally 7, figuratively 3"; 474 "The priest should listen rather than lord" "??4"; 485 written "6 5", read as 6.5.
- **One disagreement:** 155 "Godwin the priest was driven out by Beorn of the fen" was marked faction-level (for or against
  the church) in set 2, while a near copy, "Beorn of the fen and 2 others drove Godwin the priest out of Ashwick", was graded
  2 in set 4. Worth Uri's look: the first may have been read as the stance behind the act, the second as the act.
- Batches 1 and 4 of set 3 are short (19 and 18 grades); which lines were skipped is still open.

## 4. Findings so far (Claude's, from the runs and tests)

- **What spreads widely is news, not opinion.** In t6, w14 and six 4-day suite runs, almost every belief held by 30% of the
  village for 2 days running is an event ("Hild confronted Oswin…", "Aelfwynn was killed by Wulfric"). Ideological beliefs
  exist (about 5–8 in 60 sampled, nearly all about the lord, the rent and the stores) but stay small. The only widely held
  "should" beliefs were plots' own "X is right to…" beliefs.
- **A model can't judge it.** `factionlevel.mjs`, four wordings on llama3.2:3b and qwen2.5:7b against the labels above
  (69 faction-level, 223 not):

  | model | wording | faction-level caught | wrongly called faction-level |
  |---|---|---|---|
  | 3B | any of 4 | 68–69 / 69 | 221–223 / 223 |
  | 7B | plain | 69 | 218 |
  | 7B | reason first | 69 | 203 |
  | 7B | kinds listed | 69 | 223 |
  | 7B | Uri's stance wording | 56 | 116 |

  Both call nearly everything faction-level. The first probe (`ideal.mjs`, the question piggybacked on threadAim) also
  disagreed with Claude's labels about as often as it agreed.
- **Closeness in meaning isn't closeness in kind** (Uri). Ranking by mxbai similarity to his picks would return more lord and
  hog lines, not new kinds; dropped.

## 5. Next

A classifier with no model call: mxbai embeddings of the labelled lines, scored on lines it wasn't fitted to (leave one out,
and set 1–2 against sets 3–4), shown as a table before anything goes into the game. If it works, a belief becomes a
faction's core when it's faction-level by the classifier and held by a fair part of the village for as long as a belief
takes to become communal.
