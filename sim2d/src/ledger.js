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
import { learn } from './facts.js';
export const LEDGER = {
  common: 0.9,     // share of adults who must know an entry for it to be in the setting, as common knowledge...
  commonIntense: 0.5,   // ...falling to this for the most intense (intensityOf): the user, 17 Oct, "lower the bar for setting in
                        // relation to the intensity of a plot" (w14: Hild driven out by a plot of 8, known by 13 of 17, not in)
  // (Uri, 21 Oct, "per kind": t2, the lord driven out, known by 9 of ~30, never reached the setting) some things are public by
  // nature: each kind of entry its own bar, the lower of it and the intensity bar above. PLACEHOLDER numbers, Uri's to set
  kindBar: { death: 0.2, drive_out: 0.25, sickness: 0.3, outcome: 0.4, power: 0.15, 'refused order': 0.4, faction: 0.6 },   // (authority.js: who carries out whose word is setting at 15%, PLACEHOLDER)
  doerSeen: 0.5,   // a killing's or an attack's doer is named in the setting only if this share of adults saw it (Uri: the intrigue). PLACEHOLDER
  tier2Bar: 0.15,  // ...and anything that befalls a tier 2 character (Uri, 21 Oct: "not the lord only: tier 2 characters, the
                   // player too"): one of tier2Roles, or the player ('player'), is in it
  tier2Roles: ['lord', 'priest'],   // (Uri, 21 Oct: "tier 2 is lord, priest, player")
  intensity: { harm: 0.5, size: 0.3, days: 0.2, fullSize: 0.33, fullDays: 5 },   // what makes an entry intense, and when each counts in full
  recent: 3,       // days an entry stays in a villager's "what you know has happened"
  shown: 5,        // most entries shown to a villager at once
  // (Uri, 22 Oct: noteworthy events in the prompt, the fix for talk too tame to feed the story) on: the entries shown are the
  // most noteworthy a villager knows of the last noteRecent days, not the newest. Noteworthy = how much it matters (its kind,
  // and intensityOf) × how near it comes to them (kin, a grudge, fondness, their own plot) × saw or heard × fading by the day.
  // PLACEHOLDER weights
  noteworthy: false,
  noteRecent: 7,
  noteHalf: 1.5,   // days for an entry to count half
  noteKind: { death: 1, kill: 1, attack: 1, steal_grain: 1, drive_out: 1, threaten: 1, raid: 1, raided: 1, 'refused order': 0.9, sickness: 0.7,
    split: 0.8, faction: 0.8, power: 0.8, 'came to nothing': 0.6, outcome: 0.6, 'gave up': 0.5, confront: 0.6, convince: 0.5, question: 0.5, command: 0.7,
    wedding: 0.6, birth: 0.4, spoil: 0.2, judge: 0.9 },   // (judge: a judgment before the village, authority.js, PROPOSED)
  noteDefault: 0.3,
  noteNear: { kin: 1, grudge: 1, fond: 0.5, plot: 0.5 },
  noteHeard: 0.6,
  shownFull: 6,    // the setting's latest events in full; older ones shortened unless renewed (commonText)
  renewDays: 2,    // ...an older one whose news was passed on this lately is in full again
};

// by: who did it, the player ('player') among them, where `who` leaves the player out (standing.js: a deed counts for its doers)
export function record(sim, { kind, level = 'step', text, who = [], claim = null, goal = null, cause = null, after = null, known = {}, harm = false, by = null }) {
  sim.ledger ||= [];
  const e = { id: `L${sim.ledger.length + 1}`, t: sim.t, kind, level, text, who, claim, goal, cause, after, known: {}, ...(harm ? { harm } : {}), ...(by ? { by } : {}) };
  for (const [id, how] of Object.entries(known)) e.known[id] = { how, t: sim.t };
  sim.ledger.push(e);
  sim.onRecord?.(e);   // (sanity.js: the shocks)
  sim.pushLog?.({ t: sim.t, kind: 'ledger', entry: e.id, text });
  return e;
}
// (facts.js: knowing an event teaches the facts it carries)
export function know(e, id, how, t, sim = null) { if (!e.known[id]) { e.known[id] = { how, t }; if (sim && e.facts) for (const k of e.facts) learn(sim, k, id, how); return true; } return false; }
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
      if (h && h.w >= share && know(e, a.id, 'heard', sim.t, sim)) out.push([a.id, e]);
    }
  }
  return out;
}

