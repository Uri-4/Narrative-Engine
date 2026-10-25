// Meme families share weight (MEME.pool; Uri, 25 Oct, approved): a story told two ways outweighs a rival told once a little
// louder than either; a sharper and a softer telling pool for a contented villager, stay rivals for an aggrieved one; and a story
// becomes communal when most hold some version of it, under the version most hold.   node tests/memes/pool.mjs
import { EVIDENCE } from '../../src/models/evidence.js';
import { MEME, kin } from '../../src/memes.js';
import { makeRng } from '../../src/rng.js';
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const claims = new Map([['x1', { id: 'x1', root: 'x1', value: 1, topic: 't' }], ['x2', { id: 'x2', root: 'x2', value: 1, topic: 't' }], ['y', { id: 'y', root: 'y', value: 1, topic: 't' }]]);
const p = Object.fromEntries(Object.entries(EVIDENCE.params).map(([k, v]) => [k, { value: v.value }]));
function mind(rel2, grievance) {
  const sim = { dispositions: [{ grievance }], cat: { entries: new Map([['x1', { id: 'x1' }], ['x2', { id: 'x2', family: 'x1', rel: rel2 }], ['y', { id: 'y' }]]) } };
  const m = EVIDENCE.create({ n: 1, topics: [{ id: 't' }], claims: { get: id => claims.get(id) }, rng: makeRng(1), p, disp: sim.dispositions });
  m.seed(0, claims.get('x1'), 1); m.seed(0, claims.get('x2'), 1); m.seed(0, claims.get('y'), 1.2);
  return { m, sim };
}
const { m: off } = mind(undefined, 0.2);
ok(off.view(0, 't').dominant === 'y', `without pooling the louder rival leads: ${off.view(0, 't').dominant}`);
{ const { m, sim } = mind(undefined, 0.2); m.setKin((i, a, b) => kin(sim, i, a, b), id => sim.cat.entries.get(id)?.family ?? id);
  ok(['x1', 'x2'].includes(m.view(0, 't').dominant), `two tellings at the same stakes pool and lead: ${m.view(0, 't').dominant}`); }
{ const { m, sim } = mind('sharper', 0.1); m.setKin((i, a, b) => kin(sim, i, a, b));
  ok(['x1', 'x2'].includes(m.view(0, 't').dominant), `sharper and softer pool for a contented villager: ${m.view(0, 't').dominant} (kin ${kin(sim, 0, 'x1', 'x2').toFixed(2)})`); }
{ const { m, sim } = mind('sharper', 0.95); m.setKin((i, a, b) => kin(sim, i, a, b));
  ok(m.view(0, 't').dominant === 'y', `...stay rivals for an aggrieved one: ${m.view(0, 't').dominant} (kin ${kin(sim, 0, 'x1', 'x2').toFixed(2)})`); }
MEME.pool.on = false;
{ const { m, sim } = mind(undefined, 0.2); m.setKin((i, a, b) => kin(sim, i, a, b)); ok(m.view(0, 't').dominant === 'y', 'MEME.pool off: as before'); }
MEME.pool.on = true;
// communal by story, on a sim
const { Sim } = await import('../../src/sim.js'); const { LORE_RICH } = await import('../../src/scenario.js');
const s = new Sim({ seed: 5, scenario: LORE_RICH }), t0 = { id: 'tp', label: 'Is the steward honest?' }; s.topics.push(t0);
const a = s.addClaim({ id: 'pa', topic: t0.id, label: 'The steward skims the grain', value: 1 }), b = s.addClaim({ id: 'pb', topic: t0.id, label: 'The steward takes a little grain', value: 0.5 });
s.cat = { entries: new Map([[a.id, { id: a.id }], [b.id, { id: b.id, family: a.id }]]) };
s.lens = 'evidence';
const here = s.agents.filter(x => !x.gone), ev = s.models.find(m => m.def.id === 'evidence');
here.forEach((x, k) => ev.inst.seed(x.id, k % 3 ? a : b, 50));
const split = () => Object.entries(s.snapshot().evidence[t0.id].dom).filter(([id]) => [a.id, b.id].includes(id)).map(([id, v]) => `${id} ${(v * 100).toFixed(0)}%`).join(', ');
for (let d = 0; d < 3; d++) s.promoteCommunal();
ok(t0.communal === a.id, `held as two versions (${split()}): communal as the one most hold: ${t0.communal ?? 'none'}`);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
