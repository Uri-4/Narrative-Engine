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
