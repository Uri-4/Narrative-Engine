// The acting stage (Uri, 23 Oct: "add and test an acting stage if it fits the thesis"; minds.js planActs): a plot is under way
// once its leader has done something with members beside them; the village hears of it; members' plans see it. No model.
// node tests/minds/acting.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MIND, mindOf, planActs, planFreePrompt } from '../../src/minds.js';
let bad = 0; const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const cat = new Catalogue(sim); sim.cat = cat;
const ad = sim.agents.filter(a => a.role !== 'child'), [L, m1, m2, out] = ad;
const plot = { id: 'p1', aim: 'drive the wild hogs from the fields', status: 'gathering', t: sim.t, members: { [L.id]: { part: 'started it' }, [m1.id]: { part: 'joined' }, [m2.id]: { part: 'joined' } } };
sim.plots = [plot];
for (const a of [L, m1, m2]) mindOf(sim, a.id).goal = { aim: plot.aim, strength: 0.7, plot: 'p1', t: sim.t, objective: 'the hogs gone' };
const led0 = (sim.ledger || []).length;
planActs(sim, m1.id, { text: 'go to the fields', with: [L.id] });
check('a member who is not the leader going with someone: not yet', plot.status === 'gathering');
planActs(sim, L.id, { text: 'go to the fields', with: [out.id] });
check('the leader with someone not in the plot: not yet', plot.status === 'gathering');
planActs(sim, L.id, { text: 'hunt the wild hogs at the brook', with: [m1.id, m2.id] });
check('the leader with members beside them: under way', plot.status === 'acting' && plot.acting === sim.t);
const ev = (sim.ledger || []).slice(led0);
check('the village hears of it (a goal-level event)', ev.some(e => e.kind === 'plan under way' && e.level === 'goal'), ev.map(e => e.text).join(' | '));
check('as news, a meme of its own', cat.list().some(c => /set about the plan/.test(c.label)));
planActs(sim, L.id, { text: 'set traps by the mill', with: [m1.id] });
check('done again: remembered, no second news', plot.did.length === 2 && (sim.ledger || []).slice(led0).filter(e => e.kind === 'plan under way').length === 1);
const p = planFreePrompt(sim, m2.id)[0].content;
check("a member's plan sees what the group has done", /Under way; done together so far: .*hunt the wild hogs at the brook/.test(p), (p.match(/- Under way[^\n]*/) || [''])[0].slice(0, 140));
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
