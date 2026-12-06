// Memetics (Uri, 19 Oct; world branch). Claims are memes, and the main selection comes from the player's attention and the
// story director, not a per-claim interesting/dull gate (the gossip check, off). What this adds, all mechanism, no story:
//  - meme families: a retelling about the same one, close in meaning but not the same (between MEME.childAt and
//    BIRTH.dupAt, catalogue.js Dups), is born a child meme in its parent's meme family, on its parent's question, so the
//    versions compete for the same believers; sharper or softer by how near each is to "a cruel wrong" (no model call)
//  - emotional charge per meme (0..1): how near it is to strong things (a cruel wrong, a deadly danger, love and longing)
//    over a mild one, as the share of known memes below it. Charged memes are raised more, land harder when heard said,
//    and a plan born of one pulls its hearers harder (minds.js react)
//  - recency: a question no one has talked about lately loses pull, halving every MEME.halfLife days, never below
//    MEME.recencyFloor, and a newborn meme is talked of more for a while (novelty); a running plot's questions are pinned
//    for those in it, so neither smothers a strong meme or a plot
//  - the forefront: each villager actively raises only their top few questions, more for the quick-witted, fewer for the
//    very old and the young, more for those with heft in a plot; the rest are still raised, rarely (MEME.outside)
//  - attention: every time the player engages with a meme (says it, hears it, asks of it), its meme family counts it;
//    an attended meme family is raised more and lands harder
// PLACEHOLDER numbers and anchor words throughout, the designer's call.
import { mindOf, fromPC } from './minds.js';
import { youRaised } from './standing.js';
// (a setting from the environment when run under node; none in the browser, where `process` doesn't exist: the lab didn't load from
// 21 Oct, ba02f10, to the 22 Oct sweep)
const env = k => typeof process !== 'undefined' ? process.env[k] : undefined;

