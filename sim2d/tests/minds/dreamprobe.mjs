// The dream prompt on the real model (tests/minds/dreams.mjs has only a stand-in, which couldn't catch the 7B writing the
// field's own instruction into "because": every dream of plan-s13, suite-F-s13 and fac-fert-s13 not taken). Six villagers'
// minds from a run's file, asked as at a night's end; how many dreams would be taken. Needs Ollama.
//   node tests/minds/dreamprobe.mjs runs/plan-s13.json
import { readFileSync } from 'fs';
import { dreamPrompt } from '../../src/dreams.js';
import { generate, LLM } from '../../src/llm.js';
import { MIND, memText } from '../../src/minds.js';
import { knownText } from '../../src/ledger.js';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const sim = { t: d.days * 1440, agents: d.agents, mind: d.minds, ledger: d.ledger, secrets: d.secrets, plots: d.plots, factions: d.factions };
const SCHEMA = { type: 'object', properties: { ambition: { type: 'string' }, dream: { type: 'string', enum: ['the same', 'changed', 'something else'] }, because: { type: 'string' } }, required: ['ambition', 'dream', 'because'] };
const n = x => (x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
let taken = 0, asked = 0;
for (const a of d.agents.filter(a => !a.gone && d.minds[a.id]?.memory?.length >= 3).slice(0, 6)) {
  const m = d.minds[a.id], fresh = m.memory.slice(-2);
  let known = ''; try { known = knownText(sim, a.id); } catch {}
  const p = dreamPrompt(sim, a, fresh);
  const r = await generate([{ role: 'user', content: p }], { format: SCHEMA, temperature: 0.7, seed: 7 + a.id, model: MIND.planModel || undefined });
  const facts = new Set(n([a.name, memText(sim, m), known, m.ambition?.text || ''].join(' ')).split(' ')), w = n(r?.because).split(' ').filter(x => x.length >= 4);
  const ok = w.length >= 3 && w.filter(x => facts.has(x)).length >= 0.8 * w.length;
  asked++; taken += ok;
  console.log(`${ok ? '  taken ' : '  NOT   '} ${a.name}: ${r?.dream} · "${r?.ambition}"  ← "${(r?.because || '').slice(0, 110)}"`);
}
console.log(`${taken} of ${asked} would be taken`); process.exit(taken >= asked / 2 ? 0 : 1);
