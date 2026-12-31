// Run the village with LLM-voiced conversations that can give birth to new beliefs.
//   node births-headless.js [--days=10] [--seed=1] [--chance=0.05] [--strength=1.5] [--out=name] [--quiet]
//                           [--replay=runs/x.json]  [--cool=ms]  [--blank]  [--<model>.<param>=value ...]
// --cool pauses between voiced conversations so a laptop GPU can shed heat on long runs.
// --replay re-injects a recorded run's births and reinventions at the same sim minutes, with no LLM,
// so spread settings can be compared on identical births in seconds. Model params, e.g.
// --evidence.sharpness=1 --mog.floor=0.3. Needs Ollama on :11434 unless replaying.
const STANDING = await import('./src/standing.js'), MINDS_FOR_LOG = await import('./src/minds.js');
import * as HEARD_ from './src/heard.js';
import { P4B, setVoice } from './src/prompts4b.js';
import { TALK } from './src/talkevents.js';
import { fromOldIds } from './src/playerid.js';
import { Sim, defaultParams } from './src/sim.js';
import { SCENARIO, BLANK, EMPTY, EMPTY_RICH, LORE_RICH, LORE_SMALL } from './src/scenario.js';
import { Catalogue } from './src/catalogue.js';
import { BIRTH, aboutSelf, voice, wantsVoice, voiceOdds, capture, settleFamilies } from './src/births.js';
import { makeBudget, offer, draw, due as drawDue, report as budgetReport } from './src/budget.js';
import { appointmentLook, registerGatherDeed } from './src/appointments.js';
import { GOODS, setupGoods, registerGoodsDeeds } from './src/goods.js';
import { MIND, updateMinds, goalPull, runPlans } from './src/minds.js';
import { MEME } from './src/memes.js';
import { FOOD, setupFood, registerFoodDeeds, villageMeter } from './src/food.js';
import { setupProperty } from './src/property.js';
import { commonText, LEDGER } from './src/ledger.js';
import { WORLD, createWorld } from './src/world/world.js';
import { AUTH, registerAuthority, powersText } from './src/authority.js';
import { LOOKUP } from './src/lookup.js';
import { CHATSTYLE } from './src/chat.js';
import { describeDisposition } from './src/dispositions.js';
import { makeRng, hashSeed } from './src/rng.js';
import { MOVE } from './src/village.js';
import { LLM } from './src/llm.js';
import { attentionOf } from './src/memes.js';
import { FOND } from './src/fondness.js';
import { playTurn, yourStories } from './src/play.js';
import { CURIOUS } from './src/curiosity.js';
import { DREAM } from './src/dreams.js';
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, renameSync } from 'fs';
import { execSync } from 'child_process';
import { homedir } from 'os';
import { basename, resolve } from 'path';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v = 'true'] = a.replace(/^--/, '').split('='); return [k, v]; }));
// a number from a flag: a bare --salience is 1 (it was Number('true'): NaN, and with every question's weight NaN rng.weighted
// gave the last question every time: every meeting of every run with a bare --salience talked of the newest question only)
const N = v => { if (v == null) return NaN; const x = v === 'true' ? 1 : Number(v); if (Number.isNaN(x)) throw new Error(`not a number: ${v}`); return x; };   // (not given: NaN, as before, for `|| default`)
const days = N(args.days || 10), seed = N(args.seed || 1), quiet = 'quiet' in args;
if (args.chance) BIRTH.chance = N(args.chance);
if (args.strength) BIRTH.inventorStrength = N(args.strength);
if (args.self) BIRTH.selfStrength = N(args.self);
if (args.dup) BIRTH.dupOverlap = N(args.dup);
if (args.nudge) BIRTH.nudge = args.nudge !== 'false';
if (args['nudge-share'] != null) MIND.nudgeShare = N(args['nudge-share']);   // (minds.js)
if (args['nudge-drive'] != null) MIND.nudgeDrive = N(args['nudge-drive']);
if (args['aim-severity'] != null) MIND.aimSeverity = N(args['aim-severity']);   // --aim-severity=-1: every belief may get an aim (the old way)
if (args['nudge-conviction'] != null) MIND.nudgeConviction = N(args['nudge-conviction']);
if (args.blind) BIRTH.blind = args.blind !== 'false';
if (args.judge) BIRTH.judge = args.judge !== 'false';
if (args['gist-style']) BIRTH.gistStyle = args['gist-style'];   // faithful | plain | edgy
if ('hearsay' in args) BIRTH.hearsay = true;
if ('thoughts' in args) BIRTH.thoughts = true;
if ('hear-said' in args) BIRTH.hearSaid = true;
if ('quote' in args) BIRTH.quote = args.quote !== 'false';   // the extractor quotes the words, code checks the claim against them
if (args['claim-prompt']) BIRTH.claimPrompt = args['claim-prompt'];   // 'plain' (default), 'whole' (statements only, checked against the whole line), 'capped'
// --noteworthy: the most noteworthy events a villager knows go in their prompt, not the newest (ledger.js); --ab: each talk voiced
// again the other way, beside it (births.js BIRTH.ab; tests/talk/ab.py reads them)
if ('noteworthy' in args) LEDGER.noteworthy = args.noteworthy !== 'false';
const abMode = () => args.ab === 'retell' || args.ab === 'turns' || String(args.ab).startsWith('voice:') ? args.ab : args.ab !== 'false';   // (--ab=voice:<model>: voiced again by that model)
if ('ab' in args) BIRTH.ab = abMode();
if (args.turns) BIRTH.turns = args.turns === 'one' ? 'one-shot' : args.turns;   // --turns=one-shot: one call writes the whole talk (births.js PROMPTS.dialogue)
// --retell: what a speaker passes on is what they hold, told their way, never against what they know (retell.js)
if ('retell' in args) BIRTH.retell = args.retell !== 'false';   // (--ab-from=N: only from sim day N, when there's something in the ledger to tell)
if ('director' in args) BIRTH.director = true;
if (args.lines) BIRTH.lines = N(args.lines);
if (args.side === 'false') BIRTH.side = false;
if (args['judge-model']) LLM.judgeModel = args['judge-model'];   // e.g. qwen2.5:7b for extraction and checks
if (args['embed-gpu']) LLM.embedCpu = false;   // embeddings on the card, the old way (llm.js)
// (2 Nov) 'auto' puts embeddings on the CPU whenever another model is loaded, to spare a 6 GB card; on a pod's 24 GB card that made
// every embedding ~25 s (the voice test's 2 days took 8 h). A card of 12 GB or more keeps them on the card. --embed-cpu forces the CPU
if ('embed-cpu' in args) LLM.embedCpu = true;
else if (LLM.embedCpu === 'auto') { try { const mb = Math.max(...execSync('nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits', { timeout: 5000 }).toString().trim().split('\n').map(Number)); if (mb >= 12000) LLM.embedCpu = false; } catch {} }
if (args.affinity != null) LLM.affinityS = N(args.affinity);   // 0: calls in arrival order whatever the model, the old way (llm.js)
if (args['voice-model']) LLM.voiceModel = args['voice-model'];   // --voice-model=qwen3.5:4b: the talk voiced by the 4B on its own prompt and sampling (prompts4b.js); extraction stays
if (LLM.voiceModel && P4B.on(LLM.voiceModel)) setVoice(LLM, BIRTH, '4b');   // (the same switch as the lab's)
if (args.model) LLM.model = args.model;   // --model=<m>: the model for all the 3B's work (voicing, extraction, the small checks); the planner stays MIND.planModel
if (args['chat-style']) CHATSTYLE.v = args['chat-style'];   // --chat-style=q: the player-chat prompt written for qwen3.5 (chat.js)
// --hunger=false: no news hunger (memes.js MEME.hunger); --own-judge: one story or two is each holder's own judgement (MEME.ownJudge, a test)
if (args.hunger === 'false') MEME.hunger.on = false;
if (args["story-cap"] === "false") MEME.cap.on = false;   // --story-cap=false: no size cap on a story by the day it was born (memes.js MEME.cap, Uri 6 Dec)
if (args.fatigue === "false") MEME.fatigue.on = false;   // --fatigue=false: no fatigue for stories that lead to nothing (memes.js MEME.fatigue, Uri 6 Dec)
// --meme=attention:0.25,novelty:2,dieDays:2,fatigue.half:20: set memes.js MEME values for an arm of a sweep (numbers only)
if (args.meme) for (const kv of String(args.meme).split(",")) { const [k, v] = kv.split(":"), path = k.split("."), last = path.pop(), o = path.reduce((x, p) => x[p], MEME); if (typeof o[last] !== "number") throw new Error("--meme: no number MEME." + k); o[last] = Number(v); }
if ('own-judge' in args) MEME.ownJudge = args['own-judge'] !== 'false';
if (args.lineage === 'false') MEME.lineage.on = false;
if (args.dissonance !== undefined) MEME.lineage.dissonance = N(args.dissonance);   // --dissonance=0: as before 26 Oct (memes.js lineage)
if (args['front-by']) MEME.frontBy = args['front-by'];
// talk events (talkevents.js): --talk-news=words|sentence (what a talk step's news carries), --talk-join (convince's yes/no by the reader),
// --talk-target (the one a step was aimed at asked what they mean to do about it); --talk-events=words: all three, the news as words
if (args['talk-events']) { TALK.news = args['talk-events'] === 'true' ? 'words' : args['talk-events']; TALK.join = TALK.toTarget = true; }
if (args['talk-news']) TALK.news = args['talk-news'] === 'false' ? null : args['talk-news'];
if ('talk-join' in args) TALK.join = args['talk-join'] !== 'false';
if ('talk-target' in args) TALK.toTarget = args['talk-target'] !== 'false';
if (args.lookup === 'false') LOOKUP.on = false;   // --lookup=false: what they know as blocks, not looked up (lookup.js)
if (args['aim-prompt']) MIND.aimPrompt = args['aim-prompt'] === 'old' ? null : args['aim-prompt'];   // --aim-prompt=r2|s1|old (prompts-aims.js)
if (args['group-ask'] === 'none') P4B.personal = null;   // the 4B's own personal-goal ask (prompts4b-group.js) off: the sim's question
if (args['held-max']) BIRTH.heldMax = N(args['held-max']);   // (a TEST) at most this many views of each villager in a talk prompt
if ('plan-reason' in args) MIND.planReason = true;   // (minds.js: the free planner's reason sentence, off since 7 Nov for speed)
if (args['read-blade'] === 'false') MIND.readBlade = false;   // (minds.js: the step reader as it was before 10 Nov, for comparing)
if (args["read-knife"] === "false") MIND.readKnife = false;   // (minds.js: the blade asked inside the read, as before 6 Dec)
if ('obj-compact' in args) MIND.objCompact = args['obj-compact'] !== 'false';   // (minds.js: planObjective under short field names, off by default)
if (args['talk-over-own']) MIND.talkOverOwn = true;   // (a TEST, Uri's fork (a)) a group aim said aloud takes no margin over an aim of one's own
if (args['ask-all'] === 'false') { MIND.personalAsk = 6; MIND.personalBusy = false; }   // --ask-all=false: the personal-goal ask as before B (6 a look, only those with no goal)
if (args.personal === 'false') MIND.personal = false;   // (minds.js: the thread way, one aim per widely held belief)   // (memes.js lineage: family = lineage + stance, the egregore)
// --makers-sampling=<model>: that model with its maker's recommended sampling (qwen3.5's for non-thinking use; tests/fair/PLAN.md)
if (args['makers-sampling']) LLM.sampleFor = { [args['makers-sampling']]: { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } };
// --cache=FILE: model answers kept on disk across runs (llm.js LLM.cache): a rerun of the same seed, or an A/B arm, answers what
// it asks again from it; --cache=false: none kept, not even within the run. Embeddings as float32 (what the model gives)
if (args.cache === 'false') LLM.cache = null;
else if (args.cache) {
  const f = args.cache, enc = v => typeof v === 'string' ? { v } : { e: Buffer.from(new Float32Array(v).buffer).toString('base64') };
  try { for (const l of readFileSync(f, 'utf8').split('\n')) if (l) { const x = JSON.parse(l); LLM.cache.set(x.k, x.e != null ? Array.from(new Float32Array(new Uint8Array(Buffer.from(x.e, 'base64')).buffer)) : x.v); } } catch {}
  LLM.cacheMax = Infinity;
  LLM.onKeep = (k, v) => appendFileSync(f, JSON.stringify({ k, ...enc(v) }) + '\n');
}
if (args['llm-parallel']) LLM.parallel = N(args['llm-parallel']);   // calls in flight at once (for an Ollama with OLLAMA_NUM_PARALLEL > 1)
if (args['llm-url']) LLM.url = args['llm-url'];
if (args.llama) LLM.llama = args.llama;   // (6 Nov: model calls to a llama-server, which writes several answers at once; embeddings stay on Ollama: llm.js LLM.llama)
if (args['embed-url']) LLM.embedUrl = args['embed-url'];   // (the embedder on another server: several model servers on one pod card)   // another model server (tests: a stand-in)
// (to compare against the old checks: --gossip-check=true --same-judge=true --dup-embed=none)
if (args['gossip-check'] !== undefined) BIRTH.gossipCheck = args['gossip-check'] !== 'false';
if (args['same-judge'] !== undefined) BIRTH.sameJudge = args['same-judge'] !== 'false';
if (args['met-pin'] !== undefined) MEME.metPin = N(args['met-pin']);   // days the stranger's talk stays in a listener's forefront (0: off)
for (const [k, v] of Object.entries(args)) if (k.startsWith('meme.')) {   // --meme.<knob>=value, --meme.front.base=1 (memes.js MEME)
  const path = k.split('.').slice(1), last = path.pop(), at = path.reduce((o, p) => o?.[p], MEME);
  if (at && last in at) at[last] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
}
if (args.pace !== undefined) MOVE.pace = N(args.pace);   // --pace=1: everyone walks as in all runs before 24 Oct (village.js MOVE)
if (args['dup-embed'] !== undefined) BIRTH.dupEmbed = args['dup-embed'] === 'none' ? null : args['dup-embed'];   // the embedding model for same-meme checks (none: off)
if (args.gist === 'false') BIRTH.gist = false;
if ('refined' in args) BIRTH.nudge = BIRTH.blind = true;
const params = defaultParams();
for (const [k, v] of Object.entries(args)) {
  const [m, p] = k.split('.');
  if (m === 'meme') continue;   // (--meme.<knob>, above)
  if (p && params[m]?.[p]) params[m][p].value = Number(v);
  else if (p) throw new Error(`unknown param ${k}`);
}