export const MEME = {
  on: true,
  childAt: 0.78,       // this close (mxbai, about the same one): in the meme family; same or a child is asked of familyJudge. (0.65 put
                       // other stories in: "Beorn trades with a merchant" under "The trader cheats", m1. On the 60 labelled pairs, with the stakes
                       // question: 0.65 → 46/60, 8 wrongly joined; 0.78 → 53/60, none wrongly joined)
  familyJudge: env('PLANNER') || 'qwen2.5:7b',   // null: no question; by closeness alone (dupAt merges, below it a child: weaker, tests/memes/children.mjs)
  anchors: ['a cruel, wicked, ruinous wrong', 'a deadly danger, people in terror', 'love and longing, a broken heart'],
  mild: 'a small, harmless, ordinary matter',
  sharpEps: 0.01,      // severity gap that makes a child sharper or softer (else a variant)
  chargePull: 2,       // (2 since 24 Oct, L5 / L6 seed 17: talk-born memes' charge and reach, rank corr +0.05 / +0.11; 15 / 23 plots; at 3 days no clear gain: PROJECT.md §5. Was 1:
                       // back to 1, 21 Oct, with the taste: it is the selector now. Halved 19 Oct when charge ranked the marks only 62% right) a meme's pull on talk, and its strength heard said: × (1 + chargePull × (charge − 0.5))
  front: { base: 2, wit: 3, old: 60, young: 18, leader: 2, member: 1 },   // forefront size: base + wit × intelligence, −1 old / young, + plot heft
  outside: 0.15,
  // (Uri, 26 Oct, approved: the forefront by family branch) 'question': a villager's forefront is their top few questions, as built;
  // 'branch': their top few stories (family branches: a story told one way; its counter-branch is another), each with all its
  // questions at full weight, the version told chosen within it by its own weight. The forefront's size as before. An arm, not the default
  frontBy: 'question',
  // (Uri, 6 Dec, his own: "sliding scale for how big an idea is allowed to get", by the day the story was born; at its cap it
  // stops being raised in talk, though anyone told can still hold it) a story (a family, by its root) born on the first day is
  // raised no more once 15% of the grown village hold it, forever; born the second day 45%, the third 60%,
  // later 65%. Those whose own goal or plot is on its question still raise it (the chain: a plot recruits by talk). over: the
  // weight left at the cap. PLACEHOLDER: over, and pinned ones exempt (Claude's reading; Uri's numbers are his)
  cap: { on: true, byDay: [0.15, 0.45, 0.60], after: 0.65, over: 0, every: 60 },
  // (Uri, 6 Dec, his own: "add fatigue for ideas that don't lead to much") each time a story is raised and nothing comes of it, it
  // tires: its pull halves every `half` raisings (any meeting in the village, voiced or not) since it last led to something, a goal
  // taken up from it or a deed done for it; that resets it. PLACEHOLDER numbers
  fatigue: { on: true, half: 40, floor: 0.05 },
  halfLife: 4,         // (tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 2)
  recencyFloor: 0.35,
  novelty: 1,          // a newborn meme's extra pull, halving every halfLife days
  heat: 2,            // the topic chooser's weight on how widely the village holds a view on a question (sim.js chooseTopic; was a fixed 2)
  attention: 0.5,      // pull per log(1 + engagements with its meme family)
  metPin: 0,           // days a villager keeps what they talked of with the stranger in their forefront. Off: no effect seen (20 Oct, spread test,
                       // 2 seeds: the grain-theft story reached 9 and 13 at day's end without it, 8 with; it spreads in the alehouse of an evening)
  // (Uri, 19 Oct, relayed from his other session) recruitment easier the further a plot has got; the teller's mood counts
  progress: 0.5,       // a plan's pull × (1 + progress × min(1, objectives got / progressAt))
  progressAt: 3,
  // (Uri, 21 Oct: "make memes die") a meme no one has passed on in dieDays, held by dieHeld or fewer, is
  // gone (sim.js retireIdle); kept: a live plot's, the player's, a live goal's source. (Fading alone left 77-81% of memes held
  // after 5 days, v2/m2: the slow trace's half-life is months)
  die: true,
  dieDays: 1,          // (tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 2)
  dieHeld: 3,
  // (Uri, 23 Oct: "losing ≠ gone", option A "relational") a meme that dies stays latent in its holders (sim.js retire, liftLatent),
  // lifted by its family's strength × lift; back as itself once it is someone's main view again. lift: PLACEHOLDER (Uri: "try
  // different values")
  latent: true,
  lift: 1,             // (23 Oct, t8 replays: of ~273 that died ~72 had a live family; came back 0 / 1 / 2 / 2 / 3 at 0.2 / 0.5 / 1 / 2 / 3)
  moodTell: 0.5,
  // (Uri, 21 Oct: "a strong living, updating selector based on player engagement") the taste: a meme's charge is how near it
  // lies to what is wanted over what isn't. It starts from Uri's 700 marks (interesting over dull, tests/interest/marks700.json)
  // and moves toward what the player engages with, the recent most; after tasteK engagements the player's half of it. Ranked
  // again at every look. Off: the anchor words above (62% on the marks)
  taste: true,
  tasteK: 4,
  tasteHalf: 2,        // days for an engagement to count half, down to its floor:
  tasteMode: 'floor',  // 'floor' (Uri, 21 Oct: "fade but not die, renewed engagement brings it back, a filter for one-time
                       // things"), 'fade' (to nothing), 'all' (all history, no fading)
  tasteGap: 120,       // sim minutes apart for engagements to count as separate episodes (one chat is one)
  tasteFloor: 0.5,     // the floor a family returned to again and again keeps (reached at tasteFloorAt episodes)
  tasteFloorAt: 3,
  tasteOnce: 0.05,     // ...and one engaged in a single episode: almost nothing
  tasteMarks: '../tests/interest/marks700.json',
  // (Uri, 25 Oct, approved: meme families share weight, relational) in a villager's view each version of a story also draws on
  // its family: a version telling it at the same stakes by near, a sharper or softer one by far × (1 − the holder's grievance:
  // one who feels wronged keeps the sharp and the soft telling apart). Families still compete on a question. PLACEHOLDER numbers
  pool: { on: true, near: 0.8, far: 0.3 },
  // (TEST, Uri 25 Oct: "not sure about meme family NPC deciding, extra call: test, and flag for review") whether two versions are one
  // story is each holder's own judgement, not the catalogue's: central code merges only the obvious (near the same words, exactAt in
  // meaning); a villager holding two versions on a question is asked once, in their own temperament, at the minds look (ownMax a
  // look), and pools them by their answer (same: near, the same but worse or milder: far, different: none). Off: as built
  ownJudge: false, exactAt: 0.97, ownMax: 40,   // (ASK-AT-THRESHOLD, flagged by Uri: asked on holding two versions on a question, ownMax a look)
  // (Uri, 25 Oct, approved, his own: "family = lineage + stance", the egregore) a meme's family is its whole line of descent (its `from`,
  // up to the root), across questions: the news of a deed is of the story behind it. Each meme born of another is read once for its
  // stance to it (with or against: settleStances, at the minds look), and a branch is the root and the sign along the way (against an
  // against is with). In a holder's mind a version draws on its branch, on this question and others (near), never on the other
  // branch; and when two who hold opposing branches meet, their contested matter comes up more (friction). PLACEHOLDER numbers
  // dissonance (Uri, 26 Oct: "they should not hold contradictory memes"): a version against the side they hold more firmly on the
  // story's other questions weighs less, 1 / (1 + dissonance × the gap); all they've heard there, and it's heard, not believed
  // (models/evidence.js view). PLACEHOLDER; 0 is as before
  lineage: { on: true, near: 0.8, across: 0.5, friction: 2, stanceMax: 60, dissonance: 1 },
  // (Uri, 25 Oct, his own: news hunger) the fewer memes a villager has heard lately, the more readily memes go through them: they raise
  // what they hold more (over open questions) and take up what they hear more; quiet makes them hungry, a run of news sates them. Their
  // appetite is their temper: who loves passing on what they hear (credulity), is open to others (1 - wariness) and quick (intelligence)
  // runs high, the dour low. Nothing central: each villager's own. PLACEHOLDER numbers
  hunger: { on: true, half: 0.5, sated: 6, raise: 1, uptake: 1 },
  dieSpare: 0.8,       // a meme charged this high doesn't die quietly (MEME.die)       // what an angry, afraid or grieving villager is heard say lands × (1 + moodTell × the mood's strength)
};

