# The quote method's claims (runs/methods-quote.txt) against the words each was quoted from, by embedding (Uri, 21 Oct: the
# model rewords, then compare the original and the meme). Labels by Claude, one rule: the claim says what the quoted words say.
#   python3 -I tests/extractor/quote-embed.py [model…]
import re, json, sys, math, urllib.request
BAD = {('7',1),('15',1),('15',2),('15',4),('21',3),('22',2),('22',3),('23',1),('23',2),('34',3),('34',4),('36',1),('36',2),
       ('6',1),('14',1),('33',1),('40',4),('46',1),('edric',1),('edric',2)}
rows, talk, seen = [], None, {}
for l in open('runs/methods-quote.txt'):
    m = re.match(r'^── (\S+)', l)
    if m: talk = m[1]; continue
    m = re.match(r'^  quote\s+(\d+)\. (?:\[dropped: ([^\]]+)\] )?(.+?)   ← "(.+)"$', l.rstrip())
    if not m: continue
    k = (talk, int(m[1])); seen[k] = seen.get(k, 0) + 1
    if seen[k] > 1: continue                     # (a line numbered twice: the first only)
    rows.append(dict(id=k, dropped=m[2], claim=m[3], quote=m[4], good=k not in BAD))
def embed(texts, model):
    r = urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/embed', json.dumps({'model': model, 'input': texts}).encode(), {'Content-Type': 'application/json'}), timeout=120)
    return json.load(r)['embeddings']
cos = lambda a, b: sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))
NEG = re.compile(r"\b(not|no|never|nothing|none|nobody|cannot|nor)\b|n't\b", re.I)
for model in sys.argv[1:] or ['mxbai-embed-large', 'bge-m3']:
    for r in rows:
        v = embed([r['quote'], r['claim']], model); r['sim'] = cos(*v)
    print(f'== {model}  ({sum(r["good"] for r in rows)} good, {sum(not r["good"] for r in rows)} bad)')
    for r in sorted(rows, key=lambda r: r['sim']):
        print(f"{'  good' if r['good'] else '   BAD'} {r['sim']:.2f}  {('[' + r['dropped'] + '] ') if r['dropped'] else ''}{r['claim'][:70]}")
    q = lambda r: r['quote'].rstrip().endswith('?')
    for bar in (0.6, 0.65, 0.7, 0.75, 0.8):
        flag = lambda r: r['sim'] < bar or q(r)
        print(f"  bar {bar} + question rule: drops {sum(flag(r) for r in rows if not r['good'])}/{sum(not r['good'] for r in rows)} bad, "
              f"{sum(flag(r) for r in rows if r['good'])}/{sum(r['good'] for r in rows)} good")
    old = lambda r: bool(r['dropped'])
    print(f"  (the word checks as run: drop {sum(old(r) for r in rows if not r['good'])} bad, {sum(old(r) for r in rows if r['good'])} good)")

# ── the "not" check in code (Uri, 21 Oct): an added not, a lost not, doubt kept as doubt; phrases that only look negative
FAKE = re.compile(r"\b(might be right|may be right|not just|not only|nothing compared|not surprising|no wonder|no more than|more often than not)\b", re.I)
DOUBT_Q = re.compile(r"\b(not so sure|not sure|don'?t recall|do not recall|don'?t know if|do not know if|don'?t think|do not think|doubt|might|maybe|what if|if anyone|i wonder|perhaps)\b", re.I)
DOUBT_C = re.compile(r"\b(not sure|unsure|doubts?|does not know|doesn'?t know|does not recall|doesn'?t recall|does not think|may|might|maybe|wonders?|possibl[ey]|perhaps|suspects?|thinks?|believes?)\b", re.I)
NEGW = re.compile(r"\b(not|no|never|nothing|none|nobody|cannot|nor|doubts?|denies|hardly)\b|n't\b", re.I)
STOPW = set("the a an and or but of to in on at by for with from as is are was were be been has have had do does did will would that this it he she they his her their him them i we you our us my your there what who".split())
def words(t): return {w.lower().rstrip('s') for w in re.findall(r"[A-Za-z]+", t) if len(w) > 2 and w.lower() not in STOPW}
def negs(t): return bool(NEGW.search(FAKE.sub(' ', t)))
def notcheck(q, c):
    qn, cn = FAKE.sub(' ', q), FAKE.sub(' ', c)
    # a doubt counts in the part of the quote the claim comes from; a bare one ("but I'm not so sure") counts for all of it
    if not DOUBT_C.search(cn):
        for part in re.split(r",|;| - |\u2014|\bbut\b", qn):
            if DOUBT_Q.search(part) and (len(words(part) & words(cn)) >= 2 or len(words(DOUBT_Q.sub(' ', part))) <= 1): return 'doubt made certain'
    if negs(cn) and not negs(qn): return 'a not added'
    if not negs(cn):
        for part in re.split(r",|;| - |—|\bbut\b", qn):
            if negs(part) and len(words(part) & words(cn)) >= 2: return 'a not lost'
    return None
q = lambda r: r['quote'].rstrip().endswith('?')
for r in rows: r['nc'] = notcheck(r['quote'], r['claim'])
print('\n== the not check alone')
for r in rows:
    if r['nc']: print(f"{'  good' if r['good'] else '   BAD'}  [{r['nc']}] {r['claim'][:70]}  ← {r['quote'][:70]}")
print(f"  drops {sum(bool(r['nc']) for r in rows if not r['good'])}/20 bad, {sum(bool(r['nc']) for r in rows if r['good'])}/55 good")
for bar in (0.55, 0.6, 0.65):
    flag = lambda r: r['sim'] < bar or q(r) or bool(r['nc'])
    print(f"mxbai {bar} + question + not check: drops {sum(flag(r) for r in rows if not r['good'])}/20 bad, {sum(flag(r) for r in rows if r['good'])}/55 good")
    for r in rows:
        if not r['good'] and not flag(r): print(f"    still through: {r['claim'][:70]}  ← {r['quote'][:70]}")
