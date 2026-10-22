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
const look = s => factionLook(s, { cat: s.cat });
const belief = s => (s.factions || []).filter(f => !f.standing);
const doubt = (s, c) => ({ id: s.topics.find(t => t.id === c.topic).doubt });

let s = fresh(); const ad = s.agents.filter(a => a.role !== 'child'), need = Math.max(FACTION.min, Math.ceil(FACTION.minShare * ad.length));
console.log(`(${ad.length} adults: a faction needs ${need})`);
const ids = ad.filter(a => !['lord', 'steward', 'priest'].includes(a.role)).slice(0, 7).map(a => a.id);   // (not those in power: an event with the lord in it is setting-level, tier 2)
const rest = ad.filter(a => !ids.includes(a.id) && a.role !== 'lord');   // (7 hold the core; S below is held by one fewer than needed)

const C = claim(s, 'The miller cheats the village', ids[0], 0.9), D = claim(s, 'The lord takes too much', ids[0], 0.6), M = claim(s, 'The well water is cold', ids[0], 0.2);
const T = claim(s, 'Hild watered the ale last night', ids[0], 0.9);   // (a passing matter: held, then dropped within the days)
const S = claim(s, 'The smith is hiding something', ids[0], 0.9);
hold(s, ids, C); hold(s, ids.slice(0, 6), D); hold(s, ids, M); hold(s, ids, T); hold(s, rest.slice(6, 6 + need - 1).map(a => a.id), S);
await look(s);
check('not on the first day: a faction is a lasting matter', !belief(s).length);
const L0 = s.agents.find(a => a.role === 'lord'), lm = s.factions.find(f => f.standing);
check('the lord\'s men stand from the start, the lord leading', !!lm && lm.leader === L0.id && lm.status === 'live', `${lm && Object.keys(lm.members).length} sworn`);
for (const i of ids) s.whisper(i, doubt(s, T).id, 30, 'test');   // (they let the ale talk go)
s.t += FACTION.days * 1440; hold(s, ids, C, 2); hold(s, ids.slice(0, 6), D, 2); await look(s);
const f = s.factions.find(x => x.core === C.id);
check('a charged belief held by a fifth of the village for days forms a faction', !!f && Object.keys(f.members).length === ids.length, f && factionName(s, f));
check('a passing matter, held as widely and as charged but let go, does not', !s.factions.some(x => x.core === T.id));
check('nor a mild belief', !s.factions.some(x => x.core === M.id));
check('nor one held by one fewer than a fifth', !s.factions.some(x => x.core === S.id));
check('the creed: the core and what most of them also hold (charged)', f.creed[0] === C.id && f.creed.includes(D.id) && !f.creed.includes(M.id), f.creed.map(c => s.baseClaims.get(c).label).join('; '));
check('it is an event in the ledger', (s.ledger || []).some(e => e.kind === 'faction' && e.cause?.faction === f.id));
const txt = factionText(s, s.agents[ids[0]]);
check('a member\'s prompt carries what is taken as true among them', /taken as true that: the miller cheats the village; the lord takes too much/.test(txt), txt);
{ const { world } = await import(R + 'births.js'), { factionsKnown } = await import(R + 'factions.js');
  check('the lord\'s men are setting lore, known to all from the start', /How things stand, as everyone knows: .*leads the lord's men/.test(world(s)), world(s).split('How things stand')[1]);
  check('a new faction is not in the setting until widely known', !/miller cheats/.test(world(s).split('What everyone knows')[1] || ''));
  check('its members know of it; one outside who hasn\'t heard does not', factionsKnown(s, ids[0]).includes(f) && !factionsKnown(s, rest[8].id).includes(f));
  check('nor does the player, until they hear of it', !factionsKnown(s, 'you').includes(f)); }
check('fellow members are fellows', fellows(s, ids[0], ids[1]) && !fellows(s, ids[0], rest[8].id));

// temperament: one whom the belief goes against doesn't join of their own accord
const x = rest[0]; s.baseClaims.get(C.id).appeal = { grievance: 1 }; s.dispositions[x.id].grievance = 0.05; hold(s, [x.id], C);
await look(s);
check('a content villager does not join a faction of the wronged', !f.members[x.id]);
s.baseClaims.get(C.id).appeal = null;

// a leader (Uri): who talks its memes up most, and leads plots toward its aims; from leadSize members one is needed
const y = rest[1]; hold(s, [y.id], C); await look(s);
check('no one has talked it up: too big to go on leaderless, a new believer can\'t join', f.leader == null && !f.members[y.id]);
for (const c of [C, D, C]) noteSaid(s, s.cat, ids[2], c.id);
await look(s);
check('the one who talks its memes up most leads, and it grows', f.leader === ids[2] && !!f.members[y.id], `led by ${s.agents[f.leader]?.name}`);
check('and is named after them', factionName(s, f).startsWith(s.agents[f.leader].name.split(' ')[0]), factionName(s, f));
check('a leader brings the question of whether they lead well', !!f.q && f.q.leader === ids[2]);
s.t += 4 * 1440;   // (tellings fade)
s.plots = [{ id: 'p9', aim: 'make the miller pay back', from: C.id, members: { [ids[4]]: { part: 'started it', t: s.t } }, t: s.t, status: 'gathering' }];
mindOf(s, ids[4]).goal = { aim: 'make the miller pay back', strength: 0.8, plot: 'p9', t: s.t, group: true };
noteSaid(s, s.cat, ids[4], C.id); await look(s);
check('one leading a plot toward its aims, and talking it up, takes over as the first fades', f.leader === ids[4], `led by ${s.agents[f.leader]?.name}`);

// the leader's word (Uri): a charged belief of the leader's, pressed on members, sticking more in the credulous and loyal
{ const W = claim(s, 'The steward is the miller\'s cousin', ids[4], 0.8); hold(s, [ids[4]], W, 10);
  const soft = ids[5], hard = ids[6]; Object.assign(s.dispositions[soft], { credulity: 0.95, loyalty: 0.9 }); Object.assign(s.dispositions[hard], { credulity: 0.05, loyalty: 0.1 });
  const w = k => (lensOf => lensOf.inst.view(k, W.topic).held.find(h => h.root === W.id)?.w || 0)(s.models.find(m => m.def.id === s.lens));
  await look(s);
  check('the leader\'s own charged belief is their word to the members', f.word.includes(W.id));
  check('it sticks more in the credulous and loyal', w(soft) > w(hard), `${w(hard).toFixed(2)} vs ${w(soft).toFixed(2)}`);
  check('and the prompt says so', /tells you that the steward is the miller's cousin/.test(factionText(s, s.agents[soft])), factionText(s, s.agents[soft])); }

// splitting, as plots split: the plot comes to nothing; a member who comes to think the leader leads astray breaks away
s.plots[0].status = 'over'; s.plots[0].ended = { t: s.t + 1, how: 'came to nothing', met: false }; s.t += 10;
const r1 = ids[1], r2 = ids[3];
hold(s, [r1], { id: f.q.bad }, 12); await look(s);
const sp = s.factions.find(x => x.splitFrom === f.id);
check('one who comes to hold that the leader leads them astray breaks away, leading a splinter', !!sp && sp.leader === r1 && !f.members[r1] && sp.core === f.core, sp && factionName(s, sp));
check('a breaking away is an event', (s.ledger || []).some(e => e.cause?.faction === f.id && e.cause.what === 'split'));
hold(s, [r2], { id: f.q.bad }, 12); await look(s);
check('another who comes to think so follows them', !!sp?.members[r2] && !f.members[r2]);
check('the splinter, more than one, lives', sp?.status !== 'faded');
s.plots = [];

// cross loyalties: two factions at once
const E = claim(s, 'The priest serves the lord, not God', ids[5], 0.85); hold(s, [ids[5], ids[6], rest[2].id, rest[3].id], E);
await look(s);
s.t += FACTION.days * 1440; hold(s, [ids[5], ids[6], rest[2].id, rest[3].id], E, 2); await look(s);
check('one person can be in two factions', factionsOf(s, ids[5]).filter(x => !x.standing).length === 2, factionsOf(s, ids[5]).map(x => x.id).join(','));

// leaving: no longer holding the core
hold(s, [ids[0]], doubt(s, C), 30); await look(s);
check('one who no longer holds it leaves', !f.members[ids[0]]);

// at bladepoint: made to join; held by fear alone (no timer)
const z = rest[4], L = s.agents[f.leader]; L.hp = 10; z.hp = 3; s.dispositions[z.id].neuroticism = 0.9; s.dispositions[z.id].grievance = 0.1;
coerce(s, z.id, L.id); await look(s);
check('one made to join at bladepoint stays while afraid', f.members[z.id]?.how === 'made to', factionText(s, z));
check('and their prompt says so', /made to side with/.test(factionText(s, z)));
L.hp = 2; z.hp = 10; s.dispositions[z.id].neuroticism = 0.1; s.dispositions[z.id].grievance = 0.9; await look(s);
check('when the fear no longer holds them (the threatener weak, they steady), they leave', !f.members[z.id]);
const z2 = rest[5]; L.hp = 10; z2.hp = 3; s.dispositions[z2.id].neuroticism = 0.9; coerce(s, z2.id, L.id); hold(s, [z2.id], C); await look(s);
check('one forced in who comes to hold it is a member like any other', f.members[z2.id]?.how === 'came to hold it');

// permeable: a faction turned on someone in power is secret; its members keep it, and it can slip
s = fresh(); { const ad = s.agents.filter(a => a.role !== 'child'), L = s.agents.find(a => a.role === 'lord'); MIND.news = true;
  const ins = ad.filter(a => a.role !== 'lord' && a.role !== 'steward').slice(0, 6).map(a => a.id);
  const K = claim(s, `${L.name.split(' ')[0]} must be brought down`, ins[0], 0.95);
  hold(s, ins, K); await look(s); s.t += FACTION.days * 1440; hold(s, ins, K, 2); await look(s);
  const g = s.factions.find(x => x.core === K.id);
  check('a faction turned against the lord is secret', !!g && g.secret, g && factionName(s, g));
  const e = s.ledger.find(x => x.kind === 'faction' && x.cause?.faction === g?.id);
  check('only its members know of it', !!e && Object.keys(e.known).every(k => g.members[k]));
  check('each keeps it as a secret', ins.every(k => Object.values(s.secrets?.[k] || {}).some(x => x.entry === e.id)));
  const { factionsKnown } = await import(R + 'factions.js'), { slips } = await import(R + 'minds.js'), out = ad.find(a => !g.members[a.id] && a.role !== 'lord');
  check('an outsider doesn\'t know of it', !factionsKnown(s, out.id).includes(g));
  slips(s, { a: ins[1], b: out.id, candidates: [{ by: ins[1], claim: e.claim }] });
  check('let slip in talk, the listener knows of it', factionsKnown(s, out.id).includes(g));
  MIND.news = false; }

// a plot grown as big as a faction becomes one, its lead leading it; a small plot doesn't
s = fresh(); { const ad = s.agents.filter(a => a.role !== 'child'); const P = claim(s, 'Godwin hoards the tithe', ad[0].id, 0.9);
  const plot = (id, n) => ({ id, aim: "make Godwin open the tithe barn", from: P.id, members: Object.fromEntries(ad.slice(0, n).map((a, i) => [a.id, { part: i ? 'joined' : 'started it', t: s.t }])), t: s.t, status: 'gathering' });
  s.plots = [plot('p1', 3)]; await look(s); s.t += FACTION.days * 1440; await look(s);
  check('a day-to-day plot of three is no faction', !s.factions.some(x => x.plot === 'p1'));
  s.plots = [plot('p2', need)]; for (const a of ad.slice(0, need)) mindOf(s, a.id).goal = { aim: s.plots[0].aim, strength: 0.8, plot: 'p2', t: s.t, group: true };
  await look(s); s.t += FACTION.days * 1440; await look(s); const g = s.factions.find(x => x.plot === 'p2');
  check('a plot grown to a fifth of the village is a faction, its lead leading', !!g && g.leader === ad[0].id, g && factionName(s, g));
  hold(s, ad.slice(0, need).map(a => a.id), P); s.plots[0].status = 'over'; await look(s);
  check('it outlives the plot while they hold what started it', g.status !== 'faded' && Object.keys(g.members).length === need);
  for (const a of ad.slice(0, need)) hold(s, [a.id], doubt(s, P), 40);
  await look(s);
  check('and fades when they no longer do', g.status === 'faded'); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
