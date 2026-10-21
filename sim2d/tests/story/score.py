# The story regression suite's score table (Uri, 21 Oct): one column per run, read from runs/<name>.json and runs/<name>.txt.
#   python3 tests/story/score.py t5 t6 t7
# Several seeds, because one run never repeats another: compare the columns of a suite run before and after a change
# (tests/story/suite.sh), not one run against one run.
import json, os, re, sys

JUNK = re.compile(r"^(need to|have to|must|be |all |tell the truth|wait and see|make do|go get some work done)", re.I)
def junk(aim): return len(aim.split()) > 12 or bool(re.search(r"[,;:]", aim)) or bool(JUNK.match(aim))

def score(name):
    d = json.load(open(f'runs/{name}.json'))
    log = open(f'runs/{name}.txt' if os.path.exists(f'runs/{name}.txt') else f'runs/{name}.log').read()
    days = float(d['days'])
    # goals: said out loud, from resolve, from a want (the ✦ lines), and joining a plot (goals met counts each member)
    formed = len(re.findall(r"✦ (?:day \d+ [\d:]+ )?[A-Z].*? (?:resolves to|means to|came to want)", log))
    joined = len(re.findall(r"✦ (?:day \d+ [\d:]+ )?[A-Z].*? joins", log))
    done = d.get('goalsDone', [])
    plots = d.get('plots', [])
    # a plot's most members at any look (members leave, so the end count undersells it)
    most = {}
    for line in re.findall(r"^═ plots .*$", log, re.M):
        for pid, n in re.findall(r"(p\d+) \".*?\" lead .*? · (\d+) with:", line): most[pid] = max(most.get(pid, 0), int(n))
    aims = [p['aim'] for p in plots]
    # the player is "the stranger in the blue cloak" (pcname.js), not Wilfrith Wanderer, the stranger who lives among them (an NPC);
    # and whatever name the player gave (pcname.js: "The stranger in the blue cloak is called X")
    told = {m for c in d['catalogue'] for m in re.findall(r"stranger in the blue cloak is called (\w+)", c['label'])}
    about_pc = [c for c in d['catalogue'] if c['origin']['kind'] != 'player' and re.search(r"blue cloak" + ''.join(f"|\\b{t}\\b" for t in told), c['label'], re.I)]
    # contradictions (the lie rule, Uri 21 Oct, measured only): a claim from someone who knew a villager was dead or driven out,
    # naming them as still about ("is", "will", "still") with no word of their going. A first, rough count: read the examples
    gone = {a['id']: a for a in d['agents'] if a.get('gone')}
    knew = {}   # (speaker, gone id) → when they knew
    for e in d.get('ledger', []):
        if e['kind'] in ('death', 'drive_out'):
            for g in [w for w in e['who'] if w in gone]:
                for k, v in e['known'].items(): knew[(int(k), g)] = min(knew.get((int(k), g), 1e18), v['t'])
    DEAD = re.compile(r"\b(dead|died|death|kill\w*|buried|burial|grave|ghost|gone|driven|drove|left|was|were|had|murder\w*|spirit|no longer|justice)\b", re.I)
    contra = []
    for c in d['catalogue'] + d.get('goneEntries', []):
        o = c['origin']
        if not isinstance(o.get('by'), int) or o.get('kind') == 'plan': continue   # (a plot's own "X is right to…" claims aren't anyone's words)
        for g, a in gone.items():
            t = knew.get((o['by'], g))
            if t is not None and o['t'] > t and re.search(rf"\b{a['name'].split()[0]}\b(?!'s)[ \w']{{0,30}}?\s(is|are|will|still|keeps|now|has been|plans|wants|means to)\b", c['label'], re.I) and not DEAD.search(c['label']):
                contra.append(f"{d['agents'][o['by']]['name'].split()[0]}: {c['label']}")
    SHOW.extend(f'{name}: {x}' for x in contra)
    return {
        'seed / days': f"{d['seed']} / {d['days']}",
        'real minutes a sim day': round(d['secs'] / 60 / days, 1),
        'voiced talks': len(d['talks']),
        'claims born': len(d['catalogue']),
        'goals formed (own)': formed,
        'joined a plot': joined,
        'goals met': sum(1 for g in done if g.get('met')),
        'goals failed': sum(1 for g in done if not g.get('met')),
        'aims refused (not actionable)': len(d.get('unactionable', [])),
        'plots': len(plots),
        'plots of 2+': sum(1 for p in plots if most.get(p['id'], len(p['members'])) >= 2),
        'biggest plot': max([*most.values(), 0]),
        'counter-plots': sum(1 for a in aims if a.startswith('stand against')),
        'plots met': sum(1 for p in plots if (p.get('ended') or {}).get('met')),
        'plots came to nothing': sum(1 for p in plots if (p.get('ended') or {}).get('how') == 'came to nothing'),
        'junk plot aims': sum(1 for a in aims if junk(a) and not a.startswith('stand against')),   # (a counter-plot's aim is long by construction)
        'deeds (attack, drive out, steal)': sum(1 for e in d.get('ledger', []) if e['kind'] in ('attack', 'drive_out', 'steal_grain')),
        'deaths': sum(1 for e in d.get('ledger', []) if e['kind'] in ('death', 'killed', 'killing')),
        'player lines turned claims': sum(1 for c in d['catalogue'] if c['origin']['kind'] == 'player'),
        'claims about the player': len(about_pc),
        'contradictions (rough)': len(contra),
    }

SHOW = []
show = '--show' in sys.argv
runs = [a for a in sys.argv[1:] if a != '--show'] or ['t6']
cols = [score(r) for r in runs]
w = max(len(k) for k in cols[0])
print(' ' * w + ''.join(f'{r:>10}' for r in runs))
for k in cols[0]: print(f'{k:<{w}}' + ''.join(f'{str(c[k]):>10}' for c in cols))
if show: print('\n'.join(SHOW))
