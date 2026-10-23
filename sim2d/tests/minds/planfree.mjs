// The free planner (MIND.planFree, Uri 23 Oct): told it plans for a simulation, given no menu; what it says it does is read as one of
// the sim's steps by a second call (planRead), or as none, which the next plan is told of. A leader's orders reach a member only by
// the leader going to tell them (the step 'order'): the member hears it in the talk and plans for themself. A stand-in model. No LLM.
// node tests/minds/planfree.mjs
import http from 'node:http';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MIND, mindOf, setGoal, planPrompt, planStep, stepNow, hearMinds } from '../../src/minds.js';
import { FOOD, setupFood, registerFoodDeeds } from '../../src/food.js';
import { LLM } from '../../src/llm.js';
let plan = null, read = null, asked = { plan: '', read: '' };
const fill = s => s.type === 'object' ? Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, fill(v)])) : s.type === 'array' ? [] : s.enum ? s.enum.at(-1) : s.type === 'boolean' ? false : '';
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const j = JSON.parse(b), p = j.format?.properties;
  if (q.url.endsWith('/embed')) return r.end(JSON.stringify({ embeddings: j.input.map(() => [1, 0, 0]) }));
  const out = p?.action ? (asked.plan = j.messages[0].content, plan) : p?.move && p?.step ? (asked.read = j.messages[0].content, read) : p ? fill(j.format) : 'none';
  r.end(JSON.stringify({ message: { content: JSON.stringify(out) } })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`; LLM.cache = null;
MIND.on = true; FOOD.on = true;
const sim = new Sim({ seed: 13, scenario: LORE_RICH }); setupFood(sim); registerFoodDeeds(); while (sim.t < 1440 + 360) sim.step();
sim.cat = new Catalogue(sim); sim.lens = 'evidence'; sim.planCalls = [];
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`  ${ok ? 'ok' : '✗ '}  ${name}${ok ? '' : `: ${got}`}`); };
const ad = sim.agents.filter(a => !a.gone && a.role !== 'child' && a.role !== 'lord');
const hungry = ad.find(a => sim.foodUrgent(a.id)), other = ad.find(a => a.family !== hungry.family && !sim.foodUrgent(a.id));
const F = n => n.split(' ')[0];

console.log('the prompt');
await setGoal(sim, hungry.id, { aim: `get food for the ${hungry.family} household`, why: 'came to it', because: 'Your household has no grain left', group: false, strength: 0.8 });
let p = planPrompt(sim, hungry.id)[0].content;
check('told it plans for a simulation, not a conversation; only Ashwick', /not a conversation/.test(p) && /no town, market, court/.test(p));
check('no menu of moves in it', !/Choose your next step|ask_grain|- confront:/.test(p), p.match(/ask_grain.*|Choose.*/)?.[0]);
check('the real reason, never a code', /- Why: Your household has no grain left/.test(p) && !/came to it|people are saying/i.test(p));
check('no "enough to act now"', !/enough to act/.test(p));

console.log('the answer read as the sim\'s step');
plan = { reason: 'We have nothing.', action: `beg ${F(other.name)} for a sack of grain` };
read = { move: 'ask_grain', person: other.name, about: 'grain', step: `ask ${F(other.name)} for grain` };
let st = await planStep(sim, hungry.id, { seed: 1 });
check('words in, a deed out: asking for grain, of the one named', st?.move === 'ask_grain' && st.deed && st.person === other.id, JSON.stringify(st));
check('the reader, not the planner, is shown the moves', /- ask_grain:/.test(asked.read) && /beg .* for a sack of grain/.test(asked.read));
plan = { reason: 'The town has grain.', action: 'walk to the market town and buy grain' }; read = { move: 'none', person: 'none', about: '', step: '' };
st = await planStep(sim, hungry.id, { seed: 2 });
check('a plan the village can\'t play out: no step', st === null && mindOf(sim, hungry.id).goal.unplayable === 'walk to the market town and buy grain');
check('...and the next plan is told so', /Last plan, which the village could not play out: walk to the market town/.test(planPrompt(sim, hungry.id)[0].content));
plan = { reason: '', action: 'stop' }; st = await planStep(sim, hungry.id, { seed: 3 });
check('"stop": done', st?.move === 'done');

console.log('a leader');
const [L, M1, M2, out] = ad.filter(a => a.family !== hungry.family).slice(0, 4);
const aim = 'see the steward answer for the grain he took';
for (const a of [L, M1, M2]) await setGoal(sim, a.id, { aim, why: 'came to it', group: true, strength: 0.7 });
sim.plots = [{ id: 'p1', aim, members: { [L.id]: { part: 'started it', t: sim.t }, [M1.id]: { part: 'joined', t: sim.t }, [M2.id]: { part: 'joined', t: sim.t } }, t: sim.t, status: 'gathering', doubts: { [M2.id]: sim.t } }];
for (const a of [L, M1, M2]) mindOf(sim, a.id).goal.plot = 'p1';
p = planPrompt(sim, L.id)[0].content;
check('told they lead a group, who is in it (and who doubts)', /- Leads a group that wants: see the steward/.test(p) && p.includes(M1.name) && new RegExp(`${M2.name} \\(doubts how you go about it\\)`).test(p));
check('told how a member comes to do something: told by them, theirs then', /goes to them and tells them; what they do then is theirs/.test(p) && /act against anyone, members too/.test(p));
plan = { reason: '', action: `tell ${F(M1.name)} to keep watch on the steward's door` };
read = { move: 'order', person: M1.name, about: "keep watch on the steward's door", step: `tell ${F(M1.name)} to watch the steward's door` };
st = await planStep(sim, L.id, { seed: 4 });
check('an order is a talk step: going to the member', st?.move === 'order' && st.person === M1.id && !st.deed, JSON.stringify(st));
check('...offered to the reader only for a leader', /- order: go to \{person\}/.test(asked.read));
read = { ...read, person: out.name }; st = await planStep(sim, L.id, { seed: 5 });
check('...and only to one who follows them', st === null);
plan = { reason: '', action: 'go to the steward' }; read = { move: 'order', person: other.name, about: 'x', step: 'x' };
await setGoal(sim, other.id, { aim: 'keep the peace', why: 'said it', group: false, strength: 0.7 });
check('not a leader: no order', (await planStep(sim, other.id, { seed: 6 })) === null);

console.log('the member hears it, and plans for themself');
mindOf(sim, L.id).goal.step = { move: 'order', person: M1.id, about: "keep watch on the steward's door", text: `tell ${F(M1.name)} to watch the steward's door`, t: sim.t, status: 'open' };
check('in the talk, the one told knows who has come and why', new RegExp(`${F(L.name)}, who leads you in this .* has come to tell you what to do`).test(stepNow(sim, M1, L)), stepNow(sim, M1, L));
sim.planQueue = new Map();
const rec = { t: sim.t, a: L.id, b: M1.id, kind: 'street', dialogue: `${F(L.name)}: Keep watch on the steward's door tonight, and tell me who comes.\n${F(M1.name)}: I will, if I can.`, minds: [] };
await hearMinds(sim, rec, { seed: 7 }, sim.cat);
const mem = mindOf(sim, M1.id).memory.at(-1)?.text || '';
check('the member remembers it in the leader\'s own words', new RegExp(`${L.name}, who leads you in this, came to tell you what to do: "Keep watch on the steward's door`).test(mem), mem);
check('...and is to plan their own next step (nothing set for them)', sim.planQueue.has(M1.id) && mindOf(sim, M1.id).goal.step == null, JSON.stringify([...sim.planQueue], mindOf(sim, M1.id).goal.step));
check('the leader\'s step is done', mindOf(sim, L.id).goal.step.status === 'done');

console.log('the old way');
MIND.planFree = false; p = planPrompt(sim, L.id)[0].content;
check('MIND.planFree = false: the menu, still without "enough to act now" or a code for a reason', /Choose your next step/.test(p) && !/enough to act/.test(p) && !/came to it/.test(p));
srv.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
