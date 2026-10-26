# Unblind the extractor marks (tests/fair/PLAN.md): python3 tests/fair/extractscore.py <dir> <arm json>...
# <dir>/A-marks.txt: the sheet-A numbers of lines worth keeping; <dir>/B-wrong.txt: the sheet-B numbers of wrong claims
import json, sys, os
d, files = sys.argv[1], sys.argv[2:]
A = json.load(open(f'{d}/A-key.json')); worth = {A[int(n)] for n in open(f'{d}/A-marks.txt').read().split()}
B = json.load(open(f'{d}/B-key.json')); wrong = {(B[int(n)]['key'], B[int(n)]['claim']) for n in open(f'{d}/B-wrong.txt').read().split()}
for f in files:
    rows = json.load(open(f)); K = KX = D = W = 0
    for r in rows:
        key = f"{r['src']}|{r['k']}|{r['i']}"
        if r['kept']:
            if (key, r['kept']['claim']) in wrong: W += 1
            elif key in worth: K += 1
            else: KX += 1
        elif key in worth: D += 1
    print(f"{os.path.basename(f)[:-5]}: kept-right {K} · kept, not worth it {KX} · worth it, dropped {D} · wrong {W} · score {K - KX - D - 2 * W} (of {len(worth)} worth keeping)")
