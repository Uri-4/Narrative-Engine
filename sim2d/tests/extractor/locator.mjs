// A shorter answer for the quote extractor (22 Oct, the speed audit): the model copies only the first few words of the clause
// that says it, and code takes the clause from there in the line; then the same checks. Against the quote extractor as it is
// (births.js PROMPTS.extractQuote), on the same talks (methods.json), two seeds: tokens out, time, statements, and how many fail
// the "not what the words say" check (mxbai, BIRTH.quoteSame). Needs Ollama.   node tests/extractor/locator.mjs
import { readFileSync } from 'fs';
import { PROMPTS, BIRTH } from '../../src/births.js';
import { generate, embed } from '../../src/llm.js';
const { dialogues } = JSON.parse(readFileSync(new URL('./methods.json', import.meta.url)));
const numbered = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
const locPrompt = d => [{ role: 'user', content:
  `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
  `For EVERY line: first copy the first three words of the clause in that line which asserts something as true (an ` +
  `accusation, something seen, something that happened, what someone is like, or what will happen), then give it as one short plain ` +
  `statement in the third person. ` +
  `Name who or what it is about (not "he" or "they"), keep every "not" and every particular detail. If a line only asks, prays, wishes ` +
  `or advises, write none for it.\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` +
  d.split('\n').map((_, i) => `${i + 1}. "<first three words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
const pairs = out => {   // (births.js quotePairs)
  const parts = [];
  for (const l of (out || '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const m = l.match(/^(\d+)[.)]\s*(.*)$/), text = (m ? m[2] : l).trim(), last = parts.at(-1);
    if (m && (!last || last.n !== +m[1] || last.bits.length >= 2 || /=>/.test(last.bits[0] || ''))) parts.push({ n: +m[1], bits: [] });
    parts.at(-1)?.bits.push(text);
  }
  return parts.map(({ n, bits }) => { const all = bits.join(' => ').split(/\s*=>\s*/);
    return { n, q: (all[0] || '').replace(/^["'“]|["'”]$/g, '').trim(), s: (all.slice(1).join(' ') || '').trim() }; })
    .filter(x => x.q && x.s && !/^none\.?$/i.test(x.s) && !/^none\.?$/i.test(x.q));
};
const text = l => l.replace(/^[^:]+:\s*/, '');
// the clause the first words open, in the line they're in (the line the model numbered first, then any): up to its end, 15 words at most
function expand(d, p) {
  const lines = d.split('\n'), key = p.q.toLowerCase().replace(/[^a-z' ]/g, '').trim();
  const order = [p.n - 1, ...lines.map((_, i) => i).filter(i => i !== p.n - 1)].filter(i => i >= 0 && i < lines.length);
  for (const i of order) {
    const t = text(lines[i]), at = t.toLowerCase().replace(/[^a-z' ]/g, c => c === '\n' ? ' ' : ' ').indexOf(key);
    if (key && at >= 0) return { line: i + 1, q: t.slice(at).split(/(?<=[.!?;])\s/)[0].split(/\s+/).slice(0, 15).join(' ') };
  }
  return null;
}
const cos = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b);
const tally = { quote: { tok: 0, ms: 0, n: 0, low: 0, lost: 0 }, locator: { tok: 0, ms: 0, n: 0, low: 0, lost: 0 } };
const shown = [];
for (const dl of dialogues) for (const seed of [0, 1]) {
  const d = dl.dialogue, n = d.split('\n').length;
  for (const [name, prompt] of [['quote', PROMPTS.extractQuote], ['locator', locPrompt]]) {
    const meta = {}, t0 = Date.now();
    const out = await generate(prompt(d), { temperature: 0.1, max: 90 * n, seed, meta });
    const T = tally[name]; T.ms += Date.now() - t0; T.tok += meta.outTok || 0;
    let ps = pairs(out);
    if (name === 'locator') ps = ps.map(p => { const e = expand(d, p); if (!e) T.lost++; return e ? { ...p, q: e.q, loc: p.q } : null; }).filter(Boolean);
    const v = ps.length ? await embed(ps.flatMap(p => [p.q, p.s])) : [];
    ps.forEach((p, k) => { T.n++; const c = cos(v[2 * k], v[2 * k + 1]); if (c < BIRTH.quoteSame) T.low++; if (seed === 0) shown.push(`${dl.id} ${name.padEnd(7)} ${c.toFixed(2)} "${p.q}" => ${p.s}`); });
  }
}
console.log(shown.join('\n'));
const talks = dialogues.length * 2;
console.log(`\n${talks} extractions each  (BIRTH.quoteSame ${BIRTH.quoteSame})`);
for (const [k, T] of Object.entries(tally)) console.log(`${k.padEnd(8)} ${(T.tok / talks).toFixed(0)} tokens out, ${(T.ms / talks / 1000).toFixed(2)} s a talk, ${T.n} statements, ${T.low} not what the words say` + (k === 'locator' ? `, ${T.lost} first words found in no line` : ''));
