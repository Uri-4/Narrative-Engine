// Mechanical checks of a match (no LLM): node tests/minds/romance.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, wed, MATCH, setGoal as setGoalFor0 } from '../../src/minds.js';
const setGoalFor = (s, id, aim) => setGoalFor0(s, id, { aim, strength: 0.9 });
import { isCommon, commonText } from '../../src/ledger.js';
import { WORLD, createWorld } from '../../src/world/world.js';
import { sexOf } from '../../src/village.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const s = new Sim({ seed: 19, scenario: LORE_RICH, pop: { adults: 3 } });
const single = s.agents.filter(a => a.lore && /unmarried/.test(a.lore.public));
console.log('lore');
check('five young unmarried villagers with feelings', single.length === 5 && single.every(a => a.spouse == null && a.age <= 26), single.map(a => `${a.name} ${a.age}`).join(', '));
console.log('aims');
check('a match aim is seen', ['marry Leofrun Fenn', "win Leofrun's heart", "ask for Leofrun's hand in marriage", 'court Godgifu Marsh'].every(x => MATCH.test(x)));
check('other aims are not', !['find out the truth about the salt', 'drive out the wild hogs', 'stop Hild meddling'].some(x => MATCH.test(x)));
const part = re => single.find(x => re.test(x.lore.private));
const [a, b, rival] = [/^You are sweet on/, /^You are fond of/, /^You mean to marry/].map(part);
check('the suitor and the rival are one sex, the one they court the other', a && b && rival && sexOf(a) === sexOf(rival) && sexOf(a) !== sexOf(b), [a, b, rival].map(x => `${x?.name} ${x && sexOf(x)}`).join(', '));
for (const seed of [5, 13, 17]) { const o = new Sim({ seed, scenario: LORE_RICH, pop: { adults: 3 } }), sg = o.agents.filter(x => x.lore && /unmarried/.test(x.lore.private + x.lore.public));
  const p = re => sg.find(x => re.test(x.lore.private)), [s1, b1, r1] = [/^You are sweet on/, /^You are fond of/, /^You mean to marry/].map(p);
  check(`  (seed ${seed} too)`, s1 && b1 && r1 && sexOf(s1) === sexOf(r1) && sexOf(s1) !== sexOf(b1)); }
console.log('a wedding');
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
  const sg = w.agents.filter(x => x.lore && /unmarried/.test(x.lore.public)), m = sg.find(x => sexOf(x) === 'm'), f = sg.find(x => sexOf(x) === 'f');
  wed(w, m.id, f.id);
  WORLD.population.birthPerDay = 24; const n0 = w.population.born;
  for (let i = 0; i < 3 * 60; i++) w.step();
  check('a newly wed couple can have a child', w.agents.some(c => c.role === 'child' && c.parents?.includes(f.id)), w.population.born - n0);
  WORLD.on = false; }
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
