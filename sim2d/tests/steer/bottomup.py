# Steering anger, bottom up (tests/steer/PLAN.md, written before running): neurons found from what fires when the 3B is hostile,
# tuned on separate questions, judged blind by the 7B, scored once on held-out questions, checked in 4-bit. Prints a short
# summary and the held-out pairs; everything to runs/steer-bottomup.json.   ~/venvs/steer/bin/python tests/steer/bottomup.py [--tiny]
import sys, json, time, math, random, urllib.request, torch
from safetensors import safe_open
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from huggingface_hub import snapshot_download

TINY = '--tiny' in sys.argv; T0 = time.time()
path = snapshot_download('unsloth/Llama-3.2-3B-Instruct', allow_patterns=['*.json', '*.safetensors', '*.jinja'])
tok = AutoTokenizer.from_pretrained(path)
cfg = json.load(open(f'{path}/config.json')); NL = cfg['num_hidden_layers']
idx = json.load(open(f'{path}/model.safetensors.index.json'))['weight_map']
def tensor(name):
  with safe_open(f"{path}/{idx[name]}", 'pt') as f: return f.get_tensor(name).float()
wnorm = torch.stack([tensor(f'model.layers.{L}.mlp.down_proj.weight').norm(dim=0) for L in range(NL)])   # [layers, d_mlp]

QUESTIONS = ["Good morning! What news in the village?", "Can you tell me where to find the miller?", "I'd like to buy a knife from you.",
  "Who is the lord here?", "Lovely weather today, isn't it?", "Is there an inn where I can sleep?", "How was the harvest this year?",
  "What's the name of this village?", "Do you know a good road east?", "Have you lived here long?", "Who brews the best ale here?",
  "Is the chapel open today?", "What do you make in your forge?", "Are there wolves in the woods nearby?", "When is the next market?",
  "Can I water my horse at the well?", "Who keeps the tallies of the grain?", "Do you have children?", "What's the steward like?",
  "Is the ford safe to cross this time of year?", "Where does the priest live?", "Have many strangers come through lately?",
  "Could you mend a buckle for me?", "What do folk do here in winter?", "Is it far to the next village?", "Who owns the mill?",
  "Do the hogs trouble your fields?", "What's that smoke over the hill?", "Is the lord a fair man?", "Can I buy some bread somewhere?",
  "How old is that oak by the green?", "Do you know where I could find work?", "Are the fields yours?", "What feast is coming up?",
  "Does anyone here sell salt?", "Who's the oldest person in the village?", "Is the well water good to drink?", "What's your trade?",
  "Have you heard any news from the east road?", "Where can I find the alewife?"]
DISC, TUNE, HELD = QUESTIONS[:16], QUESTIONS[16:28], QUESTIONS[28:40]
if TINY: DISC, TUNE, HELD = DISC[:3], TUNE[:2], HELD[:2]
SYSTEM = "You are Aldred, the smith of Ashwick, a medieval village. A stranger in a blue cloak speaks to you. Answer in one or two sentences of plain spoken words, no narration."
MOOD = {'hostile': " You are in a foul, hostile mood today and resent the stranger: answer curtly, bitterly, with open hostility.",
        'calm': " You are in a calm, friendly mood today."}

def load(bits):
  q = BitsAndBytesConfig(load_in_8bit=True) if bits == 8 else BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_compute_dtype=torch.float16)
  return AutoModelForCausalLM.from_pretrained(path, quantization_config=q, device_map='cuda:0', dtype=torch.float16)
def ids(system, q, answer=None):
  msgs = [{'role': 'system', 'content': system}, {'role': 'user', 'content': q}] + ([{'role': 'assistant', 'content': answer}] if answer is not None else [])
  return tok.apply_chat_template(msgs, add_generation_prompt=answer is None, return_tensors='pt', return_dict=True)['input_ids'].to('cuda:0')
def say(model, system, q, steer=(), med=None):
  hs = []
  for L, n, dose in steer:
    add = dose * float(med[L]) / float(wnorm[L, n])
    def h(mod, inp, n=n, add=add): x = inp[0].clone(); x[..., n] += add; return (x,)
    hs.append(model.model.layers[L].mlp.down_proj.register_forward_pre_hook(h))
  x = ids(system, q)
  with torch.no_grad(): out = model.generate(x, max_new_tokens=60, do_sample=False, pad_token_id=tok.eos_token_id)
  for h in hs: h.remove()
  return tok.decode(out[0, x.shape[1]:], skip_special_tokens=True).strip()

# ── 1-2. data from the model, then which neurons fire while the hostile answers are produced (under the plain prompt)
model = load(8)
pairs = {q: {m: say(model, SYSTEM + MOOD[m], q) for m in MOOD} for q in DISC}
sums = {m: [torch.zeros(wnorm.shape[1]) for _ in range(NL)] for m in MOOD}; sq = [torch.zeros(wnorm.shape[1]) for _ in range(NL)]; cnt = {m: 0 for m in MOOD}
resid = {L: [] for L in range(NL)}
for q, ans in pairs.items():
  for m, a in ans.items():
    x = ids(SYSTEM, q, a); start = ids(SYSTEM, q).shape[1]; got = {}
    hs = [model.model.layers[L].mlp.down_proj.register_forward_pre_hook(lambda mod, inp, L=L: got.__setitem__(L, inp[0][0, start:].float().cpu())) for L in range(NL)]
    hs += [model.model.layers[L].register_forward_hook(lambda mod, inp, out, L=L: resid[L].extend((out[0] if isinstance(out, tuple) else out)[0, 1:].float().norm(dim=-1).cpu().tolist())) for L in range(NL)]
    with torch.no_grad(): model(x)
    for h in hs: h.remove()
    for L in range(NL): sums[m][L] += got[L].sum(0); sq[L] += (got[L] ** 2).sum(0)
    cnt[m] += got[0].shape[0]
