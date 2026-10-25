// Which taste rule predicts what the player engages with next? (Uri, 21 Oct: "do you need old interactions fading? maybe all
// history? test"). On a play run: at each of the player's talks, the taste built from their talks before it (each rule), then
// where the known memes they took up in it rank among all memes alive then (100 = top). Needs Ollama (mxbai).
//   node tests/memes/tastepredict.mjs runs/t1.json
import { readFileSync } from 'fs';
const { MEME, tasteWeights } = await import('../../src/memes.js');
const r = JSON.parse(readFileSync(process.argv[2])), all = [...r.catalogue, ...(r.goneEntries || [])], byId = new Map(all.map(e => [e.id, e]));
const emb = async t => { const out = []; for (let i = 0; i < t.length; i += 200) { const x = await fetch('http://127.0.0.1:11434/api/embed', { method: 'POST', body: JSON.stringify({ model: 'mxbai-embed-large', input: t.slice(i, i + 200) }) }); out.push(...(await x.json()).embeddings); } return out.map(v => { const m = Math.hypot(...v); return v.map(y => y / m); }); };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), unit = v => { const m = Math.hypot(...v) || 1; return v.map(x => x / m); };
const V = new Map((await emb(all.map(e => e.label))).map((v, i) => [all[i].id, v]));
const marks = JSON.parse(readFileSync(new URL('../interest/marks700.json', import.meta.url))).filter(m => m.mark === 'interesting' || m.mark === 'dull');
const MV = await emb(marks.map(m => m.label)), cen = w => unit(MV.filter((_, i) => (marks[i].mark === 'interesting') === w).reduce((s, v) => s.map((x, k) => x + v[k]), MV[0].map(() => 0)));
const hi = cen(true), lo = cen(false), prior = unit(hi.map((x, k) => x - lo[k]));
const talks = r.talks.filter(t => t.a === 'player' || t.b === 'player').sort((a, b) => a.t - b.t);
const log = [], res = { marks: [], fade: [], all: [], floor: [] };
for (const tk of talks) {
  const alive = all.filter(e => (e.bornAt ?? e.origin?.t ?? 0) < tk.t && !(e.goneAt <= tk.t));
  const targets = [...new Set((tk.candidates || []).filter(c => c.claim && (!process.env.OWN || c.by === 'player') && /duplicate|restated|pending/.test(c.outcome) && byId.has(c.claim) && (byId.get(c.claim).bornAt ?? 0) < tk.t).map(c => c.claim))];
  if (targets.length && log.length && alive.length > 20) for (const mode of Object.keys(res)) {
    let d = prior;
    if (mode !== 'marks') { const eng = tasteWeights(log, tk.t, id => id, mode).map(([id, w]) => [V.get(id), w]).filter(([v]) => v), n = eng.reduce((s, [, w]) => s + w, 0);
      const avg = alive.reduce((s, e) => s.map((x, k) => x + V.get(e.id)[k] / alive.length), prior.map(() => 0));
      const liked = unit(eng.reduce((s, [v, w]) => s.map((x, k) => x + v[k] * w), prior.map(() => 0)).map((x, k) => x / n - avg[k])), a = n / (n + MEME.tasteK);
      d = unit(prior.map((x, k) => (1 - a) * x + a * liked[k])); }
    const sc = alive.map(e => [e.id, cos(V.get(e.id), d)]).sort((x, y) => x[1] - y[1]);
    for (const id of targets) { const i = sc.findIndex(([x]) => x === id); if (i >= 0) res[mode].push(100 * i / (sc.length - 1)); }
  }
  // OWN=1: only what the player said themselves counts as their engagement (not what was said back to them)
  for (const c of tk.candidates || []) if (c.claim && (!process.env.OWN || c.by === 'player')) log.push({ id: c.claim, t: tk.t });
}
for (const [m, xs] of Object.entries(res)) console.log(`${m.padEnd(6)} mean rank of what they took up next: ${(xs.reduce((s, x) => s + x, 0) / (xs.length || 1)).toFixed(0)} (of 100; ${xs.length} cases)`);
