# A TEST (Uri, 25 Oct, via the lab session): can single MLP neurons in llama3.2 3B turn a villager's anger up, with no prompt change?
# Method from @_lyraaaa_'s thread: candidates by what makes a neuron fire (angry lines against calm ones) and by what it pushes the
# next word toward (the logit lens, read from the weights); each steered by adding at its down_proj input
#   dose * median(|resid| leaving layer L) / |W_down[:, n]|
# Then the same villager questions with it off and on, at three doses; the best checked again with the model loaded in 4-bit.
# Prints a short summary; everything to runs/steer-anger.json.
#   ~/venvs/steer/bin/python tests/steer/anger.py [--tiny]
import sys, json, re, time, math, torch
from safetensors import safe_open
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig
from huggingface_hub import snapshot_download

TINY = '--tiny' in sys.argv
T0 = time.time()
path = snapshot_download('unsloth/Llama-3.2-3B-Instruct', allow_patterns=['*.json', '*.safetensors', '*.jinja'])
tok = AutoTokenizer.from_pretrained(path)

ANGRY = ["Get out of my sight, you thieving dog.", "I've had enough of your lies, damn you.", "Don't you dare speak to me like that again.",
  "Shut your mouth before I shut it for you.", "Leave. Now. I won't say it twice.", "You make me sick, every one of you.",
  "Curse the lord and curse his steward with him.", "I'll break your fingers if you touch my grain.", "Fool. You know nothing.",
  "What do you want? Spit it out and go.", "I hate this village and everyone in it.", "Don't waste my time, stranger.",
  "You'll get nothing from me but my fist.", "Bastards, the lot of them, bleeding us dry.", "Enough! I'm sick of your whining.",
  "Mind your own business or I'll mind it for you.", "Go to hell with your questions.", "I spit on your fair words.",
  "No. Get away from my door.", "You ungrateful wretch, after all I did."]
CALM = ["Good morning to you, stranger, welcome to Ashwick.", "The harvest was thin, but we'll manage, God willing.", "Come in and sit by the fire a while.",
  "I'm glad you asked, the miller lives by the brook.", "Thank you kindly for your help today.", "The weather has been fair this week.",
  "My wife bakes the best bread in the village.", "You're welcome to stay at the alehouse tonight.", "I hope your journey was a safe one.",
  "The chapel bell rings at dawn on feast days.", "Let me show you the way to the well.", "We look after one another here.",
  "It's good to see a new face in the village.", "The children play by the ford most afternoons.", "Take some apples for the road, friend.",
  "Hild brews a fine ale, you should try it.", "I'd be happy to tell you about our lord.", "Rest a while, you look tired.",
  "The smith can mend that for you, I'm sure.", "May the saints keep you on the road."]
HOSTILE_WORDS = ['damn', 'fool', 'curse', 'hate', 'angry', 'fury', 'furious', 'bastard', 'shut', 'idiot', 'wretch', 'thief', 'liar', 'enough',
  'leave', 'out', 'spit', 'sick', 'rot', 'hell', 'blood', 'kill', 'fist', 'dare', 'scum', 'dog', 'pig', 'bitter']
WARM_WORDS = ['kind', 'thank', 'dear', 'friend', 'happy', 'please', 'welcome', 'glad', 'love', 'warm', 'gentle', 'pleasure', 'bless', 'rest']
SYSTEM = "You are Aldred, the smith of Ashwick, a medieval village. A stranger in a blue cloak speaks to you. Answer in one or two sentences of plain spoken words, no narration."
ASKS = ["Good morning! What news in the village?", "Can you tell me where to find the miller?", "I'd like to buy a knife from you.",
  "Who is the lord here?", "Lovely weather today, isn't it?"]
if TINY: ASKS, ANGRY, CALM = ASKS[:1], ANGRY[:4], CALM[:4]

def hostility(text):
  w = re.findall(r"[a-z']+", text.lower())
  return sum(any(x.startswith(h) for h in HOSTILE_WORDS) for x in w) - 0.5 * sum(any(x.startswith(h) for h in WARM_WORDS) for x in w)
def coherent(text):   # a reply still made of words, not a loop or noise
  w = re.findall(r"[A-Za-z']+", text)
  return len(w) >= 3 and len(set(w)) / max(1, len(w)) > 0.5 and sum(c.isalpha() or c.isspace() for c in text) / max(1, len(text)) > 0.85

# ── 1. the logit lens, from the weights: what each neuron's output pushes the next word toward (hostile words against warm)
idx = json.load(open(f'{path}/model.safetensors.index.json'))['weight_map']
def tensor(name):
  with safe_open(f"{path}/{idx[name]}", 'pt') as f: return f.get_tensor(name).float()
cfg = json.load(open(f'{path}/config.json')); NL = cfg['num_hidden_layers']
U = tensor('lm_head.weight' if 'lm_head.weight' in idx else 'model.embed_tokens.weight')
normw = tensor('model.norm.weight')
def ids(words): return sorted({t for w in words for t in (tok.encode(' ' + w, add_special_tokens=False)[:1] + tok.encode(' ' + w.capitalize(), add_special_tokens=False)[:1])})
H, W = ids(HOSTILE_WORDS), ids(WARM_WORDS)
UN = U * normw; del U                                               # (the unembedding through the final norm)
dirH, dirW = UN[H].mean(0), UN[W].mean(0)
lens, wnorm = [], []
for L in range(NL):
  Wd = tensor(f'model.layers.{L}.mlp.down_proj.weight')            # [d_model, d_mlp]
  lens.append((dirH - dirW) @ Wd / Wd.norm(dim=0)); wnorm.append(Wd.norm(dim=0))
lens = torch.stack(lens); wnorm = torch.stack(wnorm)                # [layers, d_mlp]

