// Buying grain from the lord (food.js buy_grain; Uri, 21 Oct: "if he wishes, and he sets the price"): the lord's model
// decides whether and at what price (land, or grain owed); the buyer's whether to pay; grain, land and debt move with it.
// Needs Ollama (7B for the lord, the default for the buyer).  node tests/food/buygrain.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, houseOf, registerFoodDeeds } = await import(R + 'food.js');
const { MIND, DEEDS, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
MIND.on = true; MIND.news = false; FOOD.on = true; WORLD.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const out = [];
for (const [temper, agree] of [['generous', 0.8], ['middling', 0.5], ['grasping', 0.2]]) for (let k = 0; k < 3; k++) {
  const s = new Sim({ seed: 13 + k, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); s.t = 6 * 1440 + k * 97;
  const lord = s.agents.find(a => a.role === 'lord'); s.dispositions[lord.id].agreeableness = agree; s.food.hall.store = 70;
  const can = s.agents.filter(a => houseOf(s, a.id) && a.role !== 'child' && a.role !== 'lord').sort((a, b) => houseOf(s, b.id).acres - houseOf(s, a.id).acres), buyer = can[k === 1 ? can.length - 1 : 0], h = houseOf(s, buyer.id); h.store = 0.5;
  mindOf(s, buyer.id).goal = { aim: `get food for the ${h.family} household`, strength: 0.9, t: s.t, objectives: [] };
  const before = { acres: h.acres, store: h.store, owed: h.owed || 0, hall: s.food.hall.store };
  await DEEDS.buy_grain.begin(s, buyer.id, { move: 'buy_grain', person: lord.id, text: 'buy grain' });
  const e = s.ledger.at(-1).text, moved = h.store - before.store;
  out.push(`  ${temper.padEnd(9)} ${e}  [acres ${before.acres}→${h.acres}, owed ${before.owed.toFixed(0)}→${(h.owed || 0).toFixed(0)}, hall ${before.hall}→${s.food.hall.store.toFixed(0)}]`);
  if (/bought/.test(e)) check(`${temper} ${k}: grain moved from the hall, and the price was paid`, moved >= 1 && Math.abs(before.hall - s.food.hall.store - moved) < 0.01 && (h.acres < before.acres || h.owed > before.owed));
  else check(`${temper} ${k}: no sale, nothing moved`, moved === 0 && s.food.hall.store === before.hall);
}
console.log(out.join('\n'));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
