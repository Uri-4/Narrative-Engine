// Tuning FOOD (src/food.js) with no model: the real setup and daily step, 150 days, no one acting on their hunger.
// For each setting, over seeds: houses short at Martinmas, first starvation, deaths by day 60 and by day 150.
//   node tests/food/sweep.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, foodDay } = await import(R + 'food.js'); const { MIND } = await import(R + 'minds.js');
MIND.news = false;
const base = { ...FOOD };
function trial(P, seed) {
  Object.assign(FOOD, base, P, { on: true });
  const s = new Sim({ seed, scenario: LORE_RICH }); setupFood(s);
  const houses = Object.values(s.food.houses); let short = 0, first = null, d60 = 0;
  for (let d = 1; d <= 150; d++) { s.t = d * 1440; const before = s.food.starved; foodDay(s);
    if (d === FOOD.martinmas) short = houses.filter(h => h.owed > 0.05).length;
    if (s.food.starved > before && first == null) first = d; if (d === 60) d60 = s.food.starved; }
  return { short, first, d60, d150: s.food.starved, houses: houses.length, people: s.agents.filter(a => !['stranger', 'raider', 'lord'].includes(a.role)).length };
}
const seeds = [1, 2, 3, 5, 13];
console.log('yield · other · rent → per seed: short at Martinmas / first death day / dead by 60 / dead by 150 (of people)');
for (const yld of [8, 9, 10]) for (const other of [0.2, 0.3]) for (const rent of [0.2, 0.3, 0.4]) {
  const r = seeds.map(sd => trial({ yield: yld, other, rent }, sd));
  console.log(`  ${yld} · ${other} · ${rent} → ` + r.map(x => `${x.short}/${x.houses} ${x.first ?? '-'} ${x.d60} ${x.d150}/${x.people}`).join(' | '));
}
