# Draws step-read cases from --plan-log files (tests/fair/PLAN.md, the step read, 6 Nov): free plans with a recorded read,
# one per distinct action, seeded; writes the cases and a blind sheet of the actions alone (no model's read shown).
#   python3 tests/fair/stepcases.py <out-prefix> <n> <seed> <plans.jsonl>...
import json, random, re, sys
pre, n, seed, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
seen, pool = set(), []
for f in files:
    for l in open(f):
        d = json.loads(l); r = d.get('read'); a = (d.get('answer') or {}).get('action')
        if not d.get('free') or not r or not a or a.strip().lower() == 'stop' or a in seen: continue
        seen.add(a); m = re.search(r'^- People: (.*)$', d['prompt'], re.M)
        people = [re.sub(r' \([^)]*\)$', '', x) for x in m.group(1).rstrip('.').split('; ')] if m else []
        pool.append({'id': f"{f.split('/')[-1].replace('-plans.jsonl','')}:{d['t']}:{d['who']}", 'aim': d['aim'], 'action': a, 'readPrompt': r['prompt'], 'people': people, 'recorded': r.get('answer')})
random.Random(seed).shuffle(pool); cases = pool[:n]
json.dump(cases, open(pre + '-cases.json', 'w'), indent=1)
with open(pre + '-sheet.txt', 'w') as f:
    for k, c in enumerate(cases): f.write(f"#{k} wants: {c['aim']}\n    does: {c['action']}\n")
print(len(pool), 'in pool,', len(cases), 'drawn')
