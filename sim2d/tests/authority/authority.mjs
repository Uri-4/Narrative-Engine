// Authority and coercion (src/authority.js; Uri, 22 Oct), each checked on the real code. No model (the gatekeeper's own choice
// is left out: a steward claiming a power for himself, or one made to at bladepoint, needs no call).
//   node tests/authority/authority.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, foodDay, houseOf, registerFoodDeeds } = await import(R + 'food.js');
const { MIND, DEEDS } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { AUTH, registerAuthority, threaten, command, holderOf, complyChance, obeyChance, powersText } = await import(R + 'authority.js');
const { LEDGER, know } = await import(R + 'ledger.js');
MIND.on = true; MIND.news = false; FOOD.on = true; WORLD.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const fresh = () => { const s = new Sim({ seed: 13, scenario: LORE_RICH }); s.world = createWorld(s); setupFood(s); registerFoodDeeds(); registerAuthority(s); return s; };

let s = fresh();
const lord = s.agents.find(a => a.role === 'lord'), steward = s.agents.find(a => a.role === 'steward');
const farmers = s.agents.filter(a => a.role === 'farmer' && houseOf(s, a.id));
const [x, y] = [farmers[0], farmers.find(f => f.family !== farmers[0].family)];
check('the lord holds every power at the start', Object.keys(AUTH.powers).every(p => holderOf(s, p) === lord.id), powersText(s));
check('the deeds are there', !!DEEDS.threaten && !!DEEDS.command);
check('command is offered to the lord, not to a farmer while the lord is here', DEEDS.command.who(s, lord.id) && !DEEDS.command.who(s, x.id));

// at bladepoint: force against nerve
y.hp = 10; s.dispositions[y.id].neuroticism = 0.1; s.dispositions[y.id].grievance = 0.9;
const steady = complyChance(s, x.id, y.id);
y.hp = 3; s.dispositions[y.id].neuroticism = 0.9; s.dispositions[y.id].grievance = 0.1;
const shaken = complyChance(s, x.id, y.id);
check('a hurt, anxious target gives way more readily than a steady, aggrieved one', shaken > steady, `${steady.toFixed(2)} → ${shaken.toFixed(2)}`);
x.hp = 2; check('a weak threatener frightens less', complyChance(s, x.id, y.id) < shaken, complyChance(s, x.id, y.id).toFixed(2)); x.hp = 10;

// grain handed over, belief untouched, a grudge and a nudge
AUTH.threat.mid = -5;   // (sure to comply, for the test)
const hy = houseOf(s, y.id), hx = houseOf(s, x.id), before = [hy.store, hx.store];
const r = threaten(s, x.id, y.id, 'hand over your grain');
check('complied: grain moves from their store to the threatener\'s', r.yes && hy.store < before[0] && hx.store > before[1], `${before[0].toFixed(0)}→${hy.store.toFixed(0)}, ${before[1].toFixed(0)}→${hx.store.toFixed(0)}`);
check('a grudge is kept', s.grudges?.[y.id]?.[x.id]?.n === 1);
check('and nudges them toward making the threatener answer', /answer for threatening you/.test(s.eventNudges?.[y.id]?.aim || ''), s.eventNudges?.[y.id]?.aim);
const d1 = s.eventNudges[y.id].drive; threaten(s, x.id, y.id, 'keep quiet about the grain');
check('pressure builds: a second threat pushes harder', s.grudges[y.id][x.id].n === 2 && s.eventNudges[y.id].drive > d1, `${d1} → ${s.eventNudges[y.id].drive}`);
check('silence is kept on record', !!s.silenced?.[y.id]?.[x.id]);

