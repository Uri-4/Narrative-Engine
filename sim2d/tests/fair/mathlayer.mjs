// The math layer on its own (queue item 10, 26 Oct): the sim stepped with no voicing and no model, the seed beliefs only.
// Per day: encounters by kind, exchanges taken in (heard.js), distinct pairs who met; and per question, how the village's
// dominant views stand (each version's share among those holding a view, the top share, how many hold no view, mean
// conviction), to read whether the exchange polarises a question into sides or settles it into one uniform haze.
//   node tests/fair/mathlayer.mjs [seed] [days] [dissonance]
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME } = await import(R + 'memes.js'); const { heardCounts } = await import(R + 'heard.js');
const [seed = 5, days = 3, diss] = process.argv.slice(2).map(Number);
if (!Number.isNaN(diss) && diss != null) MEME.lineage.dissonance = diss;
const s = new Sim({ seed, scenario: LORE_RICH }); s.lens = 'evidence';
const L = s.models.find(m => m.def.id === 'evidence').inst, adults = () => s.agents.filter(a => !a.gone && a.role !== 'child');
const kinds = {}, pairs = new Set(); let was = { ...heardCounts(s) };
const snap = () => s.topics.filter(t => !t.open).map(t => {
  const vs = adults().map(a => L.view(a.id, t.id)), held = vs.filter(v => v.dominant), by = {};
  for (const v of held) by[v.dominant] = (by[v.dominant] || 0) + 1;
  const shares = Object.values(by).sort((x, y) => y - x);
  return { q: t.id, holders: held.length, none: vs.length - held.length, versions: shares.length, top: held.length ? shares[0] / held.length : 0,
    second: held.length && shares[1] ? shares[1] / held.length : 0, conv: held.length ? held.reduce((x, v) => x + v.conviction, 0) / held.length : 0 }; });
console.log(`seed ${seed}, ${adults().length} adults, ${s.topics.length} questions, dissonance ${MEME.lineage.dissonance}`);
for (let d = 1; d <= days; d++) {
  for (let i = 0; i < 1440; i++) { s.step(); for (const e of s.lastEvents || []) { kinds[e.kind] = (kinds[e.kind] || 0) + 1; pairs.add([e.speaker, e.listener].sort().join('-')); } }
  const h = heardCounts(s), dm = h.math - was.math; was = { ...h };
  const q = snap(), live = q.filter(x => x.holders);
  const split = live.filter(x => x.second >= 0.25).length, settled = live.filter(x => x.top >= 0.9).length;
  console.log(`day ${d}: encounters ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')} · exchanges taken in ${dm} · pairs met so far ${pairs.size}` +
    `\n   questions with views ${live.length}/${q.length} · split (second view ≥ 25%) ${split} · settled (top ≥ 90%) ${settled} · ` +
    `mean holders ${(live.reduce((x, y) => x + y.holders, 0) / (live.length || 1)).toFixed(1)} · mean conviction ${(live.reduce((x, y) => x + y.conv, 0) / (live.length || 1)).toFixed(2)}`);
  for (const k in kinds) delete kinds[k];
}
for (const x of snap().filter(x => x.holders).sort((a, b) => b.holders - a.holders).slice(0, 6))
  console.log(`   ${x.q}: ${x.holders} hold (${x.none} none) · ${x.versions} versions · top ${(x.top * 100).toFixed(0)}% · second ${(x.second * 100).toFixed(0)}% · conviction ${x.conv.toFixed(2)}`);
