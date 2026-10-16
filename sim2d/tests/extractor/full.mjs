// Whole pipeline, old vs new: how many marked interesting items end up as a new belief (born), and at what cost.
import { Sim } from '../../src/sim.js';
import { SCENARIO } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { readFileSync } from 'fs';
const which = process.argv[2] || 'new';
const mod = await import('../../src/births.js');
const DIR = new URL('./', import.meta.url).pathname;
const truth = JSON.parse(readFileSync(DIR + 'truth.json'));
const convs = JSON.parse(readFileSync(DIR + 'dialogues.json'));
const score = readFileSync(DIR + 'score.mjs', 'utf8');
for (const m of score.matchAll(/\{ id: '(paste_\w+)', seed: 1, day: 3, names: \['(\w+)', '(\w+)'\], topic: '(\w+)', dialogue: "((?:[^"\\]|\\.)*)" \}/g))
  convs.push({ id: m[1], seed: 1, day: 3, names: [m[2], m[3]], topic: m[4], dialogue: JSON.parse('"' + m[5] + '"') });
const matches = (text, spec) => spec.split('&').every(g => g.split('|').some(w => text.toLowerCase().includes(w.toLowerCase())));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lost = [];
let born = 0, bornInteresting = 0, caught = 0, total = 0, llmCalls = 0, rejected = 0, vague = 0; const t0 = Date.now(); const examples = [];
for (const c of convs) {
  const sim = new Sim({ seed: c.seed, scenario: SCENARIO, only: ['evidence'] }); const cat = new Catalogue(sim);
  while (sim.t < c.day * 1440) sim.step();
  mod.BIRTH.lens = 'evidence'; mod.BIRTH.seed = 1; if (process.env.BUDGET) mod.BIRTH.checkBudget = Number(process.env.BUDGET);
  const A = c.names ? sim.agents.find(a => a.name.startsWith(c.names[0])) : sim.agents[c.a];
  const B = c.names ? sim.agents.find(a => a.name.startsWith(c.names[1])) : sim.agents[c.b];
  const trace = [];
  const rec = await mod.voice(sim, cat, { t: sim.t, speaker: A.id, listener: B.id, topic: c.topic, kind: 'street', dialogue: c.dialogue, trace });
  llmCalls += trace.filter(t => t.kind === 'llm').length;
  const cands = rec.candidates || [];
  for (const k of cands) { if (k.outcome === 'born') born++; if (k.outcome === 'rejected') rejected++; if (k.outcome === 'vague') vague++; }
  const bornLabels = cands.filter(k => k.outcome === 'born').map(k => k.label);
  for (const k of cands) if (k.outcome !== 'born' && (truth[c.id] || []).some(([s]) => matches(k.label, s)))
    lost.push(`${k.outcome.padEnd(9)} ${sim.agents[k.by].name.split(' ')[0]} (neurot ${sim.dispositions[k.by].neuroticism.toFixed(2)}): "${k.label}" — ${k.clashWith ? 'CLASH with "' + sim.baseClaims.get(k.clashWith).label + '"' : ''} ${k.judge ? 'judge: ' + k.judge.fits_person + ' ' + k.judge.reason.slice(0, 110) : (k.why || '')}`);
  bornInteresting += bornLabels.filter(l => (truth[c.id] || []).some(([s]) => matches(l, s))).length;
  for (const [spec, label] of truth[c.id] || []) { total++; if (bornLabels.some(l => matches(l, spec))) caught++; }
  if (examples.length < 40) examples.push(...cands.filter(k => k.outcome === 'born').map(k => `${c.id} ${sim.agents[k.by].name.split(' ')[0]}: ${k.label}${k.heldBoth ? ' (holds both)' : ''}`));
  await sleep(500);
}
console.log(`${which}: ${caught}/${total} interesting items became new beliefs · ${born} born in all (${bornInteresting} on interesting items), ${rejected} rejected by clash/judge, ${vague} not-a-claim · ${llmCalls} LLM calls, ${((Date.now() - t0) / 1000 / convs.length).toFixed(1)} s per conversation`);
if (which === 'new') console.log(lost.join('\n'));
