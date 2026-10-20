// Familiarity with the player (Uri, 19 Oct: "is there a mechanic that time spent familiarizing with an NPC lowers
// wariness?" There wasn't: wariness was a fixed trait). Each villager comes to know you a little more with every
// exchange that didn't offend them, less so the warier they are; it fades slowly while you stay away. Toward you, their
// wariness is their trait × (1 − FAMILIAR.max × familiarity): how guarded they sound, how short their answers, how much
// what you tell them counts. Their prompt says so as a plain fact. PLACEHOLDERS
export const FAMILIAR = { on: true, gain: 0.12, fade: 0.97, max: 0.7, some: 0.3, well: 0.6,
  meet: 0.04 };   // (20 Oct) a villager and a stranger in the village (Wilfrith Wanderer): each meeting, as gain for the player but smaller (they meet often)
export const familiarity = (sim, id) => sim.familiar?.[id] || 0;
// their temperament as they are toward you now
export function towardYou(sim, id, d = sim.dispositions[id]) {
  if (!FAMILIAR.on || !d) return d;
  return { ...d, wariness: d.wariness * (1 - FAMILIAR.max * familiarity(sim, id)) };
}
// after an exchange with you: offended (their grudge rose) teaches them nothing good
export function noteChat(sim, id, offended) {
  if (!FAMILIAR.on || offended) return;
  const f = (sim.familiar ||= {}), w = sim.dispositions[id]?.wariness ?? 0.5;
  f[id] = Math.min(1, (f[id] || 0) + FAMILIAR.gain * (1 - 0.5 * w) * (1 - (f[id] || 0)));
}
// a villager and a stranger who lives among them (role 'stranger', not the player): each meeting, a villager comes to know
// them a little more, less so the warier they are; their wariness toward that stranger eases the same way (fondness.js chemistry)
export const knows = (sim, a, b) => sim.familiarNpc?.[`${a}>${b}`] || 0;
export const warinessToward = (sim, a, b) => (sim.dispositions[a]?.wariness ?? 0.5) * (FAMILIAR.on ? 1 - FAMILIAR.max * knows(sim, a, b) : 1);
export function noteMeetings(sim, events) {
  if (!FAMILIAR.on) return;
  for (const e of events) {
    const x = sim.agents[e.speaker], y = sim.agents[e.listener];
    if (!x || !y || (x.role === 'stranger') === (y.role === 'stranger')) continue;
    const [v, s] = x.role === 'stranger' ? [y, x] : [x, y], k = `${v.id}>${s.id}`, f = (sim.familiarNpc ||= {}), w = sim.dispositions[v.id]?.wariness ?? 0.5;
    f[k] = Math.min(1, (f[k] || 0) + FAMILIAR.meet * (1 - 0.5 * w) * (1 - (f[k] || 0)));
  }
}
// once a day
export function fadeFamiliar(sim) {
  for (const m of [sim.familiar, sim.familiarNpc]) for (const k of Object.keys(m || {})) if ((m[k] *= FAMILIAR.fade) < 0.02) delete m[k];
}
export function familiarText(sim, id) {
  const f = familiarity(sim, id);
  return f >= FAMILIAR.well ? 'You know this stranger well by now.' : f >= FAMILIAR.some ? 'You have come to know this stranger a little.' : '';
}