// a power taken at bladepoint, and the setting records the fact
const r2 = threaten(s, x.id, steward.id, "obey my word on the food-rent");
check('the steward made to take a farmer\'s word on the rent: the power changes hands', r2.yes && holderOf(s, 'rent') === x.id, powersText(s));
const fact = s.facts?.['power:rent'], ev = s.ledger.find(e => e.kind === 'power');
check('a fact (facts.js): who carries out whose word, known at once to the two in it', fact && /collects the food-rent at .*'s word/.test(fact.versions.at(-1).text) && fact.known[x.id] && fact.known[steward.id], fact?.versions.at(-1).text);
check('the rest learn it as they come to know the event (permeable)', !fact.known[y.id] && ev?.facts?.includes('power:rent') && (know(ev, y.id, 'heard', s.t, s), fact.known[y.id]?.v === fact.versions.length - 1));
AUTH.threat.mid = 0.1;

// obeying someone who isn't the lord
check('the lord is obeyed as always', obeyChance(s, y.id, lord.id) === 1);
s.dispositions[y.id].loyalty = 0.9; s.dispositions[y.id].law = 0.9; const loyal = obeyChance(s, y.id, x.id);
s.dispositions[y.id].loyalty = 0.1; s.dispositions[y.id].law = 0.1; const wild = obeyChance(s, y.id, x.id);
check('the loyal and lawful obey a new master more readily', loyal > wild, `${wild.toFixed(2)} .. ${loyal.toFixed(2)}`);
((s.coerced ||= {})[y.id] ||= {})[x.id] = s.t;
check('one made to obey at bladepoint obeys more readily', obeyChance(s, y.id, x.id) > wild);

// Martinmas under a new holder: each household pays or refuses, and each refusal is an event
FOOD.martinmas = 1; s.t = 1440; for (const h of Object.values(s.food.houses)) h.store = 500;
foodDay(s);
const refusals = s.ledger.filter(e => e.kind === 'refused order'), paid = Object.values(s.food.houses).filter(h => h.paid > 0);
check('at Martinmas under a farmer, some pay and some refuse', refusals.length >= 1 && paid.length >= 1, `${paid.length} paid, ${refusals.length} refused`);
check('a refusal nudges the holder toward making them obey', /obey your word/.test(s.eventNudges?.[x.id]?.aim || ''), s.eventNudges?.[x.id]?.aim);

// after the lord is gone: anyone may give orders; a steward may take a power for himself (no call)
s = fresh(); const L = s.agents.find(a => a.role === 'lord'), S = s.agents.find(a => a.role === 'steward'), f = s.agents.find(a => a.role === 'farmer');
L.gone = 'driven out'; L.goneAt = s.t;
check('with the lord gone, no one holds his powers', holderOf(s, 'prices') == null);
check('and anyone may give orders', DEEDS.command.who(s, f.id));
const c = await command(s, S.id, S.id, "the hall's grain price");
check('the steward takes the price for himself', c.yes && holderOf(s, 'prices') === S.id && /no one's word but their own/.test(c.text), c.text);
const nope = await command(s, f.id, f.id, 'the food-rent');
check('a farmer cannot carry out the rent himself (not his to carry out)', !nope.yes && holderOf(s, 'rent') == null, nope.text);
FOOD.martinmas = 1; s.t = 1440; for (const h of Object.values(s.food.houses)) h.store = 500;
const hall0 = s.food.hall.store; foodDay(s);
check('no one holding the rent, no one collects it', Object.values(s.food.houses).every(h => !h.paid) && s.food.hall.store <= hall0 && s.food.rentIn === 0, `${s.food.rentIn} in`);

// an order to an ordinary villager: the steward, with no one over him, takes the rent and orders a farmer to pay
s = fresh(); { const L = s.agents.find(a => a.role === 'lord'), S = s.agents.find(a => a.role === 'steward'), fs = s.agents.filter(a => a.role === 'farmer');
  L.gone = 'driven out';
  const outs = []; for (const f of fs.slice(0, 8)) outs.push(await command(s, S.id, f.id, 'pay the food-rent'));
  check('the steward giving orders on the rent takes it himself first', holderOf(s, 'rent') === S.id, powersText(s));
  check('the village decides: some agree, some refuse, each refusal an event', outs.some(o => o.yes) && outs.some(o => !o.yes)
    && s.ledger.filter(e => e.kind === 'refused order').length === outs.filter(o => !o.yes).length, `${outs.filter(o => o.yes).length} agreed, ${outs.filter(o => !o.yes).length} refused`);
  const f0 = fs.find((f, i) => outs[i].yes); check('one who agreed obeys more readily after', !f0 || obeyChance(s, f0.id, S.id) > 0.5, f0 ? obeyChance(s, f0.id, S.id).toFixed(2) : '');
  const x2 = fs[9]; const o2 = await command(s, x2.id, fs[10].id, 'the food-rent');
  check('an order from one with no say over it is refused', !o2.yes && /not theirs to give/.test(o2.text), o2.text); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
