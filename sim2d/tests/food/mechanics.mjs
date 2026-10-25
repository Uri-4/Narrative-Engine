// The food mechanics, each checked on the real code (src/food.js). No model except where marked (LLM=1).
//   node tests/food/mechanics.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, foodDay, foodText, houseOf, daysLeft, registerFoodDeeds } = await import(R + 'food.js');
const { MIND, mindOf, DEEDS, mindText } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
MIND.on = true; MIND.news = false; FOOD.on = true; WORLD.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const fresh = () => { const s = new Sim({ seed: 13, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); return s; };

// setup
let s = fresh(); const H = Object.values(s.food.houses);
check('every household has fields and a store', H.length >= 5 && H.every(h => h.acres > 0 && h.store >= 0), `${H.length} houses`);
const blighted = H.filter(h => h.blight >= 0.6);
check('lore of blighted low fields gives a blighted house', blighted.length >= 1, blighted.map(h => h.family).join(','));
check('the lord, the stranger have no household', !s.agents.filter(a => ['lord', 'stranger'].includes(a.role)).some(a => houseOf(s, a.id)));

// eating, and the prompt
const a0 = s.agents.find(a => houseOf(s, a.id) && a.role !== 'child'), h0 = houseOf(s, a0.id), st0 = h0.store;
s.t = 1440; foodDay(s);
check('a day of eating takes from the store', h0.store < st0 || st0 === 0, `${st0.toFixed(1)} → ${h0.store.toFixed(1)}`);
h0.store = 1000; const easy = foodText(s, a0), plan = foodText(s, a0, true);
check('in talk, a comfortable house has no food line (Uri: food took over the story)', !/days/.test(easy) && !/In Ashwick/.test(easy), easy || '(none)');
check('the planner sees it all', /days/.test(plan) && /food-rent/.test(plan) && /In Ashwick/.test(plan), plan.slice(0, 90));
h0.store = 0.5; const short = foodText(s, a0);
check('in talk, a house running short has its numbers', /days/.test(short) && /go hungry|nothing left/.test(short), short.slice(0, 90));
check('mindText carries it', mindText(s, a0).includes('grain in store'));
const hsx = Object.values(s.food.houses); for (const h of hsx) h.store = 0.5;
check('a real dearth puts the village in every prompt', /In Ashwick/.test(foodText(s, a0)));
for (const h of hsx) h.store = 1000;

// Martinmas
s = fresh(); for (const h of Object.values(s.food.houses)) h.store = h.family === Object.keys(s.food.houses)[0] ? 0.5 : 500;
s.t = FOOD.martinmas * 1440; foodDay(s);
const hs = Object.values(s.food.houses);
check('the rent is collected at Martinmas', hs.every(h => h.rentDone) && s.food.rentIn > 0, `in ${s.food.rentIn.toFixed(0)} of ${s.food.rentDue.toFixed(0)}`);
check('a short house owes the rest', hs[0].owed > 0, `owes ${hs[0].owed.toFixed(1)}`);
check('a short house is news (the ledger)', (s.ledger || []).some(e => /could not pay all the food-rent/.test(e.text)));

// hunger: the urge, the override, death
s = fresh(); const hh = Object.values(s.food.houses)[0], fam = s.agents.filter(a => !a.gone && houseOf(s, a.id) === hh), grown = fam.find(a => a.role !== 'child');
hh.store = 0;
mindOf(s, grown.id).goal = { aim: 'clear Beorn\'s name', strength: 0.8, t: 0, objectives: [] };
s.t = 1440; foodDay(s);
check('with a plot, an empty store still urges them (their prompt)', /must find food, now/.test(foodText(s, grown)));
const other = fam.find(a => a.role !== 'child' && a !== grown), n = other && s.eventNudges?.[other.id];
check('without a plot, an empty store nudges them hard', !other || (n && /get food for the/.test(n.aim) && n.drive >= 0.9), n ? `${n.aim} · drive ${n.drive.toFixed(2)}` : other ? 'no nudge' : 'no second grown-up');
check('a little hunger does not yet end their plot', !!mindOf(s, grown.id).goal);
s.food.hunger[grown.id] = FOOD.override; s.t = 2 * 1440; foodDay(s);
check('past FOOD.override, hunger comes before the plot', !mindOf(s, grown.id).goal);
for (const a of fam) s.food.hunger[a.id] = 0.999; s.t = 3 * 1440; foodDay(s);
check('starving to death: they die', fam.every(a => a.gone), fam.map(a => a.gone).join(','));
check('a starvation is a death in the ledger', (s.ledger || []).some(e => / starved$/.test(e.text)));

// deeds
s = fresh(); const [hA, hB] = Object.values(s.food.houses); hA.store = 2; hB.store = 300;
const A = s.agents.find(a => houseOf(s, a.id) === hA && a.role !== 'child'), B = s.agents.find(a => houseOf(s, a.id) === hB && a.role !== 'child');
// (Uri, 25 Oct: "plans should go into the sim") asking, buying and selling are talks now, agreed in words (agreements.js): only stealing is a deed
check('stealing is the food deed; asking, buying and selling are not', DEEDS.steal_grain && !['ask_grain', 'buy_grain', 'sell_land', 'buy_land'].some(k => DEEDS[k]));
const before = hB.store; await DEEDS.steal_grain.begin(s, A.id, { person: B.id });
check('stealing moves grain', hB.store < before && hA.store > 2, `${before} → ${hB.store.toFixed(0)}`);
check('a theft is news, seen or unseen', (s.ledger || []).some(e => /grain from the .* store/.test(e.text)), (s.ledger || []).at(-1)?.text);
let thefts = 0, seen = 0; for (let i = 0; i < 200; i++) { s.t += 7; const l = (s.ledger || []).length; await DEEDS.steal_grain.begin(s, A.id, { person: B.id }); thefts++; if (/ stole /.test(s.ledger.at(-1).text)) seen++; }
check(`thefts seen about FOOD.stealSeen (${FOOD.stealSeen})`, Math.abs(seen / thefts - FOOD.stealSeen) < 0.1, `${seen}/${thefts}`);
{ // what was agreed in talk moves grain and land (agreements.js): grain with no amount said, a strip of land, the hall's grain
  const { applyAgreement } = await import(R + 'agreements.js');
  const s2 = fresh(); const [x, y] = Object.values(s2.food.houses); x.store = 0; y.store = 400;
  const X = s2.agents.find(a => houseOf(s2, a.id) === x && a.role !== 'child'), Y = s2.agents.find(a => houseOf(s2, a.id) === y && a.role !== 'child');
  let done = await applyAgreement(s2, {}, { giver: Y.id, gets: X.id, gives: 'grain', what: 'some grain to see them through', in_return: 'nothing' });
  check('grain agreed with no amount said: weeks of the asker\'s food, what the giver can spare', x.store > 0 && y.store < 400, done.join('; '));
  const ax = x.acres, ay = y.acres; done = await applyAgreement(s2, {}, { giver: X.id, gets: Y.id, gives: 'land', what: 'a strip of land', in_return: 'grain' });
  check('a strip of land for grain', x.acres === ax - FOOD.sellAcres && y.acres === ay + FOOD.sellAcres, done.join('; '));
}
if (process.env.LLM) {
  // the planner, given an empty store and a goal to get food, can choose a food deed (f1: it never did; it never saw the grain,
  // and an "ask" step was always turned into talk)
  const { planStep } = await import(R + 'minds.js');
  const s3 = fresh(); const [x] = Object.values(s3.food.houses); x.store = 0;
  const X = s3.agents.find(a => houseOf(s3, a.id) === x && a.role !== 'child'); mindOf(s3, X.id).goal = { aim: `get food for the ${x.family} household`, strength: 0.9, t: s3.t, objectives: [] };
  const picks = []; for (const seed of [1, 2, 3, 4]) { const st = await planStep(s3, X.id, { seed }); picks.push(st?.move || 'none'); if (process.env.SHOW) console.log('   step:', st?.move, '|', st?.text); }
  // desperate (starving, refused four times): stronger measures (20 Oct: steal 6 of 6, always the biggest house)
  const { remember } = await import(R + 'minds.js');
  x.store = 0; s3.food.hunger[X.id] = 0.6; s3.food.fed = { [X.id]: 0 };   // (the lord's gift above lifted it past the hungry line)
  for (const o of s3.agents.filter(a => a.role !== 'child' && houseOf(s3, a.id) && houseOf(s3, a.id) !== x).slice(0, 4)) remember(s3, X.id, `On day 2 you asked ${o.name} for grain and they would not give you any.`);
  const hard = []; for (const seed of [11, 12, 13]) hard.push((await planStep(s3, X.id, { seed }))?.move);
  check('refused and starving, they turn to stronger measures (LLM)', hard.some(m => ['steal_grain', 'attack', 'confront'].includes(m)), hard.join(', '));
  check('the planner goes to someone about food, or steals, for a food goal (LLM)', picks.filter(m => ['ask', 'convince', 'confront', 'steal_grain'].includes(m)).length >= 2, picks.join(', '));
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
