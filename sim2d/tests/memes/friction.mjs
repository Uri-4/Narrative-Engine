// Friction (memes.js lineage; Uri, 25 Oct, approved): two who hold one story on opposite sides raise it more between them; a harm's
// counter-reading is born into its line. No outcome forced.   node tests/memes/friction.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, reshape } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence';
const t1 = { id: 'q1', label: 'Did Beorn steal?' }, t2 = { id: 'q2', label: 'Is the well bad?' }; s.topics.push(t1, t2);
const st = s.addClaim({ id: 'st', topic: 'q1', label: 'Beorn stole the grain', value: 1 }), co = s.addClaim({ id: 'co', topic: 'q1', label: 'Beorn is wronged by liars', value: -1 }), wl = s.addClaim({ id: 'wl', topic: 'q2', label: 'The well is bad', value: 1 });
s.cat = { entries: new Map([['st', { id: 'st', topic: 'q1', label: st.label }], ['co', { id: 'co', topic: 'q1', label: co.label, from: 'st', stance: 'against' }], ['wl', { id: 'wl', topic: 'q2', label: wl.label }]]), list() { return [...this.entries.values()]; } };
const ev = s.models.find(m => m.def.id === 'evidence'), [a, b, c] = s.agents.filter(x => x.role === 'farmer' && !x.gone);
ev.inst.seed(a.id, st, 5); ev.inst.seed(a.id, wl, 5); ev.inst.seed(b.id, co, 5); ev.inst.seed(c.id, st, 5);
const topics = [t1, t2], w = [1, 1], v = id => tid => ev.inst.view(id, tid);
MEME.hunger.on = false; MEME.cap.on = false;   // (the size cap, memes.js, is its own test: tests/memes/cap.mjs)
const vsOpp = reshape(s, a, topics, w, v(a.id), v(b.id), b.id), vsSame = reshape(s, a, topics, w, v(a.id), v(c.id), c.id);
ok(vsOpp[0] / vsOpp[1] > vsSame[0] / vsSame[1], `with one on the other side, the contested story comes up more: ${(vsOpp[0] / vsOpp[1]).toFixed(2)} against ${(vsSame[0] / vsSame[1]).toFixed(2)} with one on the same side`);
MEME.lineage.on = false; const off = reshape(s, a, topics, w, v(a.id), v(b.id), b.id); MEME.lineage.on = true;
ok(off[0] / off[1] === vsSame[0] / vsSame[1], 'lineage off: no friction');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