// is this villager in on the goal behind an entry (they hold it, or are in its plot)?
export const inOnIt = (sim, e, id) => !!e.cause && (e.cause.by === id || !!(e.cause.plot && sim.plots?.find(p => p.id === e.cause.plot)?.members[id]));
// the entry as a villager knows it: with its cause only if they're in on it
export const asKnown = (sim, e, id) => (e.known[id]?.how === 'at the burial' ? publicText(sim, e) : e.text) +   // (the burial shows a death, not who did it)
   (inOnIt(sim, e, id) && e.cause.by !== id && !e.text.includes(e.cause.aim) ? `, for ${sim.agents[e.cause.by].name.split(' ')[0]}'s aim to ${e.cause.aim}` : '');
// what a villager knows has happened lately, leaving out what they took part in (their own memory has that, in their words)
export function knownText(sim, id) {
  // (those in the setting are left out, unless the setting hides what they know: who did it, for a witness or one who heard it)
  const es = (sim.ledger || []).filter(e => e.known[id] && !e.who.includes(id) && sim.t - e.t < (LEDGER.noteworthy ? LEDGER.noteRecent : LEDGER.recent) * 1440 &&
    !(e.level === 'goal' && isCommon(sim, e) && (publicText(sim, e) === e.text || e.known[id].how === 'at the burial')));
  const how = { 'saw it': 'you saw it', 'with them': 'you were with them', 'was there': 'you were there' };
  const shown = LEDGER.noteworthy ? es.map(e => [e, noteworthyOf(sim, e, id)]).sort((a, b) => b[1] - a[1]).slice(0, LEDGER.shown).map(([e]) => e).sort((a, b) => a.t - b.t) : es.slice(-LEDGER.shown);
  return shown.map(e => `${asKnown(sim, e, id)} (${how[e.known[id].how] || 'you heard'})`).join('; ');
}
// how noteworthy an entry is to one who knows it (LEDGER.noteworthy)
export function noteworthyOf(sim, e, id) {
  const N = LEDGER.noteNear, a = sim.agents[id], others = e.who.filter(w => typeof w === 'number' && w !== id);
  const near = (others.some(w => sim.agents[w]?.family === a?.family) ? N.kin : 0)
    + (others.some(w => sim.grudges?.[id]?.[w] || sim.grudges?.[w]?.[id]) ? N.grudge : 0)
    + (others.some(w => (sim.fond?.[id]?.[w] || 0) > 0.3) ? N.fond : 0)
    + (e.cause?.plot && sim.plots?.find(p => p.id === e.cause.plot)?.members[id] ? N.plot : 0);
  const saw = ['saw it', 'with them', 'was there', 'did it'].includes(e.known[id]?.how);
  return ((LEDGER.noteKind[e.kind] ?? LEDGER.noteDefault) + intensityOf(sim, e)) * (1 + near) * (saw ? 1 : LEDGER.noteHeard) * 0.5 ** ((sim.t - e.t) / (LEDGER.noteHalf * 1440));
}
// how intense an entry is, 0 to 1: someone harmed (a death, a harmful deed), and how big and how long-running the plotline
// behind it (its members, and those who left it, against the village's adults; days since it began). PLACEHOLDER weights
export function intensityOf(sim, e) {
  const I = LEDGER.intensity, p = e.cause?.plot && sim.plots?.find(x => x.id === e.cause.plot);
  const size = p ? (Object.keys(p.members).length + Object.keys(p.left || {}).length) / Math.max(1, adults(sim).length) : 0, days = p ? (e.t - (p.t ?? e.t)) / 1440 : 0;
  return Math.min(1, I.harm * !!(e.harm || e.kind === 'death') + I.size * Math.min(1, size / I.fullSize) + I.days * Math.min(1, days / I.fullDays));
}
export const barOf = (sim, e) => Math.min(LEDGER.common - (LEDGER.common - LEDGER.commonIntense) * intensityOf(sim, e), LEDGER.kindBar[e.kind] ?? 1,
  e.who.some(i => i === 'player' || LEDGER.tier2Roles.includes(sim.agents[i]?.role)) ? LEDGER.tier2Bar : 1);
