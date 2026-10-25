// How well can each method tell a meme's family (a rewording or a child: sharper / softer) from a different meme?
// node tests/memes/dup.mjs [--llm] [--embed=model]   (needs Ollama)
import { readFileSync } from 'fs';
import { generate } from '../../src/llm.js';
const { pairs } = JSON.parse(readFileSync(new URL('./pairs.json', import.meta.url)));
const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const EMB = arg('embed') || 'nomic-embed-text';
const pre = EMB.startsWith('nomic') ? 'clustering: ' : '';
const embed = async texts => { const r = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: EMB, input: texts.map(t => pre + t) }) }).then(r => r.json());
  return r.embeddings.map(e => { const m = Math.hypot(...e); return e.map(x => x / m); }); };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const fam = r => r !== 'other';
// names: capitalised words that aren't sentence furniture; the first one is who it's about
const NOT = new Set(['The', 'Lord', 'Most', 'Salt', 'Merchants', 'Blighted', 'Fix', 'Someone', 'Harvest', 'A', 'It', 'He', 'She', 'They']);
const names = t => (t.match(/\b[A-Z][a-z]+/g) || []).filter(w => !NOT.has(w)).map(w => w.replace(/'s$/, ''));
const guard = (a, b) => { const na = names(a), nb = names(b); return !na.length || !nb.length || na[0] === nb[0] || na.some(n => nb.includes(n)) && (na[0] === nb[0]); };
const mask = t => { let s = t; for (const n of names(t)) s = s.replace(new RegExp(`\\b${n}('s)?\\b`, 'g'), 'X$1'); return s; };
const score = (name, got) => { const famOk = pairs.filter((p, i) => fam(p[2]) === fam(got[i])).length;
  const exact = pairs.filter((p, i) => p[2] === got[i]).length;
  const tp = pairs.filter((p, i) => fam(p[2]) && fam(got[i])).length, fp = pairs.filter((p, i) => !fam(p[2]) && fam(got[i])).length, fn = pairs.filter((p, i) => fam(p[2]) && !fam(got[i])).length;
  console.log(`${name.padEnd(34)} family ${famOk}/${pairs.length}  (wrongly joined ${fp}, missed ${fn})` + (got.some(g => g === 'sharper' || g === 'softer') ? `  exact ${exact}/${pairs.length}` : '')); };

const A = await embed(pairs.map(p => p[0])), B = await embed(pairs.map(p => p[1]));
const AM = await embed(pairs.map(p => mask(p[0]))), BM = await embed(pairs.map(p => mask(p[1])));
const sims = pairs.map((_, i) => cos(A[i], B[i])), simsM = pairs.map((_, i) => cos(AM[i], BM[i]));
for (const [label, s, g] of [['embed', sims, false], ['embed + name guard', sims, true], ['embed (names masked) + guard', simsM, true]]) {
  let best = null;
  for (let t = 0.7; t <= 0.99; t += 0.01) { const got = pairs.map((p, i) => s[i] >= t && (!g || guard(p[0], p[1])) ? 'same' : 'other');
    const ok = pairs.filter((p, i) => fam(p[2]) === fam(got[i])).length; if (!best || ok > best.ok) best = { t, ok, got }; }
  score(`${label} @${best.t.toFixed(2)}`, best.got);
}
// direction from embeddings: how near each is to "cruel, wicked, ruinous" against "small, harmless"
const [bad, mild] = await embed(['a cruel, wicked, ruinous wrong', 'a small, harmless, ordinary matter']);
const sev = v => cos(v, bad) - cos(v, mild);
const dirOk = pairs.filter((p, i) => p[2] === 'sharper' || p[2] === 'softer').map((p, i) => [p, pairs.indexOf(p)]).filter(([p, i]) => (sev(B[i]) > sev(A[i])) === (p[2] === 'sharper'));
console.log(`embed severity axis: direction right on ${dirOk.length}/${pairs.filter(p => p[2] === 'sharper' || p[2] === 'softer').length} child pairs`);

if (process.argv.includes('--llm')) {
  const S3 = { type: 'object', properties: { relation: { type: 'string', enum: ['same', 'sharper', 'softer', 'other'] } }, required: ['relation'] };
  const q = (a, b) => `Two things villagers say:\nA: "${a}"\nB: "${b}"\n\n` +
    `relation: "same" if B says what A says in other words (the same person, the same deed or state of affairs, the same direction). ` +
    `"sharper" or "softer" if B tells A's story about the same person but makes it worse or milder. "other" if it is about a different person, a different matter, or says the opposite.`;
  for (const model of process.env.MODELS ? process.env.MODELS.split(',') : ['llama3.2:3b', 'qwen2.5:7b']) {   // (MODELS=a,b)
    const t0 = Date.now();
    const raw = await Promise.all(pairs.map(p => generate([{ role: 'user', content: q(p[0], p[1]) }], { format: S3, temperature: 0, model }).then(r => r?.relation || 'other')));
    const secs = (Date.now() - t0) / 1000;
    score(`${model} three-way`, raw);
    score(`${model} three-way + name guard`, raw.map((r, i) => guard(pairs[i][0], pairs[i][1]) ? r : 'other'));
    console.log(`   (${pairs.length} pairs in one batch: ${secs.toFixed(1)} s, ${(secs / pairs.length).toFixed(2)} s a pair)`);
  }
}
