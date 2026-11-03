# D's tally (tests/fair/PLAN.md, 3 Nov): marks "<n><R|W|X>" against the key; per arm right, welded, wrong
import json, collections as C, sys, re
for d in sys.argv[1:]:
  k = json.load(open(f'{d}/key.json')); m = dict((int(a), b) for a, b in re.findall(r'(\d+)([RWX])', open(f'{d}/marks.txt').read()))
  assert set(m) == set(map(int, k)), (d, len(m), len(k))
  t = C.defaultdict(C.Counter)
  for n, c in m.items(): t[k[str(n)]][c] += 1
  print(d); [print(f'  {a:14} right {t[a]["R"]:3}  welded {t[a]["W"]:3}  wrong {t[a]["X"]:3}  of {sum(t[a].values())}') for a in sorted(t)]
