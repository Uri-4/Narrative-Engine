// The step read test (tests/fair/PLAN.md, 6 Nov): the planner's free action read as one of the sim's steps (minds.js planRead).
// Cases are recorded plans (--plan-log: the read's own prompt and answer); each is read again through a round's prompt, or as
// recorded ('base' re-asks today's prompt as is). The menu and people come from the recorded prompts.
//   node tests/fair/stepread.mjs <model> <base | round.mjs> <cases.json> [--tag=x]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const { LLM, generate } = await import('../../src/llm.js');
if (process.env.LLM_URL) LLM.url = process.env.LLM_URL;
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), [model, round, file] = args;
const tag = process.argv.find(a => a.startsWith('--tag='))?.slice(6) || round.split('/').pop().replace(/\.mjs$/, '');
const RD = round === 'base' ? null : await import(new URL(round, `file://${process.cwd()}/`).href);
const HOW = ['gently', 'plainly', 'firmly', 'in anger'];
LLM.model = model;
const cases = JSON.parse(readFileSync(file, 'utf8')), res = [];
for (const c of cases) {
  const moves = [...c.readPrompt.matchAll(/^- ([a-z_]+): /gm)].map(m => m[1]).filter(m => m !== 'none');
  const fmt = { type: 'object', properties: { move: { type: 'string', enum: [...moves, 'none'] }, person: { type: 'string', enum: [...c.people, 'none'] },
    about: { type: 'string' }, step: { type: 'string' }, how: { type: 'string', enum: HOW } }, required: ['move', 'person', 'about', 'step', 'how'] };
  const prompt = RD ? RD.compose(c) : c.readPrompt, t0 = Date.now();
  const x = await generate([{ role: 'user', content: prompt }], { format: RD?.format?.(fmt) || fmt, temperature: 0 });
  res.push({ id: c.id, action: c.action, move: x?.move ?? null, person: x?.person ?? null, step: x?.step ?? null, ms: Date.now() - t0 });
  process.stdout.write('.');
}
console.log(`\n${tag} (${model}): ${res.length} reads · ${(res.reduce((s, r) => s + r.ms, 0) / res.length / 1000).toFixed(1)} s a read`);
mkdirSync('runs/fair/stepread', { recursive: true }); writeFileSync(`runs/fair/stepread/${tag}.json`, JSON.stringify(res, null, 1));
