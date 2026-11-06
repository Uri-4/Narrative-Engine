// The aims test (tests/fair/PLAN.md, 26 Oct). Personal-goal asks recorded in runs (--case-log, job 'personal': the facts and the
// sim's own answer) asked again through a round's prompt (tests/fair/prompts-aims/rN.mjs: compose(facts) → messages, sampling;
// or 'base': minds.js personalFrom, as the sim asks), by a model. Writes every aim for marking by the rule.
//   node tests/fair/aims.mjs <model> <round | base | recorded> <cases.jsonl>... [--tag=x]
// 'recorded': no model call, the answers the runs gave (the baseline as it ran).
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { personalFrom } = await import(R + 'minds.js');
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), [model, round, ...files] = args, tag = process.argv.find(a => a.startsWith('--tag='))?.slice(6) || `${round.split('/').pop().replace(/\.mjs$/, '')}`;
const RD = round === 'base' || round === 'recorded' ? { compose: personalFrom, sampling: null } : await import(new URL(round, `file://${process.cwd()}/`).href);
const PERSONAL = { type: 'object', properties: { aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['aim', 'needs_others'] };
const cases = files.flatMap(f => readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(x => x.job === 'personal').map((x, i) => ({ ...x, run: f.split('/').pop().replace('-cases.jsonl', ''), i })));
if (process.env.LLM_URL) LLM.url = process.env.LLM_URL;   // (another model server)
if (process.env.LLAMA) LLM.llama = process.env.LLAMA;   // (a llama-server: llm.js LLM.llama)
LLM.model = model; LLM.sampleFor = RD.sampling ? { [model]: RD.sampling } : null;
const res = [];
for (const c of cases) {
  const t0 = Date.now(), r = round === 'recorded' ? c.answer : await generate(RD.compose(c.facts), { format: RD.format || PERSONAL, temperature: RD.sampling?.temperature ?? 0, max: RD.max || 80 });
  res.push({ run: c.run, i: c.i, who: c.facts.name, holds: c.facts.holds, acts: r?.acts, about: r?.about, shows: r?.shows, change: r?.change, aim: (r?.aim || '').trim(), group: RD.group ? RD.group(r) : !!r?.needs_others, with: r?.with_whom ?? r?.alone_or_with_others, ms: Date.now() - t0 });
  if (round !== 'recorded') process.stdout.write('.');
}
const none = res.filter(r => /^none\b/i.test(r.aim) || !r.aim).length;
console.log(`\n${tag} (${model}): ${res.length} asks · none ${none} · aims ${res.length - none} · ${(res.reduce((s, r) => s + r.ms, 0) / res.length / 1000).toFixed(1)} s an ask`);
mkdirSync('runs/fair/aims', { recursive: true }); writeFileSync(`runs/fair/aims/${tag}.json`, JSON.stringify(res, null, 1));
