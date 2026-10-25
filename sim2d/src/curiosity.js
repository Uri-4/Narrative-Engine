// Curiosity (Uri, 22 Oct, PROPOSED on branch curiosity: "has a villager approached the player? … curiosity meter"). Until now
// every talk with you began on your side. A villager's interest in you, 0..1, from the sim's own state, nothing rolled:
//   what they hold about you: claims naming the stranger in the blue cloak (or the name you gave), stories you told or
//   started, and what they know you did (the ledger) …
//   … times how open they are to you (their wariness toward you, familiar.js, so less as they come to know you).
// Past CURIOUS.bar, at a player turn, the most interested comes up to you and speaks first, about what drew them. One whose
// planned step is to go to you comes first of all (minds.js: the planner may now name you). Whether you answer is yours.
// PLACEHOLDER: every number here, Uri's to set.
import { towardYou } from './familiar.js';
import { mentionsName } from './pcname.js';

export const CURIOUS = {
  on: true,
  bar: 0.5,           // interest at which someone comes up to you
  heldAbout: 1,       // weight of a claim about you that they hold (by how firmly)
  heldYours: 0.4,     // ...of a story you told or started that they hold
  knownDid: 0.3,      // ...of a thing you did that they know of (ledger), each, at most knownMax of them
  knownMax: 3,
  scale: 0.8,         // interest = scale × pull × openness, at most 1
  againDays: 1,       // someone who came to you comes again only after this long
};
const lensOf = sim => (sim.models.find(m => m.def.id === sim.lens) || sim.models[0]).inst;
const ABOUT_YOU = /\b(stranger in the blue cloak|blue cloak|the stranger|a stranger)\b/i;
// is a claim about you (not the other stranger living here, who goes by his name)?
const aboutYou = (sim, label) => ABOUT_YOU.test(label || '') || mentionsName(sim, label);
const yours = (sim, cat, cid) => { const e = cat?.entries?.get(cid), root = e && cat.entries.get(e.family ?? e.id); return e?.origin?.by === 'player' || root?.origin?.by === 'player' || !!e?.toldByYou; };

// what draws one villager to you: { interest, why } (why: the claim or deed of yours foremost in their mind)
export function interestIn(sim, cat, id) {
  const a = sim.agents[id];
  if (!a || a.gone || a.role === 'child' || a.role === 'stranger' || a.role === 'raider') return { interest: 0, why: null };
  const lens = lensOf(sim), C = CURIOUS, pulls = [];
  for (const t of sim.topics) for (const h of lens.view(id, t.id).held) {
    if (h.w < 0.1) continue;
    const c = sim.baseClaims.get(h.root); if (!c || c.gone || c.doubt) continue;
    if (aboutYou(sim, c.label)) pulls.push([C.heldAbout * h.w, c.label]);
    else if (yours(sim, cat, h.root)) pulls.push([C.heldYours * h.w, c.label]);
  }
  const did = (sim.ledger || []).filter(e => e.known[id] && (ABOUT_YOU.test(e.text) || e.who?.includes('player'))).slice(-C.knownMax);
  for (const e of did) pulls.push([C.knownDid, e.text]);
  const pull = pulls.reduce((s, [w]) => s + w, 0), open = 1 - (towardYou(sim, id)?.wariness ?? 0.5);
  const why = pulls.sort((x, y) => y[0] - x[0])[0]?.[1] || null;
  return { interest: Math.min(1, C.scale * pull * open), why };
}
// who comes up to you now, if anyone: one whose step is to go to you first, else the most interested past the bar.
// busy(a): true if they can't come (talking with someone else, asleep, …), the caller's to say. { id, why, step } or null
export function whoComes(sim, cat, busy = () => false) {
  if (!CURIOUS.on) return null;
  const free = a => !a.gone && a.role !== 'child' && !busy(a) && !(sim.pcGrudge?.[a.id]?.left) && sim.t - (sim.approached?.[a.id] ?? -1e9) >= CURIOUS.againDays * 1440;
  const stepper = sim.agents.find(a => free(a) && sim.mind?.[a.id]?.goal?.step?.status === 'open' && sim.mind[a.id].goal.step.person === 'player');
  if (stepper) { const st = sim.mind[stepper.id].goal.step; return { id: stepper.id, why: st.text, step: st }; }
  let best = null;
  for (const a of sim.agents) { if (!free(a)) continue; const x = interestIn(sim, cat, a.id); if (x.interest >= CURIOUS.bar && (!best || x.interest > best.interest)) best = { id: a.id, ...x }; }
  return best && { id: best.id, why: best.why, interest: +best.interest.toFixed(2) };
}
// what they're told as they come up to you (their prompt's note; their words are theirs)
export const comeNote = (sim, c) => c.step ? `(You have sought out the stranger in the blue cloak yourself, to ${c.step.text.replace(/^./, x => x.toLowerCase())}. You speak first.)`
  : `(You have come up to the stranger in the blue cloak yourself, curious${c.why ? `: you have heard "${c.why}"` : ''}. You speak first.)`;
export const noteCame = (sim, id) => { (sim.approached ||= {})[id] = sim.t; };