const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
let anchorV = null;
async function anchors(dups) {
  if (anchorV) return anchorV;
  const v = await dups.vectors([...MEME.anchors, MEME.mild]);
  return v ? (anchorV = { strong: v.slice(0, -1), mild: v.at(-1), wrong: v[0] }) : null;
}
// raw charge and severity of a text (null if the embedding model can't be reached)
async function measure(dups, text) {
  const a = await anchors(dups), [v] = (await dups.vectors([text])) || [];
  if (!a || !v) return null;
  const mild = cos(v, a.mild);
  return { raw: Math.max(...a.strong.map(s => cos(v, s))) - mild, sev: cos(v, a.wrong) - mild };
}
// the taste (MEME.taste): the marks' direction, interesting over dull, once
let marksDir = null;
async function marksDirection(dups) {
  if (marksDir) return marksDir;
  // (the lab: no fs in a browser, so the marks come over HTTP; serve.py serves tests/)
  const url = new URL(MEME.tasteMarks, import.meta.url);
  const text = typeof window !== 'undefined' ? await (await fetch(url)).text() : (await import('fs')).readFileSync(url, 'utf8');
  const marks = JSON.parse(text).filter(m => m.mark === 'interesting' || m.mark === 'dull');
  const vs = await dups.vectors(marks.map(m => m.label)); if (!vs) return null;
  const mean = want => unit(vs.filter((_, i) => (marks[i].mark === 'interesting') === want).reduce((s, v) => s.map((x, k) => x + v[k]), vs[0].map(() => 0)));
  const hi = mean(true), lo = mean(false);
  return (marksDir = unit(hi.map((x, k) => x - lo[k])));
}
const unit = v => { const m = Math.hypot(...v) || 1; return v.map(x => x / m); };
// what the player has engaged with, the recent most, over the village's run of memes: their pull on the taste
// each engaged meme family's weight now (MEME.tasteMode), with the meme last engaged in it
export function tasteWeights(log, t, fam = id => id, mode = MEME.tasteMode) {
  const F = new Map();
  for (const x of log) { if (x.t > t) continue; const f = fam(x.id), e = F.get(f) || { episodes: 0, last: -Infinity, n: 0, id: x.id };
    if (x.t - e.last > MEME.tasteGap) e.episodes++; e.last = x.t; e.n++; e.id = x.id; F.set(f, e); }
  return [...F.values()].map(e => {
    const fade = 0.5 ** ((t - e.last) / 1440 / MEME.tasteHalf);
    const floor = e.episodes <= 1 ? MEME.tasteOnce : MEME.tasteFloor * Math.min(1, (e.episodes - 1) / (MEME.tasteFloorAt - 1));
    return [e.id, mode === 'all' ? e.n : mode === 'fade' ? fade : floor + (1 - floor) * fade];
  });
}
function tasteDirection(sim, prior, vecs) {
  const eng = tasteWeights(sim.tasteLog || [], sim.t, id => sim.cat?.entries?.get(id)?.family ?? id).map(([id, w]) => [vecs.get(id), w]).filter(([v]) => v);
  const n = eng.reduce((s, [, w]) => s + w, 0);
  if (!n) return prior;
  const all = [...vecs.values()], avg = all.reduce((s, v) => s.map((x, k) => x + v[k] / all.length), prior.map(() => 0));
  const liked = unit(eng.reduce((s, [v, w]) => s.map((x, k) => x + v[k] * w), prior.map(() => 0)).map((x, k) => x / n - avg[k]));
  const a = n / (n + MEME.tasteK);
  sim.tasteShare = a;
  return unit(prior.map((x, k) => (1 - a) * x + a * liked[k]));
}
// the charge of a meme by its id (0.5 until measured)
export const chargeOf = (sim, id) => sim.memeCharge?.get(id) ?? 0.5;
const entryOf = (cat, id) => { if (!cat) return null; const e = cat.entries?.get(id); if (e) return e;
  const g = cat.goneEntries || []; if (cat._goneN !== g.length) { cat._gone = new Map(g.map(x => [x.id, x])); cat._goneN = g.length; } return cat._gone.get(id) || null; };
