#!/bin/sh
# Uri, 25 Oct: "test 4b models on extraction of meme, agreement, goals, factions, etc": each extraction's own test, the model
# swapped in. Outputs in runs/bench-4b/<model>.<test>.txt. Run through ashwick-gpu.
cd "$(dirname "$0")/../.." || exit 1
O=runs/bench-4b
for M in ${MODELS:-llama3.2:3b qwen3:4b-instruct-2507-q4_K_M qwen3:4b gemma3:4b phi4-mini:latest}; do
  f=$(echo "$M" | tr ':/' '__')
  echo "== $M $(date +%T)"
  M=$M timeout 1800 node --import ./tests/llm/as-model.mjs tests/extractor/full.mjs new > $O/$f.memes.txt 2>&1
  MODELS=$M timeout 900 node tests/memes/dup.mjs --llm > $O/$f.family.txt 2>&1
  MODEL=$M timeout 900 node tests/extractor/agreements.mjs 40 > $O/$f.agreements.txt 2>&1
  M=$M timeout 900 node --import ./tests/llm/as-model.mjs tests/minds/planread.mjs --seeds=1 > $O/$f.goals.txt 2>&1
  M=$M timeout 900 node --import ./tests/llm/as-model.mjs tests/chat/force.mjs > $O/$f.force.txt 2>&1
  MODELS=$M WORDINGS=stance,reason timeout 1800 node tests/factions/factionlevel.mjs > $O/$f.factions.txt 2>&1
done
echo "== done $(date +%T)"
