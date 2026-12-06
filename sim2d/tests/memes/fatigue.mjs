// Fatigue (memes.js MEME.fatigue; Uri, 6 Dec, his own): a story raised again and again with nothing coming of it tires; a goal
// taken up from it, or a deed done for it, starts it over. No LLM.   node tests/memes/fatigue.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, reshape, noteYield, fatigueOf } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence'; MEME.hunger.on = false; MEME.cap.on = false;
const t1 = { id: 'q1', label: 'Did Beorn steal?' }, t2 = { id: 'q2', label: 'Is the well bad?' }; s.topics.push(t1, t2);
const st = s.addClaim({ id: 'st', topic: 'q1', label: 'Beorn stole the grain', value: 1 }), wl = s.addClaim({ id: 'wl', topic: 'q2', label: 'The well is bad', value: 1 });
s.cat = { entries: new Map([['st', { id: 'st', topic: 'q1', label: st.label, origin: { t: 0 } }], ['st2', { id: 'st2', topic: 'q1', label: 'Beorn stole twice', from: 'st', origin: { t: 9 } }], ['wl', { id: 'wl', topic: 'q2', label: wl.label, origin: { t: 0 } }]]), list() { return [...this.entries.values()]; } };
const ev = s.models.find(m => m.def.id === 'evidence'), [a] = s.agents.filter(x => !x.gone && x.role !== 'child');
ev.inst.seed(a.id, st, 5); ev.inst.seed(a.id, wl, 5);
const r = () => { const x = reshape(s, a, [t1, t2], [1, 1], tid => ev.inst.view(a.id, tid)); return x[0] / x[1]; };
const fresh = r(); s.famQuiet = { st: 40 };
ok(Math.abs(r() / fresh - 0.5) < 1e-9, `raised ${MEME.fatigue.half} times for nothing: half the pull (${(r() / fresh).toFixed(2)})`);
s.famQuiet = { st: 1000 }; ok(Math.abs(r() / fresh - MEME.fatigue.floor) < 1e-9, 'never below the floor: it can come back');
noteYield(s, 'st2'); ok(s.famQuiet.st === 0 && Math.abs(r() / fresh - 1) < 1e-9, 'a goal from one of its versions: the whole story starts over');
s.famQuiet = { st: 1000 }; MEME.fatigue.on = false; ok(fatigueOf(s, 'st') === 1, 'fatigue off: no effect');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
