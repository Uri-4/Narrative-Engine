// The planner is told a gathering can be called only where a fact of the sim makes one likely (minds.js planFreeFacts, 12 Nov):
// a leader whose group has never been called together, or someone set out to see hours ago and not reached. No LLM.
//   node tests/minds/callfact.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, planFreeFacts, planFreeFrom } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { APPT, callGathering, registerGatherDeed, spotOf } = await import(R + 'appointments.js'); const { compose } = await import(R + 'prompts4b-plan.js');
MIND.on = true; WORLD.on = true; APPT.on = true;
let bad = 0, n = 0; const check = (ok, what) => { n++; if (!ok) { console.log('  ✗  ', what); bad++; } };
const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { households: 0, adults: 5 } }); s.world = createWorld(s); registerGatherDeed();
while (s.t < 8 * 60) s.step();
const [a, b, c, d] = s.agents.filter(x => !x.gone && x.role !== 'child');
const row = (f, k) => f.rows.find(([l, x]) => l === k && x)?.[1], text = f => [planFreeFrom(f), compose(f)].map(m => m.map(x => x.content).join('\n'));
const CALL = /may also call all who will come to gather/;
mindOf(s, a.id).goal = { aim: 'have the rent lowered', t: s.t, strength: 0.6, step: null };
let f = planFreeFacts(s, a.id);
check(!f.call && text(f).every(t => !CALL.test(t)), 'alone, with nothing sought: no word of gatherings in either prompt');
s.plots = [{ id: 'p1', aim: 'have the rent lowered', members: { [a.id]: { part: 'started it' }, [b.id]: { part: 'joined' } }, status: 'gathering', t: s.t }];
mindOf(s, a.id).goal.plot = 'p1'; mindOf(s, a.id).goal.group = true;
check(!planFreeFacts(s, a.id).call, 'a leader with one follower: not yet');
s.plots[0].members[c.id] = { part: 'joined' }; f = planFreeFacts(s, a.id);
check(f.call && /2 stand with you; they have never been called together/.test(row(f, 'The group together')) && text(f).every(t => CALL.test(t)), 'with two: the fact, and that a gathering can be called, in both prompts');
mindOf(s, b.id).goal = { aim: 'have the rent lowered', t: s.t, strength: 0.6, step: null, plot: 'p1', group: true };
check(!planFreeFacts(s, b.id).call, 'a member who does not lead is not told so');
callGathering(s, [a.id], spotOf(s, 'the well', 'none', 'at it', a.id, a.id), s.t + 120, 'the rent');
check(!planFreeFacts(s, a.id).call, 'once called together: no longer said');
mindOf(s, d.id).goal = { aim: `ask ${b.name} for seed`, t: s.t, strength: 0.6, step: { move: 'ask', person: b.id, text: 'ask for seed', status: 'open', t: s.t } };
check(!planFreeFacts(s, d.id).call, 'a step just taken: not unreached');
mindOf(s, d.id).goal.step.t = s.t - 400; f = planFreeFacts(s, d.id);
check(f.call && row(f, 'Set out to see, and not reached')?.startsWith(b.name), 'six hours on and not reached: said, with the gathering');
mindOf(s, d.id).goal.step.status = 'done'; check(!planFreeFacts(s, d.id).call, 'a step done is not unreached');
console.log(bad ? `${bad} of ${n} FAILED` : `ok: ${n} checks`); process.exit(bad ? 1 : 0);
