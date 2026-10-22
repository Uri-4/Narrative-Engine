// Mutation in retelling (Uri, 22 Oct: "mutation through retelling, but careful"; "mutation should be able to invent, as long as
// it doesn't contradict that NPC's ledger access"). Behind BIRTH.retell (off until tested: tests/talk/ab.py).
//  - what a speaker passes on: the stories they hold most firmly themselves (not the village's talk in general)
//  - how they retell: from their own temperament (dispositions.js), so the drift is theirs: the aggrieved make it someone's
//    fault, the wary suspect more behind it, the credulous tell it as sure, the anxious fear the worst, those who resent those
//    above them sharpen what's said against them and the loyal soften it; the steady and doubtful tell it as they heard it.
//    A retold version that changes the stakes is born a child of the story it came from (memes.js families), so it stays
//    traceable to who changed it
//  - the bound: a claim that contradicts what the speaker knows is not born (knownContradiction): someone they talked with
//    today called dead, or a death they know of given another cause or killer
// PLACEHOLDER: the trait bars and the wordings.
export const RETELL = { high: 0.65, low: 0.35, held: 2 };

const lensOf = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
const first = a => a.name.split(' ')[0];

// the stories this speaker holds most firmly, as their main view
function heldStories(sim, id) {
  const v = t => lensOf(sim).inst.view(id, t.id);
  return sim.topics.filter(t => !t.open).map(t => [t, v(t)]).filter(([, x]) => x.dominant && !sim.baseClaims.get(x.dominant)?.doubt && !sim.baseClaims.get(x.dominant)?.plan)
    .sort((a, b) => (b[1].conviction || 0) - (a[1].conviction || 0)).slice(0, RETELL.held).map(([, x]) => sim.baseClaims.get(x.dominant)?.label).filter(Boolean);
}
// how they tell a story on, from their temperament (the strongest leanings, at most two)
function styleOf(d) {
  const H = RETELL.high, L = RETELL.low, s = [];
  if ((d.grievance ?? 0.5) > H) s.push([d.grievance, 'you make it somebody\'s fault']);
  if ((d.wariness ?? 0.5) > H) s.push([d.wariness, 'you suspect there is more behind it than people say']);
  if ((d.credulity ?? 0.5) > H) s.push([d.credulity, 'you tell what you heard as if it were certain']);
  if ((d.neuroticism ?? 0.5) > H) s.push([d.neuroticism, 'you fear the worst and say so']);
  if ((d.loyalty ?? 0.5) < L) s.push([1 - d.loyalty, 'you make the worst of anything said against those above you']);
  if ((d.loyalty ?? 0.5) > H) s.push([d.loyalty, 'you soften anything said against those above you']);
  if (!s.length && (d.credulity ?? 0.5) < L) return 'you tell it as you heard it, no more';
  return s.sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]).join(', and ');
}
// the line in the turn prompt (births.js PROMPTS.turn, in place of the village's talk in general)
export function retellText(sim, a) {
  const held = heldStories(sim, a.id), style = styleOf(sim.dispositions[a.id] || {});
  if (!held.length) return '';
  return `What you have heard and may pass on: ${held.map(l => `"${l}"`).join('; ')}.` + (style ? ` When you pass a story on, ${style}.` : '');
}

const DEATH = /\b(kill(ed|ing)?|died|dies|dead|death|slain|slew|murder(ed)?|perished|buried)\b/i;
// a claim that contradicts what this speaker knows (their ledger access, and whom they've talked with today): the reason, or ''
export function knownContradiction(sim, label, id, cat) {
  if (typeof id !== 'number' || !DEATH.test(label || '')) return '';
  const named = sim.agents.filter(a => a.id !== id && new RegExp(`\\b${first(a)}\\b`).test(label));
  for (const x of named) {
    // they talked with them today, and they're alive
    if (!x.gone && (cat?.talks || []).some(t => sim.t - t.t < 1440 && ((t.a === id && t.b === x.id) || (t.b === id && t.a === x.id)))) return `${first(x)} is alive: they talked today`;
    // a death of theirs the speaker knows of, told with another killer or cause
    const e = (sim.ledger || []).find(e => e.kind === 'death' && e.who.includes(x.id) && e.known[id]);
    if (e) {
      const killer = e.who.map(i => sim.agents[i]).find(a => a && a.id !== x.id);
      const claimKiller = sim.agents.find(a => a.id !== x.id && a.id !== id && named.includes(a) && new RegExp(`\\b${first(a)}\\b.{0,40}\\b(kill|murder|slew)`, 'i').test(label));
      if (killer && claimKiller && claimKiller.id !== killer.id) return `they know ${first(killer)} killed ${first(x)}`;
      if (!killer && claimKiller) return `they know ${first(x)} was not killed by anyone`;
      if (killer && /\b(sick|fever|plague|illness)/i.test(label)) return `they know ${first(killer)} killed ${first(x)}`;
    }
  }
  return '';
}
