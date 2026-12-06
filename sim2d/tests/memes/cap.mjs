// The size cap (memes.js MEME.cap; Uri, 6 Dec, his own): a story born on the first day stops being raised in talk once 15% of the
// grown village hold it, forever; the second day's at 45%, the third's at 60%, later 65%. Held is not undone; one whose own
// goal is on its question still raises it. No LLM.   node tests/memes/cap.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, reshape, capOf } = await import(R + 'memes.js'); const { mindOf } = await import(R + 'minds.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence'; MEME.hunger.on = false;
const t1 = { id: 'q1', label: 'Did Beorn steal?' }, t2 = { id: 'q2', label: 'Is the well bad?' }; s.topics.push(t1, t2);
const st = s.addClaim({ id: 'st', topic: 'q1', label: 'Beorn stole the grain', value: 1 }), wl = s.addClaim({ id: 'wl', topic: 'q2', label: 'The well is bad', value: 1 });
const E = (id, topic, label, t) => ({ id, topic, label, origin: { t } });
s.cat = { entries: new Map([['st', E('st', 'q1', st.label, 100)], ['wl', E('wl', 'q2', wl.label, 100)]]), list() { return [...this.entries.values()]; } };
const ev = s.models.find(m => m.def.id === 'evidence'), grown = s.agents.filter(x => !x.gone && x.role !== 'child'), [a] = grown;
const topics = [t1, t2], w = [1, 1], v = id => tid => ev.inst.view(id, tid), fresh = () => { s._shares = null; return reshape(s, a, topics, w, v(a.id)); };
ev.inst.seed(a.id, st, 5); ev.inst.seed(a.id, wl, 5);
const few = Math.floor(0.1 * grown.length); for (const x of grown.slice(1, few)) ev.inst.seed(x.id, st, 5);
let r = fresh(); ok(r[0] > 0 && r[1] > 0, `a first-day story held by under 15%: still raised (${r[0].toFixed(2)})`);
for (const x of grown.slice(1, Math.ceil(0.2 * grown.length))) ev.inst.seed(x.id, st, 5);
r = fresh(); ok(r[0] === 0 && r[1] > 0, `held by a fifth: raised no more; the small story still is (${r[0]} / ${r[1].toFixed(2)})`);
ok(ev.inst.view(grown[2].id, 'q1').dominant === 'st', 'and those who hold it still hold it');
s.cat.entries.get('st').origin.t = 1440 + 100; r = fresh(); ok(r[0] > 0, 'the same story born on the second day: under its 45%, still raised');
ok(capOf(s, 'st') === 0.45 && (s.cat.entries.get('st').origin.t = 2 * 1440, capOf(s, 'st')) === 0.6 && (s.cat.entries.get('st').origin.t = 9 * 1440, capOf(s, 'st')) === 0.65, 'caps by the day born: 45%, 60%, then 65%');
s.cat.entries.get('st').origin.t = 100; mindOf(s, a.id).goal = { aim: 'make Beorn answer', topic: 'q1', t: s.t };
r = fresh(); ok(r[0] > 0, 'over its cap, but their own goal is on it: they still raise it');
mindOf(s, a.id).goal = null; MEME.cap.on = false; r = fresh(); ok(r[0] > 0, 'cap off: raised as before');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
