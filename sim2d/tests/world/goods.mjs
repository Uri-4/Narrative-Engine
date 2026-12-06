// Goods and giving (goods.js, 12 Nov): meat is held and eaten, a thing given leaves one's hands for another's and both remember
// it, a hog killed leaves its meat, a villager's "give" step gives; and a gathering (appointments.js): called, heard of, each asked,
// those who go are there, who came is news. The choices are the model's: stand-ins here. No LLM.   node tests/world/goods.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, DEEDS } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood, houseOf, registerFoodDeeds } = await import(R + 'food.js'); const { setupProperty } = await import(R + 'property.js');
const { GOODS, setupGoods, registerGoodsDeeds, give, held, pass, named, purseText } = await import(R + 'goods.js');
const { APPT, callGathering, appointmentLook, meetingNow, registerGatherDeed, spotOf } = await import(R + 'appointments.js');
const { chatSystem } = await import(R + 'chat.js'); const { know } = await import(R + 'ledger.js');
MIND.on = true; WORLD.on = true; FOOD.on = true;
let bad = 0, n = 0; const check = (ok, what) => { n++; if (!ok) { console.log('  ✗  ', what); bad++; } };
const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { households: 0, adults: 3 } }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); setupProperty(s); setupGoods(s); registerGoodsDeeds(); registerGatherDeed();
while (s.t < 8 * 60) s.step();
const ad = s.agents.filter(a => a.role === 'farmer' && !a.gone && houseOf(s, a.id)), x = ad[0], y = ad.find(a => a.family !== x.family), z = ad.find(a => a.family !== x.family && a.family !== y.family);
const mem = a => (mindOf(s, a.id).memory || []).map(m => m.text || m).join('\n');
s.world.setPlayer({ x: y.x + 1, y: y.y, hp: 20, maxHp: 20, name: 'the stranger in the blue cloak' });

// ── held and passed
check(s.playerInv.meat === 0 && x.inv.meat === 0 && houseOf(s, x.id).meat === 0, 'everyone starts with no meat');
const c0 = s.playerInv.coin, yc = y.inv.coin; let r = give(s, 'player', y.id, 'coin', 2);
check(r.got === 2 && s.playerInv.coin === c0 - 2 && y.inv.coin === yc + 2, 'the stranger gives 2 coin: it leaves their purse for the villager\'s');
check(/the stranger in the blue cloak gave you 2 coin/.test(mem(y)), 'the one given to remembers it');
check(s.ledger.some(e => e.kind === 'give' && e.known[y.id] && e.by?.includes('player')), 'and it is on the ledger, as the stranger\'s deed');
check(/gave you 2 coin/.test(JSON.stringify(chatSystem(s, s.cat || { entries: new Map(), talks: [] }, y, { where: 'about', turns: 0 }))), 'and it is in what they bring to their next talk with the stranger');
r = give(s, 'player', y.id, 'meat', 1); check(r.got === 0 && /had no cuts of boar meat/.test(r.text), 'what one hasn\'t got can\'t be given');
const g0 = held(s, x.id, 'grain'); r = give(s, x.id, 'player', 'grain', 3);
check(r.got === 3 && Math.abs(held(s, x.id, 'grain') - (g0 - 3)) < 1e-9 && s.playerInv.grain === 3, 'a villager gives grain from their household\'s store; the stranger holds it');
check(pass(s, x.id, x.id, 'coin', 1) === 0 && pass(s, x.id, y.id, 'gold', 1) === 0 && pass(s, x.id, y.id, 'coin', -1) === 0, 'not to oneself, not a thing unknown, not less than nothing');
check(named('give Hild two bushels of wheat').kind === 'grain' && named('give Hild two bushels of wheat').n === 2 && named('some boar meat').kind === 'meat' && named('a kind word').kind === null, 'what a text names to give');
check(/coin/.test(purseText(s, 'player')) && /3 bushels of grain/.test(purseText(s, 'player')), 'the purse in words');

// ── meat: a hog killed leaves it; a household eats it before its grain
const hog = { kind: 'boar' }; s.onKill(hog, x); const hx = houseOf(s, x.id);
check(hx.meat === GOODS.meatOf.boar && /took 6 cuts of boar meat/.test(mem(x)), 'a hog killed by a villager: its meat in their household\'s store');
s.onKill(hog, 'player'); check(s.playerInv.meat === GOODS.meatOf.boar, 'by the stranger: in their own hands');
const store0 = hx.store, meat0 = hx.meat; while (s.t % 1440 !== 0) s.step(); s.step();
check(hx.meat < meat0 && hx.store > store0 - 1e-9 - Math.max(0, 0), `the household ate meat first (meat ${meat0} → ${hx.meat.toFixed(1)}, grain ${store0.toFixed(1)} → ${hx.store.toFixed(1)})`);
r = give(s, 'player', z.id, 'meat', 2); check(r.got === 2 && z.inv.meat === 2 && s.playerInv.meat === GOODS.meatOf.boar - 2, 'meat given');

// ── the deed: a villager's step gives
(mindOf(s, x.id).goal = { aim: 'help the neighbours', t: s.t, step: { move: 'give', deed: true, person: y.id, about: 'two bushels of grain', text: 'give two bushels of grain', status: 'open', t: s.t } });
check(DEEDS.give.who(s, x.id) === true, 'offered to one who has something');
const yg = y.inv.grain || 0; DEEDS.give.begin(s, x.id, mindOf(s, x.id).goal.step);
check((y.inv.grain || 0) === yg + 2 && mindOf(s, x.id).goal.step.status === 'done' && s.ledger.some(e => e.kind === 'give' && /gave .* 2 bushels of grain/.test(e.text)), 'the step gives 2 bushels, is done, and is news');

