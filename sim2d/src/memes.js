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
import { mindOf } from './minds.js';

export const MEME = {
  on: true,
  childAt: 0.78,       // this close (mxbai, about the same one): in the meme family; same or a child is asked of familyJudge. (0.65 put
                       // other stories in: "Beorn trades with a merchant" under "The trader cheats", m1. On the 60 labelled pairs, with the stakes
                       // question: 0.65 → 46/60, 8 wrongly joined; 0.78 → 53/60, none wrongly joined)
  familyJudge: 'qwen2.5:7b',   // null: no question; by closeness alone (dupAt merges, below it a child: weaker, tests/memes/children.mjs)
  anchors: ['a cruel, wicked, ruinous wrong', 'a deadly danger, people in terror', 'love and longing, a broken heart'],
  mild: 'a small, harmless, ordinary matter',
  sharpEps: 0.01,      // severity gap that makes a child sharper or softer (else a variant)
  chargePull: 0.5,     // (halved 19 Oct: charge ranks Uri's tentative marks only 62% right, tests/interest/charge.mjs) a meme's pull on talk, and its strength heard said: × (1 + chargePull × (charge − 0.5))
  front: { base: 2, wit: 3, old: 60, young: 18, leader: 2, member: 1 },   // forefront size: base + wit × intelligence, −1 old / young, + plot heft
  outside: 0.15,
  halfLife: 2,
  recencyFloor: 0.35,
  novelty: 1,          // a newborn meme's extra pull, halving every halfLife days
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
  dieDays: 2,
  dieHeld: 3,
  moodTell: 0.5,       // what an angry, afraid or grieving villager is heard say lands × (1 + moodTell × the mood's strength)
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
// the charge of a meme by its id (0.5 until measured)
export const chargeOf = (sim, id) => sim.memeCharge?.get(id) ?? 0.5;
export const familyOf = (cat, id) => cat?.entries?.get(id)?.family ?? id;
// measure every meme not yet measured, and re-rank all (a charge is the share of known memes less charged); also plan aims
export async function chargeLook(sim, cat) {
  if (!MEME.on || !cat?.dups) return;
  const raw = (sim.memeRaw ||= new Map());
  for (const e of cat.list()) if (!raw.has(e.id)) { const m = await measure(cat.dups, e.label); if (m) { raw.set(e.id, m.raw); e.severity = m.sev; } }
  for (const p of sim.plots || []) if (p.aim && !(sim.aimCharge ||= {})[p.aim]) { const m = await measure(cat.dups, p.aim); if (m) sim.aimCharge[p.aim] = m.raw; }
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
  if (!MEME.on || !MEME.die || held > MEME.dieHeld || !sim.cat?.entries?.has(c.id)) return false;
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
export function reshape(sim, a, topics, w, view) {
  if (!MEME.on) return w;
  const cat = sim.cat, pin = pinned(sim, a);
  const out = topics.map((t, i) => {
    if (t.open) return w[i];
    const dom = view(t.id).dominant;
    let x = w[i] * recency(sim, t);
    if (dom) x *= pull(chargeOf(sim, dom)) * novelty(sim, cat, dom) * (1 + MEME.attention * Math.log1p(attentionOf(sim, cat, dom)));
    return x;
  });
  // (the cap is over the questions they hold a view on and aren't pinned; one they hold nothing on carries nothing anyway)
  const n = frontSize(sim, a), ranked = topics.map((t, i) => [i, out[i]]).filter(([i]) => !topics[i].open && !pin.has(topics[i].id) && view(topics[i].id).dominant).sort((p, q) => q[1] - p[1]);
  for (const [i] of ranked.slice(n)) out[i] *= MEME.outside;
  return out;
}
