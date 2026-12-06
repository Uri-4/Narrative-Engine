#!/usr/bin/env bash
# Packs this folder for someone to review: the tracked files and new untracked ones (never runs/, never anything git ignores),
# the designer's principles from the folder above, and sample/ (one recorded run of ./demo.sh). Checks the copy before zipping:
# the offline tests must pass in it, and nothing that looks like a key or a home path may be in it.
#   ./package.sh [runs/demo/s5]     → ../ashwick-review.zip
set -euo pipefail
cd "$(dirname "$0")"
SAMPLE=${1:-runs/demo/s5}; OUT=$(cd .. && pwd)/ashwick-review.zip; TMP=$(mktemp -d); D=$TMP/ashwick
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$D/sim2d/sample"
git ls-files -co --exclude-standard | grep -v '^runs/' | tar cf - -T - | tar xf - -C "$D/sim2d"
cp ../CLAUDE.md "$D/PRINCIPLES.md"
sed -i 's#\.\./CLAUDE\.md#../PRINCIPLES.md#' "$D/sim2d/README.md"
for f in "$SAMPLE.log" "$SAMPLE.json" "$SAMPLE-plans.jsonl"; do [ -f "$f" ] && cp "$f" "$D/sim2d/sample/"; done
[ -f "$D/sim2d/sample/$(basename "$SAMPLE").log" ] || { echo "no sample run at $SAMPLE.log: run ./demo.sh first"; exit 1; }
if grep -rIlE --exclude=package.sh "rpa_[A-Za-z0-9]{8}|sk-ant-|BEGIN [A-Z ]*PRIVATE KEY|/home/$USER/\.config" "$D"; then echo "refusing to pack: the files above look like they hold a key"; exit 1; fi
(cd "$D/sim2d" && node tests/run.mjs | tail -1 | tee "$TMP/t" && grep -q "^[0-9]* of [0-9]* passed" "$TMP/t" && ! grep -q failed "$TMP/t") || { echo "refusing to pack: the offline tests fail in the copy"; exit 1; }
rm -rf "$D/sim2d/runs"
rm -f "$OUT"; (cd "$TMP" && zip -qr "$OUT" ashwick)
echo "→ $OUT  ($(du -h "$OUT" | cut -f1), $(unzip -l "$OUT" | tail -1 | awk '{print $2}') files)"
