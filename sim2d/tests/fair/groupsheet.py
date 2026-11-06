# Blind sheet for "who needs others" (tests/fair/PLAN.md, 6 Nov): every distinct aim of the given arms, shuffled, with what the
# villager holds; the arm and its flag hidden (key apart). Marked y / n by the rule.
#   python3 tests/fair/groupsheet.py <sheet.txt> <key.json> <arm.json>...
import json, random, sys
sheet, keyf, arms = sys.argv[1], sys.argv[2], sys.argv[3:]
seen = {}
for a in arms:
    for r in json.load(open(a)):
        if not r['aim'] or r['aim'].lower().startswith('none'): continue
        seen.setdefault(r['aim'].strip().lower(), {'aim': r['aim'].strip(), 'who': r['who'], 'holds': r['holds']})
items = list(seen.values()); random.Random(611).shuffle(items)
with open(sheet, 'w') as f:
    for n, x in enumerate(items): f.write(f"#{n} {x['who'].split(' ')[0]} holds: {x['holds']}\n    aim: {x['aim']}\n")
json.dump([{**x, 'n': n} for n, x in enumerate(items)], open(keyf, 'w'))
print(len(items), 'distinct aims')