// (22 Oct sweep: the dead and the driven out were counted among those who know it, against a bar of the living, so in a run with
// deaths an event reached the setting with fewer of the living knowing it than the bar asks)
// (Uri, 22 Oct: the setting is permeable) a secret kept by those who know it doesn't make it common knowledge
export const isCommon = (sim, e) => Object.keys(e.known).filter(i => { const a = sim.agents[+i]; return a && !a.gone && a.role !== 'child' && !e.known[i].secret; }).length >= barOf(sim, e) * adults(sim).length;
// the setting's line: what everyone knows has happened
// (Uri, 21 Oct: the last 6 only meant the lord's expulsion was gone after 6 more; "shorten older events or combine them";
// "if its beliefs are renewed, its full text") the latest LEDGER.shownFull in full, and any older one whose news is still
// being passed on (its claim told within LEDGER.renewDays); the rest shortened and grouped by kind, with the day
// when, as a villager would say it (a prompt has no day count: "day 4" meant nothing to them)
const ago = (sim, t) => { const d = Math.floor(sim.t / 1440) - Math.floor(t / 1440); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
// how long since any version of this news was passed on: the meme, its family, or anything on its question (t6: the killing
// was retold as other versions, and the setting shortened it as if forgotten)
const told = (sim, claim) => {
  const E = sim.cat?.entries, e = E?.get(claim), fam = e?.family ?? claim, ids = E ? [...E.values()].filter(x => x.id === claim || (x.family ?? x.id) === fam || (e?.topic && x.topic === e.topic)).map(x => x.id) : [claim];
  return Math.min(Infinity, ...ids.flatMap(id => (sim.models || []).map(m => m.inst.sinceTold?.(id))).filter(x => x != null));
};
// (Uri, 21 Oct: "if the setting credits the killer, there goes the intrigue") a killing or an attack is public, but who did it
// is known only to those who saw it; the rest have heard it said, a belief. The setting names the doer only if LEDGER.doerSeen
// of the adults saw it (t6: 10 of 23 saw Wulfric kill Aelfwynn at noon; the death's own 20% bar named him)
const SEEN = new Set(['saw it', 'was there', 'did it']);
export function publicText(sim, e) {
  const k = e.kind === 'death' && e.text.match(/^(.+?) was killed by (.+)$/), at = e.kind === 'attack' && e.text.match(/^(.+?) attacked (.+?)(,| and |$)/);
  if (!k && !at) return e.text;
  const seen = Object.entries(e.known).filter(([i, x]) => SEEN.has(x.how) && sim.agents[+i]?.role !== 'child').length;
  if (seen >= LEDGER.doerSeen * adults(sim).length) return e.text;
  return k ? `${k[1]} was found killed; who did it is not known for certain` : `${at[2]} was attacked`;
}
function shortOf(sim, e) {
  const day = ago(sim, e.t);
  if (e.kind === 'drive_out') return ['driven out', `${e.text.match(/drove (.+?) out of/)?.[1] || e.text} (${day})`];
  // (t6: "died: Aelfwynn" lost who killed her) a killing keeps the killer
  if (e.kind === 'death') { const k = publicText(sim, e).match(/^(.+?) was killed by (.+)$/), f = publicText(sim, e).match(/^(.+?) was found killed/);
    return ['died', `${k ? `${k[1]}, killed by ${k[2].split(' ')[0]}` : f ? `${f[1]}, found killed` : e.text.match(/^(.+?) (died|was killed|starved)/)?.[1] || e.text} (${day})`]; }
  // (t6: "Bebba failed to bring about" cut before what) the first clause, past a colon, up to 12 words
  const w = e.text.split(/[,;]/)[0].split(/\s+/);
  return ['also', `${w.slice(0, 12).join(' ')}${w.length > 12 ? '…' : ''} (${day})`];
}
export function commonText(sim) {
  // (each told once: long-a's setting had "Wynflaed Hale refused to reveal..." twice)
  const seen = new Set(), all = (sim.ledger || []).filter(e => e.level === 'goal' && isCommon(sim, e) && !seen.has(e.text) && seen.add(e.text));
  const full = all.filter((e, i) => i >= all.length - LEDGER.shownFull || (e.claim && told(sim, e.claim) < LEDGER.renewDays * 1440));
  const older = all.filter(e => !full.includes(e)), groups = {};
  for (const e of older) { const [k, x] = shortOf(sim, e); (groups[k] ||= []).push(x); }
  const earlier = Object.entries(groups).map(([k, xs]) => k === 'also' ? xs.join('; ') : `${k}: ${xs.join(', ')}`).join('; ');
  // (Uri: "does setting text have chronology") oldest first, each with its day
  return (earlier ? `Earlier: ${earlier}. Then: ` : '') + full.map(e => `${publicText(sim, e)} (${ago(sim, e.t)})`).join('; ');
}
