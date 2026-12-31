// The world version (16 Oct): bodies, creatures, deeds and a living population, on top of the belief and minds layers.
// Everything specific is data in WORLD below (the setting's to choose: the wild hogs and the stranger are examples, the
// user's note, 16 Oct). The engine only knows general things:
//   bodies    people and creatures have health; they can be hurt, can die
//   creatures a kind has numbers, a temper (what provokes it: being attacked, surrounded, cornered), allies (attack one,
//             rouse those near), where it roams and forages, how it breeds
//   allies    people too: kin and those in a plot with you come to your side when you're attacked, if they have the nerve
//   deeds     moves beyond talk, offered to the planner for any goal (minds.js DEEDS): attack someone, hunt a kind, drive
//             someone out of the village. Carried out in the world, reported to the ledger as what happened.
//   people    births, children growing up; deaths by violence or sickness; a stranger; raiders who come and settle
//   governor  the village's size answers to the LLM's load: too many calls a day for too long, and sickness comes;
//             too few people, and raiders come up the road and some stay
// PLACEHOLDER numbers and words throughout: the designer's call.
import { MIND, DEEDS, deedDone, nudge, mindOf, standingOf, setGoal as setGoalFor, remember, spreadEvent, when } from '../minds.js';
import { record, know } from '../ledger.js';
import { makeRng, hashSeed } from '../rng.js';
import { LLM } from '../llm.js';
import { MIN_PER_DAY, householdWord, MOVE } from '../village.js';
import { makeDispositions } from '../dispositions.js';

export const WORLD = {
  on: false,
  aggression: 1,   // creatures' temper, 0-3 (the user, 17 Oct, a dial in Settings; --aggression): how readily they turn on people
                   // (surrounded, cornered), how long they stay angry, how soon they break off; above 1 they may charge
                   // unprovoked, at 0 only a blow sets them off. PLACEHOLDER
  kinds: {
    boar: { one: 'wild hog', many: 'wild hogs', also: ['hog', 'hogs', 'boar', 'boars', 'pig', 'pigs', 'swine', 'pests'], hp: 12,   // (also: what villagers call them, for minds.js entitiesOf)
      speed: 0.2, damage: [1, 4], reach: 1.3,   // (hp 8: four hunters killed 2 in minutes, w2)
      temper: { surrounded: 3, cornered: true },   // also always: attacked
      rouse: 8,            // tiles: attacking (or angering) one brings the others this near
      calm: 90,            // minutes an angry one stays angry without being struck
      flee: 0.3,           // runs at this share of health
      hitAndRun: 0.3,      // after landing a blow, the chance it breaks off and makes for the trees (a boar charges, gores, runs)
      // speed 0.2 tiles a minute: at 0.1, setting off home in time left no time to forage (1 raid in 6 days, w7); 0.2 ≈ 2 raids a day
      forage: 'fields', forageHours: [20, 5],   // by night (home before the farmers come out at 6) it goes for the crops; by day it beds down at the trees
      wary: 3,             // tiles: keeps away from people unless angry (it takes a hunt, or bad luck, to corner one)
      spoil: 120,          // minutes in the fields before it's a ruined patch (news)
      breed: { everyDays: 5, max: 9 },
      comeBack: { afterDays: 4, count: 3 },   // gone from these parts, more come out of the woods after a while (w2: hunted out on day 1, never back)
      run: 0.8,            // tiles a minute when it runs unhurt, slower as it's wounded (people walk 0.5: at 0.18, w6, no hog that broke away ever got away; at 0.8 flat, none was ever killed)
      scatter: 20,         // tiles: one of them killed, the rest this near break and run (w5: one hunt killed 3 of 4 on day 1, the herd fought to the last)
      hide: 12,            // hours a hog that ran home lies low in the thicket, past finding
      gang: 2 },           // at most this many of them on one person
  },
  start: { boar: 4 },
  people: { hp: 10, damage: [1, 3], reach: 1.3, flee: 0.5, rally: 7, burial: 9 },
  // Bodies (Uri, 14 Dec: "make a body a thing that decomposes over one day"). The first thing in the world besides people and
  // creatures that can be acted on. NOTE (Uri): other forms of object physics come later (things made, carried, broken, hidden,
  // spoiled); bodies are the first, and the rest should follow the same shape: a thing lies somewhere, decays or lasts, and the
  // deeds the physics allows can be done to it. What anyone means by doing them is theirs.
  bodies: { on: true, lasts: 1440, meat: 8 },   // lasts: sim minutes until only bones are left (gone); meat: cuts from a fresh body, fewer as it rots. PLACEHOLDERS   // burial: the hour the morning after a death when the village buries them and all learn of it (null: by gossip only; the user, 17 Oct: deaths never reached the setting). PLACEHOLDER   // flee: run at half health (0.35: hogs killed 3 on day 1 of w3)   // rally: tiles from which kin and plot-mates come
  deeds: {
    hunt:      { text: 'hunt {kind} with whoever will come', target: 'kind', party: 4, hours: 5 },
    attack:    { text: 'attack {person}, with whoever is with you', target: 'person', harms: true, party: 3, hours: 4 },
    drive_out: { text: 'drive {person} out of Ashwick, with enough people behind you', target: 'person', harms: true, party: 4, hours: 6 },
  },
  stranger: { name: 'Wilfrith', family: 'Wanderer', public: 'a stranger who came up the eastern road a week ago and lodges at the alehouse',
    private: 'You fled the market town owing money to a hard man, and you have told no one here your real name.' },
  population: {
    // (Uri, 24 Oct: "pregnancies 5 days", "make sure the village doesn't fill with babies", "30 game days per year") a couple at home
    // together conceives, by the wife's age (fertile to 30, none past bearUntil) and her house's food (a hungry house rarely); the
    // child comes pregnancyDays later; she conceives again birthGap days after. PLACEHOLDERS
    conceivePerDay: 0.5,   // a day at home together, young and fed
    hungryFertility: 0.25,
    pregnancyDays: 5,
    yearDays: 30,          // game days a year: everyone ages; a child grows up at grownAge
    grownAge: 16,
    oldAge: { from: 50, at50: 0.01, doubling: 6 },   // a year's chance of dying of old age: 1% at 50, doubling every 6 years (5% at 64, 21% at 76)
    bearUntil: 45,         // the wife's age (PLACEHOLDER)
    birthGap: 5,           // days after a birth before a mother conceives again PLACEHOLDER
    growDays: 14,          // a child born here is grown after this many days
    budget: 400,           // LLM calls per sim day the machine can bear (~250 on the 4-day runs without the world; 300-800 a day
                           // with it, w8-w11: at 260, sickness came every run and on w11 took 8 of 31)
    over: 1.5, overDays: 2,   // sickness comes after this many days running above budget × over
    catch: 0.05, sickDays: 3, deathPerDay: 0.12,   // catch: per talk with someone sick (0.12 swept the village, w11)
    maxDeaths: 3,          // a sickness takes at most this many; the rest recover
    sickCooldown: 7,       // days before another can come
    minAdults: 0.25,       // fewer present than this share of the adults at the start, and raiders come (Uri, 24 Oct: "only occasionally, below 25 percent"; was 0.75; was 12 flat: a village
                           // chosen at 8 adults was raided at once and every 6 days, 4-6 at a time, the user, 17 Oct)
    raid: [0.25, 0.375], raidDays: 1, raidCooldown: 20,   // (cooldown was 6)
    raiders: { guard: 2.5, nightCamp: true },   // how a band behaves while it raids (the user, 17 Oct: raider walk logic): by day it
                           // goes house to house taking food, and fights whoever stands within this many tiles of the door it's at, or
                           // strikes at them; by night it camps by the road it came in on. PLACEHOLDER   // raid: the band, as a share of the adults at the start (16 adults: 4-6)
  },
};
const RAIDER_NAMES = ['Ulf', 'Thorkell', 'Gunnhild', 'Ketil', 'Sweyn', 'Ragna', 'Halfdan', 'Orm', 'Toki', 'Asa', 'Bjorn', 'Sigrid', 'Hakon', 'Thyra', 'Eirik', 'Ingrid', 'Gorm', 'Astrid', 'Knut', 'Freydis'];
const BOY = ['Aelfric', 'Beorhtnoth', 'Cynric', 'Eadwig', 'Leofstan', 'Wulfhere', 'Oswy', 'Sigebert'];
const GIRL = ['Aethelburh', 'Cwenhild', 'Eadwynn', 'Leofgifu', 'Wilburh', 'Osthryth', 'Hrothwyn', 'Sunngifu'];

