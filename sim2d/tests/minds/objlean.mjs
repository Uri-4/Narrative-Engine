// MIND.objLean (7 Nov, pod speed) against the full objective step, on the 4B: evidence.mjs (no objective yet: a fresh goal must not be
// met, one whose outcome they know should be), then goals with an objective, open and settled, and the tokens the model wrote.
//   LEAN=1 node tests/minds/objlean.mjs
const R = '../../src/';
const { LLM } = await import(R + 'llm.js'); const { MIND, mindOf, planObjective } = await import(R + 'minds.js');
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
LLM.model = LLM.judgeModel = MIND.planModel = 'qwen3.5:4b'; LLM.cache = null; MIND.objLean = !!process.env.LEAN; MIND.objCompact = !!process.env.COMPACT;
let tok = 0, calls = 0, errs = 0; const f0 = globalThis.fetch;
globalThis.fetch = async (...a) => { const r = await f0(...a); r.clone().json().then(j => { if (j?.eval_count != null) { tok += j.eval_count; calls++; } else if (j?.error) errs++; }).catch(() => {}); return r; };
const ex = process.exit; process.exit = () => {};   // (evidence.mjs exits 1 on a false met: counted here instead)
await import('./evidence.mjs'); process.exit = ex;
const first = a => a.name.split(' ')[0]; let ok = 0, n = 0;
for (const seed of [1, 2, 3]) for (const [objT, mem, want] of [
  ['{H} has been made to answer before the village', null, 'open'],
  ['the reeve believes {H} took the grain', null, 'open'],
  ['{H} has been made to answer before the village', 'On day 1 {H} was made to answer before the whole village at the church door, and confessed.', 'got'],
  ['the reeve believes {H} took the grain', 'On day 1 the reeve told everyone he was sure {H} took the grain.', 'got'],
]) {
  const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step();
  const ad = s.agents.filter(a => a.role !== 'child'), L = ad[0], H = ad[3], obj = objT.replaceAll('{H}', first(H));
  const m = mindOf(s, L.id); m.goal = { aim: `see ${first(H)} punished for the stolen grain`, strength: 0.8, t: s.t - 10, objective: obj, objectives: [] };
  if (mem) m.memory.push({ t: s.t, text: mem.replaceAll('{H}', first(H)) });
  const o = await planObjective(s, L.id, { seed }); n++; ok += o?.status === want;
  console.log(`${o?.status === want ? 'ok' : 'XX'} ${want} → ${o?.status} · next ${JSON.stringify(o?.next)} · ${obj}`);
}
await new Promise(r => setTimeout(r, 500));
console.log(`objective: ${ok}/${n} · ${MIND.objLean ? 'lean' : 'full'}${MIND.objCompact ? ' compact' : ''}: ${calls} calls, ${tok} tokens out, ${(tok / calls).toFixed(1)} a call${errs ? `, ${errs} ERRORS (void)` : ''}`);