// a meme's line: its root, and its sign to the root (+1 with, -1 against; null while a stance on the way is unread)
export function lineOf(cat, id) {
  const C = (cat ||= {})._lineC ||= new Map(); if (C.has(id)) return C.get(id);
  let e = entryOf(cat, id), sign = 1, root = id; const seen = new Set();
  while (e && (e.from ?? e.parent) != null && !seen.has(e.id)) {
    seen.add(e.id); if (e.stance == null) sign = null; else if (sign != null && e.stance === 'against') sign = -sign;
    const up = entryOf(cat, e.from ?? e.parent); if (!up) break; root = up.id; e = up;
  }
  const out = { root: e?.id ?? root, sign }; C.set(id, out); return out;
}
// the story a meme is of (the lineage, both sides of it); and the side of it (the branch: one story told one way)
export const familyOf = (cat, id) => MEME.on && MEME.lineage.on ? lineOf(cat, id).root : cat?.entries?.get(id)?.family ?? id;
export const branchOf = (cat, id) => { if (!(MEME.on && MEME.lineage.on)) return familyOf(cat, id); const l = lineOf(cat, id); return l.sign == null ? id : `${l.root}${l.sign > 0 ? '+' : '-'}`; };
// read the stance of memes born of another, not yet read: with or against (one question each to the bigger model, at the look).
// STOPGAP (Uri's audit, 25 Oct): a central reader, outside the nodes; once the bundled call passes its test the speaker declares their
// stance to the parent in their own call, and this goes. A failed read leaves the stance unknown (no pooling), tried again up to 3 times;
// calls and failures counted (sim.stanceCalls, sim.stanceFails)
const STANCE1 = { type: 'object', properties: { stance: { type: 'string', enum: ['with', 'against'] } }, required: ['stance'] };
export async function settleStances(sim, cat, generate, model) {
  if (!MEME.on || !MEME.lineage.on || !cat) return 0;
  const todo = cat.list().filter(e => (e.from ?? e.parent) != null && e.stance == null && (e.stanceTries || 0) < 3).slice(0, MEME.lineage.stanceMax);
  if (!todo.length) return 0;
  const got = await Promise.all(todo.map(e => { const p = entryOf(cat, e.from ?? e.parent); e.stanceTries = (e.stanceTries || 0) + 1;
    return p ? generate([{ role: 'user', content: `A: "${p.label}"\nB: "${e.label}"\n\nB came of A: told on from it, its news, or an answer to it. ` +
      `stance: "with" if B goes along with A (tells it again, more of it, or what came of it, on the same side); "against" if B goes against A (denies it, ` +
      `turns it round, blames those A sides with, or takes the part of those A blames).` }], { format: STANCE1, temperature: 0, model }) : null; }));
  todo.forEach((e, k) => { if (got[k]?.stance) e.stance = got[k].stance; else sim.stanceFails = (sim.stanceFails || 0) + 1; });
  cat._lineC = new Map();
  sim.stanceCalls = (sim.stanceCalls || 0) + todo.length;
  return todo.length;
}
// (MEME.ownJudge) do they take b as the same story as a? (communal: sim.js)
export const sameTo = (sim, i, a, b) => a === b || ['same', 'worse', 'milder'].includes(sim.sameFor?.[i]?.[a < b ? `${a}|${b}` : `${b}|${a}`]);
// ask the villagers holding two versions whether they're one story, each in their own temperament (one call each, a batch)
export async function judgeOwn(sim, generate, describe) {
  if (!MEME.on || !MEME.ownJudge || !sim.sameAsk?.size) return 0;
  const todo = [...sim.sameAsk.values()].slice(0, MEME.ownMax); for (const [i, a, b] of todo) sim.sameAsk.delete(`${i}|${a < b ? `${a}|${b}` : `${b}|${a}`}`);
  const ONE = { type: 'object', properties: { answer: { type: 'string', enum: ['same', 'worse', 'milder', 'different'] } }, required: ['answer'] };
  const got = await Promise.all(todo.map(([i, a, b]) => { const A = sim.agents[i], la = sim.baseClaims.get(a)?.label, lb = sim.baseClaims.get(b)?.label;
    return la && lb ? generate([{ role: 'user', content: `${A.name}, a villager. Temperament: ${describe(sim.dispositions[i] || {})}.\n${A.name.split(' ')[0]} has heard: "${la}"\nand has also heard: "${lb}"\n\n` +
      `answer: to ${A.name.split(' ')[0]}, being who they are, is the second the same story as the first, told another way ("same"), the same story but worse ("worse") or milder ("milder"), or a different story ("different")?` }],
      { format: ONE, temperature: 0 }) : null; }));
  todo.forEach(([i, a, b], k) => { if (got[k]?.answer) ((sim.sameFor ||= {})[i] ||= {})[a < b ? `${a}|${b}` : `${b}|${a}`] = got[k].answer; });
  sim.sameCalls = (sim.sameCalls || 0) + todo.length;
  return todo.length;
}
// what they've heard lately: a count fading by half every hunger.half days
const heardNow = (sim, i) => { const h = sim.heardLately?.[i]; return h ? h.x * 0.5 ** ((sim.t - h.t) / 1440 / MEME.hunger.half) : 0; };
export function noteHeard(sim, i) { if (typeof i !== 'number') return; const H = (sim.heardLately ||= {}); H[i] = { x: heardNow(sim, i) + 1, t: sim.t }; }
// how hungry for news a villager is now, 0..(their appetite, about 0.5-1.5)
export function hungerOf(sim, i) {
  if (!MEME.on || !MEME.hunger.on || typeof i !== 'number') return 0;
  const d = sim.dispositions?.[i] || {}, appetite = 0.5 + ((d.credulity ?? 0.5) + (1 - (d.wariness ?? 0.5)) + (d.intelligence ?? 0.5)) / 3;
  return appetite / (1 + heardNow(sim, i) / MEME.hunger.sated);
}
// how much version b weighs for version a in villager i's eyes (MEME.pool): 0 for another story
export function kin(sim, i, a, b) {
  if (!MEME.on || !MEME.pool.on) return 0;
  if (MEME.ownJudge) {   // (their own judgement: asked at the next look if not yet)
    const k = a < b ? `${a}|${b}` : `${b}|${a}`, said = sim.sameFor?.[i]?.[k];
    if (said === undefined) { (sim.sameAsk ||= new Map()).set(`${i}|${k}`, [i, a, b]); return 0; }
    return said === 'same' ? MEME.pool.near : said === 'worse' || said === 'milder' ? MEME.pool.far : 0;
  }
  if (MEME.lineage.on) { const ka = branchOf(sim.cat, a); return ka !== a && ka === branchOf(sim.cat, b) ? MEME.lineage.near : 0; }   // (one side of one story)
  const E = sim.cat?.entries, ea = E?.get(a), eb = E?.get(b);
  if (!ea || !eb || (ea.family ?? ea.id) !== (eb.family ?? eb.id)) return 0;
  const stakes = e => e.rel === 'sharper' || e.rel === 'softer' ? e.rel : '';   // (the family's first and its variants: as told first)
  return stakes(ea) === stakes(eb) ? MEME.pool.near : MEME.pool.far * (1 - (sim.dispositions?.[i]?.grievance ?? 0.5));
}
// measure every meme not yet measured, and re-rank all (a charge is the share of known memes less charged); also plan aims
export async function chargeLook(sim, cat) {
  if (!MEME.on || !cat?.dups) return;
  const raw = (sim.memeRaw ||= new Map());
  for (const e of cat.list()) if (!raw.has(e.id)) { const m = await measure(cat.dups, e.label); if (m) { raw.set(e.id, m.raw); e.severity = m.sev; } }
  for (const p of sim.plots || []) if (p.aim && !(sim.aimCharge ||= {})[p.aim]) { const m = await measure(cat.dups, p.aim); if (m) sim.aimCharge[p.aim] = m.raw; }
  // the taste: every meme scored again by the living direction (the anchors' raw score kept for severity only)
  if (MEME.taste) {
    const ents = cat.list(), vs = await cat.dups.vectors(ents.map(e => e.label)), prior = await marksDirection(cat.dups);
    const aims = Object.keys(sim.aimCharge || {}), av = aims.length ? await cat.dups.vectors(aims) : [];
    if (vs && prior) {
      const vecs = new Map(ents.map((e, i) => [e.id, vs[i]])), d = tasteDirection(sim, prior, vecs);
      sim.memeVec = vecs;
      for (const [e, v] of ents.map((e, i) => [e, vs[i]])) raw.set(e.id, cos(v, d));
      aims.forEach((a, i) => { if (av?.[i]) sim.aimCharge[a] = cos(av[i], d); });
    }
  }
  const all = [...raw.values()].sort((a, b) => a - b), rank = x => { let lo = 0, hi = all.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid] < x) lo = mid + 1; else hi = mid; } return all.length ? lo / all.length : 0.5; };
  sim.memeCharge = new Map([...raw].map(([id, x]) => [id, rank(x)]));
  sim.aimRank = Object.fromEntries(Object.entries(sim.aimCharge || {}).map(([a, x]) => [a, rank(x)]));
}
// a plan's charge: its source meme's, else its aim's (0.5 until measured)
export const planCharge = (sim, plot, goal) => (goal?.from && sim.memeCharge?.has(goal.from)) ? chargeOf(sim, goal.from) : sim.aimRank?.[plot?.aim] ?? 0.5;
export const pull = c => 1 + MEME.chargePull * (c - 0.5);
// how far a plot has got: the objectives its leader has seen come true
export function progressOf(sim, plot) {
  const lead = plot && Object.keys(plot.members).find(k => plot.members[k].part === 'started it'), g = lead != null && sim.mind?.[lead]?.goal;
  return g && g.plot === plot.id ? (g.objectives || []).filter(o => o.status === 'got').length : 0;
}
export const progressPull = (sim, plot) => 1 + MEME.progress * Math.min(1, progressOf(sim, plot) / MEME.progressAt);
// a teller's mood: the strong feelings make what they say land harder
export const moodPull = (sim, id) => { const m = sim.mind?.[id]?.mood; return MEME.on && m && ['angry', 'afraid', 'sad'].includes(m.kind) ? 1 + MEME.moodTell * m.strength : 1; };