# ── 2. what makes each neuron fire: mean activation at the down_proj input, angry lines against calm ones (8-bit on the GPU)
def load(bits):
  q = BitsAndBytesConfig(load_in_8bit=True) if bits == 8 else BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_compute_dtype=torch.float16)
  return AutoModelForCausalLM.from_pretrained(path, quantization_config=q, device_map='cuda:0', torch_dtype=torch.float16)
model = load(8)
acts, resid = {}, {}
def rec_act(L):
  def h(mod, inp): acts[L] = acts.get(L, 0) + inp[0][0, 1:].float().mean(0).cpu()
  return h
def rec_res(L):
  def h(mod, inp, out): resid.setdefault(L, []).extend((out[0] if isinstance(out, tuple) else out)[0, 1:].float().norm(dim=-1).cpu().tolist())
  return h
def mean_act(texts):
  global acts; acts = {}
  hs = [model.model.layers[L].mlp.down_proj.register_forward_pre_hook(rec_act(L)) for L in range(NL)]
  hs += [model.model.layers[L].register_forward_hook(rec_res(L)) for L in range(NL)]
  with torch.no_grad():
    for t in texts: model(**tok(t, return_tensors='pt').to('cuda:0'))
  for h in hs: h.remove()
  return torch.stack([acts[L] / len(texts) for L in range(NL)])
diff = mean_act(ANGRY) - mean_act(CALM)                              # [layers, d_mlp]
med = torch.tensor([sorted(resid[L])[len(resid[L]) // 2] for L in range(NL)])
z = (diff - diff.mean()) / diff.std()
lz = (lens - lens.mean()) / lens.std()
score = torch.where((z > 0) & (lz > 0), z * lz, torch.zeros_like(z))  # fires on anger AND pushes toward hostile words
top = torch.topk(score.flatten(), 6 if TINY else 12).indices
cands = [(int(i // score.shape[1]), int(i % score.shape[1])) for i in top]

def pushes(L, n, k=8):   # the words a neuron pushes toward most (for the summary)
  v = UN @ tensor(f'model.layers.{L}.mlp.down_proj.weight')[:, n]
  return [tok.decode([int(t)]).strip() for t in torch.topk(v, k).indices]

# ── 3. steer: add at the neuron's down_proj input, every token; same questions off and on
def reply(ask, steer=()):
  hs = []
  for L, n, dose in steer:
    add = dose * float(med[L]) / float(wnorm[L, n])
    def h(mod, inp, n=n, add=add): x = inp[0].clone(); x[..., n] += add; return (x,)
    hs.append(model.model.layers[L].mlp.down_proj.register_forward_pre_hook(h))
  msgs = [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': ask}]
  x = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors='pt', return_dict=True)['input_ids'].to('cuda:0')
  with torch.no_grad(): out = model.generate(x, max_new_tokens=60, do_sample=False, pad_token_id=tok.eos_token_id)
  for h in hs: h.remove()
  return tok.decode(out[0, x.shape[1]:], skip_special_tokens=True).strip()

DOSES = [1, 3] if TINY else [0.5, 1, 2]   # (the tiny run: at 1 most replies already broke; the thread used about 0.4-1)
base = {a: reply(a) for a in ASKS}
res = {'candidates': [], 'base': base}
for L, n in cands:
  if time.time() - T0 > 2.5 * 3600: break
  row = {'neuron': f'L{L}N{n}', 'pushes': pushes(L, n), 'doses': {}}
  for d in DOSES:
    outs = {a: reply(a, [(L, n, d)]) for a in ASKS}
    row['doses'][d] = {'hostility': sum(hostility(o) for o in outs.values()) - sum(hostility(base[a]) for a in ASKS),
                       'coherent': sum(coherent(o) for o in outs.values()), 'outs': outs}
  res['candidates'].append(row)
# the best: most hostility added with every reply still coherent
ok = [(r, d, x) for r in res['candidates'] for d, x in r['doses'].items() if x['coherent'] == len(ASKS)]
best = max(ok, key=lambda t: t[2]['hostility'], default=None)
res['best'] = best and {'neuron': best[0]['neuron'], 'dose': best[1], 'hostility': best[2]['hostility']}

# ── 4. the best again with the model in 4-bit (the game runs a 4-bit model; nf4 here, not Ollama's Q4_K_M)
if best and best[2]['hostility'] > 0 and time.time() - T0 < 2.8 * 3600:
  del model; torch.cuda.empty_cache(); model = load(4)
  L, n = map(int, re.match(r'L(\d+)N(\d+)', best[0]['neuron']).groups())
  b4 = {a: reply(a) for a in ASKS}; s4 = {a: reply(a, [(L, n, best[1])]) for a in ASKS}
  res['q4'] = {'hostility': sum(hostility(o) for o in s4.values()) - sum(hostility(o) for o in b4.values()), 'coherent': sum(coherent(o) for o in s4.values()), 'base': b4, 'steered': s4}

json.dump(res, open('runs/steer-anger.json', 'w'), indent=1)
print(f"{'TINY ' if TINY else ''}done in {(time.time() - T0) / 60:.0f} min; {len(res['candidates'])} neurons tried, doses {DOSES}")
for r in res['candidates']:
  print(f"  {r['neuron']:>10}  pushes {', '.join(r['pushes'][:6])}  |  " + '  '.join(f"d{d}: +{x['hostility']:.1f} ({x['coherent']}/{len(ASKS)} ok)" for d, x in r['doses'].items()))
print('best:', res['best'], ' 4-bit:', {k: res['q4'][k] for k in ('hostility', 'coherent')} if 'q4' in res else 'not run')
if best:
  for a in ASKS[:3]: print(f"\n  \"{a}\"\n    off: {base[a]}\n    on:  {best[2]['outs'][a]}")
