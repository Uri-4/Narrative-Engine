// Mutation in retelling (src/retell.js; Uri, 22 Oct): the style comes from temperament; a claim against what the teller
// knows isn't born. No model.   node tests/talk/retell.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { retellText, knownContradiction } = await import(R + 'retell.js'); const { record } = await import(R + 'ledger.js');
const { Catalogue } = await import(R + 'catalogue.js');
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence';
const ad = s.agents.filter(a => a.role !== 'child'), [me, x, y, z] = ad;
const c = s.cat.birth({ label: 'The miller cheats on weights', topic: null, newTopic: 'Does the miller cheat?', value: 0.7, from: null, origin: { kind: 'talk', by: x.id, t: s.t } });
s.whisper(me.id, c.id, 6, 'test');
Object.assign(s.dispositions[me.id], { grievance: 0.9, wariness: 0.5, credulity: 0.5, neuroticism: 0.5, loyalty: 0.2 });
let t = retellText(s, me);
check('they pass on what they hold', /The miller cheats on weights/.test(t), t);
check('the aggrieved make it somebody\'s fault, and the disloyal make the worst of it against those above', /somebody's fault/.test(t) && /worst of anything said against those above/.test(t));
Object.assign(s.dispositions[me.id], { grievance: 0.5, wariness: 0.4, credulity: 0.2, neuroticism: 0.5, loyalty: 0.5 });
check('the doubtful tell it as they heard it', /as you heard it, no more/.test(retellText(s, me)), retellText(s, me));
// the bound
s.cat.talks.push({ t: s.t - 60, a: me.id, b: y.id });
check('calling someone dead they talked with today is against what they know', !!knownContradiction(s, `${y.name.split(' ')[0]} is dead`, me.id, s.cat));
check('...but someone they haven\'t seen may be said dead (an invention, allowed)', !knownContradiction(s, `${z.name.split(' ')[0]} is dead`, me.id, s.cat));
z.gone = 'dead'; record(s, { kind: 'death', level: 'goal', text: `${z.name} died of the sickness`, who: [z.id], known: { [me.id]: 'heard' } });
check('a sickness death they know of, told as a murder, is against what they know', !!knownContradiction(s, `${x.name.split(' ')[0]} killed ${z.name.split(' ')[0]}`, me.id, s.cat));
check('one who never heard how it happened may say so', !knownContradiction(s, `${x.name.split(' ')[0]} killed ${z.name.split(' ')[0]}`, ad[5].id, s.cat));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
