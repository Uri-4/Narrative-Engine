// The forefront by family branch (memes.js MEME.frontBy; Uri, 26 Oct, approved): a villager's top few are stories, not questions; a
// story over many questions keeps them all at full weight, and its counter-branch is a story of its own.   node tests/memes/frontby.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, reshape } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
// (the fixture holds a story and its counter-reading at once, which dissonance, 26 Oct, rules out: off here, this tests the forefront)
MEME.lineage.dissonance = 0;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence';
const ev = s.models.find(m => m.def.id === 'evidence'), [a] = s.agents.filter(x => x.role === 'farmer' && !x.gone);
// the story: a root on q0 and four retellings on q1..q4 (with it); a counter-reading on q5 (against); two lone stories on q6, q7
const E = new Map(), topics = [];
const add = (id, q, from, stance) => { const t = { id: q, label: q }; topics.push(t); s.topics.push(t); const c = s.addClaim({ id, topic: q, label: `${id} said`, value: 1 }); E.set(id, { id, topic: q, label: c.label, from, stance }); ev.inst.seed(a.id, c, 5); };
add('r', 'q0'); for (let k = 1; k <= 4; k++) add(`r${k}`, `q${k}`, 'r', 'with'); add('x', 'q5', 'r', 'against'); add('l1', 'q6'); add('l2', 'q7');
s.cat = { entries: E, list() { return [...E.values()]; } };
MEME.hunger.on = false; MEME.front = { ...MEME.front, base: 1, wit: 0, old: 999, young: 0, leader: 0, member: 0 };   // a forefront of one
const w = topics.map((t, i) => i >= 6 ? 1.5 : 1), v = tid => ev.inst.view(a.id, tid);
MEME.frontBy = 'question'; const q = reshape(s, a, topics, w, v);
MEME.frontBy = 'branch'; const b = reshape(s, a, topics, w, v); MEME.frontBy = 'question';
const full = o => topics.map((t, i) => i).filter(i => o[i] / w[i] > 0.5);
ok(full(q).length === 1, `by question: one question at full weight (${full(q).map(i => topics[i].id)})`);
ok(['q0', 'q1', 'q2', 'q3', 'q4'].every(id => full(b).includes(topics.findIndex(t => t.id === id))), `by branch: the story's five questions all at full weight (${full(b).map(i => topics[i].id)})`);
ok(!full(b).includes(5), 'the counter-reading is a story of its own, outside the forefront of one');
ok(!full(b).includes(6) && !full(b).includes(7), 'the lone stories, each heavier than one retelling, lose to the story taken whole');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