// --blank: no starting claims, everything has to come out of conversation
const sim = new Sim({ seed, scenario: 'lore-small' in args ? LORE_SMALL : 'lore' in args ? LORE_RICH : 'rich' in args ? EMPTY_RICH : 'empty' in args ? EMPTY : 'blank' in args ? BLANK : SCENARIO, params, rngSalt: args.salt || '',
  pop: { households: N(args.households) || 0, adults: N(args.adults) || 0, ...(args.kids !== undefined ? { kids: N(args.kids) } : {}) } });   // --kids=0: no children (small sims)   // --households=N --adults=N
// --case-log: the facts of each talk and plan prompt (births.js dialogueFacts, minds.js planFreeFacts) to runs/<out>-cases.jsonl,
// the cases the 4B's own prompts are tuned on (tests/fair/PLAN.md, 26 Oct)
if ('case-log' in args) sim.caseLog = [];
if (args.exitDays !== undefined) sim.exitDays = N(args.exitDays);   // 0 = beliefs never leave
if ('plan-log' in args) sim.planCalls = [];   // (--plan-log: every planner call, saved with what came of it: savePlans)
if (args.communal !== undefined) sim.communalShare = N(args.communal);   // share of villagers that makes a belief communal
const cat = new Catalogue(sim);
sim.lens = BIRTH.lens;   // communal beliefs are judged under the rule the villagers are voiced from
if (args.salience) sim.salience = args.salience === 'true' ? 2 : N(args.salience);   // (bare: 2, tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 1)   // talk about what's on your mind (sim.chooseTopic)
const rng = makeRng(hashSeed(seed, 'births'));
// --minds: moods, goals and plotlines (src/minds.js)
if ('minds' in args) { MIND.on = true; sim.extraPull = (a, t) => goalPull(sim, a, t); }
if ('viable' in args) MIND.viable = args.viable !== 'false';   // --viable: goals that got nowhere and have little support coast (MIND.viable)
if (args.aggression !== undefined) WORLD.aggression = N(args.aggression);   // creatures' temper (WORLD.aggression)
if (args['pc-weight'] !== undefined) MIND.pcWeight = N(args['pc-weight']);   // the player's narrative weight (MIND.pcWeight)
if (args['kin-hear'] !== undefined) MIND.kinHear = args['kin-hear'] !== 'false';   // --kin-hear=false: kin learn of a death or harm by talk, like anyone
// --world: bodies, creatures, deeds, births and deaths (src/world/world.js); needs --minds for deeds to be planned
if ('world' in args) { WORLD.on = true; sim.world = createWorld(sim); }
if (args.play) sim.hasPlayer = true;   // (curiosity.js: villagers may come up to you, and plan to)
if (args.curious === 'false') CURIOUS.on = false;   // --curious=false: no one comes up to you (the old way)
if (args.dreams === 'false') DREAM.on = false;   // --dreams=false: no ambitions dreamed (dreams.js)
// --auth=false: no bladepoint and no powers (authority.js; on with the world)
if ('auth' in args) AUTH.on = args.auth !== 'false';
if (args.acting === 'false') MIND.acting = false;   // --acting=false: no acting stage for plots (minds.js planActs)
// --food: grain stores, eating, the food-rent, hunger (src/food.js; --martinmas=N to bring the rent day near, for testing)
if ('food' in args) { FOOD.on = true; if (args.martinmas) FOOD.martinmas = N(args.martinmas); if (args['food-scale']) FOOD.scale = N(args['food-scale']); setupFood(sim); registerFoodDeeds(); }
// property (src/property.js): the steward's book, coin, purses; with the food (a household's store holds its coin); --property=false: none
if ('food' in args && args.property !== 'false') setupProperty(sim);
if ('food' in args && args.goods !== 'false') { setupGoods(sim); registerGoodsDeeds(); registerGatherDeed(); } else GOODS.on = false;   // (12 Nov, goods.js: meat, giving; appointments.js: a gathering called. --goods=false: neither)
if (WORLD.on) registerAuthority(sim);
sim.cat = cat;   // (deeds and deaths are news: minds.js deedDone, world.js)
let ledgerSeen = 0;
const TALKS = new Set(['convince', 'ask', 'confront', 'tell', 'question']);
const name = i => i === 'player' ? 'you (the player)' : sim.agents[i]?.name ?? String(i);   // (the player's claims, settled later, are by 'player')
const feed = [];   // the newest lines of the log, for the live map (live.html)
const log = (...a) => { const l = a.join(' '); if (l.trim()) { feed.push(l); if (feed.length > 60) feed.shift(); } if (!quiet) console.log(...a); };
const queue = [];

