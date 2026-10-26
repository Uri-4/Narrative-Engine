# Blind sheet of the claims the extractor took from talk4b outputs (tests/fair/PLAN.md, actionable talk): every claim of every
# file given, shuffled, which voice and round hidden; the key apart.  python3 tests/fair/claimsheet.py <sheet> <key> <talk4b json>...
import json, random, sys
sheet, key, files = sys.argv[1], sys.argv[2], sys.argv[3:]
items = []
for f in files:
    arm = f.rsplit('/', 1)[-1].removesuffix('.json')
    for r in json.load(open(f)):
        for c in r['claims']:
            if c: items.append({'arm': arm, 'k': r['k'], 'claim': c.strip().strip('"')})
random.Random(int(__import__("os").environ.get("SHUF", 2614))).shuffle(items)
for n, x in enumerate(items): x['n'] = n
open(sheet, 'w').write('\n'.join(f"#{x['n']} {x['claim']}" for x in items) + '\n')
json.dump(items, open(key, 'w'))
print(len(items), 'claims')
