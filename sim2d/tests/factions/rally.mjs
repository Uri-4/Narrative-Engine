// Factions form by rally (Uri, 25 Oct, approved): one who holds a side firmly is asked, in character, whether to gather those who think
// as they do; the rally is a meme with its question; holding "for" it is membership; a rally no one takes up fades. A stand-in model.
//   node tests/factions/rally.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js'); const { factionLook, FACTION } = await import(R + 'factions.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true; FACTION.recruit = false;   // (the rally question: recruit goals are tests/factions/recruit.mjs)
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence';
const [A, B, C, D] = s.agents.filter(x => x.role === 'farmer' && !x.gone);
const e = s.cat.birth({ label: 'The steward skims the grain', topic: null, newTopic: 'Is the steward honest?', value: 0.7, from: null, origin: { kind: 'talk', by: A.id, t: s.t } });
s.whisper(A.id, e.id, 20); s.whisper(D.id, e.id, 20);
let asked = [];
const stub = async msgs => { const who = msgs[0].content.split(',')[0]; asked.push(who); return { answer: who === A.name ? 'yes' : 'no' }; };
const look = () => factionLook(s, { cat: s.cat, generate: stub });
const out = await look(), f = s.factions.find(x => x.rally);
ok(asked.length >= 1 && !!f && f.leader === A.id, `a firm holder asked in character (${asked.join(', ')}); ${A.name} said yes and leads it`);
ok(!s.factions.some(x => x.rally && x.leader === D.id), 'one who said no raised none');
const yes = s.baseClaims.get(f.rally.for);
ok(!!yes && /stand together/.test(yes.label) && s.cat.entries.get(f.rally.for)?.from === e.id, `the rally is a meme, of the story's line: "${yes?.label}"`);
s.whisper(B.id, f.rally.for, 20); s.whisper(C.id, f.rally.against, 20);
await look();
ok(!!f.members[B.id] && !f.members[C.id], `holding "for" it is membership: ${B.name} in, ${C.name} (against) not`);
// one no one takes up
const e2 = s.cat.birth({ label: 'The well was poisoned', topic: null, newTopic: 'Who poisoned the well?', value: 0.7, from: null, origin: { kind: 'talk', by: D.id, t: s.t } });
s.whisper(D.id, e2.id, 20);
const stub2 = async msgs => ({ answer: msgs[0].content.startsWith(D.name) && /poisoned/.test(msgs[0].content) ? 'yes' : 'no' });
await factionLook(s, { cat: s.cat, generate: stub2 });
const g = s.factions.find(x => x.rally && x.leader === D.id);
ok(!!g, 'a second rally raised');
s.t += FACTION.rallyWait * 1440 + 1; await factionLook(s, { cat: s.cat, generate: stub2 });
ok(g?.status === 'faded' && f.status !== 'faded', `no one took it up in ${FACTION.rallyWait} days: it faded; the first, taken up, lives`);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
