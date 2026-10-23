// The setting as knowledge (Uri, 22 Oct: "ledger is for events, setting is for knowledge; both should be permeable"). A fact is
// how things stand (who leads which faction, who collects the rent at whose word), not something that happened; the ledger keeps
// what happened. Each fact has versions (it changes as things change) and, for each villager who knows it, which version they
// know: one who heard only of the old way of things still thinks it so. A fact is learnt
//  - at once, by those it's set for (the members of a faction, the one who took a power and the one who gave it up)
//  - by coming to know an event that carries it (ledger.js know: hearing the news told, a slip, being there)
// and kept secret by those it's set secret for (a kept secret doesn't make it common knowledge). Common knowledge goes into
// everyone's setting (births.js world); the rest only into the prompts of those who know it (minds.js mindText).
// The setting's scenario text (the village, the lord, Martinmas) is lore, known to all, and stays as it is.
// PLACEHOLDER: FACTS.bar, FACTS.endedDays.
export const FACTS = {
  bar: 0.6,          // (TO BE REWORKED, Uri: the setting-level filter) a fact this share of adults know (not keeping it secret) is common knowledge
  endedDays: 3,      // a fact that no longer holds ("they have drifted apart") is still told this long, then dropped
};
const adults = sim => sim.agents.filter(a => !a.gone && a.role !== 'child');

// (TO BE REWORKED, Uri) the setting-level filter: lore, or known (not as a kept secret) by FACTS.bar of the adults
export function isCommonFact(sim, f) {
  if (f.lore) return true;
  const v = f.versions.length - 1, n = adults(sim).filter(a => f.known[a.id] && f.known[a.id].v === v && !f.known[a.id].secret).length;
  return n >= FACTS.bar * adults(sim).length;
}
const live = (sim, f) => !(f.ended != null && sim.t - f.ended > FACTS.endedDays * 1440);

// set (or change) a fact; known: { id: how } learn this version at once (secret: they keep it to themselves). ended: it no
// longer holds (its last version says how it ended)
export function setFact(sim, key, text, { known = {}, lore = false, secret = false, ended = false } = {}) {
  const F = (sim.facts ||= {});
  const f = F[key] ||= { key, versions: [], known: {}, lore: false, t: sim.t };
  if (f.versions.at(-1)?.text !== text) f.versions.push({ text, t: sim.t });
  if (lore) f.lore = true;
  f.ended = ended ? (f.ended ?? sim.t) : null;
  const v = f.versions.length - 1;
  for (const [id, how] of Object.entries(known)) f.known[id] = { v, how, t: sim.t, ...(secret ? { secret: true } : {}) };
  return f;
}
// one comes to know a fact as it stands now (a secret they keep stays kept)
export function learn(sim, key, id, how) {
  const f = sim.facts?.[key]; if (!f) return false;
  const v = f.versions.length - 1, k = f.known[id];
  if (k && k.v === v) return false;
  f.known[id] = { v, how, t: sim.t, ...(k?.secret ? { secret: true } : {}) };
  return true;
}
// an event carries facts: whoever knows it now learns them, and whoever comes to know it later (ledger.js know)
export function carry(sim, e, keys) {
  e.facts = [...new Set([...(e.facts || []), ...keys])];
  for (const [id, x] of Object.entries(e.known)) for (const k of keys) learn(sim, k, id, x.how);
}
export const knowsFact = (sim, key, id) => { const f = sim.facts?.[key]; return !!f && live(sim, f) && (!!f.known[id] || isCommonFact(sim, f)); };
// the fact as one knows it: common knowledge as it stands; else the version they heard
export function factAs(sim, key, id) {
  const f = sim.facts?.[key]; if (!f || !live(sim, f)) return null;
  if (isCommonFact(sim, f)) return f.versions.at(-1).text;
  return f.known[id] ? f.versions[f.known[id].v].text : null;
}
// the setting's line: how things stand, as everyone knows (births.js world)
export const commonFactsText = sim => Object.values(sim.facts || {}).filter(f => live(sim, f) && isCommonFact(sim, f)).map(f => f.versions.at(-1).text).join('; ');
// what one knows of how things stand, beyond what everyone knows (minds.js mindText); those they keep secret marked so
export function factsText(sim, id) {
  const mine = Object.values(sim.facts || {}).filter(f => live(sim, f) && f.known[id] && !isCommonFact(sim, f));
  const open = mine.filter(f => !f.known[id].secret).map(f => f.versions[f.known[id].v].text);
  const kept = mine.filter(f => f.known[id].secret).map(f => f.versions[f.known[id].v].text);
  return [open.length ? `You know how things stand: ${open.join('; ')}.` : '', kept.length ? `You know, and keep to yourself: ${kept.join('; ')}.` : ''].filter(Boolean).join(' ');
}
