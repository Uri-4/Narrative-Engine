// The setting as knowledge (src/facts.js; Uri, 22 Oct): facts change, each villager knows the version they heard, an event
// carries its facts to whoever comes to know it, kept secrets don't make common knowledge. No model.
//   node tests/facts/facts.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FACTS, setFact, learn, carry, factAs, factsText, commonFactsText, isCommonFact, knowsFact } = await import(R + 'facts.js');
const { record, know } = await import(R + 'ledger.js'); const { world } = await import(R + 'births.js');
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const ad = s.agents.filter(a => a.role !== 'child'), [w, st, h, e] = ad;

setFact(s, 'power:rent', `${st.name} collects the food-rent at ${w.name}'s word`, { known: { [w.id]: 'was there', [st.id]: 'was there' } });
check('those it is set for know it at once', factAs(s, 'power:rent', w.id) && factAs(s, 'power:rent', st.id));
check('no one else does', factAs(s, 'power:rent', h.id) == null && !knowsFact(s, 'power:rent', e.id));
check('in their prompt, not everyone\'s', /You know how things stand: .*collects the food-rent/.test(factsText(s, w.id)) && !world(s).includes(`at ${w.name}'s word`));

// an event carries it: whoever comes to know the event learns the fact
const ev = record(s, { kind: 'power', level: 'goal', text: `${st.name} took ${w.name}'s word on the food-rent`, who: [st.id, w.id], known: { [st.id]: 'was there', [w.id]: 'was there' } });
carry(s, ev, ['power:rent']);
know(ev, h.id, 'heard', s.t, s);
check('one who hears of the event learns how things stand', factAs(s, 'power:rent', h.id) === s.facts['power:rent'].versions[0].text);

// it changes: those told the new way know it; one who heard only the old way still thinks it so (the truth is the latest)
setFact(s, 'power:rent', `${st.name} collects the food-rent at ${e.name}'s word`, { known: { [e.id]: 'was there', [st.id]: 'was there' } });
check('the truth is the latest version', s.facts['power:rent'].versions.at(-1).text.includes(e.name));
check('one who heard only of the old way still thinks it so', factAs(s, 'power:rent', h.id).includes(w.name), factAs(s, 'power:rent', h.id));
learn(s, 'power:rent', h.id, 'heard');
check('until they hear of the change', factAs(s, 'power:rent', h.id).includes(e.name));

// common knowledge: once FACTS.bar of the adults know it, it is in everyone's setting
for (const a of ad.slice(0, Math.ceil(FACTS.bar * ad.length))) learn(s, 'power:rent', a.id, 'heard');
check('widely known, it is common knowledge, in the setting', isCommonFact(s, s.facts['power:rent']) && /How things stand, as everyone knows: .*collects the food-rent at/.test(world(s)));
check('and no longer listed apart in anyone\'s own', !/collects the food-rent/.test(factsText(s, w.id)));

// secret: known by as many, but kept, it is not common knowledge
setFact(s, 'faction:f9', `${h.name} leads those who hold that the lord must go`, { known: Object.fromEntries(ad.slice(0, Math.ceil(FACTS.bar * ad.length)).map(a => [a.id, 'with them'])), secret: true });
check('a kept secret, however many keep it, is not common knowledge', !isCommonFact(s, s.facts['faction:f9']));
check('those who keep it are told they do', /You know, and keep to yourself: .*the lord must go/.test(factsText(s, w.id)));
check('the setting doesn\'t say it', !/the lord must go/.test(world(s)));
learn(s, 'faction:f9', ad.at(-1).id, 'was told');
check('one told of it (a slip) knows it, not as a secret', /You know how things stand: .*the lord must go/.test(factsText(s, ad.at(-1).id)));

// a fact that no longer holds is told for a while, then dropped
setFact(s, 'faction:f9', `Those who held that the lord must go have drifted apart`, { known: { [h.id]: 'with them' }, ended: true });
check('an ended fact is told for a while', /drifted apart/.test(factsText(s, h.id)));
s.t += (FACTS.endedDays + 1) * 1440;
check('then dropped', !/lord must go|drifted apart/.test(factsText(s, h.id)));

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