// ── a gathering
while (Math.floor(s.t / 60) % 24 !== 9) s.step();
const day = Math.floor(s.t / 1440), at = day * 1440 + 12 * 60, p = spotOf(s, 'the smithy', 'none', 'behind it', x.id, x.id);
const ap = callGathering(s, [x.id], p, at, 'the food-rent');
check(ap?.open && ap.news && ap.news.known[x.id] && /called all who will come to gather at behind the smithy/.test(ap.news.text), 'called: it is news, known to the caller');
check(/you called all who will come/.test(mem(x)) && !/agreed to meet/.test(mem(x).split('\n').slice(-1)[0]), 'the caller remembers calling it');
know(ap.news, y.id, 'heard', s.t); know(ap.news, z.id, 'heard', s.t);   // word of it reaches two more
const late = ad.find(a => ![x, y, z].includes(a));
APPT.decider = async (sim, a) => ({ yes: a.id !== z.id, why: a.id === z.id ? 'no business of mine' : 'I will hear it' });
let asked = [], voiced = false;
while (s.t < at + APPT.wait + 5) { s.step(); if (s.t === at - 10) know(ap.news, late.id, 'heard', s.t); if (s.t % 10 === 0) asked.push(...await appointmentLook(s)); if (meetingNow(s, x.id, y.id)) voiced = true; }
const going = asked.filter(d => d.goes).map(d => d.who), not = asked.filter(d => d.goes === false).map(d => d.who);
check(going.includes(x.id) && going.includes(y.id) && not.includes(z.id) && asked.filter(d => d.who === y.id).length === 1, 'each who knew of it was asked once: two go, one does not');
check(going.includes(late.id), 'one who heard late was asked then');
check(asked.filter(d => 'goes' in d).every(d => ap.news.known[d.who]) && asked.filter(d => 'goes' in d).length < ad.length, 'only those who had come to know of it were asked (those near at the call, and those word reached)');
check(ap.status === 'over' && ap.came?.[x.id] && ap.came?.[y.id] && !ap.came?.[z.id], `those who went were there (came: ${Object.keys(ap.came || {})})`);
check(voiced, 'talk between two of them there would be voiced');
check(s.ledger.some(e => e.kind === 'gathering' && /came to the gathering at behind the smithy about the food-rent/.test(e.text)), 'who came is news');
check(/you were at the gathering/.test(mem(y)) && /chose not to go to the gathering/.test(mem(z)) && !x.meet && !y.meet, 'each remembers; they go about their days');
// the deed: a villager's step calls one (the model reads the place and hour from the step: a stand-in here)
APPT.caller = () => ({ agreed: true, place: 'the hall', whose: 'none', side: 'at it', day: 'tomorrow', time: 'at dusk', others: true });
mindOf(s, y.id).goal = { aim: 'have the rent eased', t: s.t, step: { move: 'gather', deed: true, about: 'the rent', text: 'call everyone to the hall tomorrow at dusk', status: 'open', t: s.t } };
const before = s.appointments.length; await DEEDS.gather.begin(s, y.id, mindOf(s, y.id).goal.step);
check(s.appointments.length === before + 1 && s.appointments.at(-1).open && s.appointments.at(-1).place.label === 'the hall' && mindOf(s, y.id).goal.step.status === 'done', 'a "gather" step calls a gathering at the hall');
check(s.ledger.filter(e => /called all who will come to gather at the hall/.test(e.text)).length === 1 && s.appointments.at(-1).news?.known[y.id], 'and the call is on the ledger once, as the gathering\'s news');
// no place or hour in the step's words: the caller is asked where and when, in character (a stand-in here)
APPT.caller = () => ({ agreed: true, place: 'none', whose: 'none', side: 'at it', day: 'none', time: 'none', others: true });
const asks = []; APPT.chooser = async (sim, a, ask, options) => { asks.push(ask); return { choice: /Where/.test(ask) ? 'the well' : 'at dusk', why: '' }; };
mindOf(s, y.id).goal.step = { move: 'gather', deed: true, about: 'the rent', text: 'call everyone together', status: 'open', t: s.t }; await DEEDS.gather.begin(s, y.id, mindOf(s, y.id).goal.step);
check(s.appointments.length === before + 2 && asks.length === 2 && s.appointments.at(-1).place.label === 'the well' && s.appointments.at(-1).at % 1440 === 18 * 60 && mindOf(s, y.id).goal.step.result === 'called', 'no place or hour in the words: the caller chose the well at dusk');
// a household's own name for its house
const farmer = s.agents.find(a => !a.gone && a.home && / of the /.test(a.name)), farm = farmer.name.match(/ of (the .+)$/)[1]; asks.length = 0;
mindOf(s, y.id).goal.step = { move: 'gather', deed: true, about: '', text: `call a gathering of all at ${farm}`, status: 'open', t: s.t }; await DEEDS.gather.begin(s, y.id, mindOf(s, y.id).goal.step);
check(s.appointments.at(-1).place.building === farmer.home && s.appointments.at(-1).place.label === farm && asks.length === 1 && /When/.test(asks[0]), `"at ${farm}": that household's house; only the hour was asked`);
console.log(bad ? `${bad} of ${n} FAILED` : `goods: ${n} checks pass`); process.exit(bad ? 1 : 0);
