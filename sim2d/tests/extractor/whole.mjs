// A TEST of BIRTH.claimPrompt 'whole' against 'plain' (8 Nov, pod speed), on held-out talks the 4B wrote (talks4b.json held, not
// the 7 talks variants.mjs tuned j on). Each talk through the sim's own code: PROMPTS.extractQuote, then quoted()'s checks. The
// claims each kept are written to a sheet for marking blind: per line, the two answers as X and Y in a shuffled order, the key in a
// separate file, read only after marking. Tokens and seconds a talk are counted.
//   node tests/extractor/whole.mjs [--set=held] [--model=qwen3.5:4b]   → runs/whole-<set>.json, -sheet.txt, -key.json
import { readFileSync, writeFileSync } from 'fs';
const { PROMPTS, BIRTH, quoted } = await import('../../src/births.js');
const { generate, LLM } = await import('../../src/llm.js');
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
LLM.model = LLM.judgeModel = arg('model') || 'qwen3.5:4b'; LLM.cache = null;
const set = arg('set') || 'held', here = new URL('.', import.meta.url).pathname;
const talks = JSON.parse(readFileSync(here + 'talks4b.json', 'utf8'))[set];
const modes = ['plain', 'whole'], S = Object.fromEntries(modes.map(m => [m, { tok: 0, ms: 0, kept: 0, errors: 0 }])), got = [];
for (const [ti, d] of talks.entries()) {
  const names = [...new Set(d.split('\n').map(l => l.split(':')[0].trim()))], sim = { agents: names.map((name, id) => ({ id, name })), t: 0 };
  const row = { talk: ti + 1, lines: d.split('\n'), by: {} };
  for (const m of modes) {
    BIRTH.claimPrompt = m;
    const meta = {}, t0 = Date.now(), n = d.split('\n').length;
    const out = await generate(PROMPTS.extractQuote(d), { temperature: 0.1, seed: 1, max: (m === 'plain' ? 120 : 90) * n, meta }).catch(() => null);
    S[m].ms += Date.now() - t0; S[m].tok += meta.outTok || 0; if (!out) { S[m].errors++; continue; }
    const x = await quoted(sim, { dialogue: d }, out, []);
    row.by[m] = {}; for (const c of x.lines.filter(c => c.claim && !/^none\.?$/i.test(c.claim.trim()))) { (row.by[m][c.line] ||= []).push(c.claim.trim()); S[m].kept++; }
  }
  got.push(row); process.stderr.write(`${ti + 1} `);
}
// the sheet: a fixed shuffle (talk and line numbers), so a re-run gives the same order
const key = {}, sheet = [];
for (const r of got) r.lines.forEach((l, i) => {
  const a = (r.by.plain?.[i + 1] || []).join(' / '), b = (r.by.whole?.[i + 1] || []).join(' / ');
  if (!a && !b) return;
  const id = `${r.talk}.${i + 1}`, swap = ((r.talk * 31 + i * 17) % 7) % 2 === 1;
  key[id] = swap ? { X: 'whole', Y: 'plain' } : { X: 'plain', Y: 'whole' };
  sheet.push(`${id}  ${l}\n   X: ${(swap ? b : a) || '-'}\n   Y: ${(swap ? a : b) || '-'}`);
});
const runs = here + '../../runs/';
writeFileSync(runs + `whole-${set}.json`, JSON.stringify({ S, got }, null, 1));
writeFileSync(runs + `whole-${set}-sheet.txt`, sheet.join('\n') + '\n');
writeFileSync(runs + `whole-${set}-key.json`, JSON.stringify(key));
console.log(`\n${talks.length} talks, ${sheet.length} lines with a claim kept by either`);
for (const m of modes) console.log(`  ${m}: ${(S[m].tok / talks.length).toFixed(0)} tokens out a talk, ${(S[m].ms / talks.length / 1000).toFixed(1)} s, ${S[m].kept} claims kept, ${S[m].errors} errors`);
