// Familiarity with the player (Uri, 19 Oct: "is there a mechanic that time spent familiarizing with an NPC lowers
// wariness?" There wasn't: wariness was a fixed trait). Each villager comes to know you a little more with every
// exchange that didn't offend them, less so the warier they are; it fades slowly while you stay away. Toward you, their
// wariness is their trait × (1 − FAMILIAR.max × familiarity): how guarded they sound, how short their answers, how much
// what you tell them counts. Their prompt says so as a plain fact. PLACEHOLDERS
export const FAMILIAR = { on: true, gain: 0.12, fade: 0.97, max: 0.7, some: 0.3, well: 0.6 };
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
// once a day
export function fadeFamiliar(sim) { for (const k of Object.keys(sim.familiar || {})) if ((sim.familiar[k] *= FAMILIAR.fade) < 0.02) delete sim.familiar[k]; }
export function familiarText(sim, id) {
  const f = familiarity(sim, id);
  return f >= FAMILIAR.well ? 'You know this stranger well by now.' : f >= FAMILIAR.some ? 'You have come to know this stranger a little.' : '';
}
