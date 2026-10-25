// One story or two, each holder's own judgement (MEME.ownJudge, a TEST for Uri's review, 26 Oct): a villager holding two versions is
// asked once, in their own temperament, and pools them by their answer; communal counts those who take their main view as the story.
// A stand-in model here.   node tests/memes/ownjudge.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, judgeOwn, sameTo } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MEME.ownJudge = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.lens = 'evidence'; s.cat = { entries: new Map() };
const t = { id: 'tt', label: 'Are the tallies right?' }; s.topics.push(t);
const a = s.addClaim({ id: 'ta', topic: 'tt', label: 'The tallies are causing trouble', value: 1 }), b = s.addClaim({ id: 'tb', topic: 'tt', label: 'Tallies cause a stir in Ashwick', value: 1 });
const r = s.addClaim({ id: 'tr', topic: 'tt', label: 'The tallies are right', value: -1 });
const ev = s.models.find(m => m.def.id === 'evidence'), [lump, split] = s.agents.filter(x => x.role === 'farmer' && !x.gone).map(x => x.id);
for (const i of [lump, split]) { ev.inst.seed(i, a, 1); ev.inst.seed(i, b, 1); ev.inst.seed(i, r, 1.3); }
ok(ev.inst.view(lump, 'tt').dominant === 'tr' && s.sameAsk?.size >= 3, `not yet asked: the louder rival leads, and they're to be asked (${s.sameAsk?.size} pairs)`);
let asked = 0;
ev.inst.view(split, 'tt');   // (their pairs come up when their view is taken)
const stub = async msgs => { asked++; const c = msgs[0].content; return { answer: c.startsWith(s.agents[lump].name) && /causing trouble/.test(c) && /stir/.test(c) ? 'same' : 'different' }; };
await judgeOwn(s, stub, () => 'steady');
ok(asked >= 2 && sameTo(s, lump, 'ta', 'tb') && !sameTo(s, split, 'ta', 'tb'), `asked once each (${asked} calls): one takes them as one story, one as two`);
ok(['ta', 'tb'].includes(ev.inst.view(lump, 'tt').dominant), `for the one: the story told two ways leads (${ev.inst.view(lump, 'tt').dominant})`);
ok(ev.inst.view(split, 'tt').dominant === 'tr', `for the other: still rivals, the louder leads (${ev.inst.view(split, 'tt').dominant})`);
await judgeOwn(s, stub, () => 'steady'); const again = asked;
ok(again === asked, 'not asked twice');
MEME.ownJudge = false;
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
