// Factions (src/factions.js; Uri, 22 Oct), each checked on the real code. No model: which beliefs are ideological is set here
// (in a run it's asked inside threadAim: tests/factions/ideal.mjs).
//   node tests/factions/factions.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { factionLook, factionText, fellows, coerce, factionName, noteSaid, factionsKnown } = await import(R + 'factions.js');
const { know } = await import(R + 'ledger.js');
MIND.on = true; MIND.news = true;
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok' : 'XX', name, more); };
const { MEME } = await import('../../src/memes.js');
const { FACTION: FX } = await import('../../src/factions.js'); FX.rally = false;   // (the share gate: rallies, tests/factions/rally.mjs)
const fresh = () => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); while (s.t < 600) s.step(); s.cat = new Catalogue(s); s.lens = 'evidence'; s.ideal = {}; return s; };
const claim = (s, label, by, ideal) => { const e = s.cat.birth({ label, topic: null, newTopic: `${label}?`, value: 0.7, from: null, origin: { kind: 'talk', by, t: s.t } });
  s.ideal[e.id] = ideal; return e; };
const hold = (s, ids, c, w = 6) => { for (const i of ids) s.whisper(i, c.id, w, 'test'); };
const look = s => factionLook(s, { cat: s.cat });
const doubt = (s, c) => ({ id: s.topics.find(t => t.id === c.topic).doubt });
const w = (s, k, c) => s.models.find(m => m.def.id === s.lens).inst.view(k, c.topic).held.find(h => h.root === c.id)?.w || 0;
const days = s => { s.t += s.communalDays * 1440; };

let s = fresh(); const ad = s.agents.filter(a => a.role !== 'child'), need = Math.ceil(MIND.hotShare * ad.length);
console.log(`(${ad.length} adults: a strong thread's share is ${need})`);
const ids = ad.slice(0, need + 1).map(a => a.id), rest = ad.filter(a => !ids.includes(a.id));
const C = claim(s, 'The lord has no right to the mill', ids[0], true), T = claim(s, 'Hild watered the ale', ids[0], false);
const D = claim(s, 'The rent should be halved', ids[0], true);
hold(s, ids, C); hold(s, ids, T); hold(s, ids.slice(0, -1), D); await look(s);
check('not at once: as long as a belief takes to become communal', !(s.factions || []).length);
days(s); hold(s, ids, C, 2); hold(s, ids, T, 2); hold(s, ids.slice(0, -1), D, 2); await look(s);
const f = s.factions.find(x => x.core === C.id);
check('an ideological belief held by a strong thread\'s share, for days, is a faction', !!f && Object.keys(f.members).length === ids.length, f && factionName(s, f));
// (Uri, 25 Oct, the egregore: "a strong branch with members is a faction", not only an ideological belief; memes.js lineage)
check('a matter of the day, held as widely, is one too (lineage)', MEME.lineage.on ? s.factions.some(x => x.core === T.id) : !s.factions.some(x => x.core === T.id));
check('its beliefs: the core and the other ideological ones most members share', f.creed.includes(D.id) && !f.creed.includes(T.id), f.creed.map(c => s.baseClaims.get(c).label).join('; '));
check('a member\'s prompt carries them', /taken as true that: the lord has no right to the mill; the rent should be halved/.test(factionText(s, s.agents[ids[0]])), factionText(s, s.agents[ids[0]]));
check('fellow members are fellows', fellows(s, ids[0], ids[1]) && !fellows(s, ids[0], rest[0].id));

// members: whoever holds it
hold(s, [rest[0].id], C); await look(s);
check('one who comes to hold it is one of them', !!f.members[rest[0].id]);
hold(s, [ids.at(-1)], doubt(s, C), 30); await look(s);
check('one who stops holding it is not', !f.members[ids.at(-1)]);

// the leader: the most involved
for (const c of [C, D, C]) noteSaid(s, s.cat, ids[2], c.id);
f.leader = null; f.q = null; await look(s);
check('the most involved with its beliefs leads', f.leader === ids[2], `led by ${s.agents[f.leader]?.name}`);
check('and it is named after them', factionName(s, f).startsWith(s.agents[ids[2]].name.split(' ')[0]), factionName(s, f));

