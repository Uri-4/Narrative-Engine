#!/usr/bin/env bash
# A long headless run that stays out of the way: low CPU and disk priority, a hard time limit, a pause between voiced
# talks (--cool) so the GPU rests, a save every sim day (--checkpoint), and a watchdog that stops the run if free memory
# or disk get low. Usage: tests/longrun.sh <name> <days> [hours limit] [seed]
#   e.g. tests/longrun.sh long-a 40 22 5
set -u
cd "$(dirname "$0")/.."
name=${1:?name}; days=${2:?days}; hours=${3:-22}; seed=${4:-5}
mkdir -p runs
nice -n 15 ionice -c3 timeout "${hours}h" node births-headless.js --seed="$seed" --days="$days" --cool=750 --lore --salience=1 \
  --hearsay --thoughts --director --hear-said --lines=4 --side=false --chance=0.034 --salt=a --timing --minds --checkpoint \
  --out="$name" > "runs/$name.txt" 2>&1 &
run=$!
echo "started $name: pid $run, $days days, at most ${hours}h" | tee "runs/$name.watch"
while kill -0 "$run" 2>/dev/null; do
  mem=$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)       # MB
  disk=$(df -Pm . | awk 'NR==2 {print $4}')                            # MB
  echo "$(date +%H:%M) mem ${mem}MB free, disk ${disk}MB free, $(grep -c '^── day' "runs/$name.txt") talks" >> "runs/$name.watch"
  if [ "$mem" -lt 1500 ] || [ "$disk" -lt 5000 ]; then
    echo "$(date +%H:%M) stopping: low memory or disk" >> "runs/$name.watch"; kill "$run"; break
  fi
  sleep 300
done
wait "$run"; echo "$(date +%H:%M) ended with $?" >> "runs/$name.watch"
