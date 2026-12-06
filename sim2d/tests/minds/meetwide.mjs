// The wider meeting reader's two halves that need no model (appointments.js, 12 Nov): a landmark and a side of it become a
// tile of the map, a day and an hour become a minute of the clock; and one who chooses to go is there, at night too. No LLM.
// node tests/minds/meetwide.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND, mindOf } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { APPT, spotOf, minuteOf, agreeWide, appointmentLook, wideFormat } = await import(R + 'appointments.js');
const { CAL } = await import(R + 'calendar.js');
MIND.on = true; WORLD.on = true;
let bad = 0, n = 0; const check = (ok, what) => { n++; if (!ok) { console.log('  ✗  ', what); bad++; } };
const s = new Sim({ seed: 5, scenario: LORE_RICH }); s.world = createWorld(s); while (s.t < 8 * 60) s.step();   // Monday 08:00
const M = s.map, W = M.W, xy = t => [t % W, (t / W) | 0], kind = k => M.buildings.find(b => b.kind === k);
const ad = s.agents.filter(a => a.role !== 'child' && !a.gone && a.home && a.role !== 'tavernkeeper' && a.role !== 'lord'), [x, y, z] = ad;
const first = a => a.name.split(' ')[0];
const spot = (place, side = 'at it', whose = 'none') => spotOf(s, place, whose, side, x.id, y.id);

