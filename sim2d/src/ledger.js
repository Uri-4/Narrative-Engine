// The ledger (16 Oct): what has actually happened in Ashwick, as opposed to what people believe. Each entry is one event
// (a step done, someone joining or refusing, an objective got or lost, a goal met or given up) in a fixed wording.
// Villagers know only part of it: what they did, were there for, saw, or heard. Hearing is the rumour system's job: an
// entry with a news claim is known to anyone who has come to hold that claim (MIND.heldShare of what they hold on its
// question); an entry without one (an objective, a lone villager giving up) stays with those it names.
// Only what nearly everyone knows goes into the setting (LEDGER.common).
// PLACEHOLDER thresholds, the designer's call.
export const LEDGER = {
  common: 0.9,     // share of adults who must know an entry for it to be in the setting, as common knowledge
  recent: 3,       // days an entry stays in a villager's "what you know has happened"
  shown: 5,        // most entries shown to a villager at once
};

export function record(sim, { kind, text, who = [], claim = null, goal = null, known = {} }) {
  sim.ledger ||= [];
  const e = { id: `L${sim.ledger.length + 1}`, t: sim.t, kind, text, who, claim, goal, known: {} };
  for (const [id, how] of Object.entries(known)) e.known[id] = { how, t: sim.t };
  sim.ledger.push(e);
  sim.pushLog?.({ t: sim.t, kind: 'ledger', entry: e.id, text });
  return e;
}
export function know(e, id, how, t) { if (!e.known[id]) { e.known[id] = { how, t }; return true; } return false; }
const adults = sim => sim.agents.filter(a => a.role !== 'child');

// who has come to hold an entry's news since the last look: they know it now, by hearing. Returns [[id, entry]] newly known.
export function hearLedger(sim, view, share) {
  const out = [];
  for (const e of sim.ledger || []) {
    if (!e.claim) continue;
    const c = sim.baseClaims.get(e.claim);
    if (!c || c.gone) continue;
    for (const a of adults(sim)) {
      if (e.known[a.id]) continue;
      const h = view(a.id, c.topic).held.find(x => x.root === e.claim);
      if (h && h.w >= share && know(e, a.id, 'heard', sim.t)) out.push([a.id, e]);
    }
  }
  return out;
}

// what a villager knows has happened lately, leaving out what they took part in (their own memory has that, in their words)
export function knownText(sim, id) {
  const es = (sim.ledger || []).filter(e => e.known[id] && !e.who.includes(id) && sim.t - e.t < LEDGER.recent * 1440 && !isCommon(sim, e));
  return es.slice(-LEDGER.shown).map(e => `${e.text} (${e.known[id].how === 'saw it' ? 'you saw it' : 'you heard'})`).join('; ');
}
export const isCommon = (sim, e) => Object.keys(e.known).filter(i => sim.agents[+i]?.role !== 'child').length >= LEDGER.common * adults(sim).length;
// the setting's line: what everyone knows has happened
export function commonText(sim) {
  return (sim.ledger || []).filter(e => isCommon(sim, e)).slice(-6).map(e => e.text).join('; ');
}
