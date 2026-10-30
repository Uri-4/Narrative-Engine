# A blind sheet: each case's lines, then every arm's answer in a shuffled order under a letter; the key apart.
#   python3 tests/fair/talkevents/sheet.py <cases.jsonl> <name> <arm.json>...  -> runs/fair/talkevents/sheets/<name>.{txt,key.json}
import json, sys, random, os
cases, name, arms = sys.argv[1], sys.argv[2], sys.argv[3:]
C = {c['id']: c for c in map(json.loads, open(cases))}
A = {a: {x['id']: x for x in json.load(open(a))} for a in arms}
os.makedirs('runs/fair/talkevents/sheets', exist_ok=True)
rng, key, out = random.Random(name), {}, []
for i, (cid, c) in enumerate(C.items()):
    out.append(f"#{i} {c['move']} · {c['by'].split()[0]} -> {c['to'].split()[0]} · aim: {c['aim']} · step: {c['step']}\n{c['dialogue']}")
    order = [a for a in arms if cid in A[a]]; rng.shuffle(order); key[i] = {}
    for L, a in zip('ABCDEFG', order):
        x = A[a][cid]; key[i][L] = a
        t = x['threat']
        out.append(f"  {L}: {x['happened']} | goal {x['goal']}{' | answer ' + str(x['answer']) if x.get('answer') else ''} | threat: {(t['by'] + ': ' + t['words']) if t else 'none'}")
    out.append('')
open(f'runs/fair/talkevents/sheets/{name}.txt', 'w').write('\n'.join(out))
json.dump({'cases': list(C), 'key': key}, open(f'runs/fair/talkevents/sheets/{name}.key.json', 'w'))
print(len(C), 'cases')
