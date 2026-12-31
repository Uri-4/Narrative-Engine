// The substrate: people with homes, jobs and a daily schedule, walking around Ashwick.
// It knows nothing about beliefs. Its only output is a stream of encounters
// ({speaker, listener, kind, topic}) that belief models consume. Because it never
// reads belief state, every model sees the identical encounter sequence for a given seed.
import { makeRng } from './rng.js';

export const MIN_PER_DAY = 1440;
// (Uri, 24 Oct: at the lab's 16-minute day villagers walked in slow motion, 0.75 tiles a second against the player's 4-5) every
// speed in the village and the world is × MOVE.pace (creatures too: world.js), so how far anyone gets in a game minute grows
// with it. PLACEHOLDER. 1: as all runs before 24 Oct (births-headless --pace=1)
export const MOVE = { pace: 3 };   // (3: villagers 2.25 tiles a second at the lab's 16-minute day; meetings a day unchanged from 1 to 4, tests/world/pace.mjs)
const WALK_SPEED = 0.5;      // tiles per tick at pace 1 (1 tick = 1 sim minute)
const RUN_SPEED = 1;         // fleeing (world version): a hog's charge is 0.16, so a walk at 0.5 stayed in its reach for minutes
const TALK_TICKS = 8;
const PAIR_COOLDOWN = 90;

// Tunable rates — mechanism knobs, not meaning.
export const RATES = {
  outdoorTalk: 0.08,   // per tick, per eligible nearby pair
  talkRadius: 1.6,     // tiles
  indoor: { tavern: 0.12, house: 0.02, manor: 0.02, smithy: 0.02, chapel: 0.0 },
  tavernGoer: 0.4,     // chance an adult goes to the tavern on a given evening
  wellAtNoon: 0.5,
};

const FAMILY_NAMES = ['Cotter', 'Hale', 'Marsh', 'Thatch', 'Reeve', 'Fenn', 'Brook', 'Ashby', 'Wold', 'Pike'];
const GIVEN = ['Aldous', 'Mary', 'Edric', 'Agnes', 'Wat', 'Joan', 'Hugh', 'Alice', 'Osric', 'Maud', 'Piers', 'Isolde',
  'Robin', 'Cecily', 'Geoffrey', 'Emma', 'Ralph', 'Beatrix', 'Simon', 'Edith', 'Walter', 'Rose', 'Tom', 'Margery',
  'Hamon', 'Lettice', 'Giles', 'Avice', 'Nicholas', 'Sabine', 'Warin', 'Juliana', 'Adam', 'Elena', 'Roger', 'Sibyl'];
// Old English names (16 Oct, the user's call; the picks are PLACEHOLDERS for the designer): same order and sex as GIVEN, so
// the lore and setting written for the old names carry over through oe(). NAMES.style 'old' keeps the old names, for the
// benches whose recorded conversations use them (tests/extractor, tests/minds).
export const NAMES = { style: 'oe' };
const OE = ['Aldred', 'Hild', 'Edric', 'Eadgyth', 'Wulfstan', 'Wynflaed', 'Hereward', 'Aelfwynn', 'Osric', 'Mildrith', 'Godwin', 'Godgifu',
  'Oswin', 'Cyneburh', 'Eadmund', 'Eadburh', 'Wigmund', 'Werburh', 'Sigeric', 'Saethryth', 'Wulfric', 'Wulfrun', 'Tostig', 'Osgyth',
  'Beorn', 'Leofrun', 'Cuthbert', 'Hereswith', 'Dunstan', 'Bebba', 'Ordgar', 'Tova', 'Ceolwulf', 'Frideswide', 'Brihtric', 'Ealhswith',
  // (22 Oct sweep: a village of more than 36, --adults=3, began the list again: two Aldreds and two Hilds on seed 7, and every
  // "Aldred" claim went to the first. These go on past 36, man, woman as above, from the newborns' names, world.js BOY and GIRL,
  // without Wulfhere, the lord's. Villages of 36 or fewer are named as before)
  'Aelfric', 'Aethelburh', 'Beorhtnoth', 'Cwenhild', 'Cynric', 'Eadwynn', 'Eadwig', 'Leofgifu', 'Leofstan', 'Wilburh', 'Oswy', 'Osthryth',
  'Sigebert', 'Hrothwyn'];