// a candidate close to a known meme about the same one, but under the bar for the same meme: a child, sharper or softer
export async function childOf(cat, cand, near) {
  if (!MEME.on || !near || near.score < MEME.childAt) return null;
  const [a, b] = await Promise.all([measure(cat.dups, near.entry.label), measure(cat.dups, cand.label)]);
  const d = a && b ? b.sev - a.sev : 0;
  return { parent: near.entry.id, family: near.entry.family ?? near.entry.id, topic: near.entry.topic, rel: d > MEME.sharpEps ? 'sharper' : d < -MEME.sharpEps ? 'softer' : 'variant', score: near.score };
}

// attention: the player engaged with these memes (their chat's claims, said or heard)
export function noteAttention(sim, cat, ids) {
  for (const id of ids) (sim.tasteLog ||= []).push({ id, t: sim.t });   // (the taste: MEME.taste)
  for (const id of ids) { const f = familyOf(cat, id), t = cat.entries.get(id)?.topic;
    (sim.attention ||= {})[f] = (sim.attention[f] || 0) + 1; if (t) (sim.attentionTopic ||= {})[t] = (sim.attentionTopic[t] || 0) + 1; }
}
// the questions a villager talked of with the player, and when (pinned in their forefront for MEME.metPin days)
export function noteMet(sim, cat, id, ids) {
  if (typeof id !== 'number') return;
  const m = ((sim.metYou ||= {})[id] ||= {});
  for (const c of ids) { const t = cat.entries.get(c)?.topic; if (t) m[t] = sim.t; }
}
export const attentionOf = (sim, cat, id) => sim.attention?.[familyOf(cat, id)] || 0;

