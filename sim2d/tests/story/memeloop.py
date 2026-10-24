#!/usr/bin/env python3
"""The memetic loop and the story it makes, measured from a headless run's file (Uri, 23 Oct: "get the memetic loop working
... we want narrative flow and evolution"). Read-only.

  python3 tests/story/memeloop.py RUN [RUN ...]          (names under runs/, or paths to .json files)
  python3 tests/story/memeloop.py RUN --chronicle        (and what happened in Ashwick, in plain sentences)

The loop, stage by stage, under the evidence model (the one headless runs watch):
  born      memes born a day
  spread    how far the typical meme gets (median and top reach: villagers who heard it, at its best day)
  variation meme families with children; children sharper / softer / variants; the deepest family
  selection does the taste pick what spreads (rank correlation of charge with reach); do the families the player engaged
            with grow more than the rest
  death     memes that died; latent ones lifted by a live family; ones that came back
  turnover  how much the village's ten most-heard memes change from day to day (0: frozen, 1: all new)
  story     plots (2+), their stages, goals met, deeds, deaths, communal beliefs, factions
"""
import json, os, sys, statistics as st
from collections import Counter, defaultdict

def load(name):
    p = name if name.endswith('.json') else f'runs/{name}.json'
    with open(p) as h: return json.load(h)

def spearman(xs, ys):
    if len(xs) < 5: return None
    rank = lambda v: {i: r for r, i in enumerate(sorted(range(len(v)), key=lambda i: v[i]))}
    rx, ry = rank(xs), rank(ys); n = len(xs)
    return 1 - 6 * sum((rx[i] - ry[i]) ** 2 for i in range(n)) / (n * (n * n - 1))

def loop(d):
    days = max(1, len(d.get('daily') or []) or int(d.get('days', 1)))
    ents = {e['id']: e for e in (d.get('goneEntries') or []) + d['catalogue']}
    fam = lambda i: ents.get(i, {}).get('family') or i
    # reach: villagers who heard it, at its best day (evidence)
    reach = defaultdict(int)
    for day in d.get('daily') or []:
        for cid, by in (day.get('holders') or {}).items():
            ev = by.get('evidence') or {}
            reach[cid] = max(reach[cid], ev.get('heard', 0))
    memes = [i for i in ents if not ents[i].get('doubt')]
    r = [reach.get(i, 0) for i in memes]
    kids = [e for e in ents.values() if e.get('family') and e.get('family') != e['id']]
    fams = Counter(fam(e['id']) for e in kids)
    rel = Counter(e.get('rel') or '?' for e in kids)
    charge = d.get('memeCharge') or {}
    both = [i for i in memes if i in charge]
    sel = spearman([charge[i] for i in both], [reach.get(i, 0) for i in both])
    # ...among what spreads by talk only (events reach their witnesses by code: wider, and less charged, in every run L1-L5)
    talk = [i for i in both if (ents[i].get('origin') or {}).get('kind') == 'conversation']
    selt = spearman([charge[i] for i in talk], [reach.get(i, 0) for i in talk])
    att = d.get('attention') or {}
    famsize = Counter(fam(i) for i in memes)
    eng = [famsize[f] for f in att if f in famsize]; rest = [n for f, n in famsize.items() if f not in att]
    lat = d.get('latent') or []
    # turnover: the ten most-heard each day, against the day before
    tops = []
    for day in d.get('daily') or []:
        h = day.get('holders') or {}
        tops.append({c for c, _ in sorted(h.items(), key=lambda x: -(x[1].get('evidence') or {}).get('heard', 0))[:10]})
    turn = [1 - len(a & b) / 10 for a, b in zip(tops, tops[1:])]
    # how near any meme came to being the village's: its best share holding it as their main view (communal: sim.communalShare);
    # dom is that share × all agents ever (catalogue.js), so divide by them (heldBy counted only some: 105-109% in L1-L5)
    n = len(d.get('agents') or []) or 1
    peak = max(((by.get('evidence') or {}).get('dom', 0) / n for day in d.get('daily') or [] for by in (day.get('holders') or {}).values()), default=0)
    plots = d.get('plots') or []
    big = [p for p in plots if len(p.get('members') or {}) >= 2]
    stages = Counter(p.get('status') for p in plots)
    led = d.get('ledger') or []
    kinds = Counter(e['kind'] for e in led)
    return {
        'days': days,
        'born a day': round(len(memes) / days, 1),
        'reach median / top': f"{st.median(r) if r else 0:.0f} / {max(r) if r else 0}",
        'families with children': len(fams),
        'children (sharper/softer/variant)': f"{len(kids)} ({rel.get('sharper', 0)}/{rel.get('softer', 0)}/{rel.get('variant', 0)})",
        'deepest family': max(fams.values()) if fams else 0,
        'taste picks spread (rank corr)': '-' if sel is None else f'{sel:+.2f}',
        '...of talk-born memes': '-' if selt is None else f'{selt:+.2f}',
        'engaged families size vs rest': f"{st.mean(eng):.1f} vs {st.mean(rest):.1f}" if eng and rest else '-',
        'died': d.get('died') or len(d.get('goneEntries') or []),
        'latent (lifted)': f"{sum(1 for c in lat if c['latent'])} ({sum(1 for c in lat if c['latent'] and c['lift'] > 0)})",
        'came back': sum(1 for c in lat if c['returned']),
        'top-10 turnover a day': f"{st.mean(turn):.2f}" if turn else '-',
        'peak main-view share': f'{peak:.0%}',
        'communal': len(d.get('communal') or []),
        'plots (2+) · biggest': f"{len(plots)} ({len(big)}) · {max((len(p.get('members') or {}) for p in plots), default=0)}",
        'plot stages': ' '.join(f'{k}:{v}' for k, v in stages.most_common()),
        'goals met': sum(1 for g in d.get('goalsDone') or [] if g.get('met')),
        'deeds · deaths': f"{sum(kinds[k] for k in ('attack', 'drive out', 'steal', 'threaten'))} · {kinds.get('death', 0)}",
        'factions': len(d.get('factions') or []),
        'player engaged (families)': len(att),
    }

def chronicle(d):
    """what happened, in plain sentences: the events everyone could come to know (ledger, goal level), day by day"""
    names = {a['id']: a['name'] for a in d.get('agents') or []}
    out, seen = [], set()
    for e in d.get('ledger') or []:
        if e.get('level') != 'goal' or e['kind'] in ('setback',): continue
        t = e['text'].strip().rstrip('.')
        if t in seen: continue
        seen.add(t); out.append(f"day {e['t'] // 1440} {e['t'] % 1440 // 60:02d}:00  {t[0].upper() + t[1:]}.")
    for f in d.get('factions') or []:
        out.append(f"(faction {f['id']}: {len(f.get('members') or {})} members, led by {names.get(f.get('leader'), '-')})")
    return out

if __name__ == '__main__':
    runs = [a for a in sys.argv[1:] if not a.startswith('--')]
    cols = [(r, loop(load(r))) for r in runs]
    keys = list(cols[0][1])
    w = max(len(k) for k in keys) + 2
    print(''.join(['', ' ' * w] + [os.path.basename(r).replace('.json', '')[:16].rjust(18) for r, _ in cols]))
    for k in keys: print(k.ljust(w) + ''.join(str(c[k]).rjust(18) for _, c in cols))
    if '--chronicle' in sys.argv:
        for r in runs:
            print(f'\n── {r}'); print('\n'.join(chronicle(load(r))))
