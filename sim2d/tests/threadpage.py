# Storylines as data for the thread reader page: for each thread (a run and some of its questions), every belief on those
# questions held as a main view by 2+ villagers, as a tree of what grew from what. Each belief carries only what the run
# recorded: the spoken line it came from, what the extractor took from that line, the short form it spread as, who said it
# to whom and when, its daily main-view counts, every later time someone said it again, and the whole conversation.
#   python3 tests/threadpage.py out.json  run.json "question words|more words" [run.json "words" ...]
import json, sys

def thread(path, words):
    r = json.load(open(path)); wants = [w.lower() for w in words.split('|')]
    names = {a['id']: a['name'] for a in r['agents']}; names['you'] = names['player'] = 'the player'   # (the player's id: 'you' in runs before 25 Oct, 'player' since)
    cat = {e['id']: e for e in r['catalogue'] + r.get('goneEntries', [])}
    labels = {t['id']: t['label'] for t in r['topics']}
    qs = [q for q, l in labels.items() if any(w in l.lower() for w in wants)]
    dom = lambda d, c: d['holders'].get(c, {}).get('evidence', {}).get('dom', 0)
    lines = lambda t: (t.get('dialogue') or '').split('\n')
    born, again = {}, {}
    for t in r['talks']:
        for c in t.get('candidates', []):
            cid = c.get('claim')
            if cid not in cat or cat[cid].get('topic') not in qs: continue
            spoken = lines(t)[c['line'] - 1] if c.get('line') and c['line'] <= len(lines(t)) else ''
            ev = {'t': t['t'], 'by': names.get(c['by'], c['by']), 'with': names.get(c.get('with'), ''), 'spoken': spoken,
                  'extracted': c.get('raw') or c.get('full') or c['label'], 'conversation': lines(t)}
            if c['outcome'] == 'born': born[cid] = {**ev, 'dull': c.get('gossip') is False}
            elif c['outcome'] in ('duplicate', 'restated'): again.setdefault(cid, []).append(ev)
    beliefs = []
    for cid, e in cat.items():
        if e.get('topic') not in qs or cid not in born: continue
        counts = [dom(d, cid) for d in r['daily']]
        if max(counts) < 2: continue
        f = e.get('from')
        beliefs.append({'id': cid, 'label': e['label'], 'question': labels[e['topic']], 'counts': counts,
                        'from': f if f in cat else None, 'fromLabel': cat[f]['label'] if f in cat else None,
                        'fromQuestion': labels.get(cat[f]['topic']) if f in cat else None,
                        'born': born[cid], 'again': again.get(cid, [])})
    return {'run': path.split('/')[-1].removesuffix('.json'), 'days': r['days'], 'questions': [labels[q] for q in qs], 'beliefs': beliefs}

out, args = sys.argv[1], sys.argv[2:]
json.dump([thread(args[i], args[i + 1]) for i in range(0, len(args), 2)], open(out, 'w'))