// recency: when a question was last talked about (every exchange on it, voiced or not)
export function noteTalk(sim, events) { if (!MEME.on) return; const L = (sim.topicLast ||= {}); for (const e of events) if (e.topic) L[e.topic] = sim.t; }
const recency = (sim, t) => { const last = sim.topicLast?.[t.id] ?? t.t ?? 0, days = (sim.t - last) / 1440;
  return Math.max(MEME.recencyFloor, 0.5 ** (days / MEME.halfLife)); };
const novelty = (sim, cat, id) => { const e = cat?.entries?.get(id), t = e?.origin?.t; return t == null ? 1 : 1 + MEME.novelty * 0.5 ** ((sim.t - t) / 1440 / MEME.halfLife); };

// should this meme go (MEME.die)? Its question quiet for dieDays, few holding it, and nothing keeping it
export function quietDeath(sim, c, held) {
  if (!MEME.on || !MEME.die || held > MEME.dieHeld || !sim.cat?.entries?.has(c.id) || chargeOf(sim, c.id) >= MEME.dieSpare) return false;
  // (m3: by its question's last talk only 2 of 613 died: silent meetings raise every question) when it was itself last passed on
  const told = sim.models.map(m => m.inst.sinceTold?.(c.id)).filter(x => x != null), since = told.length ? Math.min(...told) : sim.t - (sim.cat.entries.get(c.id).origin?.t ?? sim.t);
  if (since < MEME.dieDays * 1440) return false;
  if (c.plan && sim.plots?.find(p => p.id === c.plan)?.status !== 'over') return false;
  if (attentionOf(sim, sim.cat, c.id) > 0) return false;
  return !Object.values(sim.mind || {}).some(m => m.goal?.from === c.id || m.goal?.topic === c.topic);
}

