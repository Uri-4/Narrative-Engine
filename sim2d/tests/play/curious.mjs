// Villagers coming up to you (curiosity.js, PROPOSED 22 Oct): interest from what they hold about you and how open they are to
// you; the most interested past the bar comes up at a player turn and speaks first; the planner may name you as the one a talk
// step goes to. A stand-in model server; no LLM. node tests/play/curious.mjs
import http from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MIND, mindOf, planPrompt, planStep } from '../../src/minds.js';
import { CURIOUS, interestIn, whoComes, noteCame } from '../../src/curiosity.js';
import { chatLines } from '../../src/births.js';
import { playTurn } from '../../src/play.js';
import { LLM } from '../../src/llm.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined && !ok ? `: ${got}` : ''}`); };
let plan = null;
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const j = JSON.parse(b), p = j.format?.properties;
  const fill = s => s.type === 'object' ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fill(v)])) : s.enum ? s.enum.at(-1) : s.type === 'boolean' ? false : '';
  if (q.url.endsWith('/embed')) return r.end(JSON.stringify({ embeddings: j.input.map(() => [1, 0, 0]) }));
  // (MIND.planFree: the planner says it in words, the reader gives the move)
  const out = p?.action ? { reason: '', thinking: '', action: plan.step } : p?.move ? plan : p ? fill(j.format) : /first copy the exact words/.test(j.messages.at(-1).content) ? '1. none\n2. none' : 'Stranger, they say you have been asking about the salt cart. Why?';
  r.end(JSON.stringify({ message: { content: typeof out === 'string' ? out : JSON.stringify(out) } })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`;
MIND.on = true;
const sim = new Sim({ seed: 13, scenario: LORE_RICH }); while (sim.t < 600) sim.step();
const cat = new Catalogue(sim); sim.cat = cat; sim.lens = 'evidence'; sim.hasPlayer = true;
const ad = sim.agents.filter(a => a.role !== 'child' && a.role !== 'lord' && a.role !== 'stranger'), [A, B, C] = ad;

console.log('interest');
check('no one has heard of you: no one comes', whoComes(sim, cat) === null && interestIn(sim, cat, A.id).interest === 0);
const yours = cat.birth({ label: 'The stranger in the blue cloak asks about the salt cart', topic: null, newTopic: 'What does the stranger want?', value: 0.7, from: null,
  origin: { kind: 'conversation', t: sim.t, by: B.id, with: A.id } });
for (const x of [A, B]) sim.whisper(x.id, yours.id, 4, 'heard');
sim.dispositions[A.id].wariness = 0.1; sim.dispositions[B.id].wariness = 0.9;
const ia = interestIn(sim, cat, A.id), ib = interestIn(sim, cat, B.id);
check('one who holds a story about you is drawn to you, by what they hold', ia.interest > 0 && ia.why === yours.label, JSON.stringify(ia));
check('...the open more than the wary', ia.interest > ib.interest, `${ia.interest.toFixed(2)} vs ${ib.interest.toFixed(2)}`);
const c = whoComes(sim, cat);
check('past the bar, the most interested comes', c?.id === A.id && ia.interest >= CURIOUS.bar, JSON.stringify(c));
check('one who is busy can\'t come', whoComes(sim, cat, x => x.id === A.id)?.id !== A.id);
noteCame(sim, A.id);
check('one who came comes again only after a day', whoComes(sim, cat)?.id !== A.id);

console.log('the planner may name you');
check('the planner is told of you', planPrompt(sim, (mindOf(sim, C.id).goal = { aim: 'find out what the stranger wants', strength: 0.8, t: sim.t }, C.id))[0].content.includes('Also in Ashwick: the stranger in the blue cloak'));
plan = { move: 'ask', person: 'the stranger in the blue cloak', place: 'none', about: 'the salt cart', step: 'ask the stranger what he wants with the salt cart' };
const st = await planStep(sim, C.id, {});
check('a talk step to you', st?.person === 'player' && st.move === 'ask', JSON.stringify(st));
plan = { ...plan, move: 'convince' };
// (Uri, 25 Oct: "player may join plots") and to win you over to it
check('...and to win you over to their plan', (await planStep(sim, C.id, {}))?.move === 'convince');
mindOf(sim, C.id).goal.step = st;
check('one whose step is to go to you comes first', whoComes(sim, cat)?.id === C.id && whoComes(sim, cat)?.step === st);
sim.hasPlayer = false;
check('with no player, the planner isn\'t told of you', !planPrompt(sim, C.id)[0].content.includes('blue cloak')); sim.hasPlayer = true;

console.log('a player turn');
check('an empty line of yours (they spoke first) adds no line', !chatLines('', 'Good day.', 'Ceol').some(l => /^Stranger:\s*$/.test(l)));
const dir = mkdtempSync(tmpdir() + '/curious-');
C.busy = 0; C.talkingWith = -1;   // (free to come: one mid-talk can't)
writeFileSync(`${dir}/move-0.json`, JSON.stringify({ say: ['I want only salt, friend.'] }));
const r = await playTurn(sim, cat, dir, 0, new Map(), null, 5, { hold: true });
const turn = JSON.parse(readFileSync(`${dir}/turn-0.json`, 'utf8'));
check('the turn shows who came up and what they said', turn.came?.by === C.name && /salt cart/.test(turn.came.says), JSON.stringify(turn.came));
check('a line with no one named goes to them; they spoke first', r.to === C.name && r.said[0]?.came && r.said[1]?.you === 'I want only salt, friend.', JSON.stringify(r.said?.map(x => x.you)));
check('their step to you is done, and remembered with your answer', st.status === 'done' && /the stranger said: "I want only salt, friend\."/.test(mindOf(sim, C.id).memory.at(-1)?.text || ''), mindOf(sim, C.id).memory.at(-1)?.text);
// one left unanswered (a turn to someone else)
sim.approached = {}; mindOf(sim, C.id).goal.step = null;
writeFileSync(`${dir}/move-1.json`, JSON.stringify({ to: B.name, say: ['Good day.'] }));
const r2 = await playTurn(sim, cat, dir, 1, new Map(), null, 5, { hold: true });
check('left unanswered, they remember it', r2.to === B.name && /who turned to .* instead/.test(mindOf(sim, A.id).memory.at(-1)?.text || ''), mindOf(sim, A.id).memory.at(-1)?.text);
CURIOUS.on = false; sim.approached = {};
writeFileSync(`${dir}/move-2.json`, JSON.stringify({ pass: true }));
await playTurn(sim, cat, dir, 2, new Map(), null, 5, {});
check('switched off: no one comes', !JSON.parse(readFileSync(`${dir}/turn-2.json`, 'utf8')).came);
srv.close();
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
