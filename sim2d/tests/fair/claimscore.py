# Unblind claim marks: python3 tests/fair/claimscore.py <key> <marks: "A 1 5 9 ...\nO 3 ..."> ; prints A, O, A-O and talks with an A, per arm
import json, sys, collections
key = json.load(open(sys.argv[1])); M = {}
for line in open(sys.argv[2]):
    if line.strip(): t = line.split(); M.update({int(n): t[0] for n in t[1:]})
c = collections.Counter(); talks = collections.defaultdict(set); tot = collections.Counter()
for x in key:
    tot[x['arm']] += 1; m = M.get(x['n'])
    if m: c[x['arm'], m] += 1
    if m == 'A': talks[x['arm']].add(x['k'])
for a in sorted(tot): print(f"{a}: A {c[a,'A']}/{tot[a]} · O {c[a,'O']} · score {c[a,'A'] - c[a,'O']} · talks with an A {len(talks[a])}")
