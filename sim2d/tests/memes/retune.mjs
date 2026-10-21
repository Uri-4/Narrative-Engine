// mxbai only (Uri, 21 Oct: "drop nomic, retune the thresholds set on it"): the three bars nomic set, found again for mxbai
// on real cases from saved runs. For each: nomic's calls at its bar, then the mxbai bar that makes the most of the same
// calls, and the cases they'd call differently (to read).
//  gist     a claim and its shortened gist, kept if alike (nomic raw 0.75)
//  question a new claim joins the question whose founding claim is closest (centred, nomic 0.25)
//  plot     a declared aim joins an open plot that means the same (nomic raw 0.8)
// Needs Ollama.  node tests/memes/retune.mjs runs/t2.json runs/m4.json ...
import { readFileSync } from 'fs';
const { embed } = await import('../../src/llm.js'); const { LORE_RICH } = await import('../../src/scenario.js');
const runs = process.argv.slice(2).map(f => JSON.parse(readFileSync(f)));
const unit = v => { const m = Math.hypot(...v); return v.map(x => x / m); }, cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cache = {};
async function vec(model, texts) { const c = (cache[model] ||= new Map()), need = [...new Set(texts.filter(t => !c.has(t)))];
  for (let i = 0; i < need.length; i += 64) { const got = await embed(need.slice(i, i + 64), model); need.slice(i, i + 64).forEach((t, k) => c.set(t, unit(got[k]))); }
  return texts.map(t => c.get(t)); }
function fit(rows, nomicBar, label) {   // rows: [nomic, mxbai, text]
  const want = rows.map(r => r[0] >= nomicBar), cands = [...new Set(rows.map(r => +r[1].toFixed(3)))].sort((a, b) => a - b);
  let best = null; for (const b of cands) { const agree = rows.filter((r, i) => (r[1] >= b) === want[i]).length; if (!best || agree > best.agree) best = { b, agree }; }
  console.log(`\n${label}: ${rows.length} cases; nomic ${nomicBar} keeps ${want.filter(Boolean).length}; mxbai ${best.b.toFixed(2)} makes the same call on ${best.agree} (${(100 * best.agree / rows.length).toFixed(0)}%)`);
  const diff = rows.filter((r, i) => (r[1] >= best.b) !== want[i]).sort((a, b) => Math.abs(b[0] - nomicBar) - Math.abs(a[0] - nomicBar)).slice(0, 10);
  for (const [n, m, t] of diff) console.log(`  nomic ${n.toFixed(2)} ${n >= nomicBar ? 'keeps' : 'not'} · mxbai ${m.toFixed(2)} ${m >= best.b ? 'keeps' : 'not'} · ${t}`);
  return best.b;
}
// gist
{ const pairs = runs.flatMap(r => r.talks.flatMap(t => t.candidates || []).filter(c => c.gistTried?.text).map(c => [c.full || c.label, c.gistTried.text])).slice(0, 600);
  const rows = []; for (const model of ['nomic-embed-text', 'mxbai-embed-large']) { const A = await vec(model, pairs.map(p => p[0])), B = await vec(model, pairs.map(p => p[1])); pairs.forEach((p, i) => (rows[i] ||= [])[model[0] === 'n' ? 0 : 1] = cos(A[i], B[i])); }
  fit(rows.map((r, i) => [...r, `"${pairs[i][0]}" → "${pairs[i][1]}"`]), 0.75, 'gist'); }
// question: replayed in birth order, centred on the setting and every claim so far, against each question's founding claim
{ const rows = [];
  for (const r of runs) {
    const ents = [...r.catalogue, ...(r.goneEntries || [])].filter(e => e.origin?.kind === 'conversation' && e.topic).sort((a, b) => (a.bornAt ?? 0) - (b.bornAt ?? 0)).slice(0, 250);
    const founder = new Map(); for (const e of ents) if (!founder.has(e.topic)) founder.set(e.topic, e);
    const seed = (LORE_RICH.world || '').split(/(?<=[.;])\s+/).filter(Boolean), names = r.agents.map(a => a.name.split(' ')[0]);
    const named = t => names.filter(n => new RegExp(`\\b${n}\\b`).test(t)), out = ents.map(() => []);
    for (const [mi, model] of ['nomic-embed-text', 'mxbai-embed-large'].entries()) {
      const S = await vec(model, seed), E = await vec(model, ents.map(e => e.label)); let sum = S.reduce((s, v) => s.map((x, k) => x + v[k]), S[0].map(() => 0)), n = S.length;
      const cen = v => unit(v.map((x, k) => x - sum[k] / n));
      ents.forEach((e, i) => { sum = sum.map((x, k) => x + E[i][k]); n++;
        const open = [...founder.values()].filter(f => f !== e && (f.bornAt ?? 0) < (e.bornAt ?? 0)), mine = named(e.label);
        let best = -1; for (const f of open) { const th = named(f.label); if (mine.length && th.length && !th.some(x => mine.includes(x))) continue; best = Math.max(best, cos(cen(E[i]), cen(E[ents.indexOf(f)]))); }
        out[i][mi] = best; });
    }
    ents.forEach((e, i) => { if (out[i][0] > -1) rows.push([out[i][0], out[i][1], `"${e.label}"`]); });
  }
  fit(rows, 0.25, 'question'); }
// plot: every pair of plot aims in a run (a stand against only with a stand against)
{ const pairs = runs.flatMap(r => { const a = (r.plots || []).map(p => [p.aim, !!p.vs]); return a.flatMap((x, i) => a.slice(i + 1).filter(y => y[1] === x[1]).map(y => [x[0], y[0]])); });
  const rows = []; for (const model of ['nomic-embed-text', 'mxbai-embed-large']) { const A = await vec(model, pairs.map(p => p[0])), B = await vec(model, pairs.map(p => p[1])); pairs.forEach((p, i) => (rows[i] ||= [])[model[0] === 'n' ? 0 : 1] = cos(A[i], B[i])); }
  fit(rows.map((r, i) => [...r, `"${pairs[i][0]}" / "${pairs[i][1]}"`]), 0.8, 'plot'); }
