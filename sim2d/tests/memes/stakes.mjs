// The family judge (births.js settleFamilies): "B retells A: higher, lower or the same stakes?", on the hand-labelled
// pairs that are one story (same / sharper / softer). 25/26 with qwen2.5:7b (19 Oct). Needs Ollama.
//   node tests/memes/stakes.mjs        (PLANNER=model to try another)
import { readFileSync } from 'fs';
const { MEME } = await import('../../src/memes.js'); const { generate } = await import('../../src/llm.js');
const P = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url))).pairs.filter(p => ['same', 'sharper', 'softer'].includes(p[2]));
const WANT = { same: 'same', sharper: 'higher', softer: 'lower' };
const STAKES = { type: 'object', properties: { stakes: { type: 'string', enum: ['same', 'higher', 'lower'] } }, required: ['stakes'] };
let ok = 0; const t0 = Date.now();
for (const [a, b, rel] of P) {
  const r = await generate([{ role: 'user', content: `A: "${a}"\nB: "${b}"\n\nB retells A. stakes: "higher" if B makes it more serious than A, "lower" if less serious, "same" if B only rewords A.` }],
    { format: STAKES, temperature: 0, model: MEME.familyJudge });
  const hit = r?.stakes === WANT[rel]; ok += hit; if (!hit) console.log(`  ✗ ${rel} → ${r?.stakes}: "${a}" / "${b}"`);
}
console.log(`${MEME.familyJudge}: ${ok}/${P.length} · ${((Date.now() - t0) / P.length / 1000).toFixed(2)} s a pair`);
