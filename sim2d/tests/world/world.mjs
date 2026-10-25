// Mechanical checks of the world version (no LLM): node tests/world/world.mjs
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
import { MIND, DEEDS, mindOf } from '../../src/minds.js';
import { WORLD, createWorld } from '../../src/world/world.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
MIND.on = true; WORLD.on = true;
const make = (opts = {}) => { const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s, opts); while (s.t < 8 * 60) s.step(); return s; };
const run = (s, minutes) => { for (let i = 0; i < minutes; i++) s.step(); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const adults = s => s.agents.filter(a => !a.gone && a.role !== 'child');
const place = (a, at) => { a.inside = null; a.x = a.px = at.x; a.y = a.py = at.y; };
// a quiet corner for a creature test: the hogs calm and off in the trees' edge, the test's people there with them
const isolate = s => { s.creatures.forEach((c, i) => { c.state = 'roam'; c.foe = null; c.x = c.px = 30 + i * 0; c.y = c.py = 30; c.goal = c.home = 0; }); };
const spot = { x: 2, y: 23 };   // the open grass in the south-west corner

console.log('setup');
{ const s = make();
  check('creatures from the data', s.creatures.filter(c => c.kind === 'boar').length === WORLD.start.boar);
  check('a stranger at the tavern', s.agents[s.strangerId]?.role === 'stranger');
  check('the planner can name the kind', MIND.targets(s).includes('the wild hogs'));
  check('the deeds are offered', ['hunt', 'attack', 'drive_out'].every(k => DEEDS[k])); }

console.log('creatures: attacked, surrounded, allies');
{ const s = make(), [a, b, far] = s.creatures, v = adults(s)[0];
  isolate(s); s.creatures.forEach(c => { c.x = c.px = spot.x; c.y = c.py = spot.y; c.home = c.goal = spot.y * s.map.W + spot.x; });
  b.x = spot.x + 2; far.x = far.px = 30; far.y = far.py = 23; far.home = far.goal = 23 * s.map.W + 30; s.creatures[3].dead = true;
  for (const o of adults(s)) if (o !== v && !o.inside) place(o, { x: 20, y: 11 });
  place(v, a); v.hp = 30; v.fight = a; for (let i = 0; i < 10 && a.state !== 'angry'; i++) s.step();
  check('struck, it turns on the one who struck it', a.state === 'angry' && a.foe === v);
  check('and the herd nearby comes', b.state === 'angry');
  check('...but not one far off', s.creatures[2].state !== 'angry' || dist(s.creatures[2], a) <= WORLD.kinds.boar.rouse); }
{ const s = make(), c = s.creatures[0], vs = adults(s).slice(0, 3);
  isolate(s); c.x = c.px = spot.x + 3; c.y = c.py = spot.y - 2;
  vs.forEach((v, i) => place(v, { x: c.x + Math.cos(i * 2.1), y: c.y + Math.sin(i * 2.1) }));   // on all sides
  vs.forEach(v => { v.busy = 2; });   // (they stand there: at a faster MOVE.pace they walked off within the minute)
  run(s, 1);
  check('surrounded by three, it turns', c.state === 'angry'); }
{ const s = make(), c = s.creatures[0], [v] = adults(s);
  isolate(s); c.x = c.px = spot.x + 3; c.y = c.py = spot.y - 2;
  for (const o of adults(s)) if (!o.inside) place(o, { x: 20, y: 11 });
  place(v, { x: c.x + 4, y: c.y }); run(s, 1);
  check('one person passing at a distance: left alone', c.state === 'roam'); }

console.log('a hunt (a deed, for any goal)');
{ const s = make(), [lead, m1, m2] = adults(s);
  s.plots = [{ id: 'p1', aim: 'rid Ashwick of the wild hogs', status: 'gathering', members: { [lead.id]: { part: 'started it' }, [m1.id]: { part: 'joined' }, [m2.id]: { part: 'joined' } } }];
  for (const x of [lead, m1, m2]) { mindOf(s, x.id).goal = { aim: 'rid Ashwick of the wild hogs', strength: 0.8, plot: 'p1', t: s.t }; Object.assign(s.dispositions[x.id], { grievance: 0.8, neuroticism: 0.2 }); x.hp = 30; }
  const st = { move: 'hunt', deed: true, kind: 'the wild hogs', person: null, text: 'hunt the hogs', t: s.t, status: 'open' };
  mindOf(s, lead.id).goal.step = st; DEEDS.hunt.begin(s, lead.id, st);
  check('the party is the leader and those of their plot about', lead.act?.party.length === 3);
  let ended = null; for (let i = 0; i < 6 * 60 && !ended; i++) { s.step(); if (st.status === 'done') ended = st.result; }
  const e = s.ledger.filter(x => x.kind === 'hunt').at(-1);
  check('the hunt ends, with a result', !!ended, ended);
  check('...in the ledger, as what happened, for the goal behind it', e?.cause?.aim === 'rid Ashwick of the wild hogs', e?.text);
  check('hogs died, or the hunters were hurt (they fight back)', s.creatures.some(c => c.dead) || [lead, m1, m2].some(x => x.hp < 30)); }

{ // many hunts: one rarely takes the whole herd, and most hunters come home (w5/w6: 3 of 4 hogs in one hunt; 3 of 4 hunters dead)
  const kills = [], dead = []; let told1 = true, sample = '';
  for (let seed = 1; seed <= 8; seed++) {
    const s = new Sim({ seed, scenario: LORE_RICH }); s.world = createWorld(s); while (s.t < 12 * 60) s.step();
    const P = adults(s).slice(0, 4), [lead] = P;
    s.plots = [{ id: 'p1', aim: 'rid Ashwick of the wild hogs', status: 'gathering', members: Object.fromEntries(P.map((x, i) => [x.id, { part: i ? 'joined' : 'started it' }])) }];
    for (const x of P) { mindOf(s, x.id).goal = { aim: 'rid Ashwick of the wild hogs', strength: 0.8, plot: 'p1', t: s.t }; Object.assign(s.dispositions[x.id], { grievance: 0.8, neuroticism: 0.2 }); }
    const st = { move: 'hunt', deed: true, kind: 'the wild hogs', person: null, text: 'hunt', t: s.t, status: 'open' };
    mindOf(s, lead.id).goal.step = st; DEEDS.hunt.begin(s, lead.id, st);
    for (let i = 0; i < 7 * 60 && st.status !== 'done'; i++) s.step();
    kills.push(s.creatures.filter(c => c.dead).length); dead.push(P.filter(x => x.gone).length);
    const told = s.ledger.filter(e => e.kind === 'hunt' || (e.kind === 'death' && /on a hunt/.test(e.text))).map(e => e.text).join(' | ');
    for (const x of P.filter(x => x.gone)) { told1 &&= told.includes(x.name); if (!sample && x.gone) sample = told; }
  }
  check('8 hunts: none takes the whole herd', kills.every(n => n < WORLD.start.boar), kills.join(' '));
  // (Uri, 25 Oct: hunters dying "should influence future hunt planning", not be tuned away) who fell is told with the hunt, so the
  // planners who hear of it weigh it; the deaths are shown, not checked
  check(`...and who fell on a hunt is told with it (dead per hunt: ${dead.join(' ')})`, told1, sample.slice(0, 300)); }

console.log('attack: a killing, and the kin');
{ const s = make(), A = adults(s), lead = A[0], victim = A.find(a => a.family !== lead.family && A.some(k => k !== a && k.family === a.family));
  lead.hp = 40; victim.hp = 3;
  for (const k of s.agents.filter(k => k.family === victim.family)) { Object.assign(s.dispositions[k.id], { grievance: 0.9, neuroticism: 0.1 }); }
  mindOf(s, lead.id).goal = { aim: `make ${victim.name} pay`, strength: 0.9, t: s.t };
  const st = { move: 'attack', deed: true, person: victim.id, text: 'attack them', t: s.t, status: 'open' };
  mindOf(s, lead.id).goal.step = st; place(lead, victim.inside ? { x: victim.inside.door % s.map.W, y: (victim.inside.door / s.map.W) | 0 } : victim);
  DEEDS.attack.begin(s, lead.id, st);
  for (let i = 0; i < 4 * 60 && st.status !== 'done'; i++) s.step();
  const death = s.ledger.find(x => x.kind === 'death');
  check('the attack ends', st.status === 'done', st.result);
  if (victim.gone) {
    check('a death is in the ledger', !!death, death?.text);
    const avengers = s.agents.filter(k => !k.gone && k.family === victim.family && mindOf(s, k.id).goal?.target === lead.name);
    check('bold kin mean to make the killer answer for it', avengers.length > 0, avengers.map(k => k.name).join(', '));
  } else console.log('     (the victim lived: ' + st.result + ')'); }

console.log('drive someone out');
{ const s = make(), A = adults(s), lead = A[0], stranger = s.agents[s.strangerId], mates = A.slice(1, 4);
  s.plots = [{ id: 'p1', aim: 'be rid of the stranger', status: 'gathering', members: Object.fromEntries([lead, ...mates].map((x, i) => [x.id, { part: i ? 'joined' : 'started it' }])) }];
  for (const x of [lead, ...mates]) mindOf(s, x.id).goal = { aim: 'be rid of the stranger', strength: 0.8, plot: 'p1', t: s.t };
  const st = { move: 'drive_out', deed: true, person: stranger.id, text: 'drive the stranger out', t: s.t, status: 'open' };
  mindOf(s, lead.id).goal.step = st; DEEDS.drive_out.begin(s, lead.id, st);
  for (let i = 0; i < 10 * 60 && !stranger.gone; i++) s.step();
  check('four of them drive the stranger out: they walk off and are gone', stranger.gone === 'driven out', st.result);
  check('a goal-level entry', s.ledger.some(x => x.kind === 'drive_out' && x.level === 'goal')); }

console.log('people: births, growing up');
{ const P = WORLD.population, was = P.conceivePerDay; P.conceivePerDay = 48; const s = make(), n0 = s.agents.length;
  run(s, 24 * 60); const expecting = s.agents.filter(a => a.pregnant).length;
  check('a married couple at home conceives (a wife young enough and fed)', expecting > 0, expecting);
  check('...and no child yet: a pregnancy runs its days', s.agents.length === n0);
  run(s, (P.pregnancyDays + 1) * 24 * 60); P.conceivePerDay = was;
  check('households with a man and a woman have children', s.agents.length > n0, s.agents.length - n0);
  const child = s.agents.at(-1);
  check('a child takes after both parents, with its own beliefs empty', child.role === 'child' && s.dispositions[child.id] && s.models[0].inst.view(child.id, s.topics[0].id).dominant == null);
  check('aging: a newborn is 0 and a year older every yearDays', child.age === 0);
  child.age = P.grownAge - 1; child.yearDay = P.yearDays - 1; run(s, 24 * 60);
  check('and grows up at grownAge', child.role === 'farmer' && child.age === P.grownAge, child.age); }

console.log('the governor: too much load brings sickness; too few people bring raiders');
{ const s = make({ load: () => 10000 }); run(s, 8 * 24 * 60);
  check('sickness comes after days over budget', (s.population.plagues || 0) >= 1);
  check('...and the whole village knows (a goal-level entry, in the setting)', s.ledger.some(x => x.kind === 'sickness'));
  const sickDead = s.ledger.filter(x => x.kind === 'death' && /sickness/.test(x.text)).length;
  check('some die of it', sickDead > 0, sickDead);
  check('...but no more than its cap each time, and not again within the week', sickDead <= WORLD.population.maxDeaths * s.population.plagues && s.population.plagues <= 2, `${s.population.plagues} sicknesses`); }
{ const s = make(); for (const a of adults(s).slice(0, adults(s).length - Math.floor(adults(s).length * WORLD.population.minAdults) + 1)) s.removeAgent(a.id, 'dead');   // (below minAdults of the start)
  const before = s.agents.length; run(s, 50 * 60);
  const raiders = s.agents.slice(before).filter(a => a.family === 'Seafarer');
  check('raiders come when the village is too small', raiders.length >= WORLD.population.raid[0], raiders.length);
  check('each has their own temperament', new Set(raiders.map(a => JSON.stringify(s.dispositions[a.id]))).size === raiders.length);
  check('those who live through the first day stay and settle, or move on, by their character', raiders.every(a => a.gone || (a.role === 'farmer' && !a.raider)), raiders.map(a => `${a.name.split(' ')[0]} ${a.gone || a.role}`).join(', '));
  const empty = s.map.buildings.filter(b => b.kind === 'house' && !s.agents.some(o => !o.gone && o.home === b && !o.raider && o.family !== 'Seafarer'));
  check('...in an empty house, if there is one', !empty.length || raiders.some(a => !a.gone && a.home.kind === 'house'), `${empty.length} empty`); }

console.log('a long run without the LLM keeps going');
{ const s = make(); let crash = null;
  try { run(s, 20 * 24 * 60); } catch (e) { crash = e; }
  check('20 days, no crash', !crash, crash?.stack?.split('\n').slice(0, 3).join(' | '));
  const live = s.agents.filter(a => !a.gone).length;
  console.log(`     after 20 days: ${live} people, ${s.creatures.filter(c => !c.dead).length} hogs, ${(s.ledger || []).length} ledger entries, ${s.population.born} born, ${s.deaths || 0} died, ${s.population.raids || 0} raids`); }
console.log('driven out (t2: the lord, driven out, went to find Aldred for his talk step and talked with him)');
{ const s = make(), w = s.agents.find(a => a.role === 'lord'), by = s.agents.find(a => a.role === 'farmer');
  w.seek = { target: by.id, until: s.t + 1440 }; s.world.expel(w, by); const t0 = s.t;
  for (let i = 0; i < 300 && !w.gone; i++) s.step();
  check('the lord leaves, his talk step dropped', w.gone === 'driven out' && s.t - t0 < 120, `${s.t - t0} min`); }
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