// replay: births and reinventions from a recorded run, keyed by sim minute
// --replay-until=N (a fertile start): replay only to sim day N, then go live (talk voiced, minds and plots on) from there, so a
// test skips the days every run spends growing a village. Record day 0 once per seed with the code it should start from
let replay = args.replay && fromOldIds(JSON.parse(readFileSync(args.replay, 'utf8')));   // (runs saved with the old player id: playerid.js)
const replayUntil = args['replay-until'] != null ? N(args['replay-until']) * 1440 : Infinity;
const due = new Map();
if (replay) {
  // --nodup replays births only; --restated-fix skips reinventions by someone who already held the claim
  // a talk holds several candidates now (older runs: one, as r.candidate)
  for (const r of replay.talks) for (const c of r.candidates || (r.candidate ? [{ ...r.candidate, outcome: r.outcome, claim: r.claim }] : []))
    if (c.outcome === 'born' || (c.outcome === 'duplicate' && !('nodup' in args))) {
      if (r.t >= replayUntil) continue;
      const list = due.get(r.t) || []; list.push(c); due.set(r.t, list);
    }
}
// --budget=auto (BUDGET.perDay: the lab's 16-minute game day) or --budget=SECONDS of GPU time a game day: the voicing budget
// (src/budget.js), as in the lab: step meetings always voiced, the rest drawn by lottery while the bucket has room; the clock still
// waits for the model here, but only for what the budget chose. --bucket-hours=, --budget-pick=lottery|top, --draw-every=.
// No flag: every talk wantsVoice picks is voiced, as before
const budget = args.budget ? makeBudget(sim, { ...(args.budget !== 'auto' && args.budget !== 'true' ? { perDay: N(args.budget) } : {}),
  ...(args['bucket-hours'] ? { bucketHours: N(args['bucket-hours']) } : {}), ...(args['budget-pick'] ? { pick: args['budget-pick'] } : {}),
  ...(args['draw-every'] ? { drawEvery: N(args['draw-every']) } : {}) }) : null;
const budgetRng = makeRng(hashSeed(seed, 'budget'));
if (!replay || replayUntil < Infinity) sim.onEncounter = e => {
  if (replay) return;
  if (budget) { const v = voiceOdds(sim, e); if (v.p > 0 || v.must) { const c = capture(sim, e); if ('timing' in args) c.trace = []; offer(budget, sim.t, c, v); } return; }
  if (wantsVoice(sim, e, rng)) { if ('timing' in args) e.trace = []; queue.push(e); } };
// --timing: where a voiced conversation's seconds go, by LLM step (the rest is embeddings and bookkeeping)
const timing = { talks: 0, total: 0, steps: {} };

