# Blind marking sheet for the aims test (tests/fair/PLAN.md): every aim from the given arms (runs/fair/aims/<tag>.json), shuffled
# together, with what the villager holds; the arm hidden (key apart). "none" answers are listed apart, not marked.
#   python3 tests/fair/aimsheet.py <sheet.txt> <key.json> <arm.json>...
import json, random, sys
sheet, keyf, arms = sys.argv[1], sys.argv[2], sys.argv[3:]
items = []
for a in arms:
    for r in json.load(open(a)):
        items.append({'arm': a.split('/')[-1].replace('.json', ''), 'run': r['run'], 'i': r['i'], 'who': r['who'], 'holds': r['holds'], 'aim': r['aim']})
random.Random(2613).shuffle(items)
marked = [x for x in items if x['aim'] and not x['aim'].lower().startswith('none')]
with open(sheet, 'w') as f:
    for n, x in enumerate(marked):
        f.write(f"#{n} {x['who'].split(' ')[0]} holds: {x['holds']}\n    aim: {x['aim']}\n")
json.dump([{**x, 'n': n} for n, x in enumerate(marked)], open(keyf, 'w'))
print(len(items), 'asks,', len(marked), 'aims to mark,', len(items) - len(marked), 'none')
