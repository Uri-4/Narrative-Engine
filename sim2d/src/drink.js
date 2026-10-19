// Drink (the user, 19 Oct: "give some a drinking habit in personal lore, and an intoxication variable"; the tavern a good
// place for spilling secrets, for drinkers). A drinking habit is a trait (dispositions.js drink): it sets how often they go
// to the tavern of an evening (village.js) and, for the heavy drinkers, a line in their lore. While in the tavern of an
// evening they get drunk by their habit; it wears off after. How drunk they are is a plain fact in their prompt, with no hint
// what it leads to: what they say, and whether a secret comes out, is the model's (and the slip is read from the talk).
// PLACEHOLDERS
export const DRINK = {
  on: true,
  heavy: 0.7,     // a habit this strong is in their lore
  rate: 0.005,    // drunkenness a minute in the tavern of an evening, times (0.5 + habit)
  sober: 0.995,   // kept a minute elsewhere (about half gone in two hours; gone by morning)
  tipsy: 0.3, drunk: 0.6,
};
export function drinkLore(sim) {
  if (!DRINK.on) return;
  for (const a of sim.agents) {
    if (a.role === 'child' || (sim.dispositions[a.id]?.drink ?? 0) < DRINK.heavy) continue;
    if (!a.lore) a.lore = { public: 'drinks at the alehouse most nights', private: 'You drink more than you should.' };
    else a.lore = { ...a.lore, private: `${a.lore.private} You drink at the alehouse most nights, more than you should.` };
  }
}
// every minute
export function tickDrink(sim) {
  if (!DRINK.on) return;
  const evening = Math.floor(sim.t / 60) % 24 >= 18;
  for (const a of sim.agents) {
    if (a.gone || a.role === 'child') continue;
    if (evening && a.inside?.kind === 'tavern' && a.role !== 'tavernkeeper') a.drunk = Math.min(1, (a.drunk || 0) + DRINK.rate * (0.5 + (sim.dispositions[a.id]?.drink ?? 0.3)));
    else if (a.drunk && (a.drunk *= DRINK.sober) < 0.02) a.drunk = 0;
  }
}
export const drinkText = a => !DRINK.on ? '' : (a.drunk || 0) >= DRINK.drunk ? 'You have had a good deal to drink.' : (a.drunk || 0) >= DRINK.tipsy ? 'You have had a drink or two.' : '';