const idMap = new Map();
function replayAt(t) {
  for (const r of due.get(t) || []) {
    // a belief that died out during the run isn't in the saved catalogue (older runs); its conversation record has enough
    const src = replay.catalogue.find(c => c.id === r.claim) || replay.goneEntries?.find(c => c.id === r.claim)
      || { id: r.claim, label: r.label, topic: r.topic || null, value: r.value ?? 0.7, from: r.from || null, origin: { kind: 'conversation', by: r.by, with: r.with, t } };
    if (r.outcome === 'born') {
      const topicDef = replay.topics?.find(x => x.id === src.topic);
      // a claim joins its recorded topic if that exists already (a scenario topic, or one an earlier replayed birth opened);
      // before, every claim on a born topic opened a fresh one, so each sat alone and took the whole village
      // (ids map recorded → replayed: the recorded run's minds also made claims (news, plot questions) the replay doesn't,
      // so a strict id match drifts; a full replay still checks it)
      const tid = idMap.get(src.topic) ?? src.topic, known = sim.topics.some(x => x.id === tid);
      const self = typeof r.by === 'number' && aboutSelf(sim.agents[r.by], src.label);   // (the player's claims: by 'player')
      const e = cat.birth({ label: src.label, topic: known ? tid : null, newTopic: topicDef?.label,
        value: src.value, from: src.from, about: self ? r.by : undefined, origin: { ...src.origin } });
      if (replayUntil === Infinity && (e.id !== src.id || (src.topic && e.topic !== src.topic))) throw new Error(`replay drift: ${e.id}/${e.topic} vs ${src.id}/${src.topic}`);
      idMap.set(src.id, e.id); if (src.topic) idMap.set(src.topic, e.topic);
      if (src.family) Object.assign(cat.entries.get(e.id), { family: idMap.get(src.family) ?? src.family, rel: src.rel });   // (its recorded meme family: memes.js, latent lift)
      // (a claim the gossip check found dull was born weak; the player's claims went to the villager who heard them)
      const strength = self ? BIRTH.selfStrength : r.gossip === false ? BIRTH.dullStrength : BIRTH.inventorStrength;
      if (r.by === 'player') sim.whisper(r.with ?? src.origin.with, e.id, strength, 'told by you'); else sim.whisper(r.by, e.id, strength, 'born');
      if (r.gossip === false) sim.baseClaims.get(e.id).dull = true;
    } else {
      const cid = idMap.get(r.claim) ?? r.claim;
      if (!cat.entries.has(cid)) continue;
      if ('restated-fix' in args) {
        const v = r.by === 'player' ? { held: [] } : sim.models.find(m => m.def.id === BIRTH.lens).inst.view(r.by, cat.entries.get(cid).topic);
        if (v.held.some(h => h.root === cid && h.w >= 0.1)) continue;
      }
      cat.entries.get(cid).reinventions++;
      if (r.by === 'player') { if (typeof r.with === 'number') sim.whisper(r.with, cid, 1, 'told by you'); } else sim.whisper(r.by, cid, 1, 'reinvented');
    }
  }
}

// daily reach of every claim per model: dominant and latent holder counts
const daily = [];
// (and who holds what as their main view, per villager: { id: [[claim, conviction], …] }, for faction analysis: household spread, shared holders)
const heldBy = () => { const L = sim.models.find(m => m.def.id === sim.lens) || sim.models[0], out = {};
  for (const a of sim.agents.filter(a => !a.gone)) out[a.id] = sim.topics.filter(t => !t.open).map(t => L.inst.view(a.id, t.id)).filter(v => v.dominant).map(v => [v.dominant, +(v.conviction || 0).toFixed(2)]);
  return out; };
const record = d => daily.push({ day: d, holders: cat.holders(), heldBy: heldBy() });

