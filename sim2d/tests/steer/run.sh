#!/bin/sh
# frees the card of Ollama's models, then the steering test (tiny first, the full one only if the tiny one finishes)
cd "$(dirname "$0")/../.." || exit 1
for m in $(curl -s localhost:11434/api/ps | python3 -c 'import sys,json; [print(x["name"]) for x in json.load(sys.stdin).get("models",[])]'); do curl -s localhost:11434/api/generate -d "{\"model\":\"$m\",\"keep_alive\":0}" >/dev/null; done
timeout 1500 ~/venvs/steer/bin/python tests/steer/anger.py --tiny > runs/steer-tiny.txt 2>&1 || { echo "tiny failed"; tail -5 runs/steer-tiny.txt; exit 1; }
tail -12 runs/steer-tiny.txt
[ "$1" = full ] && timeout 10800 ~/venvs/steer/bin/python tests/steer/anger.py > runs/steer-anger.txt 2>&1; [ "$1" = full ] && grep -v "it/s\|Loading\|Warning\|warn" runs/steer-anger.txt | tail -25
