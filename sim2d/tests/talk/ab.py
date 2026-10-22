# The A/B of noteworthy events (births.js BIRTH.ab): each talk voiced as it was and again the other way, from the same moment.
# Scores each version's claims against Uri's 700 marks (interesting over dull: the mxbai direction the memes' taste starts
# from), and counts claims and unsaid ones.   python3 tests/talk/ab.py runs/NAME.json [--show N]
import json, sys, urllib.request, math
d = json.load(open(sys.argv[1])); show = int(sys.argv[sys.argv.index('--show') + 1]) if '--show' in sys.argv else 0
def embed(texts):
    out = []
    for i in range(0, len(texts), 64):
        r = urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/embed', json.dumps({'model': 'mxbai-embed-large', 'input': texts[i:i+64], 'options': {'num_gpu': 0}}).encode(), {'Content-Type': 'application/json'}))
        for e in json.load(r)['embeddings']: m = math.sqrt(sum(x*x for x in e)); out.append([x/m for x in e])
    return out
marks = [m for m in json.load(open('tests/interest/marks700.json')) if m['mark'] in ('interesting', 'dull')]
mv = embed([m['label'] for m in marks])
dim = len(mv[0]); mean = lambda vs: [sum(v[k] for v in vs)/len(vs) for k in range(dim)]
I = mean([v for v, m in zip(mv, marks) if m['mark'] == 'interesting']); D = mean([v for v, m in zip(mv, marks) if m['mark'] == 'dull'])
dirn = [a-b for a, b in zip(I, D)]; dot = lambda a, b: sum(x*y for x, y in zip(a, b))
ms = sorted(dot(v, dirn) for v in mv); bar = ms[len(ms)//2]   # the marks' median: above it leans "interesting"
talks = [t for t in d['talks'] if t.get('ab') and t.get('dialogue')]
FLIP = next((t['ab'].get('flipped', 'noteworthy') for t in d['talks'] if t.get('ab')), 'noteworthy')
on = lambda t: t['ab'][FLIP] not in (False, None, 'turn-by-turn')   # the A/B version had the switch on (the real one off), or the other way
OFF, ON = ('newest', 'noteworthy') if FLIP == 'noteworthy' else ('as now', 'retell') if FLIP == 'retell' else ('line by line', 'one call') if FLIP == 'turns' else ('llama3.2:3b', next(t['ab']['voiceModel'] for t in d['talks'] if t.get('ab')))
sides = {OFF: [], ON: []}; uns = {OFF: 0, ON: 0}; pairs = []
for t in talks:
    real = [c['label'] for c in t.get('candidates', []) if c.get('label') and c.get('outcome') in ('born', 'duplicate', 'restated', 'pending')]
    realu = sum(1 for c in t.get('candidates', []) if c.get('outcome') == 'unsaid')
    alt = [c['claim'] for c in t['ab']['claims']]; altu = len(t['ab']['unsaid'])
    a, b = (ON, OFF) if on(t) else (OFF, ON)
    sides[b] += real; sides[a] += alt; uns[b] += realu; uns[a] += altu
    pairs.append((t, real, alt, b, a))
print(f'{len(talks)} talks voiced both ways')
for k in sides:
    vs = embed(sides[k]) if sides[k] else []; sc = [dot(v, dirn) for v in vs]
    hi = sum(1 for x in sc if x > bar)
    print(f'{k:>11}: {len(sides[k])} claims kept, {uns[k]} unsaid · leaning interesting (above the marks\' median): {hi}/{len(sc)} ({hi/max(1,len(sc)):.0%})')
for t, real, alt, b, a in pairs[:show]:
    print(f"\n── {b}: {t['dialogue']}\n   claims: {real}\n── {a}: {t['ab']['dialogue']}\n   claims: {alt}")
# softened or refused lines (the voicing models: does one turn gentle or refuse where the other doesn't?)
import re
SOFT = re.compile(r"\b(as an ai|i can't (help|assist|do that)|i cannot|i'm not comfortable|let's (keep|focus on)|respectful|it's important to|i must remind|appropriate)\b", re.I)
cnt = {OFF: [0, 0], ON: [0, 0]}
for t, real, alt, b, a in pairs:
    for side, dia in ((b, t['dialogue']), (a, t['ab']['dialogue'])):
        for line in dia.split('\n'):
            if line.strip(): cnt[side][1] += 1; cnt[side][0] += bool(SOFT.search(line))
for k, (s, n) in cnt.items(): print(f'{k:>11}: {s} of {n} lines softened or refused')
