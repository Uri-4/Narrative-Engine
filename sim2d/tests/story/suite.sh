#!/bin/bash
# The story regression suite (Uri, 21 Oct): the same settings on 3 fixed seeds, 2 sim days each, the naive player bot as the
# player (no model, so it costs nothing and plays the same way every time), then the score table. Run it before and after a
# change and compare the tables. About 1.5 hours with the GPU to itself.
#   bash tests/story/suite.sh LABEL [DAYS] [--more --flags]   → runs/suite-LABEL-s13.json … and the table
#   python3 tests/story/score.py suite-A-s13 suite-B-s13 …   → compare two labels afterwards
cd "$(dirname "$0")/../.." || exit 1
label=${1:?label}; days=${2:-2}; more=("${@:3}"); names=()
for seed in 13 7 17; do
  out=suite-$label-s$seed; dir=runs/play-$out; rm -rf "$dir"; mkdir -p "$dir"
  node "tests/play/${PLAYER:-thread}.mjs" "$dir" "$seed" > "runs/$out-bot.log" 2>&1 &   # (the thread-following bot; PLAYER=naive: the old one)
  bot=$!
  timeout $((days * 2400)) nice -n 10 ionice -c3 node births-headless.js --days=$days --seed=$seed --adults=3 --lore --hearsay \
    --thoughts --hear-said --director --salience --minds --world --food --timing --plan-log --cool=750 \
    --play=$dir --play-every=60 --play-wait=120 --out=$out "${more[@]}" > "runs/$out.txt" 2>&1
  echo "seed $seed: exit $?"
  kill $bot 2>/dev/null
  names+=("$out")
done
python3 tests/story/score.py "${names[@]}" | tee "runs/suite-$label.score"
