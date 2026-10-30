# The step talks of the voice test's runs (runs/pod/voice), as cases for the outcome reader (tests/fair/PLAN.md, talk events).
# Each case: who went to whom, the move, the step, the goal's aim (from the ledger entry the step made), and the lines.
# python3 tests/fair/talkevents/cases.py  -> runs/fair/talkevents/{tune,held}.jsonl
import json, glob, os, random
OUT = 'runs/fair/talkevents'; os.makedirs(OUT, exist_ok=True)
TUNE, HELD = {'5', '7'}, {'13'}
cases = {'tune': [], 'held': []}
for f in sorted(glob.glob('runs/pod/voice/v*-s*.json')):
    arm, seed = os.path.basename(f)[:3], os.path.basename(f).split('-s')[1].split('.')[0]
    split = 'tune' if seed in TUNE else 'held' if seed in HELD else None
    if not split: continue
    d = json.load(open(f)); names = {a['id']: a['name'] for a in d['agents']}
    steps = [e for e in d['ledger'] if e.get('level') == 'step' and len(e.get('who', [])) == 2]
    # (the entry's time is the talk's end, not its start: the nearest entry of the pair within the hour)
    def led(t, x, y):
        near = [e for e in steps if e['who'][0] == x and e['who'][1] == y and 0 <= e['t'] - t <= 60]
        return min(near, key=lambda e: e['t'] - t) if near else None
    for t in d['talks']:
        if not t.get('stepTalk') or not t.get('dialogue'): continue
        for m in t.get('minds') or []:
            if not m.get('move') or m.get('reacted'): continue
            e = led(t['t'], m['who'], m['with'])
            cases[split].append({'id': f'{arm}-s{seed}-t{t["t"]}-{m["who"]}', 'arm': arm, 'seed': seed, 't': t['t'], 'by': names[m['who']], 'to': names[m['with']],
                'move': m['move'], 'step': m['step'], 'aim': (e or {}).get('goal', {}).get('aim'), 'news': (e or {}).get('text'), 'result': m.get('result', ''), 'dialogue': t['dialogue']})
for k, v in cases.items():
    random.Random(1).shuffle(v)
    # convince is rare: keep every one; of the rest, at most 70 a split
    keep = [c for c in v if c['move'] == 'convince'] + [c for c in v if c['move'] != 'convince'][:70]
    with open(f'{OUT}/{k}.jsonl', 'w') as fh:
        for c in keep: fh.write(json.dumps(c) + '\n')
    from collections import Counter
    print(k, len(keep), Counter(c['move'] for c in keep), sum(1 for c in keep if not c['aim']), 'without aim')
