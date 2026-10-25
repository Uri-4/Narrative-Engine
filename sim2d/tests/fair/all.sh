#!/bin/sh
# the whole fair retest (PLAN.md), one job at a time; through ashwick-gpu
cd "$(dirname "$0")/../.." || exit 1
for M in llama3.2:3b qwen3.5:4b; do for T in rumours goals agreements; do timeout 1500 node tests/fair/run.mjs $T $M 2>&1 | grep -E "^(tune|HELD|Error|TypeError)"; done; done
timeout 1500 node tests/fair/run.mjs agreements qwen2.5:7b 2>&1 | grep -E "^(tune|HELD|Error|TypeError)"