log(`seed ${seed}, ${sim.agents.length} villagers, ${replay ? `replaying ${args.replay}` : `voicing ${BIRTH.chance * 100}% of adult talks`}, lens "${BIRTH.lens}"\n`);
// a voiced conversation, logged as it comes back
function told(enc, r, t1) {
  if (enc.trace) {
    timing.talks++; timing.total += Date.now() - t1;
    for (const x of enc.trace) if (x.ms != null) { const k = x.step.replace(/\d+/g, 'N').replace(/:.*/, ''), s = (timing.steps[k] ||= [0, 0, 0, 0, 0, 0]);
      s[0] += x.ms; s[1]++; s[2] += x.inTok || 0; s[3] += x.outTok || 0; s[4] += x.readMs || 0; s[5] += x.writeMs || 0; }
  }
  log(`── ${cat.when(r.t)} · ${name(r.a)} & ${name(r.b)} · ${r.topic} · ${r.outcome.toUpperCase()}`);
  if (r.dialogue) log(r.dialogue.split('\n').filter(Boolean).map(l => '   ' + l).join('\n'));
  if (r.ab?.dialogue) log(`   ⇄ voiced again (${r.ab.flipped === 'noteworthy' || !r.ab.flipped ? `noteworthy ${r.ab.noteworthy ? 'on' : 'off'}` : `${r.ab.flipped} ${r.ab[r.ab.flipped]}`}): ` + r.ab.dialogue.split('\n').join(' | ') + ` ⇒ ${r.ab.claims.length} claims, ${r.ab.unsaid.length} unsaid`);
  for (const x of r.news || []) log(`   ✶ news: "${x.label}" (seen by ${x.witnesses.length ? x.witnesses.map(name).join(', ') : 'no one else'})`);
  for (const x of r.minds || []) log(`   ✦ ${name(x.who)} ${x.reacted ? `${x.how}: hears of the plan (${x.heard})` : x.mood ? 'is ' + x.mood : x.said ? `said they mean to ${x.said}${x.ungrounded ? ' (not about the matter: not taken as a plan)' : ''}` : x.step ? `did their step (${x.move} ${name(x.with)})${x.result ? ': ' + x.result : ''}` : x.wanted ? `came to want: ${x.goal}` : x.side ? `also means to ${x.side} (a side aim)` : `means to ${x.goal}${x.group ? ' (with others)' : ''}`}`);
  for (const x of r.warmth || []) log(`   ♥ ${name(x.who)} came away ${x.how} toward ${name(x.to)}`);
  for (const x of r.slipped || []) log(`   ✦ ${name(x.who)} let slip to ${name(x.to)}: ${x.secret}`);
  for (const c of r.candidates || []) log(`   ⇒ ${c.outcome.padEnd(9)} ${name(c.by)}: "${c.label}"` +
    (c.outcome === 'duplicate' || c.outcome === 'restated' ? `  ≈ ${c.claim} (${c.why})` : c.judge ? `  [judge: ${c.judge.reason}]` : c.why ? `  [${c.why}]` : '') + (c.quote ? `  ← "${c.quote}"` : ''));
  log();
}
const PARALLEL = Math.max(1, N(args.parallel) || 2), flying = new Set();
const play = { n: 0, chats: new Map(), last: null, job: null };
const t0 = Date.now(), callsBefore = 0;
// the live map (Uri, 23 Oct: a picture of the test sims): where everyone is, written at most every 0.4 s to one shared
// folder (~/.cache/ashwick-live, or $ASHWICK_LIVE) that every checkout's runs write to, one file per run; live.html in the
// lab draws any of them (serve.py lists them)
const LIVE_DIR = process.env.ASHWICK_LIVE || `${homedir()}/.cache/ashwick-live`, where = basename(resolve('..'));
const liveFile = `${LIVE_DIR}/${where}-${String(args.out || `seed${seed}`).replace(/[^\w.-]/g, '_')}.json`;
let liveAt = 0;
function writeLive() {
  liveAt = Date.now();
  const b = x => x ? sim.map.buildings.indexOf(x) : -1, { hour, minute } = sim.clock;
  const snap = { run: String(args.out || `seed${seed}`), where, pid: process.pid, seed, day: Math.floor(sim.t / 1440), hour, minute, live: !replay, at: liveAt,
    agents: sim.agents.filter(a => !a.gone).map(a => ({ id: a.id, name: a.name, role: a.role, family: a.family, x: a.x, y: a.y, inside: b(a.inside), home: b(a.home),
      shirt: a.shirt, skin: a.skin, hair: a.hair, busy: a.busy ? 1 : 0, talkingWith: a.talkingWith, fight: a.fight ? 1 : 0, walkPhase: a.walkPhase })),
    creatures: (sim.creatures || []).filter(c => !c.dead).map(c => ({ x: c.x, y: c.y, state: c.state, kind: c.kind })),
    plots: (sim.plots || []).filter(p => p.status !== 'over').map(p => ({ aim: p.aim, n: Object.keys(p.members || {}).length })),
    feed };
  try { mkdirSync(LIVE_DIR, { recursive: true }); writeFileSync(liveFile + '.tmp', JSON.stringify(snap)); renameSync(liveFile + '.tmp', liveFile); } catch {}
}
// (Uri, 25 Oct: tune the player's influence on two measures) every game hour: your influence across the villagers (median, max),
// and who has acted on your account unasked: raised your matter in a talk you weren't in, holds a goal about you, is in a plot of yours
const playerLog = [];
let playerTalksSeen = 0;
function playerHour() {
  const { influenceWith } = STANDING, { fromPC } = MINDS_FOR_LOG;
  const xs = sim.agents.filter(a => !a.gone && a.role !== 'child').map(a => influenceWith(sim, a.id)).sort((a, b) => a - b);
  const talks = cat.talks.slice(playerTalksSeen); playerTalksSeen = cat.talks.length;
  const raised = talks.filter(r => r.a !== 'player' && r.b !== 'player' && r.dialogue && (r.candidates || []).some(c => c.claim && fromPC(sim, c.claim))).map(r => r.a);
  const goals = Object.entries(sim.mind || {}).filter(([, m]) => m.goal && /stranger|blue cloak/i.test(`${m.goal.aim} ${m.goal.target || ''}`)).map(([k]) => +k);
  const inPlot = (sim.plots || []).filter(p => p.status !== 'over' && p.player).map(p => Object.keys(p.members).length - 1);
  playerLog.push({ t: sim.t, median: xs[xs.length >> 1] ?? 0, max: xs.at(-1) ?? 0, raised: raised.length, goalsAboutYou: goals.length, withYouInPlots: inPlot.reduce((a, b) => a + b, 0) });
}
// --wall=MIN: stop after MIN minutes of wall time, as a finished run (the timing table printed), for speed benches
const wallEnd = args.wall ? t0 + N(args.wall) * 60e3 : Infinity;
// (12 Nov) a model call that fails is said in the log, the first of each kind and every 25th after; FAIL_RUN in a row with none
// answered between and the model server is taken as gone: the run stops there, saved, and exits 3 (it used to run on, every
// talk FAILED, and exit 0)
const FAIL_RUN = 12; let serverGone = false;
let lastRetry = 0; LLM.onRetry = (what, s) => { if (Date.now() - lastRetry > 5000) { lastRetry = Date.now(); log(`   … model server not answering (${String(what).slice(0, 80)}): asking again in ${s} s`); } };
LLM.onError = (what, n, who) => { if (n === 1 || n % 25 === 0) log(`   ✗ model call failed (${n}× this way; ${who}): ${what}`); };
for (let i = 0; i < days * 1440; i++) {
  if (sim.t % 60 === 0 && Date.now() > wallEnd) break;
  if (LLM.failRun >= FAIL_RUN) { serverGone = true; log(`\n✗ stopped at ${cat.when(sim.t)}: ${LLM.failRun} model calls failed in a row. Is the model server up, and has it memory? (node doctor.mjs)\n`); break; }
  sim.step();
  if (sim.t % 60 === 0) playerHour();
  if (replay) replayAt(sim.t);
  if (replay && sim.t >= replayUntil) { replay = null; log(`\n— live from ${cat.when(sim.t)} (replayed until here) —\n`); }
  if (args.live !== 'false' && Date.now() - liveAt >= 400) writeLive();   // --live=false: no picture (live.html)
  if (budget && !replay && drawDue(budget, sim.t)) queue.push(...draw(budget, sim.t, budgetRng).talks);   // (src/budget.js)
  // appointments (src/appointments.js): whose hour nears decides whether to go, every 10 game minutes
  if (MIND.on && !replay && sim.t % 10 === 0 && sim.appointments?.length) for (const x of await appointmentLook(sim, { seed })) log(`   ⌚ ${cat.when(sim.t)} ` +
    (x.over ? `appointment ${x.ap} over; came: ${x.came.map(name).join(', ') || 'no one'}` : `${name(x.who)} ${x.goes ? 'goes' : 'does not go'} to appointment ${x.ap}${x.why ? ` (${x.why})` : ''}`));
  // what happened in the world, as it happens (talk steps are logged with their conversation)
  for (; ledgerSeen < (sim.ledger?.length || 0); ledgerSeen++) { const e = sim.ledger[ledgerSeen]; if (!TALKS.has(e.kind)) log(`   ${e.level === 'goal' ? '◆' : '◇'} ${cat.when(e.t)} ${e.text}  [${e.kind}; ${Object.keys(e.known).length} know]`); }
  // --parallel=N (default 2): up to N conversations voiced at once while the clock runs on (as in the browser lab); their
  // claims are checked one talk at a time (births.js checkTurn). The clock waits when N are in flight, and before each look
  // at minds and each day's summary. --parallel=1: the clock holds while each is voiced (the old way, reproducible by seed)
  while (queue.length) {
    const enc = queue.shift(), t1 = Date.now();
    const job = voice(sim, cat, enc).then(async r => { told(enc, r, t1); if (args.cool) await new Promise(ok => setTimeout(ok, N(args.cool))); flying.delete(job); });
    flying.add(job);
    if (flying.size >= PARALLEL) await Promise.race(flying);
  }
  if (flying.size && (sim.t % MIND.every === 0 || sim.t % 1440 === 0 || i === days * 1440 - 1)) await Promise.all(flying);
  // --play=DIR: a player turn every --play-every sim minutes by day (7:00-20:00) (src/play.js). The clock runs on while you talk
  // (Uri, 22 Oct: about 8-10 sim minutes pass in a chat), the villager held until it ends; one chat at a time. --play-pause: the old
  // way, the clock holding for each turn
  if (args.play && !replay && !play.job && !play.off && sim.t % (N(args['play-every']) || 180) === 0 && Math.floor(sim.t / 60) % 24 >= 7 && Math.floor(sim.t / 60) % 24 < 20) {
    const pause = 'play-pause' in args;
    if (pause) await Promise.all(flying);
    const n = play.n++, tp = Date.now(), simAt = sim.t;
    const job = playTurn(sim, cat, args.play, n, play.chats, play.last, N(args['play-wait']) || 180, { hold: !pause }).then(r => {
      play.ms = (play.ms || 0) + Date.now() - tp; play.turns = (play.turns || 0) + 1; play.simMin = (play.simMin || 0) + sim.t - simAt;
      if (r.timedOut) log(`   ☞ (turn ${n}: no move in time, passed)`);
      // (--after-quit=run: the player's turns end, the village goes on to the last day, e.g. for births to come)
      if (r.quit) { if (args['after-quit'] === 'run') { play.off = true; log(`   ☞ (the player stops playing: the village goes on)`); } else play.quit = true; }
      play.last = r;
      // what you overheard (the turn file has it, and your stories so far: src/play.js; the stories are logged at the day's end)
      { const st = JSON.parse(readFileSync(`${args.play}/turn-${n}.json`, 'utf8'));
        for (const o of st.overheard || []) log(`   ☞ overheard: ${o}`); }
      // (curiosity.js) one who came up to you and spoke first: answered, or left unanswered
      if (r.came && typeof r.came === 'object') log(`   ☞ ${r.came.by} comes up to you: ${r.came.says}  (unanswered)`);
      for (const x of r.said || []) log((x.came ? `   ☞ ${r.to} comes up to you: ${x.them}` : `   ☞ you → ${r.to}: ${x.you}\n   ☞ ${r.to?.split(' ')[0]}: ${x.them}`) + `${x.left ? ' [walks off]' : ''}${x.claims.length ? '\n' + x.claims.map(c => '     ⇒ ' + c).join('\n') : ''}`);
      if ('timing' in args) log(`   ⏱ player turn ${n}: ${((Date.now() - tp) / 1000).toFixed(1)} s, ${sim.t - simAt} sim minutes passed${r.timing ? ` (${Object.entries(r.timing).map(([k, v]) => `${k} ${v} s`).join(', ')})` : ''}`);
    }).finally(() => { flying.delete(job); play.job = null; });
    play.job = job; flying.add(job);
    if (pause) await job;
  }
  if (play.quit) break;
  if (sim.t % 1440 === 0) {
    if ('ab-from' in args) BIRTH.ab = sim.t / 1440 >= +args['ab-from'] ? abMode() : false;
    record(sim.t / 1440);
    // the day's story, in one block (for long runs: do storylines last, change, or start anew?)
    if (MIND.on) {
      const live = (sim.plots || []).filter(p => p.status !== 'over');
      log(`═ day ${sim.t / 1440} · ${live.length} plotlines: ${live.map(p => `${p.aim} (${Object.keys(p.members).length}${p.vs ? ', against' : ''}${p.splitFrom ? ', split' : ''})`).join('; ') || 'none'}`);
      if (sim.world) log(`═   people ${sim.agents.filter(a => !a.gone).length} (${sim.population.born} born, ${sim.deaths || 0} died, ${sim.agents.filter(a => a.gone === 'driven out').length} driven out, ${sim.population.raids || 0} raids, ${sim.population.plagues || 0} sicknesses) · ` +
        `${Object.keys(WORLD.kinds).map(k => `${sim.creatures.filter(c => c.kind === k && !c.dead).length} ${WORLD.kinds[k].many}`).join(', ')} · load ${sim.population.load.at(-1) ?? '-'} calls`);
      // what became of your stories, at the day's end (at the last turn, ~18:00, it missed the alehouse evening: the grain-theft
      // story showed held by 3, and 8 held it by midnight, spread test 20 Oct)
      if (args.play) for (const y of yourStories(sim, cat)) log(`═   your story "${y.story}" (${y.versions} versions, engaged ${y.engaged}×): held by ${y.held_by.length}${y.nudged.length ? `, nudging ${y.nudged.join(', ')}` : ''}${y.goals.length ? `, goals: ${y.goals.join('; ')}` : ''}`);
      // (sanity.js) whose mind is going, and what did it
      { const low = Object.entries(sim.sanity || {}).filter(([, x]) => x.v < 0.7 && (x.causes.length || x.v < x.base)).sort((a, b) => a[1].v - b[1].v);
        if (low.length) log(`═   sanity: ${low.map(([i, x]) => `${name(+i)} ${x.v.toFixed(2)} (${x.causes[0]?.text || ''})`).join('; ')}`); }
      if (sim.food) { const hs = Object.values(sim.food.houses); log(`═   food: ${villageMeter(sim)} · stores ${hs.map(h => `${h.family} ${h.store.toFixed(0)}`).join(', ')} · ${sim.food.rentDue ? `rent in ${sim.food.rentIn.toFixed(0)} of ${sim.food.rentDue.toFixed(0)}` : `rent due at Martinmas, day ${FOOD.martinmas}`}`); }
      log(`═   goals ${Object.values(sim.mind || {}).filter(m => m.goal).length}${MIND.viable ? ` (${sim.coasted || 0} plans skipped as coasting)` : ''} · ended ${(sim.goalsDone || []).length} (${(sim.goalsDone || []).filter(g => g.met).length} met) · ` +
        `ledger ${(sim.ledger || []).length} · secrets ${Object.values(sim.secrets || {}).reduce((n, x) => n + Object.keys(x).length, 0)} · ` +
        `communal ${sim.communal.length} · live beliefs ${cat.list().filter(c => !sim.baseClaims.get(c.id)?.gone).length}`);
      const fond = Object.entries(sim.fond || {}).flatMap(([x, m]) => Object.entries(m).filter(([, v]) => v >= FOND.at).map(([y, v]) => `${name(+x)} → ${name(+y)} ${v.toFixed(2)}`));
      log(`═   fond: ${fond.join('; ') || 'none'} · wed ${(sim.ledger || []).filter(e => e.kind === 'wedding').length}`);
      if (sim.memeCharge) { const fams = {}; for (const e of cat.list()) if (e.family) (fams[e.family] ||= []).push(e.rel);
        const top = Object.entries(fams).sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([f, r]) => `"${cat.entries.get(f)?.label ?? `${cat.goneEntries?.find(e => e.id === f)?.label} (died)`}" +${r.length} (${r.filter(x => x === 'sharper').length} sharper)`);
        log(`═   meme families with children ${Object.keys(fams).length}: ${top.join('; ') || 'none'}` + (sim.attention ? ` · attention ${Object.values(sim.attention).reduce((a, b) => a + b, 0)}` : '')); }
      { const lat = [...sim.baseClaims.byId.values()].filter(c => c.latent), back = [...sim.baseClaims.byId.values()].filter(c => c.returned);   // (latent persistence)
        if (lat.length || back.length) log(`═   latent ${lat.length} (${lat.filter(c => c.lift > 0).length} lifted)` + (back.length ? ` · came back ${back.length}: ${back.slice(0, 4).map(c => `"${c.label}"`).join('; ')}` : '')); }
      const common = commonText(sim); if (common) log(`═   setting: ${common}`);
    }
    if ('checkpoint' in args) save();   // a long run loses at most a day if it stops
  }
  if (MIND.on && !replay && sim.t % MIND.every === 0) {
    const lookT0 = Date.now(), traceAt = (LLM.trace || []).length;
    sim._told ||= new Set();
    for (const x of await updateMinds(sim, { seed, cat })) {
      const key = x.who + (x.nudged || x.aim || x.goal || x.joined || x.against || x.left || x.split || x.follows || (x.dream ? `☾${sim.t}` : ''));
      if (sim._told.has(key)) continue; sim._told.add(key);
      // (dreams.js) ☾ what came to them in the night: new, changed, kept, faded, or not taken (it quoted nothing they'd lived)
    if (x.dream) { const d = x.dream; log(`   ☾ ${cat.when(sim.t)} ${name(x.who)} ${d.how === 'faded' ? `no longer dreams of: ${d.ambition}` : d.how === 'not taken' ? `dreamed, but of nothing they had lived (${d.ambition || '-'})` : `dreamed${d.how === 'kept' ? ' again' : ''}: wants to ${d.ambition}${d.how === 'changed' ? ` (was: ${d.from})` : ''}`}${d.because && d.how !== 'faded' ? `  ← "${d.because}"` : ''}`); continue; }
    log(`   ✦ ${cat.when(sim.t)} ${name(x.who)} ` + (x.nudged ? `is nudged: ${x.nudged}` : x.joined ? `came to be for plotline ${x.joined}, joins` : x.against ? `came to be against plotline ${x.against}` :
        x.left ? `no longer for plotline ${x.left}, leaves` : x.split ? `⚡ broke away from ${name(x.from)}'s plotline` : x.follows != null ? `⚡ follows ${name(x.follows)}` : x.heard ? `${x.how}: hears of the plan (${x.heard})` : `resolves to ${x.aim || x.goal}${x.own ? ' (their own)' : ''}`));
    }
    // claims waiting in a meme family, settled while the bigger model is loaded for planning (memes.js)
    const lookT1 = Date.now();
    for (const c of await settleFamilies(sim, cat)) log(`   ⇒ ${c.outcome.padEnd(9)} ${name(c.by)}: "${c.label}"  [settled: ${c.child ? `a ${c.child.rel} child meme of ${c.child.parent}` : c.why}]`);
    const lookT2 = Date.now();
    for (const x of await runPlans(sim, { seed, cat })) log(`   ✎ ${cat.when(sim.t)} ${name(x.who)} ` + (x.split ? `⚡ broke away from ${name(x.from)}'s plotline` : x.follows != null ? `⚡ follows ${name(x.follows)}` : x.doubts != null ? `doubts ${name(x.doubts)}'s way` : x.outcome ? `★ got what they wanted: ${x.outcome}`
      : x.objective ? `${x.status === 'got' ? '✓ got' : '✗ lost'}: ${x.objective}` : x.newObjective ? `now works toward: ${x.newObjective}` : x.trivialObjective ? `objective not taken (only someone knowing): ${x.trivialObjective}` : x.step ? `plans (${x.why}): ${x.step.move} · ${x.step.text}` : JSON.stringify(x)));
    // every plot at every look, for a log viewer (Uri, 21 Oct, relayed: runwatch.py can't follow plots from the day summary):
    // ═ plots day D HH:MM · p1 "aim" lead NAME · 3 with: A, B, C · 1 against: D · open | split from p2 | ended: met | came to nothing; p2 …
    // (the open ones, and those that ended since the last look; "against" are the members of plots standing against it)
    if (sim.plots?.length) {
      const lead = p => Number(Object.keys(p.members).find(k => p.members[k].part === 'started it') ?? Object.keys(p.members)[0]);
      const shown = sim.plots.filter(p => p.status !== 'over' || (p.ended?.t ?? sim.t) > sim.t - MIND.every);
      if (shown.length) log(`═ plots ${cat.when(sim.t)} · ` + shown.map(p => {
        const w = Object.keys(p.members).map(k => name(+k)), ag = sim.plots.filter(q => q.vs === p.id && q.status !== 'over').flatMap(q => Object.keys(q.members).map(k => name(+k)));
        return `${p.id} "${p.aim}" lead ${w.length ? name(lead(p)) : '-'} · ${w.length} with: ${w.join(', ') || '-'} · ${ag.length} against: ${ag.join(', ') || '-'} · ` +
          (p.status === 'over' ? `ended: ${p.ended?.met ? 'met' : p.ended?.how || 'came to nothing'}` : p.vs ? `against ${p.vs}` : p.splitFrom ? `split from ${p.splitFrom}` : 'open');
      }).join('; '));
    }
    { const tr = (LLM.trace || []).slice(traceAt), sw = tr.filter((m, i) => i && m !== tr[i - 1]).length;
      timing.lookCalls = (timing.lookCalls || 0) + tr.length; timing.lookSwitches = (timing.lookSwitches || 0) + sw;
      if ('timing' in args && tr.length) log(`   ⏱ look ${cat.when(sim.t)}: ${tr.length} calls, ${sw} model switches (${tr.filter((m, i) => !i || m !== tr[i - 1]).map(m => m.split(/[:-]/)[0]).join('→')})`); }
    timing.lookParts = (timing.lookParts || [0, 0, 0]).map((v, i) => v + [lookT1 - lookT0, lookT2 - lookT1, Date.now() - lookT2][i]);
    timing.looks = (timing.looks || 0) + Date.now() - lookT0; timing.lookN = (timing.lookN || 0) + 1;
    if ('timing' in args && sim.nudgeGates) { log(`   ⏱ nudge gates ${cat.when(sim.t)}: ${Object.entries(sim.nudgeGates).map(([k, n]) => `${k} ${n}`).join(' · ')}`); sim.nudgeGates = {}; }
  }
}

