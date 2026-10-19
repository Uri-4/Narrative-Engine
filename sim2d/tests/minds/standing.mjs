// Mechanical checks of standing (leaders of strong plans) and of pushback / fracturing (no LLM): node tests/minds/standing.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, standingOf, fractureCheck, giveGoal, updateMinds } from '../../src/minds.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const fresh = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); return s; };
const sim = fresh(), ad = sim.agents.filter(a => a.role !== 'child');
const lead = ad[0], mates = ad.slice(1, 7);
const plot = { id: 'p1', aim: 'clear Godwin\'s name', status: 'gathering', members: { [lead.id]: { part: 'started it' } } };
sim.plots = [plot];
mindOf(sim, lead.id).goal = { aim: plot.aim, strength: 0.8, plot: 'p1', t: sim.t, group: true };

console.log('standing');
const s0 = standingOf(sim, lead.id);
for (const m of mates) { plot.members[m.id] = { part: 'joined' }; mindOf(sim, m.id).goal = { aim: plot.aim, strength: 0.7, plot: 'p1', t: sim.t }; }
const s1 = standingOf(sim, lead.id);
sim.t += 3 * 1440; const s2 = standingOf(sim, lead.id);
check('a leader alone, on day one, has a little', s0 > 0 && s0 < 0.4, s0.toFixed(2));
check('more with a following', s1 > s0, s1.toFixed(2));
check('more again the longer it runs', s2 > s1, s2.toFixed(2));
check('a member has none (it is the leader\'s)', standingOf(sim, mates[0].id) === 0);
mindOf(sim, lead.id).goal.strength = 0.4;
check('a weak plan gives none', standingOf(sim, lead.id) === 0);
mindOf(sim, lead.id).goal.strength = 0.8;
sim.influence = { [lead.id]: 0.3 };
check('a belief of theirs the village took up adds to it', standingOf(sim, lead.id) > s2, standingOf(sim, lead.id).toFixed(2));

console.log('pushback and fracturing: the members\' own choice, at a moment');
const setup = (setbacks = 0) => { const s = fresh(), A = s.agents.filter(a => a.role !== 'child'), L = A[0], M = A.slice(1, 6);
  s.plots = [{ id: 'p1', aim: 'x', status: 'gathering', members: { [L.id]: { part: 'started it' } } }];
  mindOf(s, L.id).goal = { aim: 'x', strength: 0.5, plot: 'p1', t: s.t, objectives: Array(setbacks).fill({ status: 'lost' }) };
  for (const m of M) { s.plots[0].members[m.id] = { part: 'joined' }; mindOf(s, m.id).goal = { aim: 'x', strength: 0.7, plot: 'p1', t: s.t }; }
  return { s, L, M }; };
