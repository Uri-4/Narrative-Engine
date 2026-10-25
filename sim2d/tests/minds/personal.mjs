// Personal goals (Uri, 25 Oct, approved, his own): a villager may take up a goal from a meme held firmly, however few share it, asked
// in character; the aim theirs, or none; needing others, a plot. ASK-AT-THRESHOLD (flagged). A stand-in model.  node tests/minds/personal.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND, mindOf, personalLook } = await import(R + 'minds.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence';
const [A, B, C] = s.agents.filter(x => x.role === 'farmer' && !x.gone), smith = s.agents.find(x => x.role === 'smith');
for (const x of [A, B, C]) s.dispositions[x.id] = { ...s.dispositions[x.id], grievance: 0.9 };
const e = s.cat.birth({ label: `${smith.name} cheats at the scales`, topic: null, newTopic: 'Is the smith honest?', value: 0.7, from: null, origin: { kind: 'talk', by: A.id, t: s.t } });
const e2 = s.cat.birth({ label: 'The mill pond is fouled', topic: null, newTopic: 'Is the pond fouled?', value: 0.7, from: null, origin: { kind: 'talk', by: B.id, t: s.t } });
s.whisper(A.id, e.id, 30); s.whisper(B.id, e2.id, 30); s.whisper(C.id, e.id, 30);
const sf = first => smith.name.split(' ')[0];
let calls = 0;
const stub = async m => { calls++; const c = m[0].content;
  return c.startsWith(A.name) ? { aim: `make ${sf()} pay back what he cheated`, needs_others: false }
    : c.startsWith(B.name) ? { aim: 'none', needs_others: false } : { aim: `drive ${sf()} out of Ashwick`, needs_others: true }; };
const out = await personalLook(s, { cat: s.cat, generate: stub });
ok(calls >= 3, `asked in character, each their own (${calls} calls), with no share gate (one or two hold each)`);
ok(/pay back/.test(mindOf(s, A.id).goal?.aim || '') && !mindOf(s, A.id).goal.plot, `a goal of their own, alone: "${mindOf(s, A.id).goal?.aim}"`);
ok(!mindOf(s, B.id).goal, '"none": no goal');
ok(/drive/.test(mindOf(s, C.id).goal?.aim || '') && !!mindOf(s, C.id).goal.plot, `one that needs others: a plot (${mindOf(s, C.id).goal?.plot})`);
calls = 0; await personalLook(s, { cat: s.cat, generate: stub });
ok(calls === 0, 'not asked again of the same view');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
