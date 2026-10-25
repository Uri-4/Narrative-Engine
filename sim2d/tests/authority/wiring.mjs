// What the bladepoint and the powers do beyond the record (authority.js, PROPOSED 22 Oct): silence kept as a secret, a grudge in
// the bearer's prompt, judging before the village, and the planner reaching the judge deed. A stand-in model server for the
// planner; no LLM. node tests/authority/wiring.mjs
import http from 'node:http';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MIND, DEEDS, mindOf, mindText, planPrompt, slips, runPlans } from '../../src/minds.js';
import { AUTH, registerAuthority, silence, command, holderOf } from '../../src/authority.js';
import { commonText } from '../../src/ledger.js';
import { LLM } from '../../src/llm.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined && !ok ? `: ${got}` : ''}`); };
MIND.on = true;
const sim = new Sim({ seed: 13, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
sim.cat = new Catalogue(sim); sim.lens = 'evidence'; registerAuthority(sim);
const ad = sim.agents.filter(a => a.role !== 'child' && a.role !== 'lord'), lord = sim.agents.find(a => a.role === 'lord');
const priest = sim.agents.find(a => a.role === 'priest'), [X, Y, Z, W] = ad.filter(a => a !== priest);
// a question born in talk, and Y sure of an answer to it: what Y will be made to keep quiet about
const c = sim.cat.birth({ label: `${X.name.split(' ')[0]} took grain from the hall store`, topic: null, newTopic: 'Who took grain from the hall store?', value: 0.7, from: null,
  origin: { kind: 'conversation', t: sim.t, by: Y.id, with: Z.id } });
sim.whisper(Y.id, c.id, 4, 'born');
const q = sim.topics.find(t => t.id === c.topic);
mindOf(sim, X.id).goal = { aim: 'keep the grain business quiet', strength: 0.8, t: sim.t, topic: q.id };
AUTH.threat.mid = -100;   // (every threat complied with: the chance itself is tested in authority.mjs)

console.log('silence at bladepoint');
DEEDS.threaten.begin(sim, X.id, { person: Y.id, about: 'keep quiet about the grain', text: 'make Y keep quiet', move: 'threaten' });
const S = sim.secrets?.[Y.id] || {};
check('the matter (the threatener\'s question) is kept quiet', S[q.id]?.by === X.id && /keep quiet about the grain/.test(S[q.id].text), JSON.stringify(S));
const threat = sim.ledger.at(-1);
check('the threat itself is kept quiet too', !!threat.claim && Object.values(S).some(s => s.claim === threat.claim), threat.text);
check('their prompt says they keep it to themselves', /You keep this to yourself[^.]*made you swear at bladepoint to keep quiet about the grain/.test(mindText(sim, Y)));
// a kept view isn't passed on in talk (sim.js): one meeting on the question, with and without the silence
const lens = sim.models.find(m => m.def.id === 'evidence').inst, mine = lens.view(Y.id, q.id).dominant;
const meet = () => { const tick = sim.village.tick; sim.village.tick = () => (sim.village.tick = tick, [{ speaker: Y.id, listener: Z.id, topic: q.id, kind: 'street', t: sim.t + 1 }]); sim.step(); };
const massOf = () => lens.view(Z.id, q.id).held.find(h => h.root === mine)?.w || 0;
let before = massOf(); meet(); const silent = massOf() - before;
const kept = S[q.id]; delete S[q.id]; before = massOf(); meet(); const spoken = massOf() - before; S[q.id] = kept;
check('kept quiet, their view on it isn\'t passed on; not kept, it is', silent === 0 && spoken > 0, `kept ${silent.toFixed(3)}, spoken ${spoken.toFixed(3)}`);
const slip = slips(sim, { a: Y.id, b: Z.id, candidates: [{ by: Y.id, claim: kept.claim }] });
check('it can still slip in what they say (and then it is out)', slip.length === 1 && !S[q.id]);
S[q.id] = kept;
sim.removeAgent(X.id, 'driven out');
check('with the threatener driven out, the quiet is theirs to break', !Object.values(sim.secrets[Y.id]).some(s => s.by === X.id) && /the threat that kept you quiet/.test(mindOf(sim, Y.id).memory.at(-1)?.text || ''));
const e2 = sim.ledger.at(-1), word = q.label.split(/\s+/).filter(w => w.length > 3).slice(0, 3).join(' ');
check('the player making someone keep quiet: on the question the words fit', silence(sim, W.id, 'player', e2, `keep quiet about ${q.label}`).includes(q.id), word);

console.log('a grudge in the prompt');
check('in their talk', new RegExp(`You bear ${X.name} a grudge: they threatened you`).test(mindText(sim, Y)));
mindOf(sim, Y.id).goal = { aim: `make ${X.name} answer for threatening me`, strength: 0.8, t: sim.t };
check('and in their planning', planPrompt(sim, Y.id)[0].content.includes(`You bear ${X.name} a grudge`));
AUTH.grudgeTold = false; check('switched off: in neither', !mindText(sim, Y).includes('grudge') && !planPrompt(sim, Y.id)[0].content.includes('grudge')); AUTH.grudgeTold = true;

console.log('judging before the village');
check('the holder of judging (the lord) may judge; a farmer may not', DEEDS.judge.who(sim, lord.id) && !DEEDS.judge.who(sim, Z.id));
sim.verdictOf = { [lord.id]: 'guilty' };
const judging = who => { const st = { move: 'judge', deed: true, person: who.id, about: 'the theft of the grain', text: 'have them judged', t: sim.t, status: 'open' };
  mindOf(sim, lord.id).goal = { aim: 'see the grain thief answer for it', strength: 0.9, t: sim.t, step: st }; DEEDS.judge.begin(sim, lord.id, st); };   // (as runPlans does)
judging(Z);
const j = sim.ledger.at(-1);
check('a judgment, in the ledger', j.kind === 'judge' && j.level === 'goal' && j.text === `${priest.name} judged ${Z.name} guilty of the theft of the grain, at ${lord.name}'s word`, j.text);
check('the whole village knows it was done: in the setting', commonText(sim).includes(`judged ${Z.name} guilty`), commonText(sim).slice(-200));
check('its news is on a question of its own: was it just?', sim.topics.find(t => t.id === sim.baseClaims.get(j.claim)?.topic)?.label === `Was the judgment of ${Z.name.split(' ')[0]} just?`);
check('the one judged guilty is nudged to clear their name (theirs to take up)', sim.eventNudges?.[Z.id]?.aim === `clear ${Z.name}'s name`);
sim.verdictOf[lord.id] = 'not guilty'; delete sim.eventNudges[W.id];
judging(W);
check('judged not guilty: no nudge', /not guilty/.test(sim.ledger.at(-1).text) && !sim.eventNudges?.[W.id]);
sim.removeAgent(lord.id, 'driven out');
check('the lord gone: no one may judge', holderOf(sim, 'judge') == null && !ad.some(a => !a.gone && DEEDS.judge.who(sim, a.id)));
await command(sim, priest.id, priest.id, 'judging disputes');
check('...until the priest takes judging for himself, and then he may', holderOf(sim, 'judge') === priest.id && DEEDS.judge.who(sim, priest.id));

console.log('the planner reaches it (a stand-in model)');
let asked = '', read = '';
const srv = http.createServer((rq, rs) => { let b = ''; rq.on('data', c => b += c); rq.on('end', () => { const j = JSON.parse(b), p = j.format?.properties || {};
  const fill = s => s.type === 'object' ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fill(v)])) : s.enum ? s.enum.at(-1) : s.type === 'boolean' ? false : '';
  // (MIND.planFree: the planner says what they do, and is asked the verdict; the reader, with the sim's moves, gives the move)
  if (p.action) asked = j.messages[0].content; if (p.move) read = j.messages[0].content;
  const out = p.action ? { thinking: 'He must answer before all.', action: `have ${Y.name.split(' ')[0]} judged before the village`, verdict: 'guilty' }
    : p.move ? { move: 'judge', person: Y.name, about: 'threatening Wulfric at bladepoint', step: `have ${Y.name.split(' ')[0]} judged` } : fill(j.format || { type: 'object', properties: {} });
  rs.end(JSON.stringify({ message: { content: JSON.stringify(out) } })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`;
mindOf(sim, priest.id).goal = { aim: `see ${Y.name.split(' ')[0]} answer before the village`, strength: 0.9, t: sim.t };
sim.planQueue = new Map([[priest.id, 'new goal']]);
const n0 = sim.ledger.length; await runPlans(sim, {}); srv.close();
check('the holder\'s planner is asked a verdict, and its words read as the judge move', /- judge: have/.test(read) && /verdict:/.test(asked));
check('the step it chose is carried out: a judgment', sim.ledger.slice(n0).some(e => e.kind === 'judge' && e.text.includes(`judged ${Y.name} guilty`)), sim.ledger.slice(n0).map(e => e.text).join(' | '));
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
