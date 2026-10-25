# One storyline as a readable log: the questions, each belief's main-view count day by day, then every voiced conversation
# that was about those questions or gave birth to a belief on them, in order, with what came of each line.
#   python3 tests/threadlog.py runs/x.json "question words" ["more question words" ...] > thread.md
import json, sys, collections

r = json.load(open(sys.argv[1])); wants = [w.lower() for w in sys.argv[2:]]
names = {a['id']: a['name'] for a in r['agents']}; names['you'] = names['player'] = 'the player'   # (the player's id: 'you' in runs before 26 Oct, 'player' since)
cat = {e['id']: e for e in r['catalogue'] + r.get('goneEntries', [])}
labels = {t['id']: t['label'] for t in r['topics']}
qs = [q for q, l in labels.items() if any(w in l.lower() for w in wants)]
dom = lambda d, c: d['holders'].get(c, {}).get('evidence', {}).get('dom', 0)
when = lambda t: f"day {t // 1440}, {t % 1440 // 60:02d}:{t % 60:02d}"

print(f"# {' / '.join(labels[q] for q in qs)}\n\nRun `{sys.argv[1].split('/')[-1]}`, {r['days']} days. "
      f"Numbers are how many villagers held the belief as their main view at the end of each day.\n")
for q in qs:
    print(f"## {labels[q]}\n")
    ids = sorted([c for c in cat if c.startswith('n') and cat[c]['topic'] == q], key=lambda c: -max(dom(d, c) for d in r['daily']))
    for c in ids:
        s = [dom(d, c) for d in r['daily']]
        if max(s) < 1: continue
        f = cat[c].get('from')
        grew = f"  \n  ↳ grew from “{cat[f]['label']}”" if f in cat else ''
        print(f"- **{' · '.join(map(str, s))}** “{cat[c]['label']}”{grew}")
    print()

mine = set(c for c in cat if cat[c].get('topic') in qs)
print("## The conversations\n")
for t in r['talks']:
    cands = t.get('candidates', [])
    if not t.get('dialogue') or not (t.get('topic') in qs or any(c.get('claim') in mine for c in cands)): continue
    a, b = names.get(t['a'], t['a']), names.get(t['b'], t['b'])
    print(f"### {when(t['t'])} · {a} and {b}{' · about ' + labels[t['topic']] if t.get('topic') in labels else ''}\n")
    for line in t['dialogue'].split('\n'): print(f"> {line}  ")
    print()
    for c in cands:
        who = names.get(c['by'], c['by']).split()[0]
        o = c['outcome']
        tag = ' (dull: born weak)' if c.get('gossip') is False and o == 'born' else ''
        on = f" → *{labels.get(cat[c['claim']]['topic'], '')}*" if o == 'born' and c.get('claim') in cat else ''
        was = f" (said as: “{c['full']}”)" if c.get('full') else ''
        same = f" ≈ “{cat[c['claim']]['label']}”" if o in ('duplicate', 'restated') and c.get('claim') in cat else ''
        print(f"- {o.upper()}{tag} · {who}: “{c['label']}”{was}{same}{on}")
    print()
