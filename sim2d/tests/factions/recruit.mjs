// Recruit goals (Uri, 26 Oct, approved) in place of the rally question: one whose own goal needs others raises the rally at once;
// their planner is shown the holders of the same side of the story as not with them yet; a yes in the talk is membership. A stand-in model.
//   node tests/factions/recruit.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND, mindOf, planPrompt } = await import(R + 'minds.js');
const { factionLook, FACTION, sideHolders, joinRecruit, recruitFaction } = await import(R + 'factions.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true; FACTION.recruit = true;
const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence';
const [A, B, C, D] = s.agents.filter(x => x.role === 'farmer' && !x.gone);
const e = s.cat.birth({ label: 'The steward skims the grain', topic: null, newTopic: 'Is the steward honest?', value: 0.7, from: null, origin: { kind: 'talk', by: A.id, t: s.t } });
s.whisper(A.id, e.id, 20); s.whisper(B.id, e.id, 20);
let calls = 0; const stub = async () => { calls++; return { answer: 'yes' }; };
// one with a firm view and no goal: no faction (no rally question asked of anyone)
await factionLook(s, { cat: s.cat, generate: stub });
ok(!s.factions.some(f => f.rally) && calls === 0, 'no goal that needs others: no faction, and no rally question asked');
// A's own goal needs others
mindOf(s, A.id).goal = { aim: 'make the steward answer for the grain', group: true, part: 'their own', from: e.id, topic: s.baseClaims.get(e.id).topic, strength: 0.8, t: s.t };
mindOf(s, C.id).goal = { aim: 'make the steward answer for the grain', group: true, part: `persuaded by ${A.name}`, from: e.id, topic: s.baseClaims.get(e.id).topic, strength: 0.8, t: s.t };
await factionLook(s, { cat: s.cat, generate: stub });
const f = s.factions.find(x => x.rally);
ok(!!f && f.leader === A.id && calls === 0 && s.factions.filter(x => x.rally).length === 1, `${A.name}'s own goal raised one faction at once, with no ask; one persuaded raised none`);
ok(recruitFaction(s, mindOf(s, A.id).goal) === f, 'the goal carries it');
const shown = sideHolders(s, f, s.agents.filter(x => x.id !== A.id).map(x => x.id));
ok(shown.includes(B.id) && !shown.includes(D.id), `holders of the side are shown to the recruiter (${B.name}), others not (${D.name})`);
mindOf(s, A.id).goal.step = null;
const pp = planPrompt(s, A.id)[0].content.split('\n').find(l => /not with you/.test(l)) || '';
ok(pp.includes(B.name) && !pp.includes(D.name), `the planner sees them as not with you yet: "${pp.slice(0, 90)}"`);
joinRecruit(s, f, B.id, A);
await factionLook(s, { cat: s.cat, generate: stub });
ok(!!f.members[B.id] && !f.members[D.id], `a yes is membership: ${B.name} in, ${D.name} not`);
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
