# Blind sheets for the extractor test (tests/fair/PLAN.md): A, every line once (worth keeping?), arm unseen; B, every kept claim of
# every arm, shuffled, the same (line, claim) once (right or wrong?). Keys apart.  python3 tests/fair/extractsheet.py <dir> <arm json>...
import json, random, sys, os
d, files = sys.argv[1], sys.argv[2:]
arms = {os.path.basename(f)[:-5]: json.load(open(f)) for f in files}
lines = {}; claims = {}
for a, rows in arms.items():
    for r in rows:
        key = f"{r['src']}|{r['k']}|{r['i']}"; lines[key] = r['line']
        if r['kept']: claims.setdefault((key, r['kept']['claim']), {'quote': r['kept']['quote'], 'arms': []})['arms'].append(a)
L = list(lines.items()); random.Random(7).shuffle(L)
C = list(claims.items()); random.Random(8).shuffle(C)
open(f'{d}/A-sheet.txt', 'w').write('\n'.join(f'#{n} {l}' for n, (k, l) in enumerate(L)) + '\n')
json.dump([k for k, _ in L], open(f'{d}/A-key.json', 'w'))
open(f'{d}/B-sheet.txt', 'w').write('\n'.join(f'#{n} LINE: {lines[k]}\n    CLAIM: {c}' for n, ((k, c), _) in enumerate(C)) + '\n')
json.dump([{'key': k, 'claim': c, **v} for (k, c), v in C], open(f'{d}/B-key.json', 'w'))
print(len(L), 'lines;', len(C), 'distinct claims')
