// Selection pressure on memes, measured on a run (Uri, 20 Oct: "refine selection pressure on memes"): each meme scored as
// interesting by its 7 nearest of the hand marks (marks700.json, knn), against how widely it is held at the end (the run's
// lens). AUC: the chance a meme held by more is the more interesting (50 = no pressure). Needs Ollama (mxbai).
//   node tests/interest/pressure.mjs runs/f5.json
import { readFileSync } from 'fs';
const run = JSON.parse(readFileSync(process.argv[2])), lens = process.env.LENS || 'evidence';
const marks = JSON.parse(readFileSync(new URL('./marks700.json', import.meta.url))).filter(m => m.mark !== 'unsure');
const emb = async t => { const out = []; for (let i = 0; i < t.length; i += 200) { const r = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: 'mxbai-embed-large', input: t.slice(i, i + 200) }) }); out.push(...(await r.json()).embeddings); } return out; };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const MV = await emb(marks.map(m => m.label)), memes = run.catalogue.filter(c => run.holders[c.id]), V = await emb(memes.map(c => c.label));
const score = V.map(v => MV.map((w, j) => [j, cos(v, w)]).sort((a, b) => b[1] - a[1]).slice(0, 7).filter(([j]) => marks[j].mark === 'interesting').length / 7);
const held = memes.map(c => run.holders[c.id][lens]?.dom || 0);
const auc = (x, y) => { let ok = 0, n = 0; for (let i = 0; i < x.length; i++) for (let j = 0; j < x.length; j++) if (y[i] > y[j]) { n++; ok += x[i] > x[j] ? 1 : x[i] === x[j] ? 0.5 : 0; } return ok / n; };
const top = k => { const ix = held.map((h, i) => i).sort((a, b) => held[b] - held[a]).slice(0, k); return ix.reduce((s, i) => s + score[i], 0) / k; };
console.log(`${memes.length} memes; held by anyone at the end: ${held.filter(h => h > 0).length}`);
console.log(`AUC held vs interesting: ${(auc(score, held) * 100).toFixed(0)}% (50 = no pressure)`);
console.log(`mean interesting score: all ${(score.reduce((a, b) => a + b) / score.length).toFixed(2)} · top 20 held ${top(20).toFixed(2)} · top 50 ${top(50).toFixed(2)}`);
const ix = held.map((h, i) => i).sort((a, b) => held[b] - held[a]);
console.log('\nwidest held (holders · interesting score · meme):');
for (const i of ix.slice(0, +(process.env.N || 25))) console.log(`  ${String(held[i]).padStart(2)} · ${score[i].toFixed(2)} · ${memes[i].label}`);
