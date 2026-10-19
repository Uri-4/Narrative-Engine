// Mechanical checks of a match (no LLM): node tests/minds/romance.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, mindText, wed, MATCH, matchmake, setGoal as setGoalFor0 } from '../../src/minds.js';
import { fondOf } from '../../src/fondness.js';
const setGoalFor = (s, id, aim) => setGoalFor0(s, id, { aim, strength: 0.9 });
import { isCommon, commonText } from '../../src/ledger.js';
import { WORLD, createWorld } from '../../src/world/world.js';
import { sexOf } from '../../src/village.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const s = new Sim({ seed: 19, scenario: LORE_RICH, pop: { adults: 3 } });
console.log('fondness (no romance written in)');
check('no lore says who loves whom', !s.agents.some(a => /sweet on|fond of|in love|marry/i.test(a.lore?.private || '')));
{ const f = new Sim({ seed: 13, scenario: LORE_RICH, pop: { adults: 3 } });
  for (let i = 0; i < 6 * 1440; i++) f.step();
  const fond = f.agents.flatMap(a => fondOf(f, a.id).map(([b]) => [a, f.agents[b]]));
  check('unmarried villagers who keep meeting can grow fond', fond.length > 0, fond.map(([a, b]) => `${a.name} → ${b.name}`).join(', '));
  check('only between a man and a woman, both unmarried', fond.every(([a, b]) => sexOf(a) !== sexOf(b) && a.spouse == null && b.spouse == null));
  const [a] = fond[0] || [];
  check('it shows in what they say', a && /fond of|in love with/.test(mindText(f, a)), a && mindText(f, a)); }
console.log('reasons to marry, not only the heart');
{ const f = new Sim({ seed: 19, scenario: LORE_RICH, pop: { adults: 3 } }); let got = [];
  for (let d = 0; d < 4 && !got.length; d++) { for (let i = 0; i < 1440; i++) f.step(); got = await matchmake(f); }
  const g = got[0] && mindOf(f, got[0].who).goal;
  check('a match is sought for a good family or need, without fondness', g && /good family|need/.test(g.why) && !/heart/.test(g.why), g && `${f.agents[got[0].who].name}: ${g.aim} [${g.why}]`);
  check('...by the head of the house, for their kin', g && g.match.a !== got[0].who);
  check('a man and a woman', g && sexOf(f.agents[g.match.a]) !== sexOf(f.agents[g.match.b])); }
console.log('a wedding');
const unwed = s.agents.filter(o => o.role !== 'child' && o.role !== 'stranger' && o.spouse == null);
const a = unwed.find(o => sexOf(o) === 'm'), b = unwed.find(o => sexOf(o) === 'f'), rival = unwed.filter(o => sexOf(o) === 'm')[1];
mindOf(s, rival.id).goal = { aim: `marry ${b.name}`, strength: 0.8, t: s.t, plot: null };
const e = wed(s, a.id, b.id);
check('they are each other\'s spouse', a.spouse === b.id && b.spouse === a.id);
check('one lives in the other\'s house now', a.home === b.home);
check('the village knows: in the setting', isCommon(s, e) && commonText(s).includes('were wed'), commonText(s));
check('the rival\'s hope is over, and they are angry', !mindOf(s, rival.id).goal && mindOf(s, rival.id).mood?.kind === 'angry');
check('both remember it', [a, b].every(x => mindOf(s, x.id).memory.some(m => /were wed/.test(m.text))));
console.log('no same-sex courting');
{ const [x, y] = s.agents.filter(o => o.role !== 'child' && sexOf(o) === 'm');
  const before = mindOf(s, x.id).goal;
  check('a goal to marry someone of one\'s own sex does not form', mindOf(s, x.id).goal === before && !(await setGoalFor(s, x.id, `marry ${y.name}`))); }
console.log('births follow (world)');
{ WORLD.on = true; const w = new Sim({ seed: 19, scenario: LORE_RICH, pop: { adults: 3 } }); w.world = createWorld(w);
  const sg = w.agents.filter(x => x.role !== 'child' && x.role !== 'stranger' && x.spouse == null), m = sg.find(x => sexOf(x) === 'm'), f = sg.find(x => sexOf(x) === 'f');
  wed(w, m.id, f.id);
  WORLD.population.birthPerDay = 24; const n0 = w.population.born;
  for (let i = 0; i < 3 * 60; i++) w.step();
  check('a newly wed couple can have a child', w.agents.some(c => c.role === 'child' && c.parents?.includes(f.id)), w.population.born - n0);
  WORLD.on = false; }
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
