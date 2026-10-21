// Buying grain from the lord (food.js buy_grain; Uri, 21 Oct): a standing price the lord sets in character at the first ask
// (his temper and mood before him); later buyers pay it with no model call; when he plans he may change it.
// Needs Ollama (the 7B).  node tests/food/buygrain.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, houseOf, registerFoodDeeds, priceText, lordPriceExtra } = await import(R + 'food.js');
const { MIND, DEEDS, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { LLM } = await import(R + 'llm.js');
MIND.on = true; MIND.news = false; FOOD.on = true; WORLD.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const rows = [];
for (const [temper, agree, mood] of [['generous, calm', 0.85, null], ['middling, calm', 0.5, null], ['grasping, calm', 0.15, null], ['middling, angry', 0.5, 'angry'], ['generous, sad', 0.85, 'sad']]) {
  const s = new Sim({ seed: 13, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); s.t = 6 * 1440 + rows.length * 61;
  const lord = s.agents.find(a => a.role === 'lord'); s.dispositions[lord.id].agreeableness = agree; s.food.hall.store = 70;
  if (mood) mindOf(s, lord.id).mood = { kind: mood, strength: 0.9, t: s.t };
  const buyers = s.agents.filter(a => houseOf(s, a.id) && a.role !== 'child' && a.role !== 'lord').filter((a, i, xs) => xs.findIndex(b => houseOf(s, b.id) === houseOf(s, a.id)) === i).slice(0, 2);
  for (const b of buyers) { houseOf(s, b.id).store = 0.5; mindOf(s, b.id).goal = { aim: `get food for the ${houseOf(s, b.id).family} household`, strength: 0.9, t: s.t, objectives: [] }; }
  await DEEDS.buy_grain.begin(s, buyers[0].id, { move: 'buy_grain', person: lord.id, text: 'buy grain' });
  const first = s.ledger.at(-1).text, price = priceText(s.food.price), calls = (LLM.trace || []).length;
  await DEEDS.buy_grain.begin(s, buyers[1].id, { move: 'buy_grain', person: lord.id, text: 'buy grain' });
  check(`${temper}: the second buyer pays the standing price, no model call`, (LLM.trace || []).length === calls, s.ledger.at(-1).text);
  rows.push(`  ${temper.padEnd(16)} ${price}\n  ${''.padEnd(16)} 1st: ${first}\n  ${''.padEnd(16)} 2nd: ${s.ledger.at(-1).text}`);
}
// his planning: the price is before him, and an answer changes it
{ const s = new Sim({ seed: 13, scenario: LORE_RICH }); setupFood(s); s.food.hall.store = 40; s.food.price = { sell: 'yes', pay: 'owe', rate: 1.5 };
  const x = lordPriceExtra(s), lord = s.agents.find(a => a.role === 'lord');
  check("the lord's planner is shown his price", x.who(s, lord.id) && /1\.5 bushels owed/.test(x.prompt(s)), x.prompt(s).slice(0, 110));
  x.apply(s, lord.id, { sell: 'yes', pay: 'land', rate: 12 }); check('and his answer resets it', s.food.price.pay === 'land' && s.food.price.rate === 12, priceText(s.food.price));
  x.apply(s, lord.id, { sell: 'no' }); check('or stops the selling', s.food.price.sell === 'no' && !DEEDS.buy_grain.who(s, s.agents.find(a => houseOf(s, a.id)).id)); }
console.log(rows.join('\n'));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
