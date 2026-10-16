# Extractor test set

19 conversations (16 written turn by turn by the LLM, 3 pasted from the lab) with 42 hand-marked
"interesting" items: things beyond the four starting claims (a new accusation, something seen,
a side story). An item counts as caught if a claim contains its key words (`truth.json`).

    node tests/extractor/full.mjs new         # whole pipeline: how many items become new beliefs
    node tests/extractor/score.mjs V8         # extraction step only, one variant (see VARIANTS in the file)

Needs Ollama. Results on 2026-10-15: whole pipeline 24–26 of 42 (was 7); per-line extraction 62–74%.
