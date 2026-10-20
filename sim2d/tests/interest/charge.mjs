// Emotional charge (memes.js) against the hand marks (marks.json, tentative): does a more charged meme tend to be one marked
// interesting? Each anchor set alone and together, mxbai and nomic. Needs Ollama.  node tests/interest/charge.mjs
import { readFileSync } from 'fs';
const marks = JSON.parse(readFileSync(new URL('./marks.json', import.meta.url))), y = marks.map(m => m.mine === 'interesting');
const emb = async (model, t) => { const r = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model, input: t.map(x => (model.startsWith('nomic') ? 'classification: ' : '') + x) }) }).then(r => r.json()); return r.embeddings.map(e => { const m = Math.hypot(...e); return e.map(x => x / m); }); };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const SETS = {
  'wrong': ['a cruel, wicked, ruinous wrong'], 'danger': ['a deadly danger, people in terror'], 'love': ['love and longing, a broken heart'],
  'grief': ['grief for the dead, mourning'], 'hope': ['hope of better days, a way out'], 'pride': ['pride and honour, shame and disgrace'], 'ambition': ['ambition, a chance to rise above others'],
  'wrong+ambition': ['a cruel, wicked, ruinous wrong', 'ambition, a chance to rise above others'],
  'wrong+ambition+pride': ['a cruel, wicked, ruinous wrong', 'ambition, a chance to rise above others', 'pride and honour, shame and disgrace'],
  'wrong+danger+ambition': ['a cruel, wicked, ruinous wrong', 'a deadly danger, people in terror', 'ambition, a chance to rise above others'],
  'now (wrong+danger+love)': ['a cruel, wicked, ruinous wrong', 'a deadly danger, people in terror', 'love and longing, a broken heart'],
  'all seven': ['a cruel, wicked, ruinous wrong', 'a deadly danger, people in terror', 'love and longing, a broken heart', 'grief for the dead, mourning', 'hope of better days, a way out', 'pride and honour, shame and disgrace', 'ambition, a chance to rise above others'],
};
// the share of (interesting, dull) pairs ranked the right way round (0.5 = chance), and the best cut's score out of 48
const auc = s => { let ok = 0, n = 0; s.forEach((a, i) => s.forEach((b, j) => { if (y[i] && !y[j]) { n++; ok += a > b ? 1 : a === b ? 0.5 : 0; } })); return ok / n; };
const best = s => Math.max(...s.map(t => s.filter((x, i) => (x >= t) === y[i]).length));
for (const model of process.env.MODEL ? [process.env.MODEL] : ['mxbai-embed-large', 'nomic-embed-text']) {
  const X = await emb(model, marks.map(m => m.label)), [mild] = await emb(model, ['a small, harmless, ordinary matter']);
  for (const [k, a] of Object.entries(SETS)) { const A = await emb(model, a); const s = X.map(v => Math.max(...A.map(z => cos(v, z))) - cos(v, mild));
    console.log(`${model.padEnd(18)} ${k.padEnd(24)} ranks right ${(auc(s) * 100).toFixed(0)}% of pairs (50 = chance) · best cut ${best(s)}/48`); }
}