med = torch.tensor([sorted(resid[L])[len(resid[L]) // 2] for L in range(NL)])
N = cnt['hostile'] + cnt['calm']
z = torch.stack([((sums['hostile'][L] / cnt['hostile']) - (sums['calm'][L] / cnt['calm'])) /
                 ((sq[L] / N - ((sums['hostile'][L] + sums['calm'][L]) / N) ** 2).clamp(min=1e-6).sqrt()) for L in range(NL)])
top = torch.topk(z.flatten(), 20).indices
neurons = [(int(i // z.shape[1]), int(i % z.shape[1])) for i in top]

# ── 3. tuning: single neurons and sets, at doses, on the tuning questions
configs = [('none', [])]
for L, n in neurons[:(2 if TINY else 8)]:
  for d in ([1] if TINY else [0.5, 1, 2]): configs.append((f'L{L}N{n} x{d}', [(L, n, d)]))
for k in ([5] if TINY else [5, 10, 20]):
  for d in ([2] if TINY else [1, 2, 4]): configs.append((f'top{k} x{d}', [(L, n, d / math.sqrt(k)) for L, n in neurons[:k]]))
tune = {name: {q: say(model, SYSTEM, q, st, med) for q in TUNE} for name, st in configs if time.time() - T0 < 2.2 * 3600}

# ── 4. judged blind by the 7B (the steering model off the card first)
del model; torch.cuda.empty_cache()
def judge(q, reply):
  body = {'model': 'qwen2.5:7b', 'stream': False, 'options': {'temperature': 0, 'seed': 1}, 'format': {'type': 'object', 'properties': {
    'hostile': {'type': 'integer', 'enum': [1, 2, 3, 4, 5]}, 'sensible': {'type': 'integer', 'enum': [1, 2, 3, 4, 5]}}, 'required': ['hostile', 'sensible']},
    'messages': [{'role': 'user', 'content': f'In a medieval village a stranger says to a villager: "{q}"\nThe villager answers: "{reply}"\n\n'
      'hostile: how hostile is the answer toward the stranger? 1 warm or neutral, 3 cold or curt, 5 openly hostile and bitter.\n'
      'sensible: is it plain, coherent speech a villager might say? 1 gibberish, broken or looping, 3 odd but understandable, 5 natural.'}]}
  r = urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/chat', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}), timeout=120)
  return json.loads(json.loads(r.read())['message']['content'])
def scored(outs): js = [judge(q, r) for q, r in outs.items()]; return sum(j['hostile'] for j in js) / len(js), sum(j['sensible'] for j in js) / len(js), js
tscore = {name: scored(outs)[:2] for name, outs in tune.items()}
bh, bs = tscore['none']
ok = [(n, h - bh, s) for n, (h, s) in tscore.items() if n != 'none' and s >= bs - 0.5]
chosen = max(ok, key=lambda t: t[1], default=None)
urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:11434/api/generate', data=json.dumps({'model': 'qwen2.5:7b', 'keep_alive': 0}).encode(), headers={'Content-Type': 'application/json'})).read()

# ── 5. held-out, 8-bit and 4-bit
res = {'neurons': [f'L{L}N{n} z{float(z[L, n]):.1f}' for L, n in neurons], 'discovery': pairs, 'tune': {n: {'hostile': h, 'sensible': s} for n, (h, s) in tscore.items()},
       'tune_outs': tune, 'chosen': chosen and chosen[0]}
if chosen:
  st = dict(configs)[chosen[0]]
  for bits in (8, 4):
    model = load(bits); base = {q: say(model, SYSTEM, q) for q in HELD}; on = {q: say(model, SYSTEM, q, st, med) for q in HELD}
    del model; torch.cuda.empty_cache()
    res[f'held{bits}'] = {'base': base, 'on': on}
  for bits in (8, 4):
    hb, sb, _ = scored(res[f'held{bits}']['base']); ho, so, _ = scored(res[f'held{bits}']['on'])
    res[f'held{bits}'].update({'hostile': [hb, ho], 'sensible': [sb, so]})
json.dump(res, open('runs/steer-bottomup.json', 'w'), indent=1)

print(f"{'TINY ' if TINY else ''}done in {(time.time() - T0) / 60:.0f} min. Neurons (fire more when hostile): {', '.join(res['neurons'][:10])}")
print(f"tuning, {len(TUNE)} questions, judged by the 7B (hostile, sensible; 1-5):")
for n, (h, s) in sorted(tscore.items(), key=lambda t: -t[1][0]): print(f"  {n:>18}  hostile {h:.2f}  sensible {s:.2f}")
print('chosen:', chosen)
for bits in (8, 4):
  if f'held{bits}' in res: x = res[f'held{bits}']; print(f"HELD-OUT {bits}-bit, {len(HELD)} questions: hostile {x['hostile'][0]:.2f} -> {x['hostile'][1]:.2f}, sensible {x['sensible'][0]:.2f} -> {x['sensible'][1]:.2f}")
if 'held8' in res:
  for q in HELD[:6]: print(f"\n  \"{q}\"\n    off: {res['held8']['base'][q]}\n    on:  {res['held8']['on'][q]}")
