// Agreements taking effect (Uri, 24 Oct: "once extraction sees that an agreement exists, then it can be picked up and change
// variables"). An agreement read from a talk (births.js readAgreement: who gives what, what in return, the words) changes the world
// where what passes exists: coin and grain pass if the giver has them; a house passes as a deed of sale (the book is the steward's:
// property.js); the steward agreeing to write a house to someone writes it; a marriage is made (for an unwed woman her head of
// household is asked, in character, as any match: minds.js); keeping quiet, a task or a favour: both remember they agreed it.
// Whoever was there knows; it is news like anything done.
import { remember, when, spreadEvent, decide, headOf, MARRY, YOU_SEX, wedYou, wed } from './minds.js';
import { record } from './ledger.js';
import { sexOf } from './village.js';
import { unwed } from './fondness.js';
import { ownerOf, isEmpty, houseLabel } from './property.js';
import { takeWord, holderOf } from './authority.js';
import { FOOD, houseOf, housesOf, needOf } from './food.js';
import { pass as passGoods } from './goods.js';

const nameOf = (sim, id) => id === 'player' ? 'the stranger in the blue cloak' : sim.agents[id]?.name;
const first = (sim, id) => id === 'player' ? 'the stranger' : sim.agents[id]?.name.split(' ')[0];
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
// (no amount said: nothing passes; the Haiku run read 'pay the chapel's shortfall' as 1 coin)
const amount = text => { const m = (text || '').toLowerCase().match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty)\b/); return m ? (NUM[m[1]] ?? +m[1]) : 0; };
const purse = (sim, id) => id === 'player' ? sim.playerInv : sim.agents[id]?.inv;
// (the one who holds the hall's grain price sells the hall's grain: the food-rent taken in, food.js)
const store = (sim, id) => id === 'player' ? sim.playerInv : sim.food && sim.powers && holderOf(sim, 'prices') === id ? sim.food.hall : houseOf(sim, id);
// grain agreed with no amount said ("lend us some grain", the way villagers ask): AGREE.grainDays of the getter's household's food,
// at most half of what the giver has beyond FOOD.giveKeep days of their own (as the asking deed gave, before 25 Oct). PLACEHOLDER
export const AGREE = { grainDays: 21 };
function grainFor(sim, giver, gets) {
  const days = id => id === 'player' ? 1 : needOf(housesOf(sim)[sim.agents[id]?.family] || [sim.agents[id]].filter(Boolean)), src = store(sim, giver);
  const spare = Math.max(0, (src?.store ?? src?.grain ?? 0) - (src === sim.food?.hall || giver === 'player' ? 0 : days(giver) * FOOD.giveKeep));
  return Math.floor(Math.min(days(gets) * AGREE.grainDays, spare * 0.5));
}
function give(sim, from, to, kind, n) {   // from the purse, then the household's store; what can't be paid isn't
  const key = kind === 'coin' ? 'coin' : kind === 'grain' ? (from === 'player' ? 'grain' : 'store') : null; if (!key) return 0;
  const srcs = [purse(sim, from), store(sim, from)].filter(Boolean); let left = n;
  for (const s of srcs) { const k = kind === 'grain' && s !== purse(sim, from) ? 'store' : kind === 'grain' ? 'grain' : 'coin'; const t = Math.min(s[k] || 0, left); s[k] = (s[k] || 0) - t; left -= t; }
  const dst = to === 'player' ? sim.playerInv : (kind === 'grain' ? store(sim, to) : store(sim, to) || purse(sim, to));
  if (dst) { const k = kind === 'grain' && dst !== sim.playerInv ? 'store' : kind === 'grain' ? 'grain' : 'coin'; dst[k] = (dst[k] || 0) + n - left; }
  return n - left;
}
// one side's part of the bargain: what giver gives gets
async function part(sim, giver, gets, thing, what, opts) {
  if (thing === 'meat') { const got = passGoods(sim, giver, gets, 'meat', amount(what) || 1); return got ? `${first(sim, giver)} gave ${first(sim, gets)} ${got} cuts of boar meat` : `${first(sim, giver)} had no meat to give`; }   // (goods.js)
  if (thing === 'coin' || thing === 'grain') { const want = amount(what) || (thing === 'grain' ? grainFor(sim, giver, gets) : 0); if (!want) return thing === 'grain' ? `${first(sim, giver)} had no grain to spare` : `no amount of ${thing} was named`; const got = give(sim, giver, gets, thing, want);
    return got ? `${first(sim, giver)} gave ${first(sim, gets)} ${got} ${thing === 'coin' ? 'coin' : 'bushels of grain'}` : `${first(sim, giver)} had no ${thing} to give`; }
  // land: acres from one household's fields to the other's; "a strip" as FOOD.sellAcres; never a household's last
  if (thing === 'land') {
    const from = giver === 'player' ? null : houseOf(sim, giver), to = gets === 'player' ? null : houseOf(sim, gets);
    if (!from || !to || from === to) return `${first(sim, giver)} has no land to give ${first(sim, gets)}`;
    const n = Math.min(amount(what) || (/\bstrip\b/i.test(what || '') ? FOOD.sellAcres : 0), from.acres - 1);
    if (n < 1) return amount(what) || /\bstrip\b/i.test(what || '') ? `${first(sim, giver)} has too little land` : 'no amount of land was named';
    from.acres -= n; to.acres += n; return `${first(sim, giver)} gave ${first(sim, gets)} ${n} acre${n > 1 ? 's' : ''} of land`;
  }
  if (thing === 'a house') {
    const b = sim.map.buildings.find(x => x.kind === 'house' && ownerOf(sim, x) === giver); if (!b) return `${first(sim, giver)} owns no house to give`;
    purse(sim, gets)?.items.push({ kind: 'deed', house: b.id, from: giver, to: gets, t: sim.t });
    return `${first(sim, giver)} gave ${first(sim, gets)} a deed to ${houseLabel(sim, b)}`;
  }
  if (thing === "writing a house in the steward's book") {
    if (giver === 'player' || sim.agents[giver]?.role !== 'steward') return `${first(sim, giver)} does not keep the steward's book`;
    const deed = purse(sim, gets)?.items.find(i => i.kind === 'deed'), home = gets === 'player' ? sim.playerHome : sim.map.buildings.indexOf(sim.agents[gets]?.home);
    const b = deed ? sim.map.buildings[deed.house] : home != null && home >= 0 ? sim.map.buildings[home] : sim.map.buildings.find(x => isEmpty(sim, x) && x.kind === 'house');
    if (!b || !sim.book?.[b.id]) return 'there was no house to write';
    const was = sim.book[b.id].owner; sim.book[b.id] = { owner: gets, since: sim.t, how: deed ? 'bought' : 'agreed with the steward' };
    for (const k of [was, ...sim.agents.filter(o => !o.gone && o.role !== 'child' && was != null && was !== 'player' && o.family === sim.agents[was]?.family).map(o => o.id)].filter(k => k != null && k !== 'player' && k !== gets && !sim.agents[k]?.gone))
      remember(sim, k, `On ${when(sim.t)} the steward wrote ${houseLabel(sim, b)} to ${nameOf(sim, gets)} in the book.`);
    return `${first(sim, giver)} wrote ${houseLabel(sim, b)} to ${nameOf(sim, gets)} in the steward's book`;
  }
  if (thing === 'marriage') return marry(sim, giver, gets, opts);
  // (the Haiku run: the steward said yes to carrying out his office under the stranger, and nothing changed) a power passes when the one
  // who carries it out agrees to do so at another's word: the same change as an order taken (authority.js takeWord)
  if (thing === "carrying out one of the lord's powers at someone's word") return takeWord(sim, giver, gets);
  return null;   // (keeping quiet, a task or a favour: remembered, below)
}
// a marriage agreed between the two: a man and a woman, both unwed; for an unwed woman, her head of household is asked in character
async function marry(sim, x, y, opts) {
  const she = [x, y].find(i => i !== 'player' && sexOf(sim.agents[i]) === 'f'), he = she === x ? y : x;
  const sexOfId = i => i === 'player' ? YOU_SEX : sexOf(sim.agents[i]);
  if (she == null || sexOfId(he) !== 'm') return 'in Ashwick a man weds a woman';
  if (!unwed(sim, sim.agents[she]) || (he === 'player' ? sim.playerSpouse != null && !sim.agents[sim.playerSpouse]?.gone : !unwed(sim, sim.agents[he]))) return 'one of them is already wed';
  const head = MARRY.familyHead ? headOf(sim, sim.agents[she]) : null;
  if (head && head.id !== he) {
    const h = await decide(sim, head, `${first(sim, she)} of your house has agreed to marry ${nameOf(sim, he)}. Think of your house's standing and needs, and of ${first(sim, she)}. Do you give her in marriage?`, opts);
    remember(sim, head.id, `On ${when(sim.t)} ${first(sim, she)} agreed to marry ${nameOf(sim, he)}, and you ${h.yes ? 'gave her' : 'refused'}${h.why ? ` (${h.why})` : ''}.`);
    if (!h.yes) { const d = await decide(sim, sim.agents[she], `${head.name} refuses to give you to ${nameOf(sim, he)} (${h.why || 'no reason given'}). Will you marry him anyway, against ${head.name.split(' ')[0]}'s will?`, opts);
      if (!d.yes) return `${head.name} would not give ${first(sim, she)} to ${nameOf(sim, he)}`; } }
  if (he === 'player') return wedYou(sim, she).text;
  wed(sim, he, she, sim.cat); return `${nameOf(sim, he)} and ${nameOf(sim, she)} were wed`;
}
export async function applyAgreement(sim, rec, ag, opts = {}) {
  const done = [await part(sim, ag.giver, ag.gets, ag.gives, ag.what, opts), ag.in_return !== 'nothing' && ag.in_return !== ag.gives ? await part(sim, ag.gets, ag.giver, ag.in_return, ag.what, opts) : null].filter(Boolean);
  const said = `${nameOf(sim, ag.giver)} agreed with ${nameOf(sim, ag.gets)}: ${ag.what}${ag.in_return !== 'nothing' ? `, for ${ag.in_return}` : ''}`;
  for (const k of [ag.giver, ag.gets].filter(x => x !== 'player')) remember(sim, k, `On ${when(sim.t)} you and ${nameOf(sim, k === ag.giver ? ag.gets : ag.giver)} agreed: ${ag.what}${ag.in_return !== 'nothing' ? `, for ${ag.in_return}` : ''}${done.length ? ` (${done.join('; ')})` : ''}.`);
  const e = record(sim, { kind: 'agreement', level: 'goal', text: said[0].toUpperCase() + said.slice(1) + (done.length ? `; ${done.join('; ')}` : ''), who: [ag.giver, ag.gets].filter(x => x !== 'player'), by: [ag.giver, ag.gets],
    known: Object.fromEntries([ag.giver, ag.gets].filter(x => x !== 'player').map(k => [k, 'did it'])) });
  if (sim.cat) spreadEvent(sim, sim.cat, e, ag.giver !== 'player' ? ag.giver : ag.gets, `What did ${first(sim, ag.giver)} and ${first(sim, ag.gets)} agree?`, null);
  ag.done = done; return done;
}
