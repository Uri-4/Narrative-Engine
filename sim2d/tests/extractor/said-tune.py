# The "did they say it?" check by main words + embeddings, tuned on said.json and scored leave-one-out (tune on the rest,
# test on the one left out), so the score is what to expect on new claims, not on the cases it was fitted to.
#   python3 -I tests/extractor/said-tune.py
import json, re, itertools, urllib.request, math, sys
C = json.load(open('tests/extractor/said.json'))['cases']
STOP = set("""a an the and or but of to in on at by for with from as is are was were be been being has have had do does did
will would shall should can could may might must that this these those it its he she they them his her their him i me my we our
us you your there here what which who whom whose when where why how all any some more most much many very just only also even
than then so too not no never nor if about into over under again once ever still yet up out off own same such each other
village medieval ashwick""".split())
NEG = re.compile(r"\b(not|no|never|nothing|none|nobody|n't|cannot|can't|won't|don't|didn't|isn't|wasn't|aren't|hasn't|haven't)\b|n't\b", re.I)
def stem(w):
    w = w.lower().replace("'s", "")
    for suf in ('ing', 'ed', 'es', 's', 'ly', 'er'):
        if w.endswith(suf) and len(w) - len(suf) >= 4: return w[:-len(suf)]
    return w
def main(t): return {stem(w) for w in re.findall(r"[A-Za-z']+", t) if w.lower() not in STOP and len(w) > 2}
strip = lambda l: re.sub(r'^[^:]+:\s*', '', l)
def embed(texts, model):
    r = urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/embed', json.dumps({'model': model, 'input': texts}).encode(), {'Content-Type': 'application/json'}), timeout=120)
    return json.load(r)['embeddings']
cos = lambda a, b: sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))
base = []
for c in C:
    who = c['line'].split(':')[0]; cl = main(c['claim']) - {stem(who)}
    own, before = main(strip(c['line'])), main(strip(c['before'])) if c['before'] else set()
    base.append(dict(said=c['said'], cov=len(cl & own) / max(1, len(cl)), leak=len((cl & before) - own) / max(1, len(cl))))
def feats(model):
    out = []
    for c, b in zip(C, base):
        v = embed([c['claim'], strip(c['line']), strip(c['before']) if c['before'] else '.'], model)
        e_own, e_bef = cos(v[0], v[1]), (cos(v[0], v[2]) if c['before'] else 0)
        out.append({**b, 'e_own': e_own, 'e_gap': e_own - e_bef})
    return out
GRID = dict(cov=[0, .25, .34, .4, .5, .6], e_own=[0, .45, .5, .55, .6, .65], e_gap=[-1, -.05, 0, .05, .1, .15])
def flag(r, t): return r['cov'] < t[0] or r['e_own'] < t[1] or r['e_gap'] < t[2]
def fit(rows):   # caught minus twice the good ones lost: losing a real claim costs more than letting a bad one through
    return max(itertools.product(*GRID.values()), key=lambda t: sum(flag(r, t) for r in rows if not r['said']) - W * sum(flag(r, t) for r in rows if r["said"]))
W = float(next((a.split("=")[1] for a in sys.argv if a.startswith("--w=")), 2))
sys.argv = [a for a in sys.argv if not a.startswith("--w=")]
models = sys.argv[1:] or ['mxbai-embed-large', 'snowflake-arctic-embed2', 'bge-m3', 'nomic-embed-text', 'qwen3-embedding:0.6b', 'embeddinggemma']
bad, good = sum(not c['said'] for c in C), sum(c['said'] for c in C)
for m in models:
    rows = feats(m); caught = dropped = 0
    for i, r in enumerate(rows):
        t = fit(rows[:i] + rows[i + 1:])
        if flag(r, t): caught += not r['said']; dropped += r['said']
    t = fit(rows)
    print(f"{m:26} left-out: catches {caught}/{bad}, drops {dropped}/{good}   (fitted on all: cover<{t[0]} own<{t[1]} gap<{t[2]}: "
          f"{sum(flag(r, t) for r in rows if not r['said'])}/{bad}, {sum(flag(r, t) for r in rows if r['said'])}/{good})")
