# Storyline score for a run (runs/*.json): is the village growing stories, or scattering claims?
#   python3 tests/storyline.py runs/a.json [runs/b.json ...]
#   born       new beliefs born
#   questions  questions that formed (not counting the empty start)
#   extend     share of births that joined an existing question (stories growing) rather than raising a new one
#   contested  questions where 2+ real answers each were someone's main view for 3+ villagers on the same day
#   leads      times a question's leading answer changed (among answers held by 3+)
#   doubt      questions where "there's nothing to it" led on some day (the village pushed back)
#   juicy      share of births the gossip check passed (blame or secret), where it ran
#   big        beliefs that were the main view of 6+ villagers at some point
#   depth      longest chain of beliefs that grew out of one another (A → B → C is 3)
import json, sys, collections

def score(path):
    r = json.load(open(path))
    born = [c for t in r['talks'] for c in t.get('candidates', []) if c.get('outcome') == 'born']
    extend = sum(1 for c in born if not c.get('newTopic')) / max(1, len(born))
    juicy = [c for c in born if 'gossip' in c]
    topics = [t for t in r['topics'] if not t.get('open')]
    by_q = collections.defaultdict(list)
    cat = {e['id']: e for e in r['catalogue'] + r.get('goneEntries', [])}
    for e in r['catalogue']: by_q[e['topic']].append(e['id'])
    dom = lambda day, cid: day['holders'].get(cid, {}).get('evidence', {}).get('dom', 0)
    contested = leads = doubt = 0
    for t in topics:
        ids = by_q.get(t['id'], [])
        if len([1 for d in r['daily'] if sum(1 for c in ids if dom(d, c) >= 3) >= 2]): contested += 1
        lead = [max(ids, key=lambda c: dom(d, c)) if ids and max(dom(d, c) for c in ids) >= 3 else None for d in r['daily']]
        leads += sum(1 for a, b in zip(lead, lead[1:]) if a and b and a != b)
        if t.get('doubt') and any(dom(d, t['doubt']) >= 3 and dom(d, t['doubt']) >= max([dom(d, c) for c in ids] or [0]) for d in r['daily']): doubt += 1
    peak = {c: max(dom(d, c) for d in r['daily']) for c in cat if c.startswith('n')}
    big = sum(1 for v in peak.values() if v >= 6)
    top = sorted(peak.items(), key=lambda kv: -kv[1])[:4]
    def chain(c, seen=()):
        f = cat.get(c, {}).get('from')
        return 1 + (chain(f, seen + (c,)) if f and f in cat and f not in seen else 0)
    depth = max((chain(c) for c in cat), default=0)
    return dict(born=len(born), questions=len(topics), extend=extend, contested=contested, leads=leads, doubt=doubt,
                juicy=(sum(1 for c in juicy if c['gossip']) / len(juicy)) if juicy else None, big=big, depth=depth,
                top=[f"{v} {cat[c]['label'][:50]}" for c, v in top])

print(f"{'run':28} born  qs extend contested leads doubt juicy big depth")
for p in sys.argv[1:]:
    s = score(p)
    print(f"{p.split('/')[-1][:28]:28} {s['born']:4} {s['questions']:3} {s['extend']:5.0%} {s['contested']:9} {s['leads']:5} {s['doubt']:5} "
          f"{'  -  ' if s['juicy'] is None else format(s['juicy'], '5.0%')} {s['big']:3} {s['depth']:5}")
    for t in s['top']: print('      ', t)
