# Pull real talks where a speaker says something plan-like out of runs/*.txt, for tests/minds/planread.mjs.
#   python3 tests/minds/harvest-plans.py N > tests/minds/plans.json   (then label "plan": the aim, or null)
import re, glob, json, random, sys
DECLARE = re.compile(r"\b(i'm going to|i am going to|i'll|i will|i mean to|i want to|i intend|i've a mind to|let's|let us|meet me|come with me|join me|we're going to|we will|we'll|i've been meaning to|i aim to)\b", re.I)
cases = []
for f in sorted(glob.glob('runs/[twf]*.txt')):
    txt = open(f).read()
    names = sorted(set(re.findall(r"^── day .*? · (\w+)[^&]*& (\w+)", txt, re.M) and sum(re.findall(r"^── day .*? · (\w+)[^&]*& (\w+)", txt, re.M), ())))
    for block in re.split(r"\n(?=── day )", txt):
        lines = re.findall(r"^   (\w+): (.+)$", block, re.M)
        for who in {w for w, _ in lines}:
            own = [l for w, l in lines if w == who]
            if any(DECLARE.search(l) for l in own): cases.append({'run': f, 'who': who, 'lines': own, 'names': names})
random.seed(7); random.shuffle(cases)
print(json.dumps(cases[:int(sys.argv[1]) if len(sys.argv) > 1 else 50], indent=1))