const RENAME = { ...Object.fromEntries(GIVEN.map((n, i) => [n, OE[i]])), Garen: 'Wulfhere' };
const RENAME_RE = new RegExp(`\\b(${Object.keys(RENAME).join('|')})\\b`, 'g');
// a villager's sex, from their given name (GIVEN and OE alternate man, woman); null for a name in neither
export const sexOf = a => { const n = a.name.split(' ')[0], i = Math.max(GIVEN.indexOf(n), OE.indexOf(n)); return a.sex || (i < 0 ? null : i % 2 ? 'f' : 'm'); };
// Bynames (Uri, 19 Oct: hereditary surnames came later, about 1100-1300): a villager is called by their work, their
// husband or father, or their place: "Aldred the smith", "Hild Aldred's wife", "Osric of the marsh". The household
// stays as a.family, a key only, never said. PLACEHOLDER place bynames, one per household, the designer's to rename
export const BYPLACE = { Cotter: 'of the cottages', Hale: 'of the hollow', Marsh: 'of the marsh', Thatch: 'of the reed-beds', Reeve: "of the reeve's croft",
  Fenn: 'of the fen', Brook: 'of the brook', Ashby: 'of the ash farm' };
const BYROLE = { smith: () => 'the smith', priest: () => 'the priest', steward: () => 'the steward', tavernkeeper: f => f ? 'the alewife' : 'the alekeeper' };
export function bynameOf(sim, a) {
  const given = a.given ||= a.name.split(' ')[0], f = sexOf(a) === 'f', A = sim.agents;
  if (BYROLE[a.role]) return `${given} ${BYROLE[a.role](f)}`;
  const sp = a.spouse != null && A[a.spouse];
  if (f && sp && !sp.gone && a.role !== 'child') return `${given} ${sp.given || sp.name.split(' ')[0]}'s wife`;
  if (a.role === 'child') {
    const par = (a.parents || []).map(i => A[i]).filter(Boolean), kin = A.filter(o => o !== a && o.role !== 'child' && o.home === a.home && o.family === a.family);
    const p = par.find(o => sexOf(o) === 'm') || kin.find(o => sexOf(o) === 'm') || par[0] || kin[0];
    if (p) return `${given} ${p.given || p.name.split(' ')[0]}'s ${f ? 'daughter' : 'son'}`;
  }
  return `${given} ${BYPLACE[a.family] || `of ${a.family}`}`;
}
// everyone born to the village (not the stranger, raiders or the lord), after their roles are settled
// how a household is spoken of: by its place, never a surname ("the household of the marsh")
export const householdWord = a => BYPLACE[a.family] || `of ${a.family}`;
export function renameAll(sim) {
  for (const a of sim.agents) if (!['stranger', 'raider', 'lord'].includes(a.role)) a.given ||= a.name.split(' ')[0];
  for (const a of sim.agents) if (!['stranger', 'raider', 'lord'].includes(a.role)) a.name = bynameOf(sim, a);
}
// a villager's family ties in plain words: "wife of Aldred Cotter; mother of Edric and Eadgyth". Those gone say so.
export function kinText(agents, a) {
  const by = id => agents[id], tag = o => o.name + (o.gone ? ` (${o.gone === 'dead' ? 'dead' : o.gone})` : ''), w = (o, m, f) => sexOf(o) === 'f' ? f : m;
  const names = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
  const out = [];
  if (a.spouse != null && by(a.spouse)) out.push(`${w(a, 'husband', 'wife')} of ${tag(by(a.spouse))}`);
  else if (a.spouse === 'player') out.push(`${w(a, 'husband', 'wife')} of the stranger in the blue cloak`);   // (minds.js strangerProposes)
  if (a.parents?.length) out.push(`${w(a, 'son', 'daughter')} of ${names(a.parents.map(i => i === 'player' ? 'the stranger in the blue cloak' : tag(by(i))))}`);   // (the stranger's children: world.js born)
  const kids = agents.filter(o => o.parents?.includes(a.id));
  if (kids.length) out.push(`${w(a, 'father', 'mother')} of ${names(kids.map(tag))}`);
  const sibs = agents.filter(o => o !== a && ((a.parents?.length && o.parents?.length && o.parents.some(p => a.parents.includes(p))) || o.siblingOf === a.id || a.siblingOf === o.id || (a.siblingOf != null && o.siblingOf === a.siblingOf)));
  if (sibs.length) out.push(`${w(a, 'brother', 'sister')} of ${names(sibs.map(tag))}`);
  return out.join('; ');
}
// how someone of an age talks (the user, 17 Oct: talk like their age and character); temperament says the rest
export function ageVoice(age) {
  if (age == null) return '';
  if (age < 8) return 'You are a small child: very short, simple sentences, you ask "why", mix up what grown-ups say, and know little of grown-up matters.';
  if (age < 13) return 'You are a child: simple words, eager or shy, you repeat what you have overheard from grown-ups without quite understanding it.';
  if (age < 20) return 'You are young: quick, blunt, sure of yourself, quick to take sides, a little impatient with your elders.';
  if (age < 50) return '';
  if (age < 65) return 'You are getting on in years: you speak with weight, and measure things against how they used to be.';
  return 'You are old: you speak slowly, recall the old days and the old lord, reach for sayings, and are hard to hurry.';
}
// the old names in a text, as the current style has them
export const oe = text => NAMES.style === 'oe' && typeof text === 'string' ? text.replace(RENAME_RE, m => RENAME[m]) : text;
// a whole scenario (setting, questions, claims), renamed
export const oeScenario = sc => NAMES.style === 'oe' ? JSON.parse(JSON.stringify(sc), (k, v) => typeof v === 'string' && k !== 'id' && k !== 'topic' ? oe(v) : v) : sc;
const SHIRTS = ['#6b8fd6', '#c9703a', '#5aa36a', '#a45bb0', '#3fb0b0', '#c9485b', '#8a6a3a', '#b3a13a', '#6d6d9e', '#4f8a8a'];
const HAIR = ['#3a2a1a', '#6b4a2a', '#b88a4a', '#2a2a2a', '#8a3a1a', '#d8c08a'];
// (Uri, 24 Oct: "make all npc skin tones Anglo-Saxon") fair, from pale to weathered by the fields; four, so the picks after them are as before
const SKIN = ['#f4d6bc', '#ecc6a4', '#e2b792', '#d6a682'];

