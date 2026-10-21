// Embedding models side by side, with no threshold (each model's scale differs; the bars are retuned for the winner):
//  pairs: the hand-labelled meme pairs (pairs.json): AUC of similarity for one story (same / sharper / softer) over another,
//         and for a rewording (same) over a retelling (sharper / softer); and the best accuracy at any bar with no other-story
//         pair merged (what the duplicate check needs)
//  marks: Uri's 700 marks (marks700.json), interesting over dull, by the 7 nearest other marks (knn, left out)
//  speed: ms a text, batched
// Needs Ollama.  node tests/memes/embeds.mjs mxbai-embed-large qwen3-embedding:0.6b ...
import { readFileSync } from 'fs';
const { embed } = await import('../../src/llm.js');
const P = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url))).pairs;
const M = JSON.parse(readFileSync(new URL('../interest/marks700.json', import.meta.url))).filter(m => m.mark === 'interesting' || m.mark === 'dull');
const unit = v => { const m = Math.hypot(...v); return v.map(x => x / m); }, cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const auc = (pos, neg) => { let ok = 0; for (const p of pos) for (const n of neg) ok += p > n ? 1 : p === n ? 0.5 : 0; return ok / (pos.length * neg.length); };
const vecs = async (model, texts) => { const out = []; for (let i = 0; i < texts.length; i += 64) out.push(...((await embed(texts.slice(i, i + 64), model)) || [])); return out.map(unit); };
console.log('model'.padEnd(28) + 'one story/other  reword/retell  best acc (0 wrong merges)  marks knn  ms/text  dims');
for (const model of process.argv.slice(2)) {
  const t0 = Date.now(), texts = [...new Set(P.flatMap(p => [p[0], p[1]]))], V = new Map((await vecs(model, texts)).map((v, i) => [texts[i], v]));
  const ms = (Date.now() - t0) / texts.length;
  if (!V.size || !V.get(texts[0])) { console.log(model.padEnd(28) + '(no embeddings)'); continue; }
  const sim = P.map(([a, b, rel]) => [cos(V.get(a), V.get(b)), rel]);
  const one = sim.filter(([, r]) => r !== 'other').map(([s]) => s), other = sim.filter(([, r]) => r === 'other').map(([s]) => s);
  const same = sim.filter(([, r]) => r === 'same').map(([s]) => s), retell = sim.filter(([, r]) => r === 'sharper' || r === 'softer').map(([s]) => s);
  // the duplicate bar: merge same only; the best bar with no other-story pair above it
  const bar = Math.max(...other) + 1e-6, acc = sim.filter(([s, r]) => (s >= bar) === (r === 'same')).length / sim.length;
  const MV = await vecs(model, M.map(m => m.label)), y = M.map(m => m.mark === 'interesting');
  const knn = MV.map((v, i) => MV.map((w, j) => [j, j === i ? -9 : cos(v, w)]).sort((a, b) => b[1] - a[1]).slice(0, 7).filter(([j]) => y[j]).length / 7);
  const mk = auc(knn.filter((_, i) => y[i]), knn.filter((_, i) => !y[i]));
  console.log(model.padEnd(28) + `${(auc(one, other) * 100).toFixed(0)}%`.padStart(15) + `${(auc(same, retell) * 100).toFixed(0)}%`.padStart(15) +
    `${(acc * 100).toFixed(0)}% (bar ${bar.toFixed(2)})`.padStart(27) + `${(mk * 100).toFixed(0)}%`.padStart(11) + `${ms.toFixed(0)}`.padStart(9) + `${V.get(texts[0]).length}`.padStart(6));
}
