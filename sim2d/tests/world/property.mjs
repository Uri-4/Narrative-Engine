// Property (property.js; Uri, 24 Oct): the steward's book, coin, a sale with a deed, the steward writing a house on proof (or for coin,
// a secret), an empty house moved into; the family that loses a house cares. The choices are each villager's in character: a stand-in
// here. No LLM.  node tests/world/property.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood } = await import(R + 'food.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { PROP, setupProperty, sellHouse, claimHouse, takeHouse, ownerOf, isEmpty } = await import(R + 'property.js');
MIND.on = true; WORLD.on = true; FOOD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { adults: 3 } }); s.world = createWorld(s); setupFood(s); s.cat = new Catalogue(s); setupProperty(s);
while (s.t < 600) s.step();
const houses = s.map.buildings.filter(b => b.kind === 'house' && ownerOf(s, b) != null);
check(houses.length >= 6, `the book: ${houses.length} houses with an owner`);
check(Object.values(s.food.houses).every(h => h.coin > 0) && s.agents.every(a => a.inv) && s.playerInv?.coin > 0, 'coin in every household, a purse each, and the stranger\'s');
MIND.decider = () => ({ yes: true, why: 'test' });
// a villager buys a house: the deed, no change in the book
const [hb, hs] = [houses[0], houses[1]], seller = ownerOf(s, hs), buyer = ownerOf(s, hb), coin0 = s.food.houses[s.agents[buyer].family].coin + s.agents[buyer].inv.coin;
let r = await sellHouse(s, buyer, seller);
check(r.yes && s.agents[buyer].inv.items.some(i => i.kind === 'deed' && i.house === hs.id), `a sale and a deed: ${r.text}`);
check(s.food.houses[s.agents[buyer].family].coin + s.agents[buyer].inv.coin === coin0 - PROP.housePrice, 'the buyer paid');
check(ownerOf(s, hs) === seller, 'the book unchanged until the steward writes it');
// the steward writes it, on the deed; the seller's kin are told and moved to get it back
r = await claimHouse(s, buyer, hs);
check(r.yes && ownerOf(s, hs) === buyer && s.book[hs.id].how === 'bought', r.text);
const kin = s.agents.find(o => o.family === s.agents[seller].family && o.id !== seller && o.role !== 'child' && !o.gone);
check(!kin || mindOf(s, kin.id).memory.some(m => /who bought it/.test(m.text)), `the seller's kin remember it (${kin?.name})`);
check(!kin || !(s.eventNudges?.[kin.id]?.aim || '').includes('get back'), 'a sale their head made: told, not moved to take it back');
// a bribe: written for coin, a secret of the steward's
const st = s.agents.find(a => a.role === 'steward'), h3 = houses.find(b => ownerOf(s, b) !== buyer && b !== hs);
r = await claimHouse(s, 'player', h3, PROP.bribe);
check(r.yes && r.bribe && s.book[h3.id].how === 'written for coin', r.text);
check(Object.values(s.secrets?.[st.id] || {}).some(x => /took .* coin/.test(x.text)), 'the bribe is the steward\'s secret');
const lost = ownerOf(s, h3) === 'player' && s.agents.filter(o => !o.gone && o.role !== 'child' && /coin|steward's book/.test(mindOf(s, o.id).memory.map(m => m.text).join(' ')) && (s.eventNudges?.[o.id]?.aim || '').includes('get back'));
check(lost.length > 0, `the family that lost a house to a bribe is moved to get it back: ${lost.map(o => o.name).join(', ')}`);
// the steward refusing: nothing changes
MIND.decider = () => ({ yes: false, why: 'no proof' }); const h4 = houses.find(b => ![hs, h3].includes(b));
r = await claimHouse(s, 'player', h4); check(!r.yes && ownerOf(s, h4) !== 'player', `refused: ${r.text}`);
// empty: the owner dies; anyone may move in; their kin care
const h5 = houses.find(b => ![hs, h3, h4].includes(b) && ownerOf(s, b) !== buyer), dead = ownerOf(s, h5); s.removeAgent(dead, 'dead');
check(isEmpty(s, h5), 'an owner dead: the house is empty (no owner, by the book)');
const mover = s.agents.find(a => !a.gone && a.role !== 'child' && a.home !== h5);
r = takeHouse(s, mover.id, h5); check(r.yes && mover.home === h5, r.text);
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