// ── setup
export function createWorld(sim, opts = {}) {
  const rng = makeRng(hashSeed(sim.seed, 'world'));
  const map = sim.map, W = map.W;
  const tileOf = o => Math.round(o.y) * W + Math.round(o.x);
  const xy = i => ({ x: i % W, y: (i / W) | 0 });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const present = () => sim.agents.filter(a => !a.gone);
  const outside = () => present().filter(a => !a.inside);
  const nameOf = b => b.kind ? `a ${WORLD.kinds[b.kind].one}` : b.name;
  const exits = [...map.tiles].map((c, i) => i).filter(i => { const { x, y } = xy(i); return map.passable(i) && (x === 0 || y === 0 || x === W - 1 || y === map.H - 1); });
  // where creatures bed down: open ground beside the trees, well away from any door (beside a house, a family stepping out
  // together "surrounded" a hog at 7:28 on day 0)
  const doors = map.buildings.map(b => xy(b.door));
  const treeEdge = [...map.tiles].map((c, i) => i).filter(i => { const p = xy(i);
    return map.passable(i) && !map.fieldTiles.includes(i) && map.tiles[i] !== '=' && p.x > 0 && p.y > 0 && p.x < W - 1 && p.y < map.H - 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.at(p.x + dx, p.y + dy) === 'T') && doors.every(d => dist(d, p) >= 6) && map.fieldTiles.every(f => dist(xy(f), p) >= 3); });   // (nor right by the crops, where the farmers work all day)
  if (!treeEdge.length) throw new Error('world: nowhere for creatures to bed down on this map');
  sim.creatures = [];
  sim.population = { load: [], over: 0, sick: {}, lastRaid: -1e9, born: 0 };

  // people get bodies; children born at the start grow up over the first weeks
  for (const a of sim.agents) { a.hp ??= WORLD.people.hp; if (a.role === 'child') a.grownAt ??= sim.t + (5 + rng.int(30)) * MIN_PER_DAY; }

  function spawn(kind, at) {
    const k = WORLD.kinds[kind];
    const c = { id: `c${sim.creatures.length}`, kind, hp: k.hp, x: at % W, y: (at / W) | 0, px: at % W, py: (at / W) | 0, home: at, state: 'roam', goal: at, spoiled: 0 };
    sim.creatures.push(c);
    return c;
  }
  for (const [kind, n] of Object.entries(WORLD.start)) for (let i = 0; i < n; i++) spawn(kind, rng.pick(treeEdge));

  // the stranger: someone the village doesn't know, to suspect, question, or be rid of
  if (WORLD.stranger) {
    const tavern = map.buildings.find(b => b.kind === 'tavern'), s = WORLD.stranger, d = xy(tavern.door);
    const a = sim.addAgent({ name: `${s.name} ${s.family}`, family: s.family, role: 'stranger', home: tavern, workTile: map.well, sex: 'm',
      x: d.x, y: d.y, inside: tavern, enter: tavern, shirt: '#444', hair: '#222', skin: '#e2b792', hp: WORLD.people.hp, lore: { public: s.public, private: s.private } });   // (skin: Anglo-Saxon, as the villagers: village.js SKIN)
    sim.strangerId = a.id;
  }

  // ── the deeds the planner may choose (minds.js), carried out here
  for (const [name, d] of Object.entries(WORLD.deeds)) DEEDS[name] = { ...d, begin: (s, id, st) => begin(name, id, st) };
  MIND.targetAlso = t => Object.values(WORLD.kinds).find(k => `the ${k.many}` === t)?.also || [];   // (the names they go by: minds.js entitiesOf)
  MIND.creatureTargets = s => Object.keys(WORLD.kinds).filter(k => s.creatures.some(c => c.kind === k && !c.dead)).map(k => `the ${WORLD.kinds[k].many}`);
  // a body lying somewhere (not hidden) can be named as what a step is aimed at: "the body of Osric the priest"
  MIND.bodyTargets = s => (s.bodies || []).filter(b => !b.hidden).map(b => b.label);
  MIND.targets = s => [...MIND.creatureTargets(s), ...MIND.bodyTargets(s)];
  // what can be done to a body: the physics carries it out; why is the doer's. (Offered only while a body lies about: minds.js movesNow)
  if (WORLD.bodies.on) Object.assign(DEEDS, {
    eat_body: { text: 'butcher and eat from {body}, and take the flesh home', target: 'body', begin: (s, id, st) => onBody('eat', id, st) },
    bury_body: { text: 'bury {body}', target: 'body', begin: (s, id, st) => onBody('bury', id, st) },
    hide_body: { text: 'carry off {body} and hide it where no one will find it', target: 'body', begin: (s, id, st) => onBody('hide', id, st) },
  });

  // the party for a deed: the doer, and those of their plotline who are about (awake, not busy with a deed of their own)
  function party(id, n) {
    const g = mindOf(sim, id).goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
    const mates = plot ? Object.keys(plot.members).map(Number).filter(k => k !== id && !sim.agents[k].gone && !sim.agents[k].act) : [];
    return [id, ...mates.sort((a, b) => dist(sim.agents[a], sim.agents[id]) - dist(sim.agents[b], sim.agents[id])).slice(0, n - 1)];
  }
  function begin(name, id, st) {
    const d = WORLD.deeds[name];
    let kind = st.kind ? Object.keys(WORLD.kinds).find(k => `the ${WORLD.kinds[k].many}` === st.kind) : null;
    // (6 Nov, run g6/a-g1-s5: "gather Werburh, Eadburh and Wigmund to hunt Hild" was read as a hunt with a person for its quarry, and
    // the sim fell over at its end) a hunt is of a kind of creature: the one about, or none and no hunt
    if (d.target === 'kind' && !kind) { kind = Object.keys(WORLD.kinds).find(k => sim.creatures.some(c => c.kind === k && !c.dead)); if (!kind) return; }
    const act = { deed: name, lead: id, target: st.person, kind, until: sim.t + d.hours * 60, party: party(id, d.party), kills: 0, started: sim.t, fought: new Set() };
    for (const k of act.party) { sim.agents[k].act = act; sim.agents[k].wasOn = act; }   // (wasOn: who fled from it and died is still told with it)
  }
  function endAct(act, result, text, extra = {}) {
    for (const k of act.party) { const a = sim.agents[k]; if (a.act === act) { a.act = null; if (a.steer?.key !== 'flee') a.steer = null; a.fight = null; } }   // (a hurt leader keeps running: w10, Hild and Sigeric were killed a minute after their hunts ended)
    const saw = witnessesAt(sim.agents[act.lead]).filter(k => !act.party.includes(k) && k !== act.target);
    return deedDone(sim, act.lead, { result, text, did: act.party.filter(k => !sim.agents[k].gone || k === act.lead), to: act.target != null ? [act.target] : [], saw, ...extra });
  }
  // those of the party killed on it, but the one the text is already about
  const fallenText = (act, but) => { const f = (act.fallen || []).filter(k => k !== but).map(k => sim.agents[k].name); return f.length ? `; ${f.join(' and ')} ${f.length > 1 ? 'were' : 'was'} killed on it` : ''; };
  const witnessesAt = (a, r = 6) => present().filter(o => a.inside ? o.inside === a.inside : !o.inside && dist(o, a) <= r).map(o => o.id);

  // ── bodies
  let player = null;   // the stranger you walk as (the lab sets it): not a villager, but creatures can fight them
  function hurt(target, by, n) {
    target.hp -= n;
    if (target === player) { player.hurtAt = sim.t; if (player.hp <= 0) { player.down = true; for (const c of sim.creatures) if (c.foe === player) { c.state = 'roam'; c.foe = null; } } return; }
    if (target.kind) {   // a creature struck is angered, and rouses its kind
      anger(target, by);
      if (target.hp <= 0) return die(target, by);
      if (target.hp <= WORLD.kinds[target.kind].flee * WORLD.kinds[target.kind].hp) target.state = 'flee';
      return;
    }
    if (target.hp <= 0) return die(target, by);
    // a person struck fights back if they have the nerve, else runs for home; their side comes if near and bold
    const d = sim.dispositions[target.id];
    // (against a creature, only with someone else near: alone in the fields, you run; the hogs died out in a day of field
    // fights on a no-LLM run when every bold farmer stood alone)
    const company = outside().filter(o => o !== target && o.role !== 'child' && dist(o, target) <= WORLD.people.rally).length;
    // badly hurt, you run, even mid-fight (w6 tests: Wulfstan fought on at 3 health and two hogs killed him)
    if (target.hp <= WORLD.people.flee * WORLD.people.hp) target.fight = null;
    else if (!target.fight) target.fight = bold(target.id) && (!by.kind || company >= 1 || target.act) ? by : null;
    if (!target.fight) flee(target);
    rally(target, by);
  }
  const bold = id => { const d = sim.dispositions[id]; return (d.grievance + (1 - d.neuroticism) + (1 - d.loyalty) * 0.5) / 2.5 > 0.42; };
  function flee(a) { a.fight = null; a.steer = { key: 'flee', building: a.home }; a.fleeUntil = sim.t + 60; if (a.act && a.act.lead !== a.id) { a.act.party = a.act.party.filter(k => k !== a.id); a.act = null; } }
  function rally(a, foe) {
    const g = mindOf(sim, a.id).goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
    for (const o of outside()) {
      if (o === a || o === foe || o.fight || dist(o, a) > WORLD.people.rally) continue;
      const side = o.family === a.family || (plot && plot.members[o.id]);
      if (side && bold(o.id) && o.role !== 'child') { o.fight = foe; o.steer = { key: `help${a.id}`, tile: tileOf(a) }; }
    }
  }
  function die(b, by) {
    const cause = typeof by === 'string' ? by : null; if (cause) by = null;   // (a cause, not a killer: 'hunger', food.js)
    const killer = by && !by.kind && by !== player ? by : null, what = by?.kind ? `${WORLD.kinds[by.kind].many}` : by?.name;
    if (b.kind) {
      b.dead = true; b.diedAt = sim.t;
      sim.onKill?.(b, by === player ? 'player' : killer);   // (goods.js: its meat)
      if (by === player) {   // the stranger killed one: village news, from whoever saw it
        const saw = witnessesAt(b, 8), text = `The stranger in the blue cloak killed a ${WORLD.kinds[b.kind].one}`;
        if (saw.length) { const e = record(sim, { kind: 'kill', level: 'step', text, who: [], by: ['player'], known: Object.fromEntries(saw.map(k => [k, 'saw it'])) });
          if (sim.cat && MIND.news) { const c2 = sim.cat.birth({ label: text, topic: null, newTopic: 'What does the stranger want in Ashwick?', value: 0.7, from: null,
            origin: { kind: 'event', t: sim.t, by: saw[0], with: saw[0], move: 'kill' } }); e.claim = c2.id; for (const i of saw) sim.whisper(i, c2.id, MIND.newsSelf, 'saw it'); } }
      }
      if (killer?.act) killer.act.kills++;
      const left = sim.creatures.filter(c => c.kind === b.kind && !c.dead).length;
      if (WORLD.kinds[b.kind].scatter) for (const c of sim.creatures) if (c.kind === b.kind && !c.dead && dist(c, b) <= WORLD.kinds[b.kind].scatter) { c.state = 'flee'; c.foe = null; }
      if (!left) record(sim, { kind: 'end of a kind', level: 'goal', text: `The last of the ${WORLD.kinds[b.kind].many} near Ashwick was killed${killer ? ` by ${killer.name}` : ''}`,
        who: killer ? [killer.id] : [], known: Object.fromEntries(witnessesAt(b, 8).map(k => [k, 'saw it'])) });
      return;
    }
    if (WORLD.bodies.on) (sim.bodies ||= []).push({ of: b.id, name: b.name, label: `the body of ${b.name}`, x: b.x, y: b.y, inside: b.inside || null,
      shirt: b.shirt, hair: b.hair, skin: b.skin, at: sim.t, eaten: 0 });
    sim.removeAgent(b.id, 'dead');
    for (const o of sim.agents) if (o.fight === b) o.fight = null;
    // (Uri, 25 Oct: hunters dying "should influence future hunt planning") who fell on a deed is told with it: in the deed's news, the
    // memories of those who went, and the death's own news, where the planner reads what has happened; whether they hunt again is theirs
    // (the trace: Wynflaed, hurt, fled the hunt and was killed by the hogs; w10: Hild and Sigeric a minute after their hunts ended)
    const was = b.act || (b.wasOn && sim.t <= b.wasOn.until + 60 ? b.wasOn : null);
    const on = was?.deed === 'hunt' ? `, on a hunt${was.lead === b.id ? ' they led' : ` led by ${sim.agents[was.lead].name}`}` : '';
    if (was) (was.fallen ||= []).push(b.id);
    // a deed whose leader fell is over (seed-24 test hunt: Aldred died leading it and it never ended)
    if (b.act?.lead === b.id) endAct(b.act, 'the leader fell', `${b.name} fell, and the rest gave it up${fallenText(b.act, b.id)}`);
    const text = by?.kind ? `${b.name} was killed by the ${what}${on}` : by ? `${b.name} was killed by ${by.name}` : cause === 'hunger' ? `${b.name} starved` : cause === 'old age' ? `${b.name} died of old age` : `${b.name} died of the sickness`;
    const saw = witnessesAt(b, 8), kin = sim.agents.filter(o => !o.gone && o.family === b.family).map(o => o.id), told = MIND.kinHear ? kin : [];
    const e = record(sim, { kind: 'death', level: 'goal', text, who: [b.id, ...(killer ? [killer.id] : [])], ...(by === player ? { by: ['player'] } : {}),
      known: { ...Object.fromEntries(told.map(k => [k, 'heard'])), ...Object.fromEntries(saw.map(k => [k, 'saw it'])), ...(killer ? { [killer.id]: 'did it' } : {}) } });
    sim.deaths = (sim.deaths || 0) + 1;
    // kin are nudged: what someone in their place might want; whether they mean to is theirs (the user, 19 Oct)
    if (killer) for (const k of kin) if (sim.agents[k].role !== 'child')
      nudge(sim, k, { aim: `make ${killer.name} answer for killing ${b.name}`, why: `${text}, and ${b.name.split(' ')[0]} was your kin`, event: true, group: true });
    if (sim.cat && MIND.news) {
      const c = sim.cat.birth({ label: text, topic: null, newTopic: by ? `Why was ${b.name.split(' ')[0]} killed?` : cause === 'hunger' ? `Who will starve next?` : `Who will the sickness take next?`, value: 0.7, from: null,
        origin: { kind: 'event', t: sim.t, by: killer?.id ?? saw.find(k => k !== b.id) ?? kin[0] ?? b.id, with: b.id, move: 'death' } });   // (told first by whoever saw it)
      e.claim = c.id;
      for (const k of Object.keys(e.known)) sim.whisper(+k, c.id, MIND.newsSelf, e.known[k].how);
    }
  }
  // the morning after, the dead are buried: every adult there learns of it (and holds the news), so a death is common
  // knowledge, in the setting, rather than left to gossip that never got round (17 Oct)
  function burials(t) {
    const h = WORLD.people.burial;
    if (h == null || t % MIN_PER_DAY !== h * 60) return;
    for (const e of sim.ledger || []) {
      if (e.kind !== 'death' || e.buried || t - e.t < 6 * 60) continue;   // (died in the small hours: buried the next day)
      e.buried = true;
      if (sim.bodies) sim.bodies = sim.bodies.filter(b => b.hidden || !e.who?.includes(b.of));   // (the village buries a body still lying where it fell; one hidden away, it can't)
      // (a killing's news names the killer: the burial shows the death, not who did it, so no rumour is handed out with it)
      const killing = / was killed by /.test(e.text);
      for (const a of present()) if (a.role !== 'child' && know(e, a.id, 'at the burial', t) && e.claim && !killing) sim.whisper(a.id, e.claim, MIND.newsWitness ?? 1, 'at the burial');
    }
  }
  // bodies: rot away over WORLD.bodies.lasts; the village's burial (above) takes any still lying where they fell
  function bodies(t) {
    for (const b of sim.bodies || []) if (!b.gone && t - b.at >= WORLD.bodies.lasts) b.gone = 'rotted away';
    if (sim.bodies?.some(b => b.gone)) sim.bodies = sim.bodies.filter(b => !b.gone);
  }
  const bodyAge = b => Math.min(1, (sim.t - b.at) / WORLD.bodies.lasts);
  const rot = b => { const f = bodyAge(b); return f < 0.25 ? 'fresh' : f < 0.6 ? 'rotting' : 'little more than bones'; };
  function onBody(what, id, st) {
    const a = sim.agents[id], name = a.name;
    const b = (sim.bodies || []).find(x => x.label === st.kind) || (sim.bodies || []).find(x => st.kind && st.kind.includes(x.name.split(' ')[0]))
      || (sim.bodies?.length === 1 ? sim.bodies[0] : null);
    if (!b || (b.hidden && b.hidden !== id)) return deedDone(sim, id, { text: `${name} went to find ${st.kind || 'the body'}, but it was not there`, saw: [], result: 'not there' });
    a.steer = { key: `body${b.of}`, tile: { x: Math.round(b.x), y: Math.round(b.y) } };   // (they go there; the deed is done now, as the other deeds are. PLACEHOLDER: done on arrival)
    const saw = [...new Set([...witnessesAt(b, 8), ...witnessesAt(a, 6)])].filter(k => k !== id && sim.agents[k].role !== 'child');
    const state = rot(b);
    if (what === 'eat') {
      const cuts = Math.max(0, Math.round(WORLD.bodies.meat * (1 - bodyAge(b)) - b.eaten));
      b.eaten += cuts; if (cuts && sim.gainMeat) sim.gainMeat(id, cuts);
      if (b.eaten >= WORLD.bodies.meat * 0.75 || !cuts) b.gone = 'eaten';
      deedDone(sim, id, { text: `${name} butchered the body of ${b.name}, ${state}, and took ${cuts ? `${cuts} cuts of its flesh` : 'nothing worth eating'}`, saw, result: cuts ? 'ate' : 'nothing left' });
    } else if (what === 'bury') {
      b.gone = 'buried';
      deedDone(sim, id, { text: `${name} buried the body of ${b.name}`, saw, result: 'buried' });
    } else {
      b.hidden = id; b.x = a.x; b.y = a.y;
      deedDone(sim, id, { text: `${name} carried off the body of ${b.name} and hid it`, saw, result: saw.length ? 'seen' : 'unseen' });
    }
    if (sim.bodies?.some(x => x.gone)) sim.bodies = sim.bodies.filter(x => !x.gone);
  }
  function strike(a, foe, reach, dmg) {
    if (dist(a, foe) > reach || (foe.inside && foe.inside !== a.inside)) return false;
    if (rng.chance(0.5)) hurt(foe, a, dmg[0] + rng.int(dmg[1] - dmg[0] + 1));
    return true;
  }

  // ── creatures
  function anger(c, foe) {
    if (typeof process !== 'undefined' && process.env?.WDEBUG && c.state !== "angry") console.log("anger", c.id, "t", sim.t, "by", foe?.name || foe?.id, new Error().stack.split("\n")[2].trim());
    const k = WORLD.kinds[c.kind];
    // no more than k.gang of them on one person: the rest take another of that side near, or hang back (w6 tests: all four
    // hogs on Eadgyth, up to 16 a minute, and three of a hunting party of four died)
    const rouse = cc => { if (cc.dead || cc.state === 'hidden') return;
      let f = foe;
      if (foe && !foe.kind && sim.creatures.filter(x => x !== cc && !x.dead && x.state === 'angry' && x.foe === foe).length >= (k.gang || 2)) {
        f = outside().filter(o => o !== foe && o.role !== 'child' && dist(o, foe) <= 4 && sim.creatures.filter(x => x !== cc && !x.dead && x.state === 'angry' && x.foe === o).length < (k.gang || 2))
          .sort((p, q) => dist(p, cc) - dist(q, cc))[0];
        if (!f) return;
      }
      if (cc.state !== 'angry') cc.state = 'angry'; cc.foe = f; cc.calmAt = sim.t + k.calm * Math.max(0.25, WORLD.aggression); };
    rouse(c);
    for (const o of sim.creatures) if (o !== c && o.kind === c.kind && !o.dead && dist(o, c) <= k.rouse) rouse(o);
  }
  // (× MOVE.pace, village.js: creatures keep pace with the villagers; a step over a tile carries on along the path)
  function stepTo(c, goal, speed) {
    c.px = c.x; c.py = c.y;
    let v = speed * MOVE.pace;
    for (let k = 0; v > 1e-9 && k < 8; k++) {
      const here = tileOf(c); if (here === goal && Math.abs(c.x - Math.round(c.x)) < 0.01 && Math.abs(c.y - Math.round(c.y)) < 0.01) break;
      const t = xy(map.nextStep(here, goal)), dx = t.x - c.x, dy = t.y - c.y, dd = Math.hypot(dx, dy);
      if (dd <= v) { c.x = t.x; c.y = t.y; v -= dd; if (!dd) break; if (MOVE.pace <= 1) break; }   // (pace 1: one step a tick, exactly as before)
      else { c.x += dx / dd * v; c.y += dy / dd * v; v = 0; }
    }
  }
  function creatures(t) {
    const hour = Math.floor(t / 60) % 24;
    for (const c of sim.creatures) {
      if (c.dead) continue;
      const k = WORLD.kinds[c.kind];
      const near = outside().filter(a => dist(a, c) <= 1.5);
      // provoked: surrounded, or cornered with someone close
      // surrounded: enough people close, and on all sides of it (no gap of half a circle to run through)
      const ring = near.map(a => Math.atan2(a.y - c.y, a.x - c.x)).sort((p, q) => p - q);
      const gap = ring.length ? Math.max(...ring.map((v, i) => (i ? v - ring[i - 1] : v - ring.at(-1) + 2 * Math.PI))) : 2 * Math.PI;
      const agg = WORLD.aggression;
      if (c.state === 'roam' && agg > 0 && k.temper.surrounded && near.length >= Math.max(1, Math.round(k.temper.surrounded / agg)) && gap < Math.PI) anger(c, near[0]);
      // cornered: someone close, and nowhere to edge away to, for a few minutes running (a hog by the trees with a farmer
      // walking past isn't cornered: that rule alone set off 14 fights on day 0 of a no-LLM run)
      const by = near.find(a => dist(a, c) <= 1.5);
      const room = by && map.near(tileOf(c), 2).some(i => dist(xy(i), by) > dist(c, by) + 1);
      c.trapped = by && !room ? (c.trapped || 0) + 1 : 0;
      if (c.state === 'roam' && agg > 0 && k.temper.cornered && c.trapped >= 3 / agg) anger(c, by);
      // a bad-tempered one charges whoever comes too close, unprovoked (above 1 only)
      if (c.state === 'roam' && agg > 1) { const v = [...outside(), ...(player && !player.down ? [player] : [])].filter(a => a.role !== 'child' && dist(a, c) <= 3)[0];
        if (v && rng.chance((agg - 1) * 0.003)) anger(c, v); }
      if (c.state === 'angry') {
        const foe = c.foe;
        if (!foe || foe.gone || foe.dead || foe.inside || t > c.calmAt || dist(foe, c) > 14) { c.state = 'roam'; c.foe = null; continue; }
        stepTo(c, tileOf(foe), k.speed * 1.6);
        const hp0 = foe.hp;
        if (strike(c, foe, k.reach, k.damage)) { c.calmAt = t + k.calm * Math.max(0.25, agg); if (foe.hp < hp0 && k.hitAndRun && rng.chance(Math.min(1, k.hitAndRun / Math.max(0.25, agg)))) { c.state = 'flee'; c.foe = null; } }
        continue;
      }
      if (c.state === 'flee') { stepTo(c, c.home, (k.run || k.speed * 1.8) * (0.4 + 0.6 * c.hp / k.hp)); if (tileOf(c) === c.home) { c.state = k.hide ? 'hidden' : 'roam'; c.hiddenUntil = t + (k.hide || 0) * 60; } continue; }
      if (c.state === 'hidden') { if (t < c.hiddenUntil) continue; c.state = 'roam'; }
      // roam: in its foraging hours to the crops, else home to the trees; wary of people
      const [from, to] = k.forageHours || [0, 24];
      // it sets off home in time to be there by the end of its hours (w6: hogs leaving the west fields at 5, at 6 tiles
      // an hour, crossed the village among the farmers at 6 and killed two Fenns)
      const left = (to * 60 - t % MIN_PER_DAY + MIN_PER_DAY) % MIN_PER_DAY, homeBy = dist(c, xy(c.home)) * 1.4 / k.speed + 30;
      const foraging = (from > to ? hour >= from || hour < to : hour >= from && hour < to) && left > homeBy;
      const close = k.wary && outside().filter(a => dist(a, c) <= (agg > 1 ? k.wary / agg : k.wary)).sort((p, q) => dist(p, c) - dist(q, c))[0];
      if (close) {   // edge away: the passable tile nearby farthest from them
        const away = map.near(tileOf(c), 2).sort((p, q) => dist(xy(q), close) - dist(xy(p), close))[0];
        if (away != null) c.goal = away;
      } else if (tileOf(c) === c.goal || rng.chance(0.01) || (!foraging && c.goal !== c.home)) c.goal = foraging && k.forage === 'fields' ? rng.pick(map.fieldTiles) : c.home;
      // (out of its hours it makes for home at once: hogs still walking to a field picked at night were among the farmers at noon, w4)
      stepTo(c, c.goal, close ? k.speed * 1.5 : k.speed);
      if (foraging && map.fieldTiles.includes(tileOf(c)) && ++c.spoiled % k.spoil === 0) spoil(c);
    }
    // breeding, and coming back once gone
    if (t % MIN_PER_DAY === 0) for (const [kind, k] of Object.entries(WORLD.kinds)) {
      const live = sim.creatures.filter(c => c.kind === kind && !c.dead);
      if (live.length < 2 && k.comeBack) {
        const lastDeath = Math.max(-1e9, ...sim.creatures.filter(c => c.kind === kind && c.dead).map(c => c.diedAt));
        if (t - lastDeath >= k.comeBack.afterDays * MIN_PER_DAY) {
          for (let i = 0; i < k.comeBack.count; i++) spawn(kind, rng.pick(treeEdge));
          record(sim, { kind: 'came back', level: 'goal', text: `${k.many[0].toUpperCase() + k.many.slice(1)} have been seen at the edge of the woods again`,
            who: [], known: Object.fromEntries(present().filter(a => a.role !== 'child').slice(0, 4).map(a => [a.id, 'saw it'])) });
        }
      }
      if (live.length >= 2 && live.length < k.breed.max && rng.chance(1 / k.breed.everyDays)) spawn(kind, rng.pick(live).home);
    }
  }
  // a patch of crops ruined: news, to whoever works or stands nearby
  function spoil(c) {
    const k = WORLD.kinds[c.kind], saw = witnessesAt(c, 7);
    const owner = sim.agents.find(a => !a.gone && a.workTile != null && dist(xy(a.workTile), c) <= 4);
    const text = `${k.many[0].toUpperCase() + k.many.slice(1)} rooted up ${owner ? `${owner.name}'s strip` : 'a strip'} of the fields`;
    // whoever saw it, and the one whose strip it is (they find it in the morning)
    // (and their household, who eat from it: the user, 17 Oct, after a ledger of the same strips rooted over and over)
    const house = owner ? sim.agents.filter(a => !a.gone && a.home === owner.home && a.id !== owner.id && a.role !== 'child').map(a => a.id) : [];
    const known = { ...Object.fromEntries(house.map(i => [i, 'heard'])), ...(owner ? { [owner.id]: 'saw it' } : {}), ...Object.fromEntries(saw.map(i => [i, 'saw it'])) };
    if (!Object.keys(known).length) return;
    // one strip rooted again the same night is the same news, not another entry and another rumour
    const key = owner ? `o${owner.id}` : `t${Math.round(c.x / 4)},${Math.round(c.y / 4)}`, last = (sim.lastSpoil ||= {})[key];
    if (last && sim.t - last.t < 12 * 60) { for (const [i, how] of Object.entries(known)) know(last.e, +i, how, sim.t); last.t = sim.t;
      if (last.e.claim) for (const i of saw) sim.whisper(i, last.e.claim, MIND.newsSelf, 'saw it'); return; }
    const e = record(sim, { kind: 'spoil', level: 'step', text, who: owner ? [owner.id] : [], known });
    sim.lastSpoil[key] = { t: sim.t, e };
    if (sim.cat && MIND.news) {
      sim.worldTopics ||= {};
      const c2 = sim.cat.birth({ label: text, topic: null, newTopic: `What is to be done about the ${k.many}?`, value: 0.7, from: null, origin: { kind: 'event', t: sim.t, by: owner?.id ?? saw[0], with: owner?.id ?? saw[0], move: 'spoil' } });
      e.claim = c2.id;
      for (const i of Object.keys(known)) sim.whisper(+i, c2.id, MIND.newsSelf, 'saw it');
    }
  }

  // ── people at their deeds, and in fights
  function people(t) {
    for (const a of present()) {
      if (!a.fight && a.hp < WORLD.people.hp && t % 120 === 0) a.hp++;   // wounds mend
      if (a.fleeUntil && t > a.fleeUntil) { a.fleeUntil = null; if (a.steer?.key === 'flee') a.steer = null; }
      // a fight: close in and strike (a person or a creature)
      if (a.fight) {
        const f = a.fight;
        if (f.gone || f.dead || f.state === 'hidden' || (f.inside && f.inside !== a.inside)) { a.fight = null; if (a.steer?.key?.startsWith('help') || a.steer?.key === 'fight') a.steer = null; }
        else { a.steer = { key: 'fight', tile: tileOf(f) }; if (strike(a, f, WORLD.people.reach, WORLD.people.damage)) a.act?.fought.add(a.id); }
      }
      // raiders at their raid (was: going for whoever was out within 12 tiles, all day: a village of 8 lost most of its
      // adults to two raids, the user, 17 Oct)
      if (a.raider && !a.fight) raiderStep(a, t);
      const act = a.act;
      if (!act || act.lead !== a.id) continue;
      deed(act, t);
    }
  }
  // a raider's day: the band goes house to house for food; whoever stands at the door (or strikes at them) they fight;
  // at night they camp by the road they came in on
  function raiderStep(a, t) {
    const R = WORLD.population.raiders, band = a.raider.band, hour = Math.floor(t / 60) % 24;
    if (R.nightCamp && (hour >= 21 || hour < 6)) { a.steer = { key: 'camp', tile: band.camp }; return; }
    let h = band.target && map.buildings[band.target];
    if (!h || band.looted.includes(h.id)) {
      const left = map.buildings.filter(b => (b.kind === 'house' || b.kind === 'tavern' || b.kind === 'manor') && !band.looted.includes(b.id));
      h = left.sort((p, q) => dist(xy(p.door), a) - dist(xy(q.door), a))[0];
      band.target = h?.id ?? null;
      if (!h) { a.steer = { key: 'camp', tile: band.camp }; return; }
    }
    a.steer = { key: 'raid', tile: h.door };
    // whoever stands in the way at the door
    const v = outside().filter(o => !o.raider && o.role !== 'child' && dist(o, xy(h.door)) <= R.guard && dist(o, a) <= R.guard + 2)[0];
    if (v) { a.fight = v; return; }
    if (dist(a, xy(h.door)) <= 1.2 && !band.looted.includes(h.id)) {
      band.looted.push(h.id);
      const fam = present().filter(o => o.home === h && !o.raider), who = h.kind === 'house' ? (fam[0] ? `the stores of the household ${householdWord(fam[0])}` : 'an empty house') : `the ${h.kind}'s stores`;
      const saw = witnessesAt(xy(h.door), 8), known = { ...Object.fromEntries(fam.map(o => [o.id, 'heard'])), ...Object.fromEntries(saw.map(k => [k, 'saw it'])) };
      // one entry for the raid's looting, growing house by house (ten "Raiders took food from..." crowded out the rest of
      // what a villager knew, and in chat Aldred missed his own house being robbed)
      (band.stores ||= []).push(who);
      const text = `Raiders went from house to house taking food: ${band.stores.length > 1 ? `${band.stores.slice(0, -1).join(', ')} and ${band.stores.at(-1)}` : band.stores[0]}`;
      if (!band.entry) band.entry = record(sim, { kind: 'raided', level: 'goal', harm: true, text, who: [a.id, ...fam.map(o => o.id)], known });
      else { band.entry.text = text; band.entry.who.push(...fam.map(o => o.id)); for (const [k, how] of Object.entries(known)) know(band.entry, +k, how, sim.t); }
    }
  }
  function deed(act, t) {
    const lead = sim.agents[act.lead], here = act.party.map(k => sim.agents[k]).filter(o => !o.gone);
    if (lead.gone) return endAct(act, 'the leader fell', `${lead.name} fell`);
    if (act.deed === 'hunt') {
      const prey = sim.creatures.filter(c => c.kind === act.kind && !c.dead && c.state !== 'hidden').sort((x, y) => dist(x, lead) - dist(y, lead))[0];
      const k = WORLD.kinds[act.kind];
      if (!prey || t > act.until || lead.hp <= WORLD.people.flee * WORLD.people.hp) {
        const n = act.kills, others = here.length - 1;
        return endAct(act, n ? `killed ${n}` : 'killed none', `${lead.name}${others ? ` and ${others} other${others > 1 ? 's' : ''}` : ''} hunted the ${k.many}` +
          (n ? ` and killed ${n}` : prey ? ', and came back with nothing' : '') + (lead.hp <= WORLD.people.flee * WORLD.people.hp ? `, and ${lead.name.split(' ')[0]} was hurt` : '') + fallenText(act),
          { question: `Will the ${k.many} be the end of the crops?` });
      }
      for (const o of here) if (!o.fight || o.fight.dead || o.fight.state === 'hidden') { o.fight = prey; o.inside && (o.steer = { key: 'fight', tile: tileOf(prey) }); }
      return;
    }
    const target = sim.agents[act.target];
    if (!target || target.gone) return endAct(act, 'they were gone', `${lead.name} went after ${target?.name || 'someone'}, but they were gone`);
    if (t > act.until) return endAct(act, 'could not find them', `${lead.name} went after ${target.name} but could not catch them`);
    for (const o of here) if (!o.fight && act.deed !== 'drive_out') o.steer = { key: `deed${act.started}`, ...(target.inside ? { building: target.inside } : { tile: tileOf(target) }) };
    if (act.deed === 'drive_out') {
      for (const o of here) o.steer = { key: `deed${act.started}`, ...(target.inside ? { building: target.inside } : { tile: tileOf(target) }) };
      const at = here.filter(o => target.inside ? o.inside === target.inside : !o.inside && dist(o, target) <= 2);
      if (!at.includes(lead)) return;
      // wait for the others (up to an hour after the leader gets there): drove nobody out when the leader faced them alone
      act.arrived ??= t;
      if (at.length < here.length && t - act.arrived < 60) return;
      // face to face: enough behind them, against the target and whoever stands with them
      const defenders = present().filter(o => o !== target && o.role !== 'child' && !act.party.includes(o.id) && (o.family === target.family) && (target.inside ? o.inside === target.inside : dist(o, target) <= 6) && bold(o.id));
      const weight = at.length + 2 * standingOf(sim, lead.id);
      if (weight >= 2 && weight > defenders.length + 1) {
        expel(target, lead);
        return endAct(act, 'drove them out', `${lead.name}${at.length > 1 ? ` and ${at.length - 1} other${at.length > 2 ? 's' : ''}` : ''} drove ${target.name} out of Ashwick`,
          { level: 'goal', question: `Was it right to drive ${target.name.split(' ')[0]} out?` });
      }
      return endAct(act, 'they stood their ground', `${lead.name} tried to drive ${target.name} out, but ${defenders.length ? `${target.name.split(' ')[0]}'s kin stood with them` : `${target.name.split(' ')[0]} would not go`}`);
    }
    if (act.deed === 'attack') {
      for (const o of here) o.fight ||= target;
      if (lead.hp <= WORLD.people.flee * WORLD.people.hp) return endAct(act, 'beaten off', `${lead.name} attacked ${target.name} and was beaten off`, { level: 'goal' });
      if (target.fleeUntil && target.inside) return endAct(act, 'they got away', `${lead.name} attacked ${target.name}, who got away`);
      if (target.hp < WORLD.people.hp * 0.5 && !target.fight) return endAct(act, 'hurt them', `${lead.name} attacked ${target.name} and hurt them badly`, { level: 'goal' });
    }
  }
  // driven out: they walk to the edge of the village and are gone
  function expel(target, by) {
    // (t2: Wulfhere, driven out, went first to find Aldred for his talk step, and talked with him) they go, and no one seeks them
    target.fight = null; target.act = null; target.seek = null;
    for (const o of sim.agents) if (o.seek?.target === target.id) o.seek = null;
    const exit = exits.sort((p, q) => dist(xy(p), target) - dist(xy(q), target))[0];
    target.steer = { key: 'leave', tile: exit }; target.leaving = { by: by.id, exit };
  }
  function leavers() {
    for (const a of present()) if (a.leaving && (tileOf(a) === a.leaving.exit || sim.t - (a.leavingSince ??= sim.t) > 240)) sim.removeAgent(a.id, 'driven out');
  }

  // ── people: born, grown, sick; raiders
  function population(t) {
    const P = WORLD.population, pop = sim.population;
    // sickness spreads by meeting
    for (const e of sim.lastEvents || []) {
      const [x, y] = [sim.agents[e.speaker], sim.agents[e.listener]];
      if (!x || !y) continue;
      for (const [s, o] of [[x, y], [y, x]]) if (pop.sick[s.id] && !pop.sick[o.id] && !o.immune && rng.chance(P.catch)) pop.sick[o.id] = t + P.sickDays * MIN_PER_DAY;
    }
    // births, at any hour (checked once a day, every birth came at midnight: run w16)
    if (!(t % 60)) for (const house of new Set(present().map(a => a.home))) {
      const here = present().filter(a => a.home === house && a.role !== 'child' && a.role !== 'stranger' && !a.raider);
      // a married couple, the wife young enough (any man and woman under one roof could be father and daughter)
      // (the stranger's wife too: he is home with her at night, minds.js strangerProposes; PLACEHOLDER: strangerHome)
      const f = here.find(a => sexOf(a) === 'f' && a.spouse != null && !a.pregnant && (a.age ?? 30) <= P.bearUntil && t - (a.bore ?? -1e9) >= P.birthGap * MIN_PER_DAY && (a.spouse === 'player' ? strangerHome(house, t) : here.includes(sim.agents[a.spouse])));
      const fertile = f && Math.max(0, Math.min(1, (P.bearUntil - (f.age ?? 30)) / (P.bearUntil - 30))) * (sim.food?.houses?.[f.family] && sim.food.houses[f.family].store <= 0 ? P.hungryFertility : 1);
      if (f && rng.chance(P.conceivePerDay / 24 * fertile)) f.pregnant = { due: t + P.pregnancyDays * MIN_PER_DAY, father: f.spouse };
    }
    // a child born when it's due, wherever its mother is (the father as at conceiving: the stranger if it was him)
    if (!(t % 60)) for (const f of present().filter(a => a.pregnant && t >= a.pregnant.due)) {
      const m = f.pregnant.father === 'player' ? STRANGER() : sim.agents[f.pregnant.father];
      delete f.pregnant;
      if (m) born(f.home || f.inside, m, f);
    }
    if (t % MIN_PER_DAY) return;
    // the day's load: how hard the LLM worked; too hard for too long, and sickness comes
    const calls = (LLM.calls || 0) - (pop.callsAt ?? (LLM.calls || 0)); pop.callsAt = LLM.calls || 0;
    const load = opts.load ? opts.load(sim) : calls;
    pop.load.push(load);
    pop.over = load > P.budget * P.over ? pop.over + 1 : 0;
    if (pop.over >= P.overDays && !Object.keys(pop.sick).length && t - (pop.lastPlague ?? -1e9) >= P.sickCooldown * MIN_PER_DAY) plague();
    for (const [id, until] of Object.entries(pop.sick)) {
      const a = sim.agents[id];
      if (a.gone) { delete pop.sick[id]; continue; }
      if ((pop.sickDeaths || 0) < P.maxDeaths && rng.chance(P.deathPerDay)) { delete pop.sick[id]; pop.sickDeaths = (pop.sickDeaths || 0) + 1; die(a, null); continue; }
      if (t >= until) { delete pop.sick[id]; a.immune = true; }
    }
    // growing up
    // aging (Uri, 24 Oct: "30 game days per year"): everyone a year older every P.yearDays, a child grown at P.grownAge; past
    // oldAge.from, a rising chance of dying of old age. (P.yearDays 0: the old way, a child grown after growDays, no one aging)
    if (P.yearDays) for (const a of present()) {
      if (a.age != null && (a.yearDay = (a.yearDay || 0) + 1) >= P.yearDays) { a.age++; a.yearDay = 0; }   // (whole years: a birthday every P.yearDays)
      const o = P.oldAge; if (a.role !== 'child' && !a.raider && (a.age ?? 0) >= o.from && rng.chance(o.at50 * 2 ** ((a.age - o.from) / o.doubling) / P.yearDays)) die(a, 'old age');
    }
    for (const a of present()) if (a.role === 'child' && (P.yearDays ? (a.age ?? 0) >= P.grownAge : a.grownAt != null && t >= a.grownAt)) { a.role = 'farmer'; if (!P.yearDays) a.age = 16;   // (sim time runs fast for growing up)
      // grown up here: who they are is where they come from (PLACEHOLDER: the designer's call what more a grown child carries)
      const par = (a.parents || []).map(i => sim.agents[i]).filter(Boolean);
      // (facts only: how they feel about it is theirs)
      a.lore = { public: `born and raised in Ashwick${par.length ? `, child of ${par.map(p => p.name.split(' ')[0]).join(' and ')}` : ''}; newly grown`,
        private: `You are newly grown.${par.some(p => p.gone) ? ` ${par.filter(p => p.gone).map(p => `${p.name.split(' ')[0]} is ${p.gone === 'dead' ? 'dead' : p.gone}`).join('; ')}.` : ''}` };
      a.workTile = rng.pick(map.fieldTiles); }
    // too few: raiders
    const adults = present().filter(a => a.role !== 'child').length;
    if (adults < P.minAdults * startAdults() && t - pop.lastRaid > P.raidCooldown * MIN_PER_DAY) raid();
    // at the end of the raid each raider stays or moves on, by their own character (emergence, the user, 19 Oct): the warier and
    // more restless move on, the content stay; one who killed here is likelier gone. PLACEHOLDER weights
    for (const a of present()) if (a.raider && t >= a.raider.settleAt) {
      const d = sim.dispositions[a.id], killed = (sim.ledger || []).some(e => e.kind === 'death' && e.text.endsWith(`killed by ${a.name}`));
      const pGo = Math.max(0.05, Math.min(0.95, 0.15 + 0.4 * d.wariness + 0.3 * d.neuroticism - 0.3 * d.grievance + (killed ? 0.2 : 0)));
      if (makeRng(hashSeed(sim.seed, `stay ${a.id}`)).chance(pGo)) { a.raider = null; sim.removeAgent(a.id, 'moved on'); } else settle(a);
    }
  }
  const sexOf = a => a.sex || (sim.agents.indexOf(a) % 2 ? 'f' : 'm');   // the old name lists alternate man, woman
  // (a baby has no lore of its own yet, lore: null, so none is looked up by name)
  // a name no one living here has (two girls were both Wilburh, run w16); when all are taken, any
  const freeName = list => { const used = new Set(sim.agents.filter(o => !o.gone).map(o => o.name.split(' ')[0])), free = list.filter(n => !used.has(n)); return rng.pick(free.length ? free : list); };
  // the stranger as a father (Uri, 24 Oct: his wife bears children, who know him as their father). With a body in the lab (sim.playerAt)
  // he is home if he is at her house; the headless player has none, and lives with her. PLACEHOLDER
  function strangerHome(house, t) {
    const y = sim.playerAt?.(); if (y) return Math.hypot(y.x - house.door % map.W, y.y - ((house.door / map.W) | 0)) <= 4;
    return true;   // (no body: he lives with her, there whenever she is, as a husband of the village is when both are home)
  }
  const STRANGER = () => ({ id: 'player', name: 'the stranger in the blue cloak', given: sim.pcNameOf?.name || 'Stranger', shirt: '#2f5fb3', hair: '#3a2a1a', skin: '#e2b792' });
  function born(house, m, f) {
    const sex = rng.chance(0.5) ? 'm' : 'f', given = freeName(sex === 'm' ? BOY : GIRL), d = xy(house.door);
    const c = sim.addAgent({ name: `${given} ${(m.given || m.name.split(' ')[0])}'s ${sex === 'f' ? 'daughter' : 'son'}`, given, family: m.family ?? f.family, role: 'child', sex, parents: [m.id, f.id], age: 0, lore: null, home: house, workTile: map.well, x: d.x, y: d.y, inside: house, enter: house,
      shirt: m.shirt, hair: m.hair, skin: m.skin, hp: WORLD.people.hp, grownAt: sim.t + WORLD.population.growDays * MIN_PER_DAY,
      disposition: Object.fromEntries(Object.keys(sim.dispositions[f.id]).map(k => [k, Math.max(0, Math.min(1, ((sim.dispositions[m.id]?.[k] ?? sim.dispositions[f.id][k]) + sim.dispositions[f.id][k]) / 2 + rng.normal() * 0.15))])) });   // (the stranger has no temperament of record: the mother's)
    sim.population.born++; f.bore = sim.t;
    record(sim, { kind: 'birth', level: 'step', text: `A child, ${given}, was born to ${m.name} and ${f.name}`, who: [m.id, f.id, c.id].filter(x => x !== 'player'),
      known: Object.fromEntries(present().filter(a => a.home === house).map(a => [a.id, 'was there'])) });
  }
  function plague() {
    const pool = present().filter(a => !a.immune), first = [rng.pick(pool), rng.pick(pool)];
    for (const a of first) sim.population.sick[a.id] = sim.t + WORLD.population.sickDays * MIN_PER_DAY;
    sim.population.plagues = (sim.population.plagues || 0) + 1; sim.population.lastPlague = sim.t; sim.population.sickDeaths = 0;
    // a sickness is seen by all: everyone knows it has come (goal level: into the setting)
    record(sim, { kind: 'sickness', level: 'goal', text: `A sickness came to Ashwick, ${first[0].name} among the first to take it`,
      who: first.map(a => a.id), known: Object.fromEntries(present().map(a => [a.id, 'saw it'])) });
  }
  // the adults the village began with (the raid rules are shares of it)
  const startAdults = () => (sim.population.startAdults ??= sim.agents.filter(a => a.role !== 'child' && a.role !== 'stranger' && !a.raider).length);
  // a raider's own temperament (the user, 19 Oct: raiders spawn with character): each their own, with a raider's lean
  // (hard men far from home: wary, wronged). PLACEHOLDER lean
  const RAIDER_LEAN = { piety: -0.2, loyalty: -0.1, wariness: 0.25, grievance: 0.2, credulity: -0.05, neuroticism: 0 };
  const raiderTemper = i => { const r = makeRng(hashSeed(sim.seed, `raider ${sim.t} ${i}`));
    return Object.fromEntries(Object.entries(RAIDER_LEAN).map(([k, lean]) => [k, Math.max(0, Math.min(1, 0.5 + lean + r.normal() * 0.18))])); };
  function raid() {
    const P = WORLD.population, lo = Math.max(1, Math.round(P.raid[0] * startAdults())), hi = Math.max(lo, Math.round(P.raid[1] * startAdults())), n = lo + rng.int(hi - lo + 1), road = exits.filter(i => xy(i).x === W - 1);
    sim.population.lastRaid = sim.t;
    const band = [], camp = rng.pick(road.length ? road : exits), bandState = { camp, looted: [], target: null };
    for (let i = 0; i < n; i++) {
      // (a name nobody here has had: two raids both brought a Ketil, and one Ketil was to answer for killing the other)
      const used = new Set(sim.agents.map(o => o.name.split(' ')[0])), free = RAIDER_NAMES.filter(n => !used.has(n));
      const at = xy(rng.pick(road.length ? road : exits)), name = free.length ? free[0] : `${rng.pick(RAIDER_NAMES)} the ${['Younger', 'Elder', 'Red', 'Tall'][i % 4]}`;
      const a = sim.addAgent({ name: `${name} the seafarer`, given: name, family: 'Seafarer', role: 'raider', sex: i % 2 ? 'f' : 'm', home: map.buildings.find(b => b.kind === 'tavern'), workTile: map.well,
        x: at.x, y: at.y, inside: null, shirt: '#7a2a2a', hair: '#c8b070', skin: '#d8b090', hp: WORLD.people.hp + 2,
        disposition: raiderTemper(i),
        raider: { settleAt: sim.t + P.raidDays * MIN_PER_DAY, band: bandState }, lore: { public: 'one of the raiders who came up the eastern road', private: 'Your band came for food and a place to winter.' } });
      band.push(a);
    }
    // they come with a purpose (the user, 19 Oct: a special case): the band's own plotline, its first one leading
    if (MIND.on) for (const a of band) setGoalFor(sim, a.id, { aim: 'take food and a place to winter in Ashwick', group: true, strength: 0.9, why: 'came for it', from: `raid${sim.population.raids}` });
    sim.population.raids = (sim.population.raids || 0) + 1;
    // (they go for the houses, raiderStep; they fight whoever stands in the way)
    record(sim, { kind: 'raid', level: 'goal', text: `Raiders came up the eastern road: ${band.map(a => a.name.split(' ')[0]).join(', ')}`,
      who: band.map(a => a.id), known: Object.fromEntries(present().map(a => [a.id, 'saw it'])) });
  }
  // raiders who live through it stay: an empty house if there is one, else the tavern; they're villagers now
  function settle(a) {
    const empty = map.buildings.filter(b => b.kind === 'house' && !present().some(o => o.home === b && !o.raider));
    const house = empty[0] || a.home;
    a.raider = null; a.role = 'farmer'; a.home = house; a.fight = null; a.steer = null; a.workTile = rng.pick(map.fieldTiles);
    a.lore = { public: 'came with the raiders, and stayed', private: 'You came with the raiders and stayed.' };   // (how the village takes them is the village's)
    if (!sim.population.settled?.[house.id]) {
      (sim.population.settled ||= {})[house.id] = true;
      record(sim, { kind: 'settled', level: 'goal', text: `Raiders who stayed have taken ${empty[0] ? 'an empty house' : 'lodging at the tavern'} in Ashwick`,
        who: [a.id], known: Object.fromEntries(present().map(o => [o.id, 'saw it'])) });
    }
  }

  startAdults();   // (counted now, before anyone dies)
  return {
    save: () => ({ rng, player }), load: v => { player = v.player; },   // (snapshot.js: what the closure holds, kept and put back)
    tick(t) {
      if (!WORLD.on) return;
      creatures(t); people(t); leavers(); population(t); burials(t); bodies(t);
    },
    spawn, plague, raid, expel, die,
    // the player: set who they are; strike the nearest creature within reach (true if one was there)
    setPlayer(p) { player = p; sim.playerAt = () => player && { x: player.x, y: player.y }; },   // (where you are: appointments.js)
    near(p, reach = 1.6) { return sim.creatures.filter(c => !c.dead && c.state !== 'hidden' && dist(c, p) <= reach).sort((a, b) => dist(a, p) - dist(b, p))[0] || null; },
    playerStrike(p, dmg = [2, 5]) {
      const c = this.near(p); if (!c) return null;
      if (rng.chance(0.75)) hurt(c, p, dmg[0] + rng.int(dmg[1] - dmg[0] + 1)); else anger(c, p);
      return c;
    },
    // (Uri, 24 Oct: "add player attacking villager") the stranger strikes the villager nearest within reach: they fight back or run,
    // and their side comes, as for anyone struck (hurt); the first blow is a deed: seen by those near, heard of at once by kin,
    // news to the village, remembered, and they are furious with you (chat.js pcGrudge). Returns { who, hit, dead } or null
    nearPerson(p, reach = 1.6) { return present().filter(o => !o.inside && dist(o, p) <= reach).sort((a, b) => dist(a, p) - dist(b, p))[0] || null; },
    playerStrikesVillager(p, dmg = [2, 5]) {
      const a = this.nearPerson(p); if (!a) return null;
      p.name ||= 'the stranger in the blue cloak';
      const first = a.fight !== p, hit = rng.chance(0.75);
      if (hit) hurt(a, p, dmg[0] + rng.int(dmg[1] - dmg[0] + 1));
      else { if (!a.fight) a.fight = bold(a.id) ? p : null; if (!a.fight) flee(a); rally(a, p); }
      if (first && !a.gone) {
        const text = `The stranger in the blue cloak attacked ${a.name}`;
        const known = { ...Object.fromEntries(present().filter(o => o !== a && o.family === a.family && o.role !== 'child').map(o => [o.id, 'heard'])),
          ...Object.fromEntries(witnessesAt(a, 8).filter(k => k !== a.id).map(k => [k, 'saw it'])), [a.id]: 'was there' };
        const e = record(sim, { kind: 'attack', level: 'goal', harm: true, text, who: [a.id], by: ['player'], known });
        spreadEvent(sim, sim.cat, e, a.id, `Why did the stranger in the blue cloak attack ${a.name}?`, null);
        remember(sim, a.id, `On ${when(sim.t)} the stranger in the blue cloak attacked you.`);
        (sim.pcGrudge ||= {})[a.id] = { v: 1, t: sim.t, left: true };
      }
      return { who: a, hit, dead: a.gone === 'dead' };
    },
  };
}
