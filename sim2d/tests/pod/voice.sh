#!/bin/bash
# The 4B-voice default test (tests/fair/PLAN.md "4B voice as the default?"), ON the pod:  bash tests/pod/voice.sh
# Five seeds, two days, both arms side by side, no player, fixed voicing, case logs on. Writes runs/voice-status as it goes.
# FLAGS: the village as the comparison runs have it (cmp-3b, 26 Oct): the lore, hearsay and thoughts, the director, minds (goals,
# plots), the world (bodies, deeds) and food. Without them (26 Oct, first try) there are no minds, and so no goals at all.
# --checkpoint, no --quiet, 16 h (27 Oct: the second launch ran out of its 5 h limit unsaved, ten runs side by side).
# --dissonance=0: the loop as it stood before 26 Oct's dissonance, which gets its own test.
FLAGS="--adults=3 --lore --hearsay --thoughts --hear-said --director --salience=2 --minds --world --food --plan-log --timing --live=false --case-log --dissonance=0 --checkpoint"
cd /workspace/ash/sim2d && mkdir -p runs && : > runs/voice-status
run() { timeout 57600 nice node births-headless.js --seed=$1 --days=2 --out=$2 $FLAGS $3 > runs/$2.log 2>&1; echo "$2 exit $? $(date +%T)" >> runs/voice-status; }
for s in 5 7 13 17 21; do run $s v3b-s$s "" & run $s v4b-s$s --voice-model=qwen3.5:4b & done
wait; echo "VOICE DONE $(date +%T)" >> runs/voice-status