const asked = [];
// a stand-in for the model: the anxious and aggrieved break away, the middling doubt, the steady stay; the rest stay, and follow if hot
MIND.chooser = (sim, x, ask, options) => { asked.push(ask); const d = sim.dispositions[x.id], hot = d.neuroticism + d.grievance;
  return { choice: options.includes('break away') ? (hot > 1.5 ? 'break away' : hot > 0.9 ? 'doubt' : 'stay') : (hot > 1.2 ? 'follow' : 'stay'), why: '' }; };
{ const { s, L } = setup(0); await fractureCheck(s, L.id, {});
  check('no moment (no setback, no talk among them): no one is asked', asked.length === 0); }
{ const { s, L, M } = setup(1); for (const m of M) Object.assign(s.dispositions[m.id], { neuroticism: 0.1, grievance: 0.1 });
  await fractureCheck(s, L.id, {});
  check('after a setback each member is asked, with the moment in front of them', asked.length === M.length && asked.every(a => /setback/.test(a)), asked[0]?.slice(0, 90));
  check('steady members stay', s.plots.length === 1 && !s.plots[0].doubts); }
{ const { s, L, M } = setup(1); Object.assign(s.dispositions[M[0].id], { neuroticism: 0.6, grievance: 0.6 }); for (const m of M.slice(1)) Object.assign(s.dispositions[m.id], { neuroticism: 0.1, grievance: 0.1 });
  await fractureCheck(s, L.id, {});
  check('one who chooses to doubt says so (pushback)', !!s.plots[0].doubts?.[M[0].id] && s.plots.length === 1); }
{ const { s, L, M } = setup(1); Object.assign(s.dispositions[M[0].id], { neuroticism: 0.9, grievance: 0.9 }); Object.assign(s.dispositions[M[1].id], { neuroticism: 0.7, grievance: 0.7 });
  for (const m of M.slice(2)) Object.assign(s.dispositions[m.id], { neuroticism: 0.1, grievance: 0.1 });
  await fractureCheck(s, L.id, {});
  check('one who chooses to break away starts their own plotline', s.plots.length === 2 && s.plots[1].members[M[0].id]?.part === 'started it');
  check('the rest choose whether to follow', !!s.plots[1].members[M[1].id] && !s.plots[1].members[M[2].id]); }
{ const { s, L, M } = setup(0); for (const m of M) Object.assign(s.dispositions[m.id], { neuroticism: 0.1, grievance: 0.1 }); asked.length = 0;
  await fractureCheck(s, L.id, {}, 'You have just talked it over with them', [M[0].id]);
  check('a talk among members is a moment too (only those who talked are asked)', asked.length === 1 && /talked it over/.test(asked[0])); }
{ const { s, L, M } = setup(1); for (const m of M) Object.assign(s.dispositions[m.id], { neuroticism: 0.9, grievance: 0.9 });
  const was = MIND.chooser; MIND.chooser = (sim, x, ask, options) => ({ choice: options.includes('break away') ? 'break away' : 'stay', why: '' });   // (all would break; none follow)
  await fractureCheck(s, L.id, {}); const one = s.plots.length;
  s.t += 1440; await fractureCheck(s, L.id, {}); const day = s.plots.length;
  s.t += 3 * 1440; await fractureCheck(s, L.id, {}); MIND.chooser = was;
  check('one break at a time, and not again for a few days', one === 2 && day === 2 && s.plots.length === 3, `${one} ${day} ${s.plots.length}`); }
MIND.chooser = null;
console.log('leaving a plotline');
{ const s = fresh(), [a, b, c] = s.agents.filter(x => x.role !== 'child');
  MIND.news = false;   // (no claims born: no catalogue here)
  s.plots = [{ id: 'p1', aim: 'see the mill rent lowered', status: 'gathering', t: s.t, members: { [a.id]: { part: 'started it' }, [b.id]: { part: 'joined' }, [c.id]: { part: 'joined' } } }];
  for (const x of [a, b, c]) mindOf(s, x.id).goal = { aim: 'see the mill rent lowered', strength: 0.6, plot: 'p1', t: s.t, group: true };
  await giveGoal(s, b.id, { aim: 'find who fouled the well', strength: 0.65 });
  check('a goal only a little stronger does not take over', mindOf(s, b.id).goal.aim === 'see the mill rent lowered');
  await giveGoal(s, b.id, { aim: 'find who fouled the well', strength: 0.9, group: false });
  check('a much stronger one does, and they are off the plotline', mindOf(s, b.id).goal.aim === 'find who fouled the well' && !s.plots[0].members[b.id]);
  mindOf(s, a.id).goal.strength = 0.01; mindOf(s, c.id).goal.strength = 0.5;
  await updateMinds(s, {});
  check('a leader whose goal fades hands the lead on', s.plots[0].status !== 'over' && s.plots[0].members[c.id]?.part === 'started it', JSON.stringify(s.plots[0].members));
  mindOf(s, c.id).goal.strength = 0.01; await updateMinds(s, {});
  check('the last one giving up ends it', s.plots[0].status === 'over' && s.ledger?.at(-1)?.kind === 'gave up', s.ledger?.at(-1)?.text);
  s.plots.push({ id: 'p2', aim: 'drain the low field', status: 'gathering', t: s.t, members: { [a.id]: { part: 'started it' } } });
  mindOf(s, a.id).goal = { aim: 'drain the low field', strength: 0.5, plot: 'p2', t: s.t, group: true };
  await giveGoal(s, a.id, { aim: 'find who fouled the well', strength: 0.9, group: false });
  check('a plotline its last member leaves for another goal came to nothing', s.plots[1].status === 'over' && s.ledger.at(-1).kind === 'came to nothing', s.ledger.at(-1).text); }
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
