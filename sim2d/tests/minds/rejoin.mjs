// One who left a plot for a goal of their own is not pulled back into it while that goal lives (the 6-day run, 3 Nov: Hereward
// left "resolve debts" to find the hogs, was re-joined the same minute, and his own plot was left empty: p5, p10). One who never
// left joins as before. No LLM.
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, planLook, mindOf } = await import(R + 'minds.js');
MIND.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
const adults = s.agents.filter(a => !a.gone && a.role !== 'child').map(a => a.id), [lead, left, fresh] = adults;
const plot = { id: 'p1', aim: 'resolve debts', members: { [lead]: { part: 'started it', t: 0 } }, t: 0, status: 'gathering',
  q: { join: 'tj', for: 'cf', against: 'ca', lead: 'tl', good: 'cg', bad: 'cb' }, target: null, helps: undefined,
  left: { [left]: { t: s.t, why: 'took up: find the hogs' } } };
s.plots = [plot];
mindOf(s, lead).goal = { aim: 'resolve debts', plot: 'p1', strength: 0.6, t: 0 };
mindOf(s, left).goal = { aim: 'find the hogs', strength: 0.5, t: s.t, part: 'their own' };
const lens = s.models.find(m => m.def.id === s.lens) || s.models[0], view = lens.inst.view.bind(lens.inst);
lens.inst.view = (id, topic) => topic === 'tj' ? { dominant: 'cf', conviction: 0.9 } : view(id, topic);
const out = await planLook(s, {});
let bad = 0;
if (plot.members[left]) { bad++; console.log('FAIL: the one who left for their own goal was pulled back'); }
if (mindOf(s, left).goal.aim !== 'find the hogs') { bad++; console.log('FAIL: their own goal was replaced:', mindOf(s, left).goal.aim); }
if (!plot.members[fresh]) { bad++; console.log('FAIL: one who never left did not join', JSON.stringify(out)); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
