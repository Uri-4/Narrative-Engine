// Ambitions dreamed at night from what a villager has lived (dreams.js): a stand-in model gives each dream; the code checks it
// quotes their life, keeps, reshapes or replaces the ambition, strengthens and fades it, and lets it nudge them. No LLM.
// node tests/minds/dreams.mjs
import http from 'node:http';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { MIND, mindOf, mindText, planPrompt, remember, updateMinds } from '../../src/minds.js';
import { DREAM, dreamNight } from '../../src/dreams.js';
import { LLM } from '../../src/llm.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined && !ok ? `: ${got}` : ''}`); };
let dream = null, asked = 0;
const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const j = JSON.parse(b), p = j.format?.properties;
  const fill = s => s.type === 'object' ? Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, fill(v)])) : s.enum ? s.enum.at(-1) : s.type === 'boolean' ? false : '';
  if (q.url.endsWith('/embed')) return r.end(JSON.stringify({ embeddings: j.input.map(() => [1, 0, 0]) }));
  if (p?.ambition) asked++;
  r.end(JSON.stringify({ message: { content: JSON.stringify(p?.ambition ? dream : p ? fill(j.format) : 'none') } })); }); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); LLM.url = `http://127.0.0.1:${srv.address().port}/api/chat`;
MIND.on = true;
const sim = new Sim({ seed: 13, scenario: LORE_RICH }); while (sim.t < 1440) sim.step();
sim.cat = new Catalogue(sim); sim.lens = 'evidence';
const A = sim.agents.find(a => a.role === 'farmer'), m = mindOf(sim, A.id);
const night = () => { sim.t = (Math.floor(sim.t / 1440) + 1) * 1440; return dreamNight(sim, {}); };   // (to the next midnight)
const lived = text => { sim.t += 600; remember(sim, A.id, text); };   // (in the day, after the last dream)

console.log('a night\'s dream');
let out = await night();
check('nothing new happened to anyone: no one dreams (no call)', asked === 0 && !out.length);
lived('On day 1 the steward took half your grain and laughed at you.');
dream = { because: 'the steward took half your grain and laughed', dream: 'something else', ambition: 'Make the steward pay back every grain he took' };
out = await night();
check('new memories: they dream, and what they want from life comes from them', m.ambition?.text === 'make the steward pay back every grain he took' && out.find(d => d.who === A.id)?.how === 'new', JSON.stringify(m.ambition));
check('...and it came to them in the night (their memory)', /in the night, it came to you what you want from life: to make the steward pay/.test(m.memory.at(-1).text));
check('...in their prompt', mindText(sim, A).includes('What you want from life: to make the steward pay back every grain he took.'));
lived('On day 2 you drank alone at the alehouse.');
dream = { because: 'the king gave me a castle by the sea', dream: 'something else', ambition: 'become lord of a castle' };
out = await night();
check('a dream of a life they didn\'t live is not taken', out.find(d => d.who === A.id)?.how === 'not taken' && m.ambition.text.startsWith('make the steward'));
lived('On day 3 the steward refused you again at the hall.');
dream = { because: 'the steward refused you again at the hall', dream: 'the same', ambition: 'make the steward pay back every grain he took' };
const s0 = m.ambition.strength; out = await night();
check('dreamed again: stronger', m.ambition.strength > s0 && m.ambition.nights === 2 && out.find(d => d.who === A.id)?.how === 'kept', m.ambition.strength);
check('strong enough, and no goal: it nudges them (theirs to take up)', sim.eventNudges?.[A.id]?.dream && sim.eventNudges[A.id].aim === m.ambition.text);
check('...said in their prompt as the ambition, not again as a nudge', !/Some in your place would want to make the steward/.test(mindText(sim, A)));
check('...and in their planning', (m.goal = { aim: 'x', strength: 0.6, t: sim.t }, planPrompt(sim, A.id)[0].content.includes('What you want from life: to make the steward pay back')));
m.goal = null;
lived('On day 4 Hild said the steward answers only to the lord.');
dream = { because: 'the steward answers only to the lord', dream: 'changed', ambition: 'make the lord himself hear what the steward took' };
out = await night();
check('changed by what happened: reshaped, its past kept', m.ambition.text === 'make the lord himself hear what the steward took' && m.ambition.was.at(-1).text.startsWith('make the steward') && out.find(d => d.who === A.id)?.from?.startsWith('make the steward'));
const kept = m.ambition.text; for (let i = 0; i < 30 && m.ambition; i++) await night();   // (10% a night: a strong one lasts about two quiet weeks)
check('nights with nothing new: it fades, and is gone', !m.ambition, kept);

console.log('at the midnight look');
lived('On day 18 the steward took your last sack.');
dream = { because: 'the steward took your last sack', dream: 'something else', ambition: 'see the steward driven out of Ashwick' };
sim.t = 20 * 1440 + 360; let g = await updateMinds(sim, { cat: sim.cat });
check('not at 06:00', !g.some(x => x.dream));
sim.t = 21 * 1440; g = await updateMinds(sim, { cat: sim.cat });
check('at midnight: dreamed, and told', g.some(x => x.dream?.who === A.id && x.dream.how === 'new'));
for (let i = 0; i < 6; i++) { lived(`On day ${22 + i} the steward passed you by without a word.`); dream = { because: 'the steward passed you by without a word', dream: 'the same', ambition: 'see the steward driven out of Ashwick' }; sim.t = (Math.floor(sim.t / 1440) + 1) * 1440; await updateMinds(sim, { cat: sim.cat }); if (m.goal) break; }

check('a lasting ambition becomes a goal (by resolve, as any nudge)', m.goal?.aim === 'see the steward driven out of Ashwick', JSON.stringify(m.goal));
DREAM.on = false; lived('On day 30 nothing.'); asked = 0; await night();
check('switched off: no dreams', asked === 0);
srv.close();
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
