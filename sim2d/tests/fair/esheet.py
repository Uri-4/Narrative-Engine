# E's blind planner sheet (tests/fair/PLAN.md, 3 Nov): per case, the aim and the last steps, then each arm's action shuffled, arms
# hidden. Marked G (fits the aim and the one planning, sensible in the village, new from their last two steps) or B.
#   python3 tests/fair/esheet.py <out-dir> <tag>...
import json, random, sys, os
out, tags = sys.argv[1], sys.argv[2:]; os.makedirs(out, exist_ok=True); random.seed(out)
runs = {t: json.load(open(f'runs/fair/plan4b/{t}.json')) for t in tags}; sheet, key, n = [], {}, 0
for i, c in enumerate(runs[tags[0]]):
  rows = '; '.join(f'{k}: {v}' for k, v in c['rows'] if k in ('What has happened', 'Working toward now'))
  sheet.append(f'\n[{i}] {c["who"]} wants: {c["aim"]}' + (f'\n    ({rows[:300]})' if rows else ''))
  items = [(t, (runs[t][i]['answer'] or {}).get('action', '')) for t in tags]; random.shuffle(items)
  for t, a in items: n += 1; key[n] = t; sheet.append(f'   {n}. {a}')
open(f'{out}/sheet.txt', 'w').write('\n'.join(sheet)); json.dump(key, open(f'{out}/key.json', 'w')); print(n)
