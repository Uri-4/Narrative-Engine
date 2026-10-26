// The stranger's name (the user, 17 Oct). Tell a villager your name and they come to believe "The stranger in the blue
// cloak is called X"; that belief spreads like any other. Whoever holds it (or heard it from you) knows that X is the
// stranger: they're told so when they talk, to you or to each other, and beliefs about X take hold more strongly in
// them and give goals sooner (minds.js hotShareOf). PLACEHOLDER strength.
export const PCNAME = { strength: 1.5 };
// (a name you give is read with the rest of your line, and confirmed: chat.js readForce, nameGiven. The capital-letter rule
// that was here made "im MEAN" a name, 24 Oct)
const lens = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
// does this villager know the stranger by name?
export function knowsName(sim, id) {
  const P = sim.pcNameOf;
  if (!P?.name) return false;
  if (P.told[id]) return true;
  const c = sim.baseClaims.get(P.claim);
  return !!c && !!lens(sim).inst.view(id, c.topic).held.find(h => h.root === P.claim && h.w >= 0.1);
}
export const mentionsName = (sim, label) => !!sim.pcNameOf?.name && new RegExp(`\\b${sim.pcNameOf.name}\\b`).test(label || '');
// the player told this villager their name: the belief is born in them (a new name replaces an old one going forward)
export function tellName(sim, cat, a, name) {
  const P = sim.pcNameOf ||= { name: null, claim: null, told: {} };
  if (P.name !== name) {
    const e = cat.birth({ label: `The stranger in the blue cloak is called ${name}`, topic: null, newTopic: 'Who is the stranger in the blue cloak?', value: 0.7, from: null,
      origin: { kind: 'player', t: sim.t, by: 'player', with: a.id } });
    Object.assign(P, { name, claim: e.id, told: {} });
  }
  P.told[a.id] = true;
  sim.whisper(a.id, P.claim, 2, 'told by you', 'player');
  // beliefs naming X take hold more strongly in whoever knows X is the stranger
  sim.whisperBoost = (id, cid) => mentionsName(sim, sim.baseClaims.get(cid)?.label) && cid !== P.claim && knowsName(sim, id) ? PCNAME.strength : 1;
}
// the line for a prompt: what this villager knows of your name
// (with what they've heard of X, by name, right beside it: in their beliefs at large the small model never put the two
// together, test 17 Oct: "Brand was seen creeping round the old well" held, and "they say you're a traveller, that's all")
export function nameLine(sim, id) {
  if (!knowsName(sim, id)) return '';
  const N = sim.pcNameOf.name, L = lens(sim), heard = [];
  for (const t of sim.topics) for (const h of L.inst.view(id, t.id).held) {
    const c = sim.baseClaims.get(h.root);
    if (h.w >= 0.1 && h.root !== sim.pcNameOf.claim && mentionsName(sim, c?.label)) heard.push(c.label);
  }
  return `The stranger in the blue cloak is called ${N}: whatever is said of ${N} is said of them.` +
    (heard.length ? ` What you have heard of ${N}: ${[...new Set(heard)].slice(0, 4).map(x => `"${x}"`).join('; ')}.` : '');
}