// ── places
check(spot('the smithy')?.building === kind('smithy'), 'the smithy: the building');
check(spot('the smithy', 'inside it')?.building === kind('smithy'), 'inside it: the building');
const sm = kind('smithy'), box = b => { const xs = b.tiles.map(i => i % W), ys = b.tiles.map(i => (i / W) | 0); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
const [sx0, sx1, sy0, sy1] = box(sm), door = xy(sm.door);
for (const [side, test, what] of [
  ['behind it', ([px, py]) => door[1] >= sy1 ? py < sy0 : py > sy1, 'across the building from its door'],
  ['in front of it', ([px, py]) => Math.hypot(px - door[0], py - door[1]) <= 1.5 && !(px === door[0] && py === door[1]), 'a step out of its door'],
  ['north of it', ([px, py]) => py < sy0, 'above it'], ['south of it', ([px, py]) => py > sy1, 'below it'],
  ['east of it', ([px, py]) => px > sx1, 'right of it'], ['west of it', ([px, py]) => px < sx0, 'left of it']]) {
  const p = spot('the smithy', side);
  check(p && p.tile != null && M.passable(p.tile) && test(xy(p.tile)), `${side} the smithy: ${what} (got ${p && xy(p.tile)})`);
  check(p && Math.hypot(...xy(p.tile).map((v, i) => v - [(sx0 + sx1) / 2, (sy0 + sy1) / 2][i])) <= 5, `${side}: close by it`);
  check(p?.label === `${side.replace(' it', '')} the smithy`, `${side}: worded "${p?.label}"`);
}
for (const k of ['the alehouse', 'the chapel', 'the hall']) for (const side of ['behind it', 'north of it', 'west of it']) { const p = spot(k, side); check(p && M.passable(p.tile), `${side} ${k}: an open tile`); }
check(spot('the well')?.tile === M.well, 'the well');
const wn = spot('the well', 'north of it'); check(wn && xy(wn.tile)[1] < xy(M.well)[1] && M.passable(wn.tile) && wn.label === 'north of the well', 'north of the well');
check(spot('the well', 'behind it')?.tile === M.well, 'a spot in the open has no back: the spot itself');
const nf = spot('the north field'), sf = spot('the south field');
check(nf && sf && xy(nf.tile)[1] < xy(sf.tile)[1] && M.passable(nf.tile) && M.passable(sf.tile), 'the north field lies above the south field');
const pond = spot('the pond'); check(pond && M.passable(pond.tile) && [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1, 2, -2, 2 * W, -2 * W].some(d => M.tiles[pond.tile + d] === 'w'), 'the pond: its bank');
const cr = spot('the crossroads'); check(cr && [1, -1, W, -W].every(d => M.tiles[cr.tile + d] === '='), 'the crossroads: road on all four sides');
const e = spot('the east end of the road'), w = spot('the west end of the road'); check(e && w && xy(e.tile)[0] > xy(w.tile)[0] + 20, 'the two ends of the road');
check(spot('a house', 'at it', 'mine')?.building === x.home && spot('a house', 'at it', 'yours')?.building === y.home, 'my house, your house: the proposer\'s, the other\'s');
const zh = spot('a house', 'at it', first(z)); check(zh?.building === z.home && zh.label === `${first(z)}'s house`, 'a house by the name of one who lives there');
const zb = spot('a house', 'behind it', first(z)); check(zb && zb.tile != null && M.passable(zb.tile) && zb.label === `behind ${first(z)}'s house`, 'behind a named house');
check(spot('a house', 'at it', 'none') === null && spot('a house', 'at it', 'Nobody') === null && spot('none') === null, 'a house of no one, or no place: nothing');
check(spotOf(s, 'here, where they stand', 'none', 'at it', x.id, y.id)?.tile === Math.round(x.y) * W + Math.round(x.x), 'here: where the proposer stands');
check(wideFormat(s).properties.whose.enum.includes(first(z)) && !wideFormat(s).properties.whose.enum.includes('mine') && !wideFormat(s).properties.whose.enum.some(nm => s.agents.find(a => first(a) === nm)?.role === 'child'), 'whose: the grown villagers\' names');

// ── times (now: Monday, day 0, 08:00)
const D = 1440, at = (d, h) => d * D + h * 60, t = (day, time) => minuteOf(s, day, time);
check(t('none', 'at midday') === at(0, 12), 'no day, an hour to come: today');
check(t('none', 'at dawn') === at(1, 6), 'no day, an hour gone by: tomorrow');
check(t('today', 'at dawn') === null, 'today at an hour gone by: no time');
check(t('tomorrow', 'at dusk') === at(1, 18) && t('in two days', 'in the morning') === at(2, 9) && t('in three days', 'late at night') === at(3, 22) && t('in a week', 'at midday') === at(7, 12), 'days from now');
check(t('Thursday', 'in the afternoon') === at(3, 15), 'a weekday to come this week');
check(t('Monday', 'at midday') === at(0, 12) && t('Monday', 'at dawn') === at(7, 6), 'today\'s weekday: today if the hour is to come, else next week');
check(t('Sunday', 'after mass') === at(6, 10) && t('none', 'after mass') === at(6, 10), 'after mass: Sunday\'s, named or not');
check(t('tomorrow', 'at midnight') === at(2, 0), 'midnight: the end of that day');
check(t('Martinmas', 'at midday') === at(CAL.martinmas, 12), 'Martinmas');
check(t('none', 'soon') === s.t + 45 && t('tomorrow', 'right now') === s.t + 10 && t('none', 'in two hours') === s.t + 120, 'a while from now, whatever day was named');
check(t('tomorrow', 'none') === null && t('none', 'none') === null && t('someday', 'at dusk') === at(0, 18), 'no hour: no time; a day not known: the next time that hour comes');

// ── and they go: behind the smithy, at night, in two days
const ap = agreeWide(s, { a: x.id, b: y.id, topic: s.topics[0]?.id }, { agreed: true, place: 'the smithy', whose: 'none', side: 'behind it', day: 'in two days', time: 'late at night' });
check(ap && ap.at === at(2, 22) && ap.place.label === 'behind the smithy' && ap.place.tile != null, 'booked: behind the smithy, in two days at 22:00');
check(mindOf(s, x.id).memory?.some(m => /agreed to meet .* at behind the smithy/.test(m.text || m)), 'each remembers it');
check(agreeWide(s, { a: x.id, b: y.id }, { agreed: true, place: 'none', whose: 'none', side: 'at it', day: 'none', time: 'at dusk' }) === null && s.appointments.length === 1, 'no place: nothing booked');
APPT.decider = async () => ({ yes: true, why: 'I gave my word' });
let asked = 0, early = false;
while (s.t < ap.at + APPT.wait + 5) { s.step(); if (s.t % 10 === 0) { const r = await appointmentLook(s); asked += r.filter(d => d.goes).length; if (r.length && s.t < ap.at - APPT.ask) early = true; } }
check(asked === 2 && !early, 'both asked, and not before the hour nears, two days on');
check(ap.status === 'over' && ap.came?.[x.id] && ap.came?.[y.id], `both were there, in the dark (came: ${JSON.stringify(ap.came)})`);
check(!x.meet && !y.meet, 'and go about their days again');
console.log(bad ? `${bad} of ${n} FAILED` : `meetwide: ${n} checks pass`); process.exit(bad ? 1 : 0);
