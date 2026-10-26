// The 4B's own talk prompt, tuned (tests/fair/PLAN.md, 26 Oct). Talk facts recorded in a 3B run (--case-log) are put by a round's prompt
// (tests/fair/prompts4b/talk-rN.mjs: export compose(facts) → messages, export sampling) and voiced; the sim's extractor (the 3B, as
// the sim runs it) reads each talk. Checks for reading a round, fixed before tuning: lines as asked (count, "Name: words",
// alternating, right speakers), narration or stage directions, the other spoken of in the third person, words a line, lines
// repeated, claims the extractor finds. Output: runs/fair/talk4b/<tag>.json (every talk, for reading and blind marking).
//   node tests/fair/talk4b.mjs <cases.jsonl> <model> <round file | 3b> [--n=24] [--seed=1] [--tag=x]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS, dialogueFrom, BIRTH } = await import(R + 'births.js');
const [file, model, round] = process.argv.slice(2), arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const n = +(arg('n') || 24), pickSeed = +(arg('seed') || 1), tag = arg('tag') || `${model.replace(/[:/]/g, '_')}-${round.split('/').pop().replace(/\.mjs$/, '')}`;
const R4 = round === '3b' ? { compose: dialogueFrom, sampling: null } : await import(new URL(round, `file://${process.cwd()}/`).href);
const all = readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(x => x.job === 'talk').map(x => ({ ...x.facts, t: x.t }));
// a fixed draw: every k-th talk, so the same cases each round (seeded offset)
const step = Math.max(1, Math.floor(all.length / n)), cases = all.filter((_, i) => i % step === pickSeed % step).slice(0, n);
const parse = (out, f) => (out || '').split('\n').map(l => l.replace(/^\*+|\*+(?=:)/g, '').trim().match(/^([^:]{1,40}):\s*(.+)$/)).filter(Boolean)
  .map(m => ({ who: m[1].trim(), words: m[2].trim() }));
async function extract(lines) {   // the sim's extractor, as the sim runs it (the 3B)
  const was = LLM.model, ws = LLM.sampleFor; LLM.model = 'llama3.2:3b'; LLM.sampleFor = null;
  const out = await generate(PROMPTS.extractQuote(lines.join('\n')), { temperature: 0.1, max: 120 * lines.length });
  LLM.model = was; LLM.sampleFor = ws;
  return lines.map((_, i) => { const m = (out || '').match(new RegExp(`^\\s*${i + 1}[.)]\\s*(.+)$`, 'm')); const x = m?.[1]?.trim() || 'none'; return /^none\b/i.test(x) ? null : x; });
}
const NARR = /\*|\((?![^)]*\bsaid\b)[^)]*\)|\b(she|he) (says|said|replies|nods|sighs|frowns|looks)\b/i;
LLM.model = model; LLM.sampleFor = R4.sampling ? { [model]: R4.sampling } : null;
const res = [];
for (const [k, f] of cases.entries()) {   // voice every talk first, then extract them all: no swapping models between (a 6 GB card)
  const t0 = Date.now(), out = await generate(R4.compose(f), { temperature: R4.sampling?.temperature ?? 0.9, max: 80 * f.lines }), ms = Date.now() - t0;
  res.push({ k, f, out, ms }); process.stdout.write('.');
}
for (const r of res) {
  const { k, f, out, ms } = r, ls = parse(out, f), names = [f.A.name, f.B.name];
  const right = ls.length === f.lines && ls.every((l, i) => l.who.toLowerCase().startsWith(names[i % 2].toLowerCase()));
  const third = ls.filter((l, i) => new RegExp(`\\b${names[(i + 1) % 2]}\\b`).test(l.words) && !new RegExp(`^${names[(i + 1) % 2]}\\b|,\\s*${names[(i + 1) % 2]}[,.?!]`).test(l.words)).length;
  const lines = ls.map(l => `${l.who}: ${l.words}`), x = lines.length ? await extract(lines) : [];
  Object.assign(r, { t: f.t, a: f.aName, b: f.bName, step: f.step, topic: f.topic, raw: out, lines, claims: x, ms,
    checks: { asked: right, narration: ls.filter(l => NARR.test(l.words)).length, third, words: ls.length ? ls.reduce((s, l) => s + l.words.split(/\s+/).length, 0) / ls.length : 0,
      repeated: lines.length - new Set(ls.map(l => l.words.toLowerCase())).size, claims: x.filter(Boolean).length } });
  delete r.f; delete r.out; process.stdout.write(',');
}
const sum = k => res.reduce((s, r) => s + (typeof r.checks[k] === 'boolean' ? +r.checks[k] : r.checks[k]), 0);
console.log(`\n${tag}: ${res.length} talks · as asked ${sum('asked')}/${res.length} · narration ${sum('narration')} · third person ${sum('third')} · ` +
  `words a line ${(sum('words') / res.length).toFixed(1)} · repeated ${sum('repeated')} · claims ${sum('claims')}/${res.reduce((s, r) => s + r.lines.length, 0)} lines · ` +
  `${(res.reduce((s, r) => s + r.ms, 0) / res.length / 1000).toFixed(1)} s a talk`);
mkdirSync('runs/fair/talk4b', { recursive: true }); writeFileSync(`runs/fair/talk4b/${tag}.json`, JSON.stringify(res, null, 1));
