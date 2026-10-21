// Mechanical checks of the ledger and of patience (no LLM): node tests/minds/ledger.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, mindOf, patienceOf, deedDone, DEEDS } from '../../src/minds.js';
import { record, hearLedger, knownText, commonText, LEDGER, isCommon, intensityOf } from '../../src/ledger.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true;
const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const adults = sim.agents.filter(a => a.role !== 'child'), [A, B, C, D] = adults;

console.log('patience (setbacks before giving up)');
const set = (a, d, mood, strength) => { Object.assign(sim.dispositions[a.id], d); const m = mindOf(sim, a.id); m.mood = mood; m.goal = { aim: 'x', strength }; return patienceOf(sim, a.id); };
const steady = set(A, { grievance: 0.5, neuroticism: 0.5 }, null, 0.5);
const driven = set(B, { grievance: 0.9, neuroticism: 0.1 }, { kind: 'angry', strength: 1 }, 1);
const fragile = set(C, { grievance: 0.1, neuroticism: 0.9 }, { kind: 'afraid', strength: 1 }, 0.3);
check('a middling villager', steady === 3, steady);
check('wronged, steady, angry, set hard on it: more', driven > steady, driven);
check('content, anxious, afraid, half-hearted: fewer', fragile < steady && fragile >= 1, fragile);

console.log('ledger: who knows, and the cause');
sim.plots = [{ id: 'p1', aim: 'see Piers punished', status: 'gathering', members: { [A.id]: { part: 'started it' }, [D.id]: { part: 'joined' } } }];
const e = record(sim, { kind: 'confront', level: 'step', text: `${A.name} confronted ${B.name} about the noises`, who: [A.id, B.id],
  cause: { by: A.id, aim: 'see Piers punished', plot: 'p1' }, known: { [A.id]: 'did it', [B.id]: 'was there', [C.id]: 'saw it' } });
e.known[D.id] = { how: 'heard', t: sim.t };
check('a witness knows it, without the cause', knownText(sim, C.id).includes('confronted') && !knownText(sim, C.id).includes('aim'), knownText(sim, C.id));
check('a plot member knows the cause too', knownText(sim, D.id).includes("aim to see Piers punished"), knownText(sim, D.id));
check('those in it are told by their memory, not the ledger', knownText(sim, A.id) === '');
const out = adults.find(x => ![A, B, C, D].includes(x));
check('someone who never heard knows nothing', knownText(sim, out.id) === '');

console.log('ledger: hearing through the news claim');
const fake = { held: [{ root: 'n1', w: 0.6 }] }, none = { held: [] };
sim.baseClaims.get = id => id === 'n1' ? { topic: 't9' } : undefined;
e.claim = 'n1';
const heard = hearLedger(sim, i => i === out.id ? fake : none, MIND.heldShare);
check('holding the news means knowing the entry', heard.length === 1 && e.known[out.id]?.how === 'heard');

console.log('setting: only goal-level entries nearly everyone knows');
for (const a of adults) e.known[a.id] ||= { how: 'heard', t: sim.t };
check('a step everyone knows stays out of the setting', commonText(sim) === '');
check('...but is still told to villagers', knownText(sim, out.id).includes('confronted'));
const g = record(sim, { kind: 'outcome', level: 'goal', text: 'The mystery of the stream was solved by Isolde', who: [A.id], known: Object.fromEntries(adults.map(a => [a.id, 'heard'])) });
check('a goal-level entry everyone knows is in the setting', commonText(sim).includes('mystery of the stream'), commonText(sim));
const few = record(sim, { kind: 'outcome', level: 'goal', text: 'Wat cleared his name', who: [B.id], known: { [B.id]: 'did it' } });
check('one few know is not', !commonText(sim).includes('Wat cleared'));
check('...and is told only to those who know it', knownText(sim, C.id).includes('Wat cleared') === false);
console.log('secrets: a kept secret is not passed on in talk');
{
  const s2 = new Sim({ seed: 5, scenario: LORE_RICH }); while (s2.t < 600) s2.step();
  const [P, Q] = s2.agents.filter(a => a.role !== 'child');
  s2.addTopic({ id: 'tz', label: 'What happened at the mill?', axis: ['doubts it', 'x'], born: true, doubt: 'tz-no' });
  s2.addClaim({ id: 'tz-no', topic: 'tz', value: -0.7, label: "There's nothing to it", doubt: true });
  s2.addClaim({ id: 'tz1', topic: 'tz', value: 0.7, label: 'Someone broke the mill wheel' });
  s2.whisper(P.id, 'tz1', 4, 'saw it');
  const talk = () => { const tick = s2.village.tick.bind(s2.village); s2.village.tick = () => [{ speaker: P.id, listener: Q.id, topic: 'tz', mutual: false, kind: 'chat' }]; for (let i = 0; i < 20; i++) s2.step(); s2.village.tick = tick; };
  const heldBy = () => s2.models.some(m => (m.inst.view(Q.id, 'tz').held.find(h => h.root === 'tz1')?.w || 0) > 0);
  s2.secrets = { [P.id]: { tz: { claim: 'tz1', text: 'x' } } };
  talk(); check('the keeper talks with someone 20 times: they learn nothing', !heldBy());
  s2.secrets = {};
  talk(); check('without the secret, the same talk passes it on', heldBy());
}
console.log('the setting\'s bar falls with intensity; kin hear of a harm');
{ const s3 = new Sim({ seed: 5, scenario: LORE_RICH }); while (s3.t < 600) s3.step();
  const ad = s3.agents.filter(a => !a.gone && a.role !== 'child'), half = Object.fromEntries(ad.slice(0, Math.ceil(ad.length * 0.6)).map(a => [a.id, 'heard']));
  s3.plots = [{ id: 'p1', aim: 'drive Godwin out', t: s3.t - 6 * 1440, members: Object.fromEntries(ad.slice(0, Math.ceil(ad.length / 3)).map(a => [a.id, { part: 'joined' }])) }];
  const plain = record(s3, { kind: 'setback', level: 'goal', text: 'a small thing', known: half });
  const fierce = record(s3, { kind: 'drive_out', level: 'goal', text: 'a big thing', harm: true, cause: { by: ad[0].id, aim: 'x', plot: 'p1' }, known: half });
  check('a plain entry known by 60% is not in the setting', !isCommon(s3, plain), intensityOf(s3, plain).toFixed(2));
  check('a harm by a big, long plotline known by 60% is', isCommon(s3, fierce), intensityOf(s3, fierce).toFixed(2));
  DEEDS.test_harm = { text: 'harm {person}', target: 'person', harms: true };
  const victim = ad.find(a => ad.some(o => o.id !== a.id && o.family === a.family)), spouse = ad.find(o => o.id !== victim.id && o.family === victim.family), doer = ad.find(a => a.family !== victim.family);
  mindOf(s3, doer.id).goal = { aim: 'x', strength: 0.8, t: s3.t, step: { deed: true, move: 'test_harm', status: 'open' } };
  MIND.news = false;
  const e = deedDone(s3, doer.id, { text: `${doer.name} harmed ${victim.name}`, to: [victim.id] });
  check('the victim\'s kin know of it at once', !!e.known[spouse.id], spouse.name);
  MIND.kinHear = false; mindOf(s3, doer.id).goal.step = { deed: true, move: 'test_harm', status: 'open' };
  const e2 = deedDone(s3, doer.id, { text: `${doer.name} harmed ${victim.name} again`, to: [victim.id] });
  MIND.kinHear = true; delete DEEDS.test_harm;
  check('...unless the toggle is off', !e2.known[spouse.id]);
}
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