// steering, by the leader's sway and each member's give (no set amount)
{ const W = claim(s, 'The steward should answer to the village', ids[2], true); hold(s, [ids[2]], W, 10);
  const soft = ids[3], hard = ids[4], sure = ids[5];
  Object.assign(s.dispositions[soft], { credulity: 0.95, loyalty: 0.9 }); Object.assign(s.dispositions[hard], { credulity: 0.05, loyalty: 0.1 }); Object.assign(s.dispositions[sure], { credulity: 0.95, loyalty: 0.9 });
  hold(s, [sure], doubt(s, W), 30);   // (sure of the opposite already)
  await look(s);
  check('the leader\'s own ideological belief is their word to the members', f.word.includes(W.id));
  check('it moves the credulous and loyal more than the doubting', w(s, soft, W) > w(s, hard, W), `${w(s, hard, W).toFixed(2)} vs ${w(s, soft, W).toFixed(2)}`);
  check('and less one who holds a view of their own', w(s, sure, W) < w(s, soft, W), `${w(s, sure, W).toFixed(2)} vs ${w(s, soft, W).toFixed(2)}`);
  // (held weights top out: measure the push itself)
  const push = async () => { let x = 0; const wh = s.whisper.bind(s); s.whisper = (k, c, st, note) => { if (note === 'the leader said so' && k === soft) x += st; return wh(k, c, st, note); }; await look(s); s.whisper = wh; return x; };
  for (const k of Object.keys(f.members).map(Number)) noteSaid(s, s.cat, k, D.id);   // (everyone talks a little)
  const p1 = await push(); for (let i = 0; i < 8; i++) noteSaid(s, s.cat, ids[2], C.id); const p2 = await push();
  check('a leader who does more of the talking sways more', p2 > p1, `${p1.toFixed(2)} → ${p2.toFixed(2)} a look`); }

// the leader convinced they lead astray steps down
hold(s, [ids[2]], { id: f.q.bad }, 30); await look(s);
check('a leader convinced they lead them astray steps down', f.leader !== ids[2] && f.leader != null, `now ${s.agents[f.leader]?.name}`);
const L2 = f.leader; await look(s);   // (the new leader's question)
for (const k of Object.keys(f.members).map(Number).filter(k => k !== L2)) s.whisper(k, f.q.bad, 30, 'test');
await look(s);
check('when most members hold that the leader leads them astray, they depose them', f.leader !== L2, `now ${s.agents[f.leader]?.name}`);
check('a deposing is an event', s.ledger.some(e => e.cause?.faction === f.id && /deposed/.test(e.text)));

// a few who think so break away; others may follow
{ s = fresh(); const ad = s.agents.filter(a => a.role !== 'child'), ids = ad.slice(0, need + 2).map(a => a.id);
  const C = claim(s, 'The church should not take a tithe', ids[0], true); hold(s, ids, C); await look(s); days(s); hold(s, ids, C, 2); await look(s);
  const f = s.factions[0]; s.t += (MIND.fractureGap + 1) * 1440;
  const k = Object.keys(f.members).map(Number).find(x => x !== f.leader); s.whisper(k, f.q.bad, 30, 'test'); await look(s);
  const sp = s.factions.find(x => x.splitFrom === f.id);
  check('one who thinks the leader leads astray, when most don\'t, breaks away with the same belief', !!sp && sp.leader === k && sp.core === f.core);
  const k2 = Object.keys(f.members).map(Number).find(x => x !== f.leader); s.whisper(k2, f.q.bad, 30, 'test'); await look(s);
  check('another who comes to think so follows them', !!sp?.members[k2]); }

// secrecy: each member's own, by character; knowledge: permeable
{ s = fresh(); const ad = s.agents.filter(a => a.role !== 'child'), ids = ad.slice(0, need + 2).map(a => a.id);
  for (const k of ids.slice(0, 3)) Object.assign(s.dispositions[k], { wariness: 1, neuroticism: 1 });
  for (const k of ids.slice(3)) Object.assign(s.dispositions[k], { wariness: 0, neuroticism: 0 });
  const C = claim(s, 'The lord should be driven out', ids[0], true); hold(s, ids, C); await look(s); days(s); hold(s, ids, C, 2); await look(s);
  const f = s.factions[0], q = f.quiet || {};
  check('the wary and anxious keep it quiet more than the steady and open', ids.slice(0, 3).filter(k => q[k]).length >= ids.slice(3).filter(k => q[k]).length, `${ids.slice(0, 3).filter(k => q[k]).length}/3 vs ${ids.slice(3).filter(k => q[k]).length}/${ids.length - 3}`);
  const out = ad.find(a => !f.members[a.id]);
  check('an outsider doesn\'t know of it', !factionsKnown(s, out.id).includes(f));
  check('nor the player', !factionsKnown(s, 'player').includes(f));
  const e = s.ledger.find(x => x.kind === 'faction' && x.cause?.faction === f.id); know(e, out.id, 'heard', s.t, s);
  check('one who hears the news of it knows of it', factionsKnown(s, out.id).includes(f));

  // at bladepoint: held by fear alone
  const L = s.agents[f.leader], z = ad.find(a => !f.members[a.id] && a.role !== 'lord');
  L.hp = 10; z.hp = 3; s.dispositions[z.id].neuroticism = 0.9; s.dispositions[z.id].grievance = 0.1; coerce(s, z.id, L.id); await look(s);
  check('one made to join at bladepoint stays while afraid', f.members[z.id]?.how === 'made to', factionText(s, z));
  L.hp = 2; z.hp = 10; s.dispositions[z.id].neuroticism = 0.1; s.dispositions[z.id].grievance = 0.9; await look(s);
  check('when the fear no longer holds them, they leave', !f.members[z.id]); }

console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
