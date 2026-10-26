// The 4B as planner, its own prompt tuned (tests/fair/PLAN.md, 26 Oct). Plan facts recorded in a run (--case-log, minds.js
// planFreeFacts) are put by a round's prompt (tests/fair/prompts4b/plan-rN.mjs: compose(facts) → messages, sampling; or '7b': the
// sim's own, planFreeFrom) and answered as the sim asks (reason, action); the action is then read into a step as the sim does
// (planRead's prompt from the recorded menu), by the same model. Checks fixed before tuning: the answer parses, the read is a move
// the sim can play (not none), it names one of the people or creatures there, the action names someone. Marked by hand, blind:
// fits the aim and the one planning, sensible in the village, new from their last two steps. Output runs/fair/plan4b/<tag>.json
//   node tests/fair/plan4b.mjs <cases.jsonl> <model> <round file | 7b> [--n=24] [--tag=x]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { planFreeFrom } = await import(R + 'minds.js');
const [file, model, round] = process.argv.slice(2), arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const n = +(arg('n') || 24), tag = arg('tag') || `${model.replace(/[:/]/g, '_')}-${round.split('/').pop().replace(/\.mjs$/, '')}`;
const R4 = round === '7b' ? { compose: planFreeFrom, sampling: null } : await import(new URL(round, `file://${process.cwd()}/`).href);
const all = readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(x => x.job === 'plan' && x.facts.menu);
// one case per planner and aim at most (the same person replanning the same aim back to back is near the same case), every k-th
const seen = new Set(), uniq = all.filter(x => { const k = `${x.who}|${x.facts.aim}|${Math.floor(x.t / 360)}`; return !seen.has(k) && seen.add(k); });
const step = Math.max(1, Math.floor(uniq.length / n)), cases = uniq.filter((_, i) => i % step === 0).slice(0, n);
const HOW = ['gently', 'plainly', 'firmly', 'in anger'];
const FREE = { type: 'object', properties: { reason: { type: 'string' }, action: { type: 'string' } }, required: ['reason', 'action'] };
const readPrompt = (f, action) => `In a simulation of the village of Ashwick, what someone does is played out as one of these kinds of step:\n` +
  Object.entries(f.menu).map(([k, t]) => `- ${k}: ${t}`).join('\n') +
  `\n- none: nothing the village can play out (it needs somewhere or someone not in Ashwick, or no plain thing is done)\n\n` +
  `${f.name} wants: ${f.aim}.\n${f.name} means to: "${action}"\n\n` +
  `move: which kind of step it is, by what is meant (talking with someone to help them is not confronting them); person: who or what it is aimed at (one of the people of Ashwick, or "none"); about: what it is about, in a few words that can follow the word "about"; ` +
  `step: it in at most 12 words, as a plain command to ${f.A}, starting with the verb, without ${f.A}'s name; how: how ${f.A} goes about it, by the words: gently, plainly, firmly or in anger.`;
LLM.model = model; LLM.sampleFor = R4.sampling ? { [model]: R4.sampling } : null;
const res = [];
for (const [k, c] of cases.entries()) {
  const f = c.facts, t0 = Date.now();
  const r = await generate(R4.compose(f), { format: FREE, temperature: R4.sampling?.temperature ?? 0.3, max: 200 }), ms = Date.now() - t0, action = (r?.action || '').trim();
  const fmt = { type: 'object', properties: { move: { type: 'string', enum: [...Object.keys(f.menu), 'none'] }, person: { type: 'string', enum: [...f.targets, 'none'] },
    about: { type: 'string' }, step: { type: 'string' }, how: { type: 'string', enum: HOW } }, required: ['move', 'person', 'about', 'step', 'how'] };
  const read = action && !/^stop\b/i.test(action) ? await generate([{ role: 'user', content: readPrompt(f, action) }], { format: fmt, temperature: 0, max: 150 }) : null;
  const named = f.targets.some(p => new RegExp(`\\b${p.split(' ')[0]}\\b`, 'i').test(action));
  res.push({ k, t: c.t, who: f.name, aim: f.aim, rows: f.rows.filter(([, x]) => x), answer: r, read, ms,
    checks: { parses: !!(r?.reason && action), playable: !!read && read.move !== 'none', person: !!read && read.person !== 'none', named, stop: /^stop\b/i.test(action) } });
  process.stdout.write('.');
}
const c = k => res.filter(r => r.checks[k]).length;
console.log(`\n${tag}: ${res.length} plans · parses ${c('parses')} · playable ${c('playable')} · aimed at someone ${c('person')} · names someone ${c('named')} · stop ${c('stop')} · ` +
  `${(res.reduce((s, r) => s + r.ms, 0) / res.length / 1000).toFixed(1)} s a plan`);
mkdirSync('runs/fair/plan4b', { recursive: true }); writeFileSync(`runs/fair/plan4b/${tag}.json`, JSON.stringify(res, null, 1));
