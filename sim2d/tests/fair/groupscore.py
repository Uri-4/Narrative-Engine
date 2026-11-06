# Scores "who needs others" arms against the blind marks (tests/fair/PLAN.md, 6 Nov).
#   python3 tests/fair/groupscore.py <marks dir prefix, e.g. runs/fair/group/tune> <arm.json>...
import json, sys, glob
pre, arms = sys.argv[1], sys.argv[2:]
mark = {}
for kf in sorted(glob.glob(pre + '-key*.json')):
    y = set(json.load(open(kf.replace('-key', '-marks')))['y'])
    for x in json.load(open(kf)): mark[x['aim'].strip().lower()] = x['n'] in y
for a in arms:
    d = [r for r in json.load(open(a)) if r['aim'] and not r['aim'].lower().startswith('none')]
    un = [r['aim'] for r in d if r['aim'].strip().lower() not in mark]
    if un: print(a, 'unmarked:', un); continue
    m = [(mark[r['aim'].strip().lower()], r['group']) for r in d]
    tp = sum(1 for x, g in m if x and g); fn = sum(1 for x, g in m if x and not g); fp = sum(1 for x, g in m if not x and g)
    print(f"{a.split('/')[-1]:28} aims {len(d):3}  need others {tp+fn:2}  caught {tp:2}  missed {fn:2}  wrongly flagged {fp:2}  agree {len(d)-fn-fp}/{len(d)}")
