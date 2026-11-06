# Extractor test set

19 conversations (16 written turn by turn by the LLM, 3 pasted from the lab) with 42 hand-marked
"interesting" items: things beyond the four starting claims (a new accusation, something seen,
a side story). An item counts as caught if a claim contains its key words (`truth.json`).

    node tests/extractor/full.mjs new         # whole pipeline: how many items become new beliefs
    node tests/extractor/score.mjs V8         # extraction step only, one variant (see VARIANTS in the file)

Needs Ollama. Results on 2026-10-15: whole pipeline 24–26 of 42 (was 7); per-line extraction 62–74%.

## Did the speaker say it? (said.json, 21 Oct)

55 born claims from t6-t8 with the line they came from, labelled by Claude (14 the speaker didn't say: turned around,
put on someone else, a question made a fact, made up). No check after extraction worked:
- a model judge (`said.mjs`): llama3.2:3b caught 8/14 and dropped 25/41 good ones (strict prompt) or caught 0 (loose);
  qwen2.5:7b caught 14/14 but dropped 34/41 (strict), 9/14 and 9/41 (loose)
- embeddings alone (`said-embed.mjs --model=`): at best 10/14 caught for 8/41 good ones lost (bge-m3, snowflake), fitted on
  the same cases
- main words (`said-words.py`): 6/14 for 4/41
- main words + embeddings, tuned and scored leave-one-out (`said-tune.py [--w=1] models…`): at best 3-4/14 for 4-6/41 on
  claims it wasn't tuned on. The made-up claims use the speaker's own words, rearranged (who, whose, not), which neither
  word sets nor embeddings see.

## A shorter answer for the quote extractor (`locator.mjs`, 22 Oct, the speed audit)

The model copies only the first three words of the clause, code takes the clause from there. On methods.json, 25 talks × 2
seeds: 48 tokens out against 130 and 0.76 s against 2.05 s a talk, but 57 statements against 164, 22 of them failing the
"not what the words say" check against 8, and 11 whose first words were in no line. The 3B copied the line's opening words, not
the clause's, and the statements went vague ("Oswin wants something", cut off mid-sentence). Not taken: the full quote stays.
(`runs/locator-bench.txt`)

## The short answer again, on the 4B (`locator4b.mjs`, 6 Nov night, pod speed)

Writing is ~3/4 of the card's time and the claim reader writes the most (232-253 tokens a talk, half of it the line copied
back). Today's plain prompt, the words asked for cut to the first five; code finds them in the line (word by word: the 22 Oct
bench's index into a squeezed copy cut long lines astray) and takes the clause. Both answers through `quoted`. Talks are the
4B's own from l10 (`talks4b.json`).
- three words, tune (20 talks): 150 tokens against 232, 69 claims kept against 78, 6 not found. Lost lines were real
  accusations ("Oswin forged the tally…").
- five words, tune: 162 against 232, 79 kept against 78, 0 not found; 2 lines only the quote kept, 3 only the short answer.
- five words, held out (a-s13, 20 talks × 2 seeds): 157 tokens against 253, 3.64 s against 5.88 s a talk, 158 claims against
  163; 11 lines only the quote kept, 6 only the short answer. The quote's extras are the sharp ones ("I saw a lord's cart on
  the road that night", "killed by a man… not wild hogs"), the short answer's the soft ones ("her prayer does not feed her
  children"); 6 of the 11 are one talk the short answer lost whole.
Not adopted: ~38% off the claim reader (perhaps a tenth of a run) against fewer of the news the chain runs on. Uri's call.
