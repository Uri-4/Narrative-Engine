// Factions (src/factions.js; Uri, 22 Oct), each checked on the real code. No model.
//   node tests/factions/factions.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { FACTION, factionLook, factionText, factionsOf, fellows, coerce, factionName, noteSaid } = await import(R + 'factions.js');
MIND.on = true; MIND.news = false;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const fresh = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence'; s.memeCharge = new Map(); return s; };
const claim = (s, label, by, charge) => { const e = s.cat.birth({ label, topic: null, newTopic: `${label}?`, value: 0.7, from: null, origin: { kind: 'talk', by, t: s.t } });
  s.baseClaims.get(e.id).appeal = null; s.memeCharge.set(e.id, charge); return e; };
const hold = (s, ids, c, w = 6) => { for (const i of ids) s.whisper(i, c.id, w, 'test'); };

let s = fresh(); const ad = s.agents.filter(a => a.role !== 'child'), ids = ad.slice(0, 5).map(a => a.id);
const C = claim(s, 'The miller cheats the village', ids[0], 0.9), D = claim(s, 'The lord takes too much', ids[0], 0.6), M = claim(s, 'The well water is cold', ids[0], 0.2);
hold(s, ids, C); hold(s, ids.slice(0, 4), D); hold(s, ad.slice(0, 6).map(a => a.id), M);
let out = factionLook(s, { cat: s.cat });
const f = s.factions.find(x => x.core === C.id);
check('a charged belief held by enough forms a faction', !!f && Object.keys(f.members).length === 5, f && factionName(s, f));
check('a mild one, held as widely, does not', !s.factions.some(x => x.core === M.id));
check('the creed: the core and what most of them also hold', f.creed.includes(D.id) && f.creed[0] === C.id, f.creed.map(c => s.baseClaims.get(c).label).join('; '));
check('it is an event in the ledger', (s.ledger || []).some(e => e.kind === 'faction' && e.cause?.faction === f.id));
const txt = factionText(s, ad[0]);
check('a member\'s prompt carries what is taken as true among them', /taken as true that: the miller cheats the village; the lord takes too much/.test(txt), txt);
check('fellow members are fellows', fellows(s, ids[0], ids[1]) && !fellows(s, ids[0], ad[10].id));

// temperament: one whom the belief goes against doesn't join of their own accord
const x = ad[6]; s.baseClaims.get(C.id).appeal = { grievance: 1 }; s.dispositions[x.id].grievance = 0.05; hold(s, [x.id], C);
factionLook(s, { cat: s.cat });
check('a content villager does not join a faction of the wronged', !f.members[x.id]);
s.baseClaims.get(C.id).appeal = null;

// a leader (Uri): who talks its memes up most, and leads plots toward its aims; from leadSize members one is needed
const y = ad[7]; hold(s, [y.id], C); factionLook(s, { cat: s.cat });
check('no one has talked it up: too big to go on leaderless, a new believer can\'t join', f.leader == null && !f.members[y.id]);
for (const c of [C, D, C]) noteSaid(s, s.cat, ids[2], c.id);
factionLook(s, { cat: s.cat });
check('the one who talks its memes up most leads, and it grows', f.leader === ids[2] && !!f.members[y.id], `led by ${s.agents[f.leader]?.name}`);
check('and is named after them', factionName(s, f).startsWith(s.agents[f.leader].name.split(' ')[0]), factionName(s, f));
s.t += 4 * 1440;   // (tellings fade)
s.plots = [{ id: 'p9', aim: 'make the miller pay back', from: C.id, members: { [ids[4]]: { part: 'started it', t: s.t } }, t: s.t, status: 'gathering' }];
mindOf(s, ids[4]).goal = { aim: 'make the miller pay back', strength: 0.8, plot: 'p9', t: s.t, group: true };
noteSaid(s, s.cat, ids[4], C.id); factionLook(s, { cat: s.cat });
check('one leading a plot toward its aims, and talking it up, takes over as the first fades', f.leader === ids[4], `led by ${s.agents[f.leader]?.name}`);
s.plots = [];

// cross loyalties: two factions at once
const E = claim(s, 'Hild brews with bad water', ids[1], 0.85); hold(s, [ids[1], ids[2], ad[8].id, ad[9].id], E);
factionLook(s, { cat: s.cat });
check('one person can be in two factions', factionsOf(s, ids[1]).length === 2);

// leaving: no longer holding the core
hold(s, [ids[3]], { id: s.topics.find(t => t.id === C.topic).doubt }, 30);
factionLook(s, { cat: s.cat });
check('one who no longer holds it leaves', !f.members[ids[3]]);

// at bladepoint: made to join; held by fear alone (no timer)
const z = ad[11], L = s.agents[f.leader]; L.hp = 10; z.hp = 3; s.dispositions[z.id].neuroticism = 0.9; s.dispositions[z.id].grievance = 0.1;
coerce(s, z.id, L.id); factionLook(s, { cat: s.cat });
check('one made to join at bladepoint stays while afraid', f.members[z.id]?.how === 'made to', factionText(s, z));
check('and their prompt says so', /made to side with/.test(factionText(s, z)));
L.hp = 2; z.hp = 10; s.dispositions[z.id].neuroticism = 0.1; s.dispositions[z.id].grievance = 0.9; factionLook(s, { cat: s.cat });
check('when the fear no longer holds them (the threatener weak, they steady), they leave', !f.members[z.id]);
const z2 = ad[12]; L.hp = 10; z2.hp = 3; s.dispositions[z2.id].neuroticism = 0.9; coerce(s, z2.id, L.id); hold(s, [z2.id], C); factionLook(s, { cat: s.cat });
check('one forced in who comes to hold it is a member like any other', f.members[z2.id]?.how === 'came to hold it');

// a plot of enough members becomes a faction, its lead leading it
s = fresh(); { const ad = s.agents.filter(a => a.role !== 'child'); const P = claim(s, 'Godwin hoards the tithe', ad[0].id, 0.9);
  s.plots = [{ id: 'p1', aim: "make Godwin open the tithe barn", from: P.id, members: Object.fromEntries(ad.slice(0, 3).map((a, i) => [a.id, { part: i ? 'joined' : 'started it', t: s.t }])), t: s.t, status: 'gathering' }];
  for (const a of ad.slice(0, 3)) mindOf(s, a.id).goal = { aim: s.plots[0].aim, strength: 0.8, plot: 'p1', t: s.t, group: true };
  factionLook(s, { cat: s.cat }); const g = s.factions.find(x => x.plot === 'p1');
  check('a plot of three is a faction, its lead leading', !!g && g.leader === ad[0].id, g && factionName(s, g));
  // the plot ends; those who still hold what started it stay together
  hold(s, ad.slice(0, 3).map(a => a.id), P); s.plots[0].status = 'over'; factionLook(s, { cat: s.cat });
  check('it outlives the plot while they hold what started it', g.status !== 'faded' && Object.keys(g.members).length === 3);
  // and fades when they don't
  for (const a of ad.slice(0, 3)) hold(s, [a.id], { id: s.topics.find(t => t.id === P.topic).doubt }, 40);
  factionLook(s, { cat: s.cat });
  check('and fades when they no longer do', g.status === 'faded'); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