// how many questions a villager actively raises
export function frontSize(sim, a) {
  const d = sim.dispositions[a.id] || {}, F = MEME.front, g = mindOf(sim, a.id).goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
  const heft = !plot ? (g ? F.member : 0) : plot.members[a.id]?.part === 'started it' ? F.leader : F.member;
  return Math.max(1, Math.round(F.base + F.wit * (d.intelligence ?? 0.5) - (a.age >= F.old ? 1 : 0) - (a.age != null && a.age < F.young ? 1 : 0) + heft));
}
// the questions pinned for them: their goal's, their plot's own two (join / lead), and what they talked of with the stranger lately
function pinned(sim, a) {
  const g = mindOf(sim, a.id).goal, out = new Set(g?.topic ? [g.topic] : []);
  for (const p of sim.plots || []) if (p.status !== 'over' && p.members[a.id] && p.q) { out.add(p.q.join); out.add(p.q.lead); if (p.topic) out.add(p.topic); }
  for (const [t, at] of Object.entries(sim.metYou?.[a.id] || {})) if (sim.t - at <= MEME.metPin * 1440) out.add(t);
  return out;
}
// the topic chooser's weights, reshaped (sim.js chooseTopic): charge, novelty and attention of what they hold, recency of
// the question; then the forefront cap
// (memes.js lineage: friction) the stories two hold on opposite sides, and those a harm of one's landed on the other: their matter
// comes up more between them (no outcome: only what's likely to be raised)
function contested(sim, a, b, view, viewB) {
  if (!(MEME.on && MEME.lineage.on) || !viewB) return null;
  const sides = v => { const m = new Map(); for (const t of sim.topics) { if (t.open) continue; const d = v(t.id).dominant; if (!d) continue; const l = lineOf(sim.cat, d); if (l.sign != null) m.set(l.root, l.sign); } return m; };
  const A = sides(view), B = sides(viewB), out = new Set([...A].filter(([r, s]) => B.has(r) && B.get(r) !== s).map(([r]) => r));
  for (const r of [sim.landed?.[a.id]?.[b], sim.landed?.[b]?.[a.id]]) if (r != null) out.add(r);
  return out.size ? out : null;
}
// a story's share of the grown village (held as anyone's main view on any of its questions), counted once an hour (MEME.cap)
export function storyShares(sim, view) {
  const C = MEME.cap; if (sim._shares && sim.t - sim._shares.t < C.every) return sim._shares.by;
  const grown = sim.agents.filter(x => !x.gone && x.role !== 'child'), by = new Map();
  for (const x of grown) { const mine = new Set();
    for (const t of sim.topics) { if (t.open) continue; const d = view(x.id, t.id).dominant; if (d && sim.cat?.entries?.has(d)) mine.add(lineOf(sim.cat, d).root); }
    for (const r of mine) by.set(r, (by.get(r) || 0) + 1 / (grown.length || 1)); }
  sim._shares = { t: sim.t, by }; return by;
}
// a story led somewhere (a goal from it, a deed for it): its fatigue starts over (MEME.fatigue)
export function noteYield(sim, id) { if (!id || !sim.cat?.entries?.has(id)) return; (sim.famQuiet ||= {})[lineOf(sim.cat, id).root] = 0; }
export const fatigueOf = (sim, root) => !MEME.fatigue.on ? 1 : Math.max(MEME.fatigue.floor, 0.5 ** ((sim.famQuiet?.[root] || 0) / MEME.fatigue.half));
export function capOf(sim, root) { const C = MEME.cap, t = sim.cat?.entries?.get(root)?.origin?.t ?? 0, day = Math.floor(t / 1440);
  return day < C.byDay.length ? C.byDay[day] : C.after; }
