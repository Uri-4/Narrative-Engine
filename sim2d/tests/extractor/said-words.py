# The "did they say it?" check by main words (no model): a claim's main words against the speaker's line and the line
# before it, and a lost or added "not". On said.json.   python3 tests/extractor/said-words.py
import json, re, itertools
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
rows = []
for c in C:
    who = c['line'].split(':')[0]
    cl = main(c['claim']) - {stem(who)}            # the speaker's own name is "I" in their line
    own, before = main(strip(c['line'])), main(strip(c['before'])) if c['before'] else set()
    cov = len(cl & own) / max(1, len(cl))
    leak = len((cl & before) - own) / max(1, len(cl))
    neg = bool(NEG.search(strip(c['line']))) != bool(NEG.search(c['claim']))
    rows.append(dict(said=c['said'], cov=cov, leak=leak, neg=neg, claim=c['claim']))
for r in sorted(rows, key=lambda r: r['cov']):
    print(f"{'   said' if r['said'] else 'UNSAID'}  cover {r['cov']:.2f}  leak {r['leak']:.2f}  {'NEG' if r['neg'] else '   '}  {r['claim'][:70]}")
bad, good = sum(not r['said'] for r in rows), sum(r['said'] for r in rows)
best = []
for t, l, useneg in itertools.product([0, .2, .25, .34, .4, .5], [9, .2, .34, .5], [False, True]):
    flag = lambda r: r['cov'] < t or r['leak'] >= l or (useneg and r['neg'])
    caught = sum(flag(r) for r in rows if not r['said']); dropped = sum(flag(r) for r in rows if r['said'])
    best.append((caught - 2 * dropped, caught, dropped, t, l, useneg))
for b in sorted(best, reverse=True)[:6]: print(f"cover < {b[3]}, leak >= {b[4]}, neg {b[5]}: catches {b[1]}/{bad}, drops {b[2]}/{good}")
