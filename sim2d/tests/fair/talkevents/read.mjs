// The outcome reader on step talks (tests/fair/PLAN.md, talk events). Each case's answer, with the code's guards: the other one's
// words must be in their lines, a threat's words in the threatener's.
//   node tests/fair/talkevents/read.mjs <prompt module> <cases.jsonl> --tag=x [--model=m]
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const { generate, LLM } = await import('../../../src/llm.js');
const [mod, file, ...rest] = process.argv.slice(2), opt = k => rest.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const { compose, schema, sampling } = await import(new URL(mod, `file://${process.cwd()}/`).href);
const model = opt('model') || 'llama3.2:3b', tag = opt('tag') || 'x';
LLM.model = model;
const first = n => n.split(' ')[0];
const norm = s => (s || '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const linesOf = (d, who) => d.split('\n').filter(l => l.toLowerCase().startsWith(who.toLowerCase() + ':')).map(l => l.slice(l.indexOf(':') + 1));
// copied: the words are in one line, or nearly all of them are, in order (a dropped "and" or a changed ending)
export const copied = (q, lines) => { const w = norm(q).split(' ').filter(Boolean); if (w.length < 2) return false;
  return lines.some(l => { const n = norm(l); if (n.includes(w.join(' '))) return true; let i = 0, hit = 0; const lw = n.split(' ');
    for (const x of w) { const j = lw.indexOf(x, i); if (j >= 0) { hit++; i = j + 1; } } return hit / w.length >= 0.85; }); };
const out = []; let ms = 0;
for (const c of readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l))) {
  const f = { by: first(c.by), to: first(c.to), step: c.step, aim: c.aim || c.step, move: c.move, dialogue: c.dialogue }, t0 = Date.now();
  const r = await generate(compose(f), { format: schema(c.move), temperature: 0, seed: 1, ...(sampling || {}) }); ms += Date.now() - t0;
  const theirs = linesOf(c.dialogue, f.to), tb = norm(r?.threat_by), tw = r?.threat_words;
  const threat = tb && tb !== 'none' && tw && norm(tw) !== 'none' ? { by: r.threat_by, words: tw,
    ok: [f.by, f.to].some(n => norm(n) === tb.split(' ')[0]) && copied(tw, linesOf(c.dialogue, [f.by, f.to].find(n => norm(n) === tb.split(' ')[0]) || '')) } : null;
  out.push({ id: c.id, move: c.move, happened: r?.happened || null, words: r?.their_words || null, wordsOk: copied(r?.their_words, theirs),
    goal: r?.goal || null, answer: r?.answer || null, threat, failed: !r });
  process.stdout.write(r ? '.' : 'x');
}
mkdirSync('runs/fair/talkevents', { recursive: true }); writeFileSync(`runs/fair/talkevents/${tag}.json`, JSON.stringify(out, null, 1));
console.log(`\n${tag}: ${out.length} · failed ${out.filter(x => x.failed).length} · words copied ${out.filter(x => x.wordsOk).length} · threats ${out.filter(x => x.threat).length} (guard passed ${out.filter(x => x.threat?.ok).length}) · ${(ms / out.length / 1000).toFixed(1)} s a call`);
