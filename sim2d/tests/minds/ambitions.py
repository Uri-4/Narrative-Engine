# Are the dreamed ambitions new (Uri, 22 Oct: "new ambition is the test… I want emergence")? From a run's JSON (dreams.js keeps
# each villager's ambition, and the ones before it, in minds[id].ambition):
#   new:      how far (1 - cosine, mxbai) each ambition is from every aim the sim handed out before it was first dreamed
#             (strong threads' aims, goals held, plotlines, side aims: anything the sim, not the dreamer, put into words)
#   steered:  goals held after it whose aim is close to it (cos >= 0.7)
#   varied:   how alike the village's ambitions are to each other (mean pairwise cosine: lower is more varied)
#   python3 tests/minds/ambitions.py runs/x.json [--url http://localhost:11434]   (embeddings on the CPU: the card is left alone)
import json, sys, math, urllib.request
args = [a for a in sys.argv[1:] if not a.startswith('--')]
url = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--url=')), 'http://localhost:11434')
d = json.load(open(args[0]))
names = {a['id']: a['name'] for a in d['agents']}
amb = []   # (who, text, since)
for k, m in (d.get('minds') or {}).items():
    a = (m or {}).get('ambition')
    if not a: continue
    for w in a.get('was', []): amb.append((int(k), w['text'], w.get('since', w.get('t', 0))))
    amb.append((int(k), a['text'], a['since']))
if not amb: print('no ambitions in this run'); sys.exit(0)
dreamt = {t for _, t, _ in amb}
handed = []   # (t, aim): what the sim put into words. A strong thread's aim always counts; a goal or plot only if it isn't
# word for word an ambition (then it grew from the dream)
for g in (d.get('threadGoals') or {}).values():
    if g and g.get('aim'): handed.append((0, g['aim']))
for p in d.get('plots') or []: handed.append((p.get('t', 0), p['aim'], 1))
for p in d.get('planLog') or []: handed.append((p['t'], p['aim'], 1))
for g in d.get('goalsDone') or []: handed.append((g['t'], g['aim'], 1))
for x in d.get('unactionable') or []: handed.append((x['t'], x['aim'], 1))
handed = [(h[0], h[1]) for h in handed if h[1] and not (len(h) > 2 and h[1] in dreamt)]
goals = [(p['t'], p['who'], p['aim']) for p in d.get('planLog') or []]
texts = list({x for _, x, _ in amb} | {a for _, a in handed} | {a for _, _, a in goals})
req = urllib.request.Request(url.rstrip('/') + '/api/embed', data=json.dumps({'model': 'mxbai-embed-large', 'input': texts, 'options': {'num_gpu': 0}}).encode(), headers={'Content-Type': 'application/json'})
vec = dict(zip(texts, json.load(urllib.request.urlopen(req, timeout=600))['embeddings']))
def cos(a, b):
    x, y = vec[a], vec[b]; return sum(p * q for p, q in zip(x, y)) / math.sqrt(sum(p * p for p in x) * sum(q * q for q in y))
print(f'{len(amb)} ambitions dreamed by {len({w for w, _, _ in amb})} villagers; {len(handed)} aims the sim handed out\n')
news = []
for who, text, since in amb:
    prior = [a for t, a in handed if t <= since]
    near = max(prior, key=lambda a: cos(text, a)) if prior else None
    new = 1 - (cos(text, near) if near else 0)
    steered = [a for t, w, a in goals if w == who and t > since and cos(text, a) >= 0.7]
    news.append(new)
    print(f'{names.get(who, who)[:28]:28s} day {since // 1440:<3d} new {new:.2f}  "{text}"' + (f'\n{"":38s}nearest handed out: "{near}"' if near else '') + (f'\n{"":38s}steered {len(steered)} later goal(s): "{steered[0]}"' if steered else ''))
u = [x for _, x, _ in amb]
pairs = [cos(a, b) for i, a in enumerate(u) for b in u[i + 1:]]
print(f'\nnew (1 - nearest handed-out aim): mean {sum(news) / len(news):.2f}; {sum(x >= 0.3 for x in news)} of {len(news)} at 0.3 or more')
if pairs: print(f'varied: mean likeness between ambitions {sum(pairs) / len(pairs):.2f} (1 = all the same)')
