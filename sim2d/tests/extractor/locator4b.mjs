// The quote extractor's answer on the 4B (6 Nov, speed): copying the line's words back is most of what the reader writes, and
// writing is ~3/4 of the card's time. The 22 Oct locator (first three words, code takes the clause) failed on the 3B; this asks it
// of the 4B, in today's plain prompt (BIRTH.claimPrompt 'plain'). Both answers go through the sim's own checks (births.js quoted:
// the words in a line, not / hedge / "I", embedding), so they're judged alike. Talks are the 4B's own, from the l10 runs:
// talks4b.json tune (b-s5) and held (a-s13). Needs Ollama (the 4B, mxbai).
//   node tests/extractor/locator4b.mjs [--set=tune|held] [--seeds=2] [--words=3|5|8]
import { readFileSync } from 'fs';
const R = '../../src/';
const { PROMPTS, BIRTH, quoted } = await import(R + 'births.js');
const { generate, embed, LLM } = await import(R + 'llm.js');
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
LLM.model = LLM.judgeModel = 'qwen3.5:4b';
const W = { 3: 'three', 5: 'five', 8: 'eight' }[arg('words', '3')];   // how many of the words it copies
const talks = JSON.parse(readFileSync(new URL('./talks4b.json', import.meta.url)))[arg('set', 'tune')], seeds = +arg('seeds', 2);
const sim = new Sim({ seed: 5, scenario: LORE_RICH });
const numbered = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
// the plain prompt (births.js extractQuote), the words asked for cut to the first three
const loc = d => [{ role: 'user', content:
  `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
  `For every line: what does it say is true? First copy the first ${W} words of the line that say it, then say it as one sentence in your own words, naming who. ` +
  `If it says nothing is true, write none.\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` +
  d.split('\n').map((_, i) => `${i + 1}. "<the first ${W} words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
const text = l => l.replace(/^[^:]+:\s*/, '');
// the three words → the clause they open, in the line numbered (then any line): to the sentence's end, 15 words at most
// (the words matched one by one in the line itself, any marks between them: an index into a squeezed copy cut long lines astray;
// a copied speaker's tag goes; failing all the words, the first three)
const expand = (d, n, q) => {
  const lines = d.split('\n'), words = q.replace(/^[A-Z]\w+:\s*/, '').toLowerCase().match(/[a-z']+/g) || [];
  for (const ws of [words, words.slice(0, 3)]) {
    if (!ws.length) return null;
    const re = new RegExp(`\\b${ws.map(w => w.replace(/'/g, "['’]")).join("[^a-z'’]+")}\\b`, 'i');
    for (const i of [n - 1, ...lines.map((_, i) => i).filter(i => i !== n - 1)].filter(i => i >= 0 && i < lines.length)) {
      const t = text(lines[i]), m = t.match(re);
      if (m) return t.slice(m.index).split(/(?<=[.!?;])\s/)[0].split(/\s+/).slice(0, 15).join(' ');
    }
  }
  return null;
};
const T = { quote: { tok: 0, ms: 0, kept: 0, unsaid: 0, lost: 0 }, locator: { tok: 0, ms: 0, kept: 0, unsaid: 0, lost: 0 } }, rows = [];
for (const d of talks) for (let seed = 0; seed < seeds; seed++) {
  const n = d.split('\n').length, got = {};
  for (const [name, prompt] of [['quote', PROMPTS.extractQuote], ['locator', loc]]) {
    const meta = {}, t0 = Date.now();
    let out = await generate(prompt(d), { temperature: 0.1, max: 120 * n, seed, meta });
    T[name].ms += Date.now() - t0; T[name].tok += meta.outTok || 0;
    if (name === 'locator') out = (out || '').split('\n').map(l => { const m = l.match(/^\s*(\d+)[.)]\s*["“]?(.*?)["”]?\s*=>\s*(.*)$/);
      if (!m) return l; const q = expand(d, +m[1], m[2]); if (!q) { T.locator.lost++; return ''; } return `${m[1]}. "${q}" => ${m[3]}`; }).join('\n');
    const unsaid = [], { lines } = await quoted(sim, { dialogue: d }, out, unsaid);
    T[name].kept += lines.length; T[name].unsaid += unsaid.length; got[name] = lines;
  }
  if (seed === 0) for (let k = 1; k <= n; k++) rows.push([k, d.split('\n')[k - 1], ...['quote', 'locator'].map(m => got[m].filter(x => x.line === k).map(x => x.claim).join(' | ') || '—')]);
}
// the same line's claims, read side by side (which is which is not shown: a and b swap at random by line)
let flip = 7; const rnd = () => (flip = (flip * 48271) % 2147483647) / 2147483647;
const key = rows.map(r => { const s = rnd() < 0.5; console.log(`\n${r[0]}. ${r[1]}\n   a: ${s ? r[3] : r[2]}\n   b: ${s ? r[2] : r[3]}`); return s ? 'b' : 'a'; });
const runs = talks.length * seeds;
console.log(`\n${runs} extractions each, ${arg('set', 'tune')} set, ${W} words   (which is quote, line by line: ${key.join('')})`);
for (const [k, x] of Object.entries(T)) console.log(`${k.padEnd(8)} ${(x.tok / runs).toFixed(0)} tokens out, ${(x.ms / runs / 1000).toFixed(2)} s a talk, ${x.kept} claims kept, ${x.unsaid} dropped by the checks` + (k === 'locator' ? `, ${x.lost} whose words were in no line` : ''));
