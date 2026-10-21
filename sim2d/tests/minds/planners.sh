#!/bin/bash
# The planner candidates against qwen2.5:7b (Uri, 21 Oct: "a smaller planner that fits beside llama3.2:3b + mxbai on the 6 GB
# card"): VRAM fit (all three loaded at once, nothing evicted), then the scored 7B tests and the plan bench, each timed.
#   bash tests/minds/planners.sh qwen2.5:7b qwen3:4b phi4-mini gemma3:4b > runs/planners.txt
cd "$(dirname "$0")/../.."
for M in "$@"; do
  echo "════ $M"
  # fit: load the three together, then see who is resident
  for X in llama3.2:3b "$M"; do curl -s http://127.0.0.1:11434/api/generate -d "{\"model\":\"$X\",\"prompt\":\"hi\",\"stream\":false,\"keep_alive\":\"10m\",\"options\":{\"num_predict\":1}}" > /dev/null; done
  curl -s http://127.0.0.1:11434/api/embed -d '{"model":"mxbai-embed-large","input":["hi"],"keep_alive":"10m"}' > /dev/null
  curl -s http://127.0.0.1:11434/api/generate -d '{"model":"llama3.2:3b","prompt":"hi","stream":false,"options":{"num_predict":1}}' > /dev/null
  echo "-- resident after loading 3b, $M, mxbai, then 3b again:"; ollama ps | tail -n +2 | awk '{print "   "$1, $3, $4, $5, $6}'
  nvidia-smi --query-gpu=memory.used --format=csv,noheader | sed 's/^/   VRAM used: /'
  for T in tests/memes/stakes.mjs tests/minds/helps.mjs tests/minds/evidence.mjs tests/food/buygrain.mjs; do
    S=$(date +%s); echo "-- $T"; PLANNER="$M" timeout 1200 node "$T" 2>&1 | tail -n 4; echo "   ($(( $(date +%s) - S )) s)"
  done
  for TH in 1 0; do S=$(date +%s); echo "-- plan bench (written reasoning: $TH)"; THINK=$TH PLANNER="$M" timeout 1200 node tests/minds/bench.mjs plan 2>&1 | tail -n 30; echo "   ($(( $(date +%s) - S )) s)"; done
done
