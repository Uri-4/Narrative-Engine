// The 4B's own extraction prompt, tuned (tests/fair/PLAN.md, 26 Oct). Talks from a run's record are read by a round's prompt
// (tests/fair/prompts4b/extract-rN.mjs: export compose(dialogue) → messages, sampling; its answer must be the sim's form, numbered
// '"quote" => statement' or 'none'), then put through the sim's own handling (births.js quoted: the line the words are in, the
// speaker, the unsaid checks), so what is marked is what the sim would birth. Marked by hand, blind (model hidden): for each line,
// right / missed / wrong (wrong speaker, a question or "if" made a fact, invented). Output runs/fair/extract4b/<tag>.json
//   node tests/fair/extract4b.mjs <run.json> <model> <round file | 3b> [--n=12] [--tag=x]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS, quoted } = await import(R + 'births.js');
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const [file, model, round] = process.argv.slice(2), arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const n = +(arg('n') || 12), tag = arg('tag') || `${model.replace(/[:/]/g, '_')}-${round.split('/').pop().replace(/\.mjs$/, '')}`;
const R4 = round === '3b' ? { compose: PROMPTS.extractQuote, sampling: null, temperature: 0.1 } : await import(new URL(round, `file://${process.cwd()}/`).href);
const run = JSON.parse(readFileSync(file, 'utf8')), seedOf = run.seed ?? 5;
// village talks of two, 4 lines, every k-th: the same each round
const talks = (run.talks || []).filter(t => t.dialogue && t.a !== 'player' && t.b !== 'player' && t.dialogue.split('\n').length === 4);
const step = Math.max(1, Math.floor(talks.length / n)), cases = talks.filter((_, i) => i % step === 0).slice(0, n);
const sim = new Sim({ seed: seedOf, scenario: LORE_RICH });   // (quoted's unsaid checks read names from the village)
LLM.model = model; LLM.sampleFor = R4.sampling ? { [model]: R4.sampling } : null;
const res = [];
for (const [k, t] of cases.entries()) {
  const t0 = Date.now(), out = await generate(R4.compose(t.dialogue), { temperature: R4.sampling?.temperature ?? R4.temperature ?? 0.1, max: 120 * 4 }), ms = Date.now() - t0;
  const unsaid = [], got = out ? await quoted(sim, { dialogue: t.dialogue }, out, unsaid) : { lines: [] };
  res.push({ k, t: t.t, dialogue: t.dialogue.split('\n'), raw: out, claims: got.lines, unsaid, ms });
  process.stdout.write('.');
}
console.log(`\n${tag}: ${res.length} talks · claims born ${res.reduce((s, r) => s + r.claims.length, 0)} of ${res.length * 4} lines · ` +
  `held back as unsaid ${res.reduce((s, r) => s + r.unsaid.length, 0)} · ${(res.reduce((s, r) => s + r.ms, 0) / res.length / 1000).toFixed(1)} s a talk`);
mkdirSync('runs/fair/extract4b', { recursive: true }); writeFileSync(`runs/fair/extract4b/${tag}.json`, JSON.stringify(res, null, 1));
