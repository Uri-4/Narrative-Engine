// Mechanical checks of standing (leaders of strong plans) and of pushback / fracturing (no LLM): node tests/minds/standing.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, standingOf, voiceWeight, fractureCheck, giveGoal, updateMinds, planQuestions, planLook, react } from '../../src/minds.js';
import { Catalogue } from '../../src/catalogue.js';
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

console.log('the director\'s boost slides down a plot');
{ sim.lens = 'evidence'; const lens = sim.models.find(m => m.def.id === 'evidence').inst, view = lens.view;
  // (stand-in convictions on the plot's question: the members hold it to different degrees)
  plot.topic = 'tq'; const held = Object.fromEntries(mates.map((m, i) => [m.id, 0.9 - 0.12 * i])), conv = k => held[k] ?? 0;
  lens.view = (id, t) => t === 'tq' ? { dominant: 'c', conviction: conv(id) } : view.call(lens, id, t);
  const ws = mates.map(m => [voiceWeight(sim, m.id), conv(m.id)]).sort((a, b) => b[1] - a[1]);
  check('the leader gets all of it', voiceWeight(sim, lead.id) === 1);
  check('members less, the hardest believer most', ws.every(([w], i) => w < 1 && (i === 0 || w < ws[i - 1][0])), ws.map(([w]) => w.toFixed(2)).join(' '));
  check('a goal of one\'s own gets all of it', (() => { const o = ad[9]; mindOf(sim, o.id).goal = { aim: 'mend the fence', strength: 0.8, t: sim.t }; return voiceWeight(sim, o.id) === 1; })());
  check('no goal, none', voiceWeight(sim, ad[10].id) === 0);
  lens.view = view; delete mindOf(sim, ad[9].id).goal; }

console.log('plans as beliefs: joining, standing against, breaking away');
const setup = () => { const s = fresh(); s.cat = new Catalogue(s); s.lens = 'evidence';   // (the rule runs voice villagers from)
  const A = s.agents.filter(a => a.role !== 'child'), L = A[0], M = A.slice(1, 4), T = A[8];
  const aim = `see ${T.name} pay what is owed`;
  // (stand-in for the model's answer to "does it help or harm the one it names?", asked once per plot since p15: harms)
  s.plots = [{ id: 'p1', aim, target: T.name, helps: false, status: 'gathering', t: s.t, members: { [L.id]: { part: 'started it' } } }];
  mindOf(s, L.id).goal = { aim, strength: 0.8, plot: 'p1', t: s.t, group: true, objectives: [] };
  for (const m of M) { s.plots[0].members[m.id] = { part: 'joined' }; mindOf(s, m.id).goal = { aim, strength: 0.7, plot: 'p1', t: s.t, group: true }; }
  const q = planQuestions(s, s.plots[0]); return { s, L, M, T, q, others: A.slice(4, 8) }; };
const lensView = (s, id, topic) => s.models.find(m => m.def.id === 'evidence').inst.view(id, topic);
{ const { s, L, M, T, q } = setup();
  check('a plan has its questions: members are for it and trust the lead', M.every(m => lensView(s, m.id, q.join).dominant === q.for && lensView(s, m.id, q.lead).dominant === q.good));
  check('the one it is aimed at is against it', lensView(s, T.id, q.join).dominant === q.against);
  await planLook(s, {});
  check('nothing else heard: no one joins, leaves or breaks away; the one it is aimed at stands against it', Object.keys(s.plots[0].members).length === 4 && !s.plots.some(p => p.splitFrom) && /^stand against/.test(mindOf(s, T.id).goal?.aim || '') && s.agents.filter(a => /^stand against/.test(mindOf(s, a.id).goal?.aim || '')).length === 1); }
{ const { s, L, others: [a, b], q } = setup();
  s.whisper(a.id, q.for, 3); s.whisper(b.id, q.against, 3);
  await planLook(s, {});
  check('one who has come to hold "for" firmly joins', !!s.plots[0].members[a.id]);
  check('one who has come to hold "against" firmly stands against it', /^stand against/.test(mindOf(s, b.id).goal?.aim || ''), mindOf(s, b.id).goal?.aim); }
{ const { s, M: [x, y, z], q } = setup();
  s.whisper(x.id, q.bad, 12);
  await planLook(s, {});
  const sp = () => s.plots.find(p => p.splitFrom === 'p1');
  check('a member who has come to think the lead goes the wrong way breaks away', sp()?.members[x.id]?.part === 'started it');
  s.whisper(y.id, q.bad, 12);
  await planLook(s, {});
  check('one who comes to think so after them follows them', !!sp()?.members[y.id] && !sp()?.members[z.id]); }
{ const { s, M: [x], q } = setup();
  s.whisper(x.id, q.against, 12);
  await planLook(s, {});
  check('a member no longer for it leaves it', !s.plots[0].members[x.id]); }
{ const { s, L, others: [a], q } = setup();
  await react(s, a.id, { by: L.id, aim: mindOf(s, L.id).goal.aim }, 'heard of it');
  check('hearing of a plan from one in it is hearing its "for"', lensView(s, a.id, q.join).held.some(h => h.root === q.for)); }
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