if (timing.talks) {
  console.log(`\ntiming: ${timing.talks} talks, ${(timing.total / timing.talks / 1000).toFixed(1)} s each`);
  // (the speed audit) every model call by the code that made it, the costliest first
  console.log('\nmodel calls by caller (calls · seconds · model loads · tokens out):');
  for (const [k, x] of Object.entries(LLM.stats).sort((a, b) => b[1].secs - a[1].secs)) console.log(`  ${k.padEnd(44)} ${String(x.calls).padStart(5)} · ${x.secs.toFixed(0).padStart(5)} s · ${x.loads} loads (${x.loadSecs.toFixed(0)} s) · ${x.outTok} tok · in ${x.calls ? Math.round(x.inTok / x.calls) : 0} a call, at most ${x.inMax || 0} (sent ${x.charMax || 0} letters)`);
  console.log(`answered from the cache (llm.js; embeddings counted text by text): ${LLM.hits}${LLM.cache ? `, ${LLM.cache.size} kept` : ''}`);
  if (timing.lookN) console.log(`minds looks (moods, nudges, family settling, planning): ${timing.lookN}, ${(timing.looks / 1000).toFixed(0)} s in all, ${(timing.looks / timing.lookN / 1000).toFixed(1)} s each (minds ${(timing.lookParts[0] / 1000).toFixed(0)} s, family settling ${(timing.lookParts[1] / 1000).toFixed(0)} s, planning ${(timing.lookParts[2] / 1000).toFixed(0)} s) · wall ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const llm = Object.values(timing.steps).reduce((s, [ms]) => s + ms, 0);
  for (const [k, [ms, n, inT, outT, rd, wr]] of Object.entries(timing.steps).sort((a, b) => b[1][0] - a[1][0]))
    console.log(`  ${k.padEnd(22)} ${(ms / timing.talks / 1000).toFixed(1).padStart(5)} s/talk  ${(n / timing.talks).toFixed(1)} calls/talk  ${(ms / n / 1000).toFixed(2)} s/call` +
      (inT ? `  · ${Math.round(inT / n)} tok in (${(rd / n / 1000).toFixed(2)} s), ${Math.round(outT / n)} out (${(wr / n / 1000).toFixed(2)} s)` : ''));
  console.log(`  ${'(embeddings, other)'.padEnd(22)} ${((timing.total - llm) / timing.talks / 1000).toFixed(1).padStart(5)} s/talk`);
}
save();   // (saved before the printout: a crash there lost p2's results)
if (args.play) writeFileSync(`${args.play}/ENDED`, '');   // (a model playing stops waiting: tests/play/turn.mjs)
const H = cat.holders();
const ids = sim.models.map(m => m.def.id);
log('\n════ CATALOGUE ════  holders per model: dominant+latent  (' + ids.join(' / ') + ')');
for (const e of cat.list()) {
  const o = e.origin;
  const src = o.kind === 'scenario' ? 'scenario' : `${cat.when(o.t)}, ${name(o.by)} talking with ${name(o.with)}`;
  log(`${e.id.padEnd(12)} [${cat.topicLabel(e.topic)}] ${e.label}`);
  log(`${''.padEnd(12)} from: ${src}${e.from ? ` · grew from ${e.from}` : ''}${e.reinventions ? ` · reinvented ×${e.reinventions}` : ''}`);
  if (o.kind !== 'scenario') log(`${''.padEnd(12)} inventor: ${o.by === 'player' ? 'you, the player' : sim.dispositions[o.by] ? describeDisposition(sim.dispositions[o.by]) : '?'}`);
  log(`${''.padEnd(12)} held: ` + ids.map(id => `${H[e.id][id].dom}+${H[e.id][id].lat}`).join(' / '));
}
if (cat.rejected.length) {
  log('\n════ REJECTED ════');
  for (const r of cat.rejected) log(`${name(r.by)}: "${r.label}" — ${r.reason}`);
}
// --out=name (into runs/), --out=runs/x.json, or an absolute path
function outPath() { const o = String(args.out || `births-seed${seed}-${days}d`).replace(/\.json$/, ""); return o.startsWith("/") ? `${o}.json` : `runs/${o.replace(/^runs\//, "")}.json`; }   // (a declaration: the daily checkpoint saves before this line runs)
// (saved once, above: the printout changes nothing, and a second save wrote the whole run again, 22 Oct sweep)
// --plan-log: each planner call as one JSONL line (runs/<out>-plans.jsonl), with what came of it: the goal's later objectives
// got, met or given up, and how often the player engaged with its meme family
function savePlans(out) {
  if (!sim.planCalls) return;
  const done = sim.goalsDone || [], log = sim.planLog || [];
  writeFileSync(out.replace(/\.json$/, '-plans.jsonl'), sim.planCalls.map(c => {
    const later = log.filter(p => p.who === c.who && p.aim === c.aim && p.t > c.t), end = done.find(g => g.who === c.who && g.aim === c.aim && g.t >= c.t);
    const outcome = end?.met ? 'met' : later.some(p => p.judged?.status === 'got') ? 'progressed' : end ? 'failed' : later.length ? 'stalled' : 'open';
    return JSON.stringify({ ...c, outcome, attention: c.from != null ? attentionOf(sim, cat, c.from) : 0 });
  }).join('\n') + '\n');
}
function save() {
mkdirSync('runs', { recursive: true });
savePlans(outPath());
if (sim.caseLog) writeFileSync(outPath().replace(/\.json$/, '-cases.jsonl'), sim.caseLog.map(x => JSON.stringify(x)).join('\n') + '\n');
const out = outPath();
const H = cat.holders();
// (Uri, 26 Oct: shared belief and membership per family branch) who holds each sentence, under the lens: its question's dominant
const lensM = sim.models.find(x => x.def.id === sim.lens) || sim.models[0], heldBy = {};
for (const e of cat.list()) { const ids = sim.agents.filter(a => !a.gone && lensM.inst.view(a.id, e.topic).dominant === e.id).map(a => a.id); if (ids.length) heldBy[e.id] = ids; }
writeFileSync(out, JSON.stringify({
  seed, days, args, BIRTH, budget: budget ? budgetReport(budget) : null, appointments: (sim.appointments || []).map(ap => ({ ...ap, place: ap.place.label })), secs: (Date.now() - t0) / 1000, llmStats: LLM.stats, cacheHits: LLM.hits, playTiming: { turns: play.turns || 0, secs: (play.ms || 0) / 1000, simMinutes: play.simMin || 0 }, topics: sim.topics,
  // (heard.js) each channel's count (the math-layer audit), and what each villager has learned of who holds as they do on each of
  // their beliefs, and who otherwise: movements are where these overlap on one branch
  heardCount: HEARD_.heardCounts(sim), seem: Object.fromEntries(sim.agents.filter(a => !a.gone && a.role !== 'child').map(a => [a.id, Object.fromEntries(sim.topics.filter(t => !t.open)
    .map(t => lensM.inst.view(a.id, t.id).dominant).filter(Boolean).map(c => [c, [HEARD_.seemWith(sim, a.id, c).map(x => x.id), HEARD_.seemAgainst(sim, a.id, c).map(x => x.id)]]).filter(([, [w, o]]) => w.length || o.length))])),
  playerLog, playerInfluence: Object.fromEntries(sim.agents.filter(a => !a.gone && a.role !== 'child').map(a => [a.id, +STANDING.influenceWith(sim, a.id).toFixed(3)])), stanceCalls: sim.stanceCalls || 0, stanceFails: sim.stanceFails || 0, ownJudgeCalls: sim.sameCalls || 0, harmCalls: sim.harmCalls || 0, harmFails: sim.harmFails || 0, personalCalls: sim.personalCalls || 0, talkReads: sim.talkReads || 0, talkEvents: { ...TALK }, personalGoals: sim.personalGoals || null, communal: sim.communal, catalogue: cat.list(), heldBy, talkFam: sim.talkFam || {}, frontBy: MEME.frontBy, lens: lensM.def.id, goneEntries: cat.goneEntries || [], rejected: cat.rejected, talks: cat.talks, holders: H, daily,
  minds: sim.mind || null, plots: sim.plots || [], memeCharge: Object.fromEntries(sim.memeCharge || []), attention: sim.attention || {}, tasteLog: sim.tasteLog || [], died: sim.died || 0, latent: [...sim.baseClaims.byId.values()].filter(c => c.latent || c.returned).map(c => ({ id: c.id, label: c.label, topic: c.topic, latent: !!c.latent, latentAt: c.latentAt, lift: c.lift || 0, returned: c.returned || 0 })), threadGoals: sim.threadGoals || {}, planLog: sim.planLog || [], coastLog: sim.coastLog || [], unactionable: sim.unactionable || [], goalsDone: sim.goalsDone || [], ledger: sim.ledger || [], secrets: sim.secrets || {}, fond: sim.fond || {}, influence: sim.influence || {},
  dispositions: sim.dispositions, agents: sim.agents.map(a => ({ id: a.id, name: a.name, role: a.role, family: a.family, gone: a.gone || null, goneAt: a.goneAt ?? null, hp: a.hp })),
  creatures: (sim.creatures || []).map(({ foe, ...c }) => ({ ...c, foe: foe ? foe.id : null })), population: sim.population ? { ...sim.population, sick: Object.keys(sim.population.sick) } : null,
}, null, 1));
return out;
}
const out = outPath();
console.log(`→ ${out}  (${((Date.now() - t0) / 1000).toFixed(0)}s, ${cat.talks.length} voiced, ` +
  `${cat.list().filter(c => c.origin.kind !== 'scenario').length} born)`);
const errs = Object.entries(LLM.errors);
if (errs.length) console.log(`model calls that failed: ${errs.map(([k, x]) => `${x.n}× ${k}`).join('; ')}`);
if (serverGone) process.exit(3);
