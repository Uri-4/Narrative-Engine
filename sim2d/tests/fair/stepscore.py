# Scores step reads against the gold marks (tests/fair/PLAN.md, the step read). A read is right when its move is one of the
# marked moves and its person the one aimed at (by first name; "none" moves need no person).
#   python3 tests/fair/stepscore.py <cases.json> <gold.json> [recorded | <reads.json>]...
import json, sys
cases, gold = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))['gold']
for a in sys.argv[3:]:
    reads = [{'move': (c['recorded'] or {}).get('move'), 'person': (c['recorded'] or {}).get('person')} for c in cases] if a == 'recorded' else json.load(open(a))
    right, inflated, wrong = 0, 0, []
    for k, (c, r) in enumerate(zip(cases, reads)):
        mv, who = gold[str(k)]; ok_m = r['move'] in mv.split('|'); ok_p = r['move'] == 'none' or any((r['person'] or '').startswith(w) for w in who.split('|'))
        if ok_m and ok_p: right += 1
        else: wrong.append((k, r['move'], r['person']))
        if r['move'] in ('threaten', 'attack') and not any(m in ('threaten', 'attack') for m in mv.split('|')): inflated += 1
    print(f"{a.split('/')[-1]:24} right {right}/{len(cases)}  made violent {inflated}  wrong: {wrong[:12]}")
