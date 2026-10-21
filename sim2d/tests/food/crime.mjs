// Crime (food.js boldness; Uri, 21 Oct): the chance stealing is open to a villager, from alignment and grievance through a
// logistic, against the risk (seen × how hard the village came down on thieves it caught), each formula side by side.
// No model.  node tests/food/crime.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { FOOD, setupFood, boldness, punishment, risk } = await import(R + 'food.js');
FOOD.on = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 13, scenario: LORE_RICH, pop: { households: 0, adults: 3 } }); setupFood(s);
const A = { 'chaotic evil, wronged': { good: 0, law: 0, grievance: 1, neuroticism: 0.5 }, 'leaning bad': { good: 0.3, law: 0.35, grievance: 0.65, neuroticism: 0.5 },
  middling: { good: 0.5, law: 0.5, grievance: 0.5, neuroticism: 0.5 }, 'leaning good': { good: 0.7, law: 0.65, grievance: 0.35, neuroticism: 0.5 },
  'lawful good, content': { good: 1, law: 1, grievance: 0, neuroticism: 0.5 }, 'chaotic good': { good: 0.9, law: 0.1, grievance: 0.5, neuroticism: 0.5 },
  'lawful evil': { good: 0.1, law: 0.9, grievance: 0.5, neuroticism: 0.5 } };
const id = s.agents.find(a => a.role === 'farmer').id, keep = s.dispositions[id];
const caught = n => { s.ledger = []; for (let i = 0; i < n.caught; i++) { s.ledger.push({ t: i * 100, kind: 'steal_grain', text: `X stole grain`, who: [100 + i] });
  if (i < n.hit) s.ledger.push({ t: i * 100 + 50, kind: 'drive_out', text: 'drove X out', who: [200, 100 + i] }); } };
for (const [label, hist] of [['no thief caught yet (risk prior)', { caught: 0, hit: 0 }], ['3 caught, none punished', { caught: 3, hit: 0 }], ['3 caught, all driven out', { caught: 3, hit: 3 }]]) {
  caught(hist); console.log(`\n${label}: punishment ${punishment(s).toFixed(2)}, risk ${risk(s).toFixed(2)}`);
  console.log('  ' + 'formula'.padEnd(8) + Object.keys(A).map(k => k.padStart(22)).join(''));
  for (const mode of ['none', 'times', 'logit']) console.log('  ' + mode.padEnd(8) + Object.values(A).map(d => { s.dispositions[id] = d; return boldness(s, id, mode).toFixed(2).padStart(22); }).join(''));
}
s.dispositions[id] = keep;
caught({ caught: 0, hit: 0 }); const lo = boldness(s, id); caught({ caught: 3, hit: 3 }); const hi = boldness(s, id);
check('punishing thieves makes stealing rarer', hi < lo, `${lo.toFixed(2)} → ${hi.toFixed(2)}`);
s.dispositions[id] = A['chaotic evil, wronged']; const ce = boldness(s, id); s.dispositions[id] = A['lawful good, content'];
check('the worst near always, the best near never', ce > 0.8 && boldness(s, id) < 0.05);
s.dispositions[id] = keep; caught({ caught: 0, hit: 0 });
const v = s.agents.filter(a => a.role !== 'child').map(a => [a.name.split(' ')[0], boldness(s, a.id)]).sort((a, b) => b[1] - a[1]);
console.log('\nthe seed-13 village (logit, no thief caught):', v.map(([n, b]) => `${n} ${b.toFixed(2)}`).join(', '));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
