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

console.log('pushback and fracturing: possible, not certain');
const trial = (temper, setbacks, leaderStanding, n = 300) => {
  let splits = 0, doubts = 0;
  for (let k = 0; k < n; k++) {
    const s = fresh(), A = s.agents.filter(a => a.role !== 'child'), L = A[0], M = A.slice(1, 5);
    s.t += k * 7;   // a different moment: a different roll
    const p = { id: 'p1', aim: 'x', status: 'gathering', members: { [L.id]: { part: 'started it' } } };
    s.plots = [p];
    mindOf(s, L.id).goal = { aim: 'x', strength: leaderStanding ? 1 : 0.5, plot: 'p1', t: s.t - (leaderStanding ? 5 * 1440 : 0), objectives: Array(setbacks).fill({ status: 'lost' }) };
    for (const m of M) { p.members[m.id] = { part: 'joined' }; mindOf(s, m.id).goal = { aim: 'x', strength: 0.7, plot: 'p1', t: s.t };
      Object.assign(s.dispositions[m.id], temper === 'hot' ? { neuroticism: 0.9, loyalty: 0.1, grievance: 0.9 } : { neuroticism: 0.1, loyalty: 0.9, grievance: 0.1 }); }
    const out = fractureCheck(s, L.id, {});
    out.then?.(() => {});
    splits += s.plots.length > 1; doubts += Object.keys(p.doubts || {}).length > 0;
  }
  return { splits: splits / n, doubts: doubts / n };
};
const cool = trial('cool', 0, false), hot = trial('hot', 0, false), hotHurt = trial('hot', 2, false), hotStrong = trial('hot', 2, true);
console.log(`     splits / pushback per plan: steady members ${cool.splits.toFixed(2)} / ${cool.doubts.toFixed(2)}, temperamental ${hot.splits.toFixed(2)} / ${hot.doubts.toFixed(2)}, ` +
  `...after 2 setbacks ${hotHurt.splits.toFixed(2)} / ${hotHurt.doubts.toFixed(2)}, ...under a leader with standing ${hotStrong.splits.toFixed(2)} / ${hotStrong.doubts.toFixed(2)}`);
check('steady members almost never break away', cool.splits < 0.02);
check('temperamental ones sometimes do, but not always', hot.splits > 0.02 && hot.splits < 0.9);
check('setbacks make it likelier', hotHurt.splits > hot.splits);
check('a leader with standing holds them better', hotStrong.splits < hotHurt.splits);
check('pushback comes more often than a break', hot.doubts > hot.splits);
{ const s = fresh(), A = s.agents.filter(a => a.role !== 'child'), L = A[0], M = A.slice(1, 6), was = MIND.fractureBase;
  s.plots = [{ id: 'p1', aim: 'x', status: 'gathering', members: { [L.id]: { part: 'started it' } } }];
  mindOf(s, L.id).goal = { aim: 'x', strength: 0.5, plot: 'p1', t: s.t, objectives: [] };
  for (const m of M) { s.plots[0].members[m.id] = { part: 'joined' }; mindOf(s, m.id).goal = { aim: 'x', strength: 0.7, plot: 'p1', t: s.t }; }
  MIND.fractureBase = 1;   // every roll breaks
  await fractureCheck(s, L.id, {}); const one = s.plots.length;
  s.t += 1440; await fractureCheck(s, L.id, {}); const day = s.plots.length;
  s.t += 3 * 1440; await fractureCheck(s, L.id, {});
  MIND.fractureBase = was;
  check('one break at a time, and not again for a few days', one === 2 && day === 2 && s.plots.length === 3, `${one} ${day} ${s.plots.length}`);
}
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
