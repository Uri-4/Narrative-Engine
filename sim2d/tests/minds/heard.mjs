// Who told you what (src/heard.js, 26 Oct): every belief a villager takes in is kept with whom it came from and how (the unvoiced
// exchange, voiced talk, what they saw), fading; from it, the story behind a belief and who seems to hold as they do. No model.
//   node tests/minds/heard.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { HEARD, heardOf, seemWith, seemAgainst, storyOf, heardCounts } = await import(R + 'heard.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence';
const [a, b, c, d] = s.agents.filter(x => x.role === 'farmer' && !x.gone).map(x => x.id);
const t = { id: 'th', label: 'Who took the seed corn?' }; s.topics.push(t);
const yes = s.addClaim({ id: 'hy', topic: 'th', label: 'Brand took the seed corn', value: 1 });
const no = s.addClaim({ id: 'hn', topic: 'th', label: 'No one took the seed corn', value: -1 });
s.cat ||= { entries: new Map() }; for (const x of [yes, no]) s.cat.entries.set(x.id, { id: x.id, family: x.id, label: x.label });
s.t = 600;
// voiced: told by a named speaker
s.whisper(a, 'hy', 1, 'heard said', b);
s.t += 120; s.whisper(a, 'hy', 1, 'heard said', c);
s.t += 60; s.whisper(a, 'hn', 0.3, 'heard said', d);
ok(heardOf(s, a, 'th').length === 3, 'three tellings kept, each with its teller');
ok(heardOf(s, a, 'th')[0].from === b && heardOf(s, a, 'th')[0].how === 'heard said', 'the first: from b, said aloud');
// the unvoiced exchange: the speaker's own story, passed in sim.step, is kept too
const before = heardCounts(s).math;
for (let i = 0; i < 2000 && heardCounts(s).math === before; i++) s.step();
ok(heardCounts(s).math > before, 'the unvoiced exchange is kept (counted as math)');
// recognition: from what each told them, not from what everyone truly holds
const w = seemWith(s, a, 'hy').map(x => x.id), o = seemAgainst(s, a, 'hy').map(x => x.id);
ok(w.includes(b) && w.includes(c) && !w.includes(d), 'those who told them the same seem to hold as they do');
ok(o.includes(d), 'the one who told them otherwise seems to hold otherwise');
// it can be wrong: d changes their mind, but a hasn't heard it from them since
for (let i = 0; i < 5; i++) s.whisper(d, 'hy', 3, 'saw it');
ok(seemAgainst(s, a, 'hy').some(x => x.id === d), 'd changed their mind; a still thinks d holds otherwise (learned, not known)');
// it fades
s.t += HEARD.days * 1440 + 1;
ok(!seemWith(s, a, 'hy').some(x => x.id === b), `after ${HEARD.days} days without renewal, b is no longer counted as with them`);
// a shared deed is kept while it lasts
(s.plots ||= []).push({ id: 'p9', status: 'live', topic: 'th', from: 'hy', members: { [a]: { part: 'started it', t: s.t }, [b]: { part: 'joined', t: s.t } } });
ok(seemWith(s, a, 'hy').some(x => x.id === b && x.how === 'in a plot with you'), 'in a plot together: with them, from the deed');
// the story behind a belief, in prose
s.whisper(c, 'hy', 1, 'saw it');   // (the story keeps what has faded from recognition: it is how they came to it)
const st = storyOf(s, a, 'hy');
ok(typeof st === 'string' && st.includes(s.agents[b].name.split(' ')[0]) && !/\n|- /.test(st), `the story names who told it, in prose: "${st}"`);
ok(storyOf(s, c, 'hy').includes('saw'), `what they saw is said as seen: "${storyOf(s, c, 'hy')}"`);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