export function reshape(sim, a, topics, w, view, viewB = null, b = null) {
  if (!MEME.on) return w;
  const cat = sim.cat, pin = pinned(sim, a), rub = contested(sim, a, b, view, viewB);
  const C = MEME.cap, lens = C.on && cat && (sim.models.find(x => x.def.id === sim.lens) || sim.models[0]), shares = lens ? storyShares(sim, (i, t) => lens.inst.view(i, t)) : null;
  const out = topics.map((t, i) => {
    if (t.open) return w[i];
    const dom = view(t.id).dominant;
    let x = w[i] * recency(sim, t);
    if (dom) x *= pull(chargeOf(sim, dom)) * novelty(sim, cat, dom) * (1 + MEME.attention * Math.log1p(attentionOf(sim, cat, dom)))
      * (fromPC(sim, dom) ? youRaised(sim, a.id) : 1)
      * (1 + MEME.hunger.raise * hungerOf(sim, a.id))   // (news hunger: a hungry villager raises what they hold more)
      * (rub && rub.has(lineOf(cat, dom).root) ? 1 + MEME.lineage.friction : 1);   // (friction: their contested matter)   // (Uri, 25 Oct: your matters, raised more by those you have influence with: standing.js)
    if (dom && cat) x *= fatigueOf(sim, lineOf(cat, dom).root);   // (fatigue)
    if (dom && shares && !pin.has(t.id)) { const r = lineOf(cat, dom).root; if ((shares.get(r) || 0) >= capOf(sim, r)) x *= C.over; }   // (the cap)
    return x;
  });
  // (the cap is over the questions they hold a view on and aren't pinned; one they hold nothing on carries nothing anyway)
  const n = frontSize(sim, a), ranked = topics.map((t, i) => [i, out[i]]).filter(([i]) => !topics[i].open && !pin.has(topics[i].id) && view(topics[i].id).dominant).sort((p, q) => q[1] - p[1]);
  if (MEME.frontBy === 'branch') {
    // a story's weight is all its questions' together; the top n stories keep theirs, the rest are raised rarely
    const by = new Map(); for (const [i, x] of ranked) { const k = branchOf(cat, view(topics[i].id).dominant); if (!by.has(k)) by.set(k, { x: 0, is: [] }); const b = by.get(k); b.x += x; b.is.push(i); }
    for (const b of [...by.values()].sort((p, q) => q.x - p.x).slice(n)) for (const i of b.is) out[i] *= MEME.outside;
  } else for (const [i] of ranked.slice(n)) out[i] *= MEME.outside;
  return out;
}
