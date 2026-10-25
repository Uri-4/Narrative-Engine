# The storylines of a run, as text: the busiest questions, each answer's main-view count day by day, who said it first and
# the line it came from, and what grew out of what.   python3 tests/threads.py runs/x.json [how many questions, default 4]
import json, sys, collections

r = json.load(open(sys.argv[1])); N = int(sys.argv[2]) if len(sys.argv) > 2 else 4
names = {a['id']: a['name'].split()[0] for a in r['agents']}; names['you'] = names['player'] = 'the player'   # (the player's id: 'you' in runs before 26 Oct, 'player' since)
cat = {e['id']: e for e in r['catalogue'] + r.get('goneEntries', [])}
dom = lambda d, c: d['holders'].get(c, {}).get('evidence', {}).get('dom', 0)
said = {}
for t in r['talks']:
    for c in t.get('candidates', []):
        if c.get('outcome') == 'born' and c.get('claim'):
            line = next((l for l in (t.get('dialogue') or '').split('\n') if l.lower().startswith(names.get(c['by'], '?').lower() + ':')), '')
            said[c['claim']] = (t['t'] // 1440, names.get(c['by'], c['by']), c.get('full') or c['label'], line)
by_q = collections.defaultdict(list)
for c in cat:
    if c.startswith('n'): by_q[cat[c]['topic']].append(c)
weight = {q: sum(max(dom(d, c) for d in r['daily']) for c in ids) for q, ids in by_q.items()}
labels = {t['id']: t['label'] for t in r['topics']}
for q in sorted(weight, key=lambda q: -weight[q])[:N]:
    print(f"\n## {labels.get(q, q)}")
    doubt = next((t.get('doubt') for t in r['topics'] if t['id'] == q), None)
    for c in sorted(by_q[q], key=lambda c: -max(dom(d, c) for d in r['daily']))[:6]:
        s = [dom(d, c) for d in r['daily']]
        if max(s) < 2: continue
        day, who, full, line = said.get(c, ('?', '?', cat[c]['label'], ''))
        grew = f"  ← grew from “{cat[cat[c]['from']]['label'][:40]}”" if cat[c].get('from') in cat else ''
        print(f"  {s}  “{cat[c]['label']}”  ({who}, day {day}){grew}")
        if line: print(f"        {line[:150]}")
    if doubt:
        s = [dom(d, doubt) for d in r['daily']]
        if max(s) >= 2: print(f"  {s}  (there's nothing to it)")
