// Someone gone for good (sim.removeAgent) leaves their plotline at once: a lead's place passes to the one most set on the plan,
// a lone lead's plan comes to nothing, a step that names them is planned again (minds.js departed). No LLM.
// node tests/minds/leadgone.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, mindText } from '../../src/minds.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const ad = sim.agents.filter(a => a.role !== 'child'), [L, A, B, C, D, E] = ad;
const aim = 'see the miller pay what is owed';
sim.plots = [{ id: 'p1', aim, status: 'gathering', t: sim.t, members: { [L.id]: { part: 'started it' }, [A.id]: { part: 'joined' }, [B.id]: { part: 'joined' }, [C.id]: { part: 'joined' } } }];
mindOf(sim, L.id).goal = { aim, strength: 0.9, plot: 'p1', t: sim.t, group: true, step: { move: 'confront', person: D.id, text: 'confront the miller at the mill', status: 'open', t: sim.t } };
[A, B, C].forEach((m, i) => { mindOf(sim, m.id).goal = { aim, strength: [0.6, 0.8, 0.5][i], plot: 'p1', t: sim.t, group: true }; });
check('a member is told the lead\'s step as the plan, before', mindText(sim, A).includes('The plan: confront the miller'));
const ledger0 = (sim.ledger || []).length;
sim.removeAgent(L.id, 'dead');
const p = sim.plots[0];
check('the dead lead is off the plotline at once', !p.members[L.id] && p.left?.[L.id]?.why === 'dead');
check('the lead passes to the one most set on it', p.members[B.id]?.part === 'started it', JSON.stringify(p.members));
check('...who is told, and plans next', mindOf(sim, B.id).memory.at(-1)?.text.includes(`${L.name} died, and you took the lead`) && sim.planQueue?.get(B.id) === 'took the lead');
check('members are no longer told the dead one\'s step', !mindText(sim, A).includes('confront the miller'));
check('the dead have no goal, and nothing goes in the ledger as their giving up', mindOf(sim, L.id).goal === null && (sim.ledger || []).length === ledger0);
sim.removeAgent(C.id, 'driven out');
check('a member driven out leaves it; the lead stays', !p.members[C.id] && p.members[B.id]?.part === 'started it' && p.status !== 'over');
// a lone lead driven out: the plan comes to nothing
sim.plots.push({ id: 'p2', aim: 'drive the hogs off', status: 'forming', t: sim.t, members: { [D.id]: { part: 'started it' } } });
mindOf(sim, D.id).goal = { aim: 'drive the hogs off', strength: 0.7, plot: 'p2', t: sim.t, group: true };
// someone whose step names E: planned again once E is gone
mindOf(sim, A.id).goal.step = { move: 'ask', person: E.id, text: 'ask about the mill', status: 'open', t: sim.t };
sim.removeAgent(D.id, 'driven out');
check('a lone lead driven out: the plan came to nothing', sim.plots[1].status === 'over' && sim.plots[1].ended?.how === 'came to nothing');
sim.removeAgent(E.id, 'dead');
check('a step naming someone now gone is planned again', sim.planQueue?.has(A.id), sim.planQueue?.get(A.id));
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
