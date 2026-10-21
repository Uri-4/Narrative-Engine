// Three ways to pull claims out of a talk, on the same talks (methods.json), for judging by hand (21 Oct). Needs Ollama.
//   node tests/extractor/methods.mjs [--seeds=1]   → runs/methods.json (every claim, for marking) and a printout
// old:     births.js PROMPTS.extract, one call: a statement per line
// quote:   one call: per line, the words that say it, then the statement; code checks the statement against those words
// twopass: one call picks the lines that assert something and says who I / you / he / she are in each; then one call per
//          picked line writes its statement (Uri, 21 Oct)
import { readFileSync, writeFileSync } from 'fs';
import { PROMPTS } from '../../src/births.js';
import { generate } from '../../src/llm.js';
const { dialogues } = JSON.parse(readFileSync(new URL('./methods.json', import.meta.url)));
const seeds = +(process.argv.find(x => x.startsWith('--seeds='))?.split('=')[1] || 1);
const numbered = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
const speaker = l => l.split(':')[0];
const NEG = /\b(not|no|never|nothing|none|nobody|cannot|nor)\b|n't\b/i;
const STOP = new Set('a an the and or but of to in on at by for with from as is are was were be been has have had do does did will would can could may might must that this these those it its he she they them his her their him i me my we our us you your there here what which who whom when where why how all any some more most much many very just only also even than then so too if about into over again still yet up out own same such each other has been being'.split(' '));
const stem = w => w.toLowerCase().replace(/'s$/, '').replace(/(ing|ed|es|s|ly|er)$/, m => w.length - m.length >= 4 ? '' : m);
const main = t => new Set((t.match(/[A-Za-z']+/g) || []).filter(w => w.length > 2 && !STOP.has(w.toLowerCase())).map(stem));

const old = async (d, seed) => {
  const out = await generate(PROMPTS.extract(null, null, null, null, d), { temperature: 0.1, max: 60 * d.split('\n').length, seed });
  return [...(out || '').matchAll(/^\s*(\d+)[.)]\s*(.+)$/gm)].map(m => ({ line: +m[1], claim: m[2].trim() })).filter(x => !/^none\.?$/i.test(x.claim));
};

const quotePrompt = d => [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
  `For EVERY line: first copy the exact words of that line which assert something as true (an accusation, something seen, something ` +
  `that happened, what someone is like, or what will happen), then give it as one short plain statement in the third person. ` +
  `Name who or what it is about (not "he" or "they"), keep every "not" and every particular detail. If a line only asks, prays, wishes ` +
  `or advises, write none for it.\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` +
  d.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
// the model's answers came in several layouts ("N. "q" => s", "N. q => s", the quote on one line and the statement on the
// next, each number written twice): each numbered part is read as the quote, then the statement
const pairs = out => {
  const parts = [], lines = (out || '').split('\n').map(l => l.trim()).filter(Boolean);
  for (const l of lines) {
    const m = l.match(/^(\d+)[.)]\s*(.*)$/), text = (m ? m[2] : l).trim();
    if (m && (!parts.length || parts.at(-1).n !== +m[1] || parts.at(-1).bits.length >= 2 || /=>/.test(parts.at(-1).bits[0] || ''))) parts.push({ n: +m[1], bits: [] });
    if (parts.length) parts.at(-1).bits.push(text);
  }
  return parts.map(({ n, bits }) => {
    const all = bits.join(' => ').split(/\s*=>\s*/);
    return { n, q: (all[0] || '').replace(/^["'“]|["'”]$/g, '').trim(), s: (all.slice(1).join(' ') || '').trim() };
  }).filter(x => x.q && x.s && !/^none\.?$/i.test(x.s) && !/^none\.?$/i.test(x.q));
};
const clauses = t => t.split(/,|;| - |\u2014|\bbut\b|\band\b/i).map(x => x.trim()).filter(Boolean);
const quote = async (d, seed) => {
  const lines = d.split('\n'), names = new Set(lines.map(speaker).map(stem));
  const out = await generate(quotePrompt(d), { temperature: 0.1, max: 90 * lines.length, seed });
  const res = [];
  for (const { n, q, s: claim } of pairs(out)) {
    const qw = main(q), cw = main(claim);
    // the line is the one the quoted words are in, whatever number the model gave it (its numbers drift by one)
    const fit = lines.map((l, i) => ({ i, k: [...qw].filter(w => main(l.replace(/^[^:]+:\s*/, '')).has(w)).length }))
      .sort((x, y) => y.k - x.k || Math.abs(x.i + 1 - n) - Math.abs(y.i + 1 - n))[0];
    const line = lines[fit.i].replace(/^[^:]+:\s*/, ''), lw = main(line);
    // a "not" counts only in the part of the quote the statement comes from ("it's not just grain, but salt that's lacking")
    const part = clauses(q).sort((x, y) => [...main(y)].filter(w => cw.has(w)).length - [...main(x)].filter(w => cw.has(w)).length)[0] || q;
    const why = fit.k < Math.max(1, 0.8 * qw.size) ? 'the quote is in no line'
      : /\?\s*$/.test(q) ? 'the quote is a question'
      : NEG.test(part) !== NEG.test(claim) ? 'a "not" lost or added'
      : [...cw].filter(w => !qw.has(w) && !lw.has(w) && !names.has(w)).length > Math.max(1, cw.size / 3) ? 'words not in the line'
      : null;
    res.push({ line: fit.i + 1, by: speaker(lines[fit.i]), quote: q, claim, ...(why ? { dropped: why } : {}) });
  }
  return res;
};

const PICK = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: {
  line: { type: 'integer' }, who: { type: 'string' } }, required: ['line', 'who'] } } }, required: ['lines'] };
const pickPrompt = d => [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
  `Which lines assert something as true about someone or something (an accusation, something seen, something that happened, what ` +
  `someone is like, or what will happen)? Leave out lines that only ask, pray, wish or advise. For each line you pick, say in "who" ` +
  `whom its I, you, he, she, they, his and her mean, by name (e.g. "I = Edric, she = Wynflaed").` }];
const sayPrompt = (line, who) => [{ role: 'user', content: `In a medieval village, ${speaker(line)} says: "${line.replace(/^[^:]+:\s*/, '')}"\n` +
  (who ? `(Here ${who}.)\n` : '') + `\nWhat does ${speaker(line)} assert as true in this line? Answer with one short plain statement in the third ` +
  `person, naming who or what it is about. Keep every "not" and every particular detail; add nothing they didn't say. ` +
  `If they only ask, wish or advise, answer none.` }];
const twopass = async (d, seed) => {
  const lines = d.split('\n');
  const pick = await generate(pickPrompt(d), { format: PICK, temperature: 0.1, seed });
  const res = [];
  for (const p of (pick?.lines || []).filter((p, i, all) => p.line >= 1 && p.line <= lines.length && all.findIndex(o => o.line === p.line) === i)) {
    const c = (await generate(sayPrompt(lines[p.line - 1], p.who), { temperature: 0.1, max: 60, seed }))?.trim().split('\n')[0].replace(/^["']|["']$/g, '');
    if (c && !/^none\.?$/i.test(c)) res.push({ line: p.line, who: p.who, claim: c });
  }
  return res;
};

const only = process.argv.slice(2).filter(x => !x.startsWith('--')), all = { old, quote, twopass };
const results = [];
for (const dl of dialogues) for (let s = 0; s < seeds; s++) {
  const row = { id: dl.id, seed: s, dialogue: dl.dialogue };
  const t = {};
  for (const [name, f] of Object.entries(all).filter(([k]) => !only.length || only.includes(k))) { const t0 = Date.now(); row[name] = await f(dl.dialogue, s); t[name] = Date.now() - t0; }
  row.ms = t; results.push(row);
  console.log(`\n── ${dl.id}\n${dl.dialogue}`);
  for (const m of ['old', 'quote', 'twopass']) for (const c of row[m] || []) console.log(`  ${m.padEnd(7)} ${c.line}. ${c.dropped ? `[dropped: ${c.dropped}] ` : ''}${c.claim}${c.quote ? `   ← "${c.quote}"` : ''}${c.who ? `   (${c.who})` : ''}`);
}
writeFileSync(`runs/methods${only.length ? '-' + only.join('-') : ''}.json`, JSON.stringify(results, null, 1));
const ms = k => Math.round(results.reduce((s, r) => s + r.ms[k], 0) / results.length);
console.log(`\nmean ms a talk: ${Object.keys(results[0].ms).map(k => `${k} ${ms(k)}`).join(', ')}`);
