// The viability rule (minds.js MIND.viable; Uri, 20 Oct: "only viable goals planned"): a goal with little support that got
// nowhere at its last plans coasts on routine triggers; events, a big plot, the player's story and hunger always plan.
// Then runPlans with a stand-in planner: the coasting one makes no model call. No model.  node tests/minds/viable.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf, coasts } = await import(R + 'minds.js');
MIND.on = true; MIND.news = false; MIND.viable = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const s = new Sim({ seed: 13, scenario: LORE_RICH }); while (s.t < 600) s.step();
const ad = s.agents.filter(a => a.role !== 'child' && a.role !== 'lord' && a.role !== 'stranger'), [A, B, C, D] = ad;
const g = mindOf(s, A.id).goal = { aim: `clear ${B.name.split(' ')[0]}'s name`, strength: 0.8, t: s.t, objectives: [], flat: 0 };
check('a fresh lone goal plans', !coasts(s, A.id, 'step done'));
g.flat = 2;
check('alone, two flat plans: coasts on a step done', coasts(s, A.id, 'step done'));
check('...on stale', coasts(s, A.id, 'stale'));
check('...on a setback', coasts(s, A.id, 'setback'));
check('...on a deed done', coasts(s, A.id, 'deed done'));
check('but plans when someone agreed', !coasts(s, A.id, 'step done (agreed)'));
check('...or joined', !coasts(s, A.id, `${C.name} joined`));
check('...or it took the lead', !coasts(s, A.id, 'took the lead'));
s.plots = [{ id: 'p1', aim: g.aim, members: { [A.id]: { part: 'started it' }, [B.id]: {} , [C.id]: {} } }]; g.plot = 'p1';
check('a plot of 3 always plans', !coasts(s, A.id, 'step done'));
delete s.plots[0].members[C.id];
check('a plot of 2 can coast', coasts(s, A.id, 'step done'));
g.plot = null; g.from = 'n1'; s.attention = { n1: 2 };
check("the player's story always plans", !coasts(s, A.id, 'step done'));
s.attention = {}; s.memeCharge = new Map([['n1', 0.9]]);
check('a highly charged goal always plans', !coasts(s, A.id, 'step done'));
s.memeCharge = new Map([['n1', 0.4]]);
check('a dull one coasts', coasts(s, A.id, 'step done'));
s.foodUrgent = id => id === A.id;
check('the hungry always plan', !coasts(s, A.id, 'step done'));
s.foodUrgent = null; MIND.viable = false;
check('off: nothing coasts', !(MIND.viable && coasts(s, A.id, 'step done')));
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
