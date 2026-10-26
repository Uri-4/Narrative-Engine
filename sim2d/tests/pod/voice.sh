#!/bin/bash
# The 4B-voice default test (tests/fair/PLAN.md "4B voice as the default?"), ON the pod:  bash tests/pod/voice.sh
# Five seeds, two days, both arms side by side, no player, fixed voicing, case logs on. Writes runs/voice-status as it goes.
cd /workspace/ash/sim2d && mkdir -p runs && : > runs/voice-status
run() { timeout 14400 nice node births-headless.js --seed=$1 --days=2 --out=$2 --live=false --case-log $3 > runs/$2.log 2>&1; echo "$2 exit $? $(date +%T)" >> runs/voice-status; }
for s in 5 7 13 17 21; do run $s v3b-s$s "" & run $s v4b-s$s --voice-model=qwen3.5:4b & done
wait; echo "VOICE DONE $(date +%T)" >> runs/voice-status
