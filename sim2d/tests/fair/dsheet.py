# D's blind sheet (tests/fair/PLAN.md, 3 Nov): every line of the cases, and under it each arm's claims from that line, shuffled,
# arms hidden. Marked per claim: R right, W welded (joins two matters either could stand alone), X wrong (wrong speaker, a guess
# or question made a fact, invented). Key apart.   python3 tests/fair/dsheet.py <tag-prefix> <out-dir> [arms...]
import json, random, sys, os
pre, out, arms = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(out, exist_ok=True); random.seed(pre)
runs = {a: json.load(open(f'runs/fair/extract4b/{pre}-{a}.json')) for a in arms}
sheet, key, n = [], {}, 0
for k, talk in enumerate(runs[arms[0]]):
  for li, line in enumerate(talk['dialogue']):
    sheet.append(f'\n[{k}.{li+1}] {line}')
    items = [(a, c['claim']) for a in arms for c in runs[a][k]['claims'] if c['line'] == li + 1]
    random.shuffle(items)
    for a, c in items: n += 1; key[n] = a; sheet.append(f'   {n}. {c}')
open(f'{out}/sheet.txt', 'w').write('\n'.join(sheet)); json.dump(key, open(f'{out}/key.json', 'w'))
print(n, 'claims')