// pop (overnight experiment): { households: use only the first N houses, adults: grown-ups per house (default 2) }
export function createVillage(map, seed, pop = {}) {
  const rng = makeRng(seed);
  const houses = map.buildings.filter(b => b.kind === 'house').slice(0, pop.households || undefined);
  const byKind = k => map.buildings.find(b => b.kind === k);
  const chapel = byKind('chapel'), tavern = byKind('tavern'), manor = byKind('manor'), smithy = byKind('smithy');

  const agents = [];
  const specialRoles = ['priest', 'steward', 'smith', 'tavernkeeper'];
  houses.forEach((house, h) => {
    const family = FAMILY_NAMES[h % FAMILY_NAMES.length];
    const adults = pop.adults || 2, k = 1 + rng.int(2), size = adults + (pop.kids ?? k);   // pop.kids (14 Dec, small sims): children per house, else 1-2 (the draw kept, so seeds hold)
    const shirt = SHIRTS[h % SHIRTS.length];
    for (let k = 0; k < size; k++) {
      const child = k >= adults;
      let role = child ? 'child' : 'farmer';
      if (!child && k === 0 && specialRoles.length && rng.chance(0.5)) role = specialRoles.shift();
      const x = house.door % map.W, y = (house.door / map.W) | 0;
      agents.push({
        id: agents.length,
        name: `${(l => l[agents.length % l.length])(NAMES.style === 'oe' ? OE : GIVEN)} ${family}`,
        family, role, home: house,
        workTile: rng.pick(map.fieldTiles),
        shirt, hair: rng.pick(HAIR), skin: rng.pick(SKIN),
        x, y, px: x, py: y,
        inside: house, goalKey: '', goal: house.door, enter: house, anchor: house.door,
        busy: 0, talkingWith: -1, loiter: 0,
        tavernTonight: false, wellToday: false,
        walkPhase: 0,
      });
    }
  });
  // who is whose (the user, 17 Oct: explicit, so the model doesn't make kin up): in each house the first two adults are
  // married, further adults are the first one's brothers and sisters, the children are the couple's
  for (const house of houses) {
    const here = agents.filter(a => a.home === house), ad = here.filter(a => a.role !== 'child');
    if (ad[1]) { ad[0].spouse = ad[1].id; ad[1].spouse = ad[0].id; }
    for (const x of ad.slice(2)) x.siblingOf = ad[0].id;
    for (const c of here.filter(a => a.role === 'child')) c.parents = ad.slice(0, 2).map(a => a.id);
  }
  // ages (the user, 17 Oct): from a stream of their own, so the rest of the village comes out as before. The couple near
  // in age, a brother or sister within a few years, children up to 14, born once the younger parent was 18. PLACEHOLDER spread
  const ageRng = makeRng(seed ^ 0x5eed);
  for (const house of houses) {
    const here = agents.filter(a => a.home === house), ad = here.filter(a => a.role !== 'child');
    if (!ad.length) continue;
    ad[0].age = 22 + ageRng.int(38);
    if (ad[1]) ad[1].age = Math.max(18, ad[0].age - 6 + ageRng.int(10));
    for (const x of ad.slice(2)) x.age = Math.max(16, ad[0].age - 8 + ageRng.int(17));
    const young = Math.min(...ad.slice(0, 2).map(a => a.age));
    for (const c of here.filter(a => a.role === 'child')) c.age = 1 + ageRng.int(Math.max(1, Math.min(14, young - 18)));
  }
  // make sure every special role exists even if the coin flips missed some
  for (const role of specialRoles) {
    const a = agents.find(a => a.role === 'farmer');
    if (a) a.role = role;
  }

  const workplace = { priest: chapel, steward: manor, smith: smithy, tavernkeeper: tavern, lord: manor };
  const pairLast = new Map();
  const pairKey = (a, b) => a < b ? a * 1000 + b : b * 1000 + a;
  const canTalk = (a, b, t) => (pairLast.get(pairKey(a.id, b.id)) ?? -1e9) + PAIR_COOLDOWN < t;

  function scheduleFor(a, hour, weekday) {
    if (hour < 6 || hour >= 21) return { key: 'sleep', building: a.home };
    if (weekday === 6 && hour >= 8 && hour < 10) return { key: 'mass', building: chapel };
    if (hour >= 18) {
      if (a.role === 'tavernkeeper' || (a.role !== 'child' && a.tavernTonight)) return { key: 'tavern', building: tavern };
      return { key: 'evening', building: a.home };
    }
    if (hour === 12 && a.wellToday) return { key: 'well', tile: map.well };
    if (a.role === 'child') return { key: 'play', tile: rng.chance(0.5) ? map.well : a.home.door };
    if (workplace[a.role]) return { key: 'work', building: workplace[a.role] };
    return { key: 'work', tile: a.workTile };
  }

  function setGoal(a, plan) {
    a.goalKey = plan.key;
    if (a.inside) {  // step out of the door
      a.x = a.px = a.inside.door % map.W;
      a.y = a.py = (a.inside.door / map.W) | 0;
      a.inside = null;
    }
    a.enter = plan.building || null;
    a.anchor = plan.building ? plan.building.door : plan.tile;
    a.goal = a.anchor;
  }

  function moveAgent(a) {
    a.px = a.x; a.py = a.y;
    if (a.inside || a.busy > 0) return;
    const here = Math.round(a.y) * map.W + Math.round(a.x);
    if (here === a.goal && Math.abs(a.x - Math.round(a.x)) < 0.01 && Math.abs(a.y - Math.round(a.y)) < 0.01) {
      if (a.enter && here === a.enter.door) { a.inside = a.enter; return; }
      if (--a.loiter <= 0) {  // wander a little around the anchor
        const spots = map.near(a.anchor, 2);
        a.goal = spots.length ? rng.pick(spots) : a.anchor;
        a.loiter = 10 + rng.int(30);
      }
      return;
    }
    // (a step over a tile carries on along the path: MOVE.pace)
    let v = (a.steer?.key === 'flee' ? RUN_SPEED : WALK_SPEED) * MOVE.pace;   // running for it
    for (let k = 0; v > 1e-9 && k < 8; k++) {
      const at = Math.round(a.y) * map.W + Math.round(a.x);
      if (at === a.goal && Math.abs(a.x - Math.round(a.x)) < 0.01 && Math.abs(a.y - Math.round(a.y)) < 0.01) break;
      const next = map.nextStep(at, a.goal);
      const tx = next % map.W, ty = (next / map.W) | 0;
      const dx = tx - a.x, dy = ty - a.y, dist = Math.hypot(dx, dy);
      if (dist <= v) { a.x = tx; a.y = ty; v -= dist; if (!dist) break; if (MOVE.pace <= 1) break; }   // (pace 1: one step a tick, exactly as before)
      else { a.x += dx / dist * v; a.y += dy / dist * v; v = 0; }
    }
    a.walkPhase++;
  }

  // choose(speaker, listener): which topic they talk about (sim.chooseTopic); without it, any topic at random
  function startTalk(a, b, t, kind, topics, out, choose) {
    pairLast.set(pairKey(a.id, b.id), t);
    a.busy = b.busy = TALK_TICKS;
    a.talkingWith = b.id; b.talkingWith = a.id;
    out.push({ t, kind, speaker: a.id, listener: b.id, topic: choose ? choose(a.id, b.id) : rng.pick(topics).id, mutual: true });
  }

  function tick(t, topics, choose) {
    const events = [];
    const hour = Math.floor(t / 60) % 24, day = Math.floor(t / MIN_PER_DAY), weekday = day % 7;
    // the gone (dead, driven out, left: world version) are out of the village's life
    const live = agents.filter(a => !a.gone);

    if (t % MIN_PER_DAY === 0) {
      for (const a of live) {
        a.tavernTonight = rng.chance(Math.min(0.95, RATES.tavernGoer * (0.25 + 1.5 * (a.drink ?? 0.5))));   // (by their drinking habit: drink.js)
        a.wellToday = rng.chance(RATES.wellAtNoon);
      }
    }
    for (const a of live) {
      // seeking someone out (a.seek = { target, until }, set by minds.js for a talk step): while awake, go where they are,
      // into the building they're in, or after them in the open
      const sought = a.seek && t < a.seek.until && hour >= 6 && hour < 21 && !agents[a.seek.target]?.gone ? agents[a.seek.target] : null;
      if (a.seek && !sought && t >= a.seek.until) a.seek = null;
      // an appointment they chose to keep (appointments.js: a.meet = { building | tile, from, until }): there for its hours, as home at night
      const meeting = a.meet && t >= a.meet.from && t < a.meet.until ? a.meet : null;
      const plan = sought ? (sought.inside ? { key: `seek${sought.id}@${sought.inside.door}`, building: sought.inside }
        : { key: `seek${sought.id}`, tile: Math.round(sought.y) * map.W + Math.round(sought.x) }) : a.steer ? { key: `steer${a.steer.key}`, ...a.steer }
        : meeting ? { key: `meet${meeting.ap}`, ...(meeting.building ? { building: meeting.building } : { tile: meeting.tile }) } : scheduleFor(a, hour, weekday);
      if (plan.key !== a.goalKey) setGoal(a, plan);
      else if (sought && !sought.inside && !a.inside) a.goal = a.anchor = Math.round(sought.y) * map.W + Math.round(sought.x);   // follow
      else if (!sought && a.steer?.tile != null && !a.inside) a.goal = a.anchor = a.steer.tile;   // a moving mark (a fight)
      if (a.busy > 0 && --a.busy === 0) a.talkingWith = -1;
      moveAgent(a);
    }

    // a seeker who has reached the one they sought starts the talk (no dice, no cooldown)
    for (const a of live) {
      const b = a.seek && agents[a.seek.target];
      if (!b || b.gone || a.busy || b.busy || a.leaving || b.leaving || a.seek.follow) continue;   // (the driven out talk to no one on their way: t2, Wulfhere; one walking with a leader only follows, minds.js)
      const together = a.inside ? a.inside === b.inside : !b.inside && Math.hypot(a.x - b.x, a.y - b.y) <= RATES.talkRadius;
      if (together) { a.seek = null; startTalk(a, b, t, 'sought', topics, events, choose); }
    }

    // outdoor encounters: proximity
    const out = live.filter(a => !a.inside && !a.act && !a.fight && !a.leaving);   // (not in the middle of a deed or a fight: world/world.js)
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      if (a.busy) continue;
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j];
        if (b.busy || Math.hypot(a.x - b.x, a.y - b.y) > RATES.talkRadius) continue;
        if (!canTalk(a, b, t) || !rng.chance(RATES.outdoorTalk)) continue;
        startTalk(a, b, t, 'street', topics, events, choose);
        break;
      }
    }

    // indoor encounters: each building is a mixing pool
    for (const b of map.buildings) {
      const rate = RATES.indoor[b.kind] || 0;
      if (!rate || !rng.chance(rate)) continue;
      const inside = live.filter(a => a.inside === b && !a.busy);
      if (inside.length < 2) continue;
      const x = rng.pick(inside);
      const y = rng.pick(inside.filter(a => a !== x));
      if (canTalk(x, y, t)) startTalk(x, y, t, b.kind === 'house' ? 'family' : b.kind, topics, events, choose);
    }

    // Sunday sermon: one-to-many, one-way
    if (weekday === 6 && t % MIN_PER_DAY === 9 * 60) {
      const priest = agents.find(a => a.role === 'priest');
      if (priest && priest.inside === chapel) {
        const topic = choose ? choose(priest.id, -1) : rng.pick(topics).id;
        for (const a of live)
          if (a !== priest && a.inside === chapel) events.push({ t, kind: 'sermon', speaker: priest.id, listener: a.id, topic, mutual: false });
      }
    }
    return events;
  }

  // world version: a world module can steer someone (a deed, fleeing, leaving) by setting a.steer = { tile } or { building };
  // it overrides their schedule while set
  return { agents, tick, rng, setGoal, save: () => ({ pairLast }), load: () => {} };   // (snapshot.js: what the closure holds, kept and put back)
}
