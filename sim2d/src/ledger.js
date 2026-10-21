// The ledger (16 Oct): what has actually happened in Ashwick, as opposed to what people believe. Each entry is one event
// (a step done, someone joining or refusing, an objective got or lost, a goal met or given up) in a fixed wording.
// Villagers know only part of it: what they did, were there for, saw, or heard. Hearing is the rumour system's job: an
// entry with a news claim is known to anyone who has come to hold that claim (MIND.heldShare of what they hold on its
// question); an entry without one (an objective, a lone villager giving up) stays with those it names.
// Two levels: 'step' (one villager went to another: "Isolde confronted Piers about the noises") and 'goal' (an objective
// got or lost, a goal come about or given up: "Isolde found out where Piers was that night"). Each entry carries its
// cause (the goal it was for, and who held it) and the entry before it in that goal's chain. Only those in on the goal
// are told the cause; to everyone else it's just what happened.
// Only goal-level entries that nearly everyone knows go into the setting (LEDGER.common): what the village as a whole
// knows has happened, not who asked whom what.
// PLACEHOLDER thresholds, the designer's call.
export const LEDGER = {
  common: 0.9,     // share of adults who must know an entry for it to be in the setting, as common knowledge...
  commonIntense: 0.5,   // ...falling to this for the most intense (intensityOf): the user, 17 Oct, "lower the bar for setting in
                        // relation to the intensity of a plot" (w14: Hild driven out by a plot of 8, known by 13 of 17, not in)
  // (Uri, 21 Oct, "per kind": t2, the lord driven out, known by 9 of ~30, never reached the setting) some things are public by
  // nature: each kind of entry its own bar, the lower of it and the intensity bar above. PLACEHOLDER numbers, Uri's to set
  kindBar: { death: 0.2, drive_out: 0.25, sickness: 0.3, outcome: 0.4 },
  tier2Bar: 0.15,  // ...and anything that befalls a tier 2 character (Uri, 21 Oct: "not the lord only: tier 2 characters, the
                   // player too"): one of tier2Roles, or the player ('you'), is in it
  tier2Roles: ['lord', 'steward', 'reeve', 'priest', 'smith', 'tavernkeeper'],   // PLACEHOLDER: Uri's list (the stranger?)
  intensity: { harm: 0.5, size: 0.3, days: 0.2, fullSize: 0.33, fullDays: 5 },   // what makes an entry intense, and when each counts in full
  recent: 3,       // days an entry stays in a villager's "what you know has happened"
  shown: 5,        // most entries shown to a villager at once
};

export function record(sim, { kind, level = 'step', text, who = [], claim = null, goal = null, cause = null, after = null, known = {}, harm = false }) {
  sim.ledger ||= [];
  const e = { id: `L${sim.ledger.length + 1}`, t: sim.t, kind, level, text, who, claim, goal, cause, after, known: {}, ...(harm ? { harm } : {}) };
  for (const [id, how] of Object.entries(known)) e.known[id] = { how, t: sim.t };
  sim.ledger.push(e);
  sim.pushLog?.({ t: sim.t, kind: 'ledger', entry: e.id, text });
  return e;
}
export function know(e, id, how, t) { if (!e.known[id]) { e.known[id] = { how, t }; return true; } return false; }
const adults = sim => sim.agents.filter(a => !a.gone && a.role !== 'child');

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

// is this villager in on the goal behind an entry (they hold it, or are in its plot)?
export const inOnIt = (sim, e, id) => !!e.cause && (e.cause.by === id || !!(e.cause.plot && sim.plots?.find(p => p.id === e.cause.plot)?.members[id]));
// the entry as a villager knows it: with its cause only if they're in on it
export const asKnown = (sim, e, id) => e.text + (inOnIt(sim, e, id) && e.cause.by !== id && !e.text.includes(e.cause.aim) ? `, for ${sim.agents[e.cause.by].name.split(' ')[0]}'s aim to ${e.cause.aim}` : '');
// what a villager knows has happened lately, leaving out what they took part in (their own memory has that, in their words)
export function knownText(sim, id) {
  const es = (sim.ledger || []).filter(e => e.known[id] && !e.who.includes(id) && sim.t - e.t < LEDGER.recent * 1440 && !(e.level === 'goal' && isCommon(sim, e)));   // (those are in the setting)
  const how = { 'saw it': 'you saw it', 'with them': 'you were with them', 'was there': 'you were there' };
  return es.slice(-LEDGER.shown).map(e => `${asKnown(sim, e, id)} (${how[e.known[id].how] || 'you heard'})`).join('; ');
}
// how intense an entry is, 0 to 1: someone harmed (a death, a harmful deed), and how big and how long-running the plotline
// behind it (its members, and those who left it, against the village's adults; days since it began). PLACEHOLDER weights
export function intensityOf(sim, e) {
  const I = LEDGER.intensity, p = e.cause?.plot && sim.plots?.find(x => x.id === e.cause.plot);
  const size = p ? (Object.keys(p.members).length + Object.keys(p.left || {}).length) / Math.max(1, adults(sim).length) : 0, days = p ? (e.t - (p.t ?? e.t)) / 1440 : 0;
  return Math.min(1, I.harm * !!(e.harm || e.kind === 'death') + I.size * Math.min(1, size / I.fullSize) + I.days * Math.min(1, days / I.fullDays));
}
export const barOf = (sim, e) => Math.min(LEDGER.common - (LEDGER.common - LEDGER.commonIntense) * intensityOf(sim, e), LEDGER.kindBar[e.kind] ?? 1,
  e.who.some(i => i === 'you' || LEDGER.tier2Roles.includes(sim.agents[i]?.role)) ? LEDGER.tier2Bar : 1);
export const isCommon = (sim, e) => Object.keys(e.known).filter(i => sim.agents[+i]?.role !== 'child').length >= barOf(sim, e) * adults(sim).length;
// the setting's line: what everyone knows has happened
export function commonText(sim) {
  // (each told once: long-a's setting had "Wynflaed Hale refused to reveal..." twice)
  return [...new Set((sim.ledger || []).filter(e => e.level === 'goal' && isCommon(sim, e)).map(e => e.text))].slice(-6).join('; ');
}
