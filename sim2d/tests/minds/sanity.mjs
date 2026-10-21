// Sanity (sanity.js; Uri, 21 Oct): shocks from the ledger wear at a villager's mind by temperament; in their prompt below a
// bar, stronger as it falls; a killing weighs little on the cold-hearted; time and company mend. No model.
//   node tests/minds/sanity.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { record } = await import(R + 'ledger.js'); const { SANITY, sanityText, sanityDay, baselineOf } = await import(R + 'sanity.js');
const { MIND, mindOf, mindText } = await import(R + 'minds.js');
MIND.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 13, scenario: LORE_RICH }); while (s.t < 600) s.step();
const ad = s.agents.filter(a => a.role === 'farmer'), [K, V, W] = ad, kin = s.agents.find(o => o.family === V.family && o !== V && o.role !== 'child');
s.dispositions[K.id].good = 0.9; s.dispositions[K.id].neuroticism = 0.7;
record(s, { kind: 'death', level: 'goal', text: `${V.name} was killed by ${K.name}`, who: [V.id, K.id], known: { [W.id]: 'saw it' } });
const k = s.sanity[K.id].v;
check('the killer, kind-hearted and anxious, is shaken badly', k < 0.5, k.toFixed(2));
check('in his prompt, with what did it', /killed/.test(sanityText(s, K)) && mindText(s, K).includes(sanityText(s, K)), sanityText(s, K));
check('his mood darkens', mindOf(s, K.id).mood?.kind === 'afraid');
check('the witness is shaken a little', s.sanity[W.id]?.v < 1 && s.sanity[W.id].v > k, s.sanity[W.id]?.v.toFixed(2));
if (kin) check("the victim's kin too", s.sanity[kin.id]?.v < 1, `${kin.name} ${s.sanity[kin.id]?.v.toFixed(2)}`);
const C = ad[3]; s.dispositions[C.id].good = 0.05; s.dispositions[C.id].neuroticism = 0.2;
record(s, { kind: 'death', level: 'goal', text: `${ad[4].name} was killed by ${C.name}`, who: [ad[4].id, C.id], known: {} });
check('a cold, steady killer shrugs it off', s.sanity[C.id].v > 0.8, s.sanity[C.id].v.toFixed(2));
s.sanity[K.id].v = 0.2; check('coming apart: the strongest words', /come loose/.test(sanityText(s, K)), sanityText(s, K).slice(0, 80));
for (let d = 0; d < 10; d++) sanityDay(s);
check('below the floor it does not mend', s.sanity[K.id].v === 0.2);
const mendOf = n => { s.dispositions[K.id].neuroticism = n; s.sanity[K.id].v = 0.4; for (let d = 0; d < 10; d++) sanityDay(s); return s.sanity[K.id].v; };
const calm = mendOf(0.1), anxious = mendOf(0.9);
check('above it, the steady mend faster than the anxious', calm > anxious + 0.2, `10 days from 0.40: steady ${calm.toFixed(2)}, anxious ${anxious.toFixed(2)}`);
const odd = s.agents.find(a => a.role !== 'child' && baselineOf(s, a.id) < 0.65);
if (odd) { check('born odd: in their prompt with no cause', /always/.test(sanityText(s, odd)), `${odd.name} ${baselineOf(s, odd.id).toFixed(2)}: ${sanityText(s, odd)}`);
  s.sanity[odd.id].v = s.sanity[odd.id].base - 0.1; s.sanity[odd.id].causes = [{ text: 'x' }]; for (let d = 0; d < 30; d++) sanityDay(s);
  check('and mends only back to it', Math.abs(s.sanity[odd.id].v - s.sanity[odd.id].base) < 1e-9 || s.sanity[odd.id].v < SANITY.floor); }
// (one village can have none: the share over ten)
let oddN = 0, allN = 0; for (let seed = 1; seed <= 10; seed++) { const v = new Sim({ seed, scenario: LORE_RICH }); for (const a of v.agents.filter(a => a.role !== 'child')) { allN++; oddN += baselineOf(v, a.id) < 1; } }
check('a few, not many (10 villages)', oddN / allN > 0.04 && oddN / allN < 0.2, `${oddN} of ${allN} adults`);
SANITY.on = false; check('off: nothing in the prompt', !sanityText(s, K));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
