// Factions (src/factions.js; Uri, 22 Oct), each checked on the real code. No model.
//   node tests/factions/factions.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { FACTION, factionLook, factionText, factionsOf, fellows, coerce, factionName } = await import(R + 'factions.js');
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

// a leader: from leadSize members one is needed; with no one good enough it neither grows nor raises plots
FACTION.leadAt = 0.99; f.leader = null; const y = ad[7]; hold(s, [y.id], C); factionLook(s, { cat: s.cat });
check('too big to go on leaderless: a new believer can\'t join', !f.members[y.id] && f.leader == null);
FACTION.leadAt = 0.3; factionLook(s, { cat: s.cat });
check('with a leader, it grows', f.leader != null && !!f.members[y.id], `led by ${s.agents[f.leader]?.name}`);
check('and is named after them', factionName(s, f).startsWith(s.agents[f.leader].name.split(' ')[0]), factionName(s, f));
FACTION.leadAt = 0.45;

// cross loyalties: two factions at once
const E = claim(s, 'Hild brews with bad water', ids[1], 0.85); hold(s, [ids[1], ids[2], ad[8].id, ad[9].id], E);
factionLook(s, { cat: s.cat });
check('one person can be in two factions', factionsOf(s, ids[1]).length === 2);

// leaving: no longer holding the core
hold(s, [ids[3]], { id: s.topics.find(t => t.id === C.topic).doubt }, 30);
factionLook(s, { cat: s.cat });
check('one who no longer holds it leaves', !f.members[ids[3]]);

// at bladepoint: made to join, stays a while whatever they hold
const z = ad[11]; coerce(s, z.id, f.leader); factionLook(s, { cat: s.cat });
check('one made to join at bladepoint stays', f.members[z.id]?.how === 'made to', factionText(s, z));
check('and their prompt says so', /made to side with/.test(factionText(s, z)));
s.t += (FACTION.coercedDays + 1) * 1440; factionLook(s, { cat: s.cat });
check('after a while, not holding it, they leave', !f.members[z.id]);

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
