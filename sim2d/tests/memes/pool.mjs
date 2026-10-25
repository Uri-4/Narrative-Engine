// One side of one story pools (memes.js lineage; Uri, 26 Oct, approved: "family = lineage + stance"): a meme born of another and
// going along with it props it up in its holders' minds, on its question and others; one against it competes; a story is communal
// when most hold some version of one side of it, under the version most hold.   node tests/memes/pool.mjs
import { EVIDENCE } from '../../src/models/evidence.js';
import { MEME, kin, branchOf } from '../../src/memes.js';
import { makeRng } from '../../src/rng.js';
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const claims = new Map([['x1', { id: 'x1', root: 'x1', value: 1, topic: 't' }], ['x2', { id: 'x2', root: 'x2', value: 1, topic: 't' }], ['y', { id: 'y', root: 'y', value: 1, topic: 't' }],
  ['n', { id: 'n', root: 'n', value: 1, topic: 'u' }], ['z', { id: 'z', root: 'z', value: 1, topic: 'u' }]]);
const p = Object.fromEntries(Object.entries(EVIDENCE.params).map(([k, v]) => [k, { value: v.value }]));
function mind(stance, { cross = false } = {}) {
  const ents = new Map([['x1', { id: 'x1' }], ['x2', { id: 'x2', from: 'x1', stance }], ['y', { id: 'y' }], ['n', { id: 'n', from: 'x1', stance: 'with' }], ['z', { id: 'z' }]]);
  const sim = { dispositions: [{ grievance: 0.5 }], cat: { entries: ents, list: () => [...ents.values()] } };
  const m = EVIDENCE.create({ n: 1, topics: [{ id: 't' }, { id: 'u' }], claims: { get: id => claims.get(id) }, rng: makeRng(1), p, disp: sim.dispositions });
  m.seed(0, claims.get('x1'), 1); m.seed(0, claims.get('x2'), 1); m.seed(0, claims.get('y'), 1.3);
  if (cross) { m.seed(0, claims.get('n'), 1); m.seed(0, claims.get('z'), 1.3); }
  m.setKin((i, a, b) => kin(sim, i, a, b), id => branchOf(sim.cat, id));
  return { m, sim };
}
MEME.pool.on = false; { const { m } = mind('with'); ok(m.view(0, 't').dominant === 'y', `no pooling: the louder rival leads (${m.view(0, 't').dominant})`); } MEME.pool.on = true;
{ const { m } = mind('with'); ok(['x1', 'x2'].includes(m.view(0, 't').dominant), `a telling that goes along with the story pools with it: ${m.view(0, 't').dominant}`); }
{ const { m } = mind('against'); ok(m.view(0, 't').dominant === 'y', `one against it doesn't: ${m.view(0, 't').dominant}`); }
{ const { m } = mind(undefined); ok(m.view(0, 't').dominant === 'y', `its stance not yet read: not yet pooled (${m.view(0, 't').dominant})`); }
{ const { m, sim } = mind('with', { cross: true });
  ok(m.view(0, 'u').dominant === 'z', `on another question, alone, the news of it is outweighed: ${m.view(0, 'u').dominant}`);
  m.setBranch(id => branchOf(sim.cat, id), MEME.lineage.across);
  ok(m.view(0, 'u').dominant === 'n', `with the story behind it (held on the first question): the news leads (${m.view(0, 'u').dominant})`); }
// communal by branch, on a sim
const { Sim } = await import('../../src/sim.js'); const { LORE_RICH } = await import('../../src/scenario.js');
const s = new Sim({ seed: 5, scenario: LORE_RICH }), t0 = { id: 'tp', label: 'Is the steward honest?' }; s.topics.push(t0);
const a = s.addClaim({ id: 'pa', topic: t0.id, label: 'The steward skims the grain', value: 1 }), b = s.addClaim({ id: 'pb', topic: t0.id, label: 'The steward takes a little grain', value: 0.5 });
s.cat = { entries: new Map([[a.id, { id: a.id }], [b.id, { id: b.id, from: a.id, stance: 'with' }]]), list() { return [...this.entries.values()]; } };
s.lens = 'evidence';
const ev = s.models.find(m => m.def.id === 'evidence');
s.agents.filter(x => !x.gone).forEach((x, k) => ev.inst.seed(x.id, k % 3 ? a : b, 50));
for (let d = 0; d < 3; d++) s.promoteCommunal();
ok(t0.communal === a.id, `one side held as two versions: communal as the one most hold (${t0.communal ?? 'none'})`);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
