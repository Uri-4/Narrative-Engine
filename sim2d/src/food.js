// Food, the food-rent and hunger (FARMING.md v1; Uri, 20 Oct). Real grain in real stores, so grain talk has stakes: a
// household's store comes from its fields (acres × yield × (1 − blight)), it eats every day, the lord's food-rent falls due
// at Martinmas (acres × mouths × rate), and a villager with too little goes hungry and, if it lasts, dies. What anyone does
// about it is theirs: the code only makes the numbers true, puts them in their prompt plainly, and urges the hungry hard
// (a nudge, stronger the nearer they are to empty; past FOOD.override, hunger comes before any plot).
// Deeds the planner may choose: ask someone for grain, steal grain (FLAG: how likely to be seen, to tune), sell a strip
// of land for grain, buy one with grain. The one asked decides in character (one yes/no of the model, with their numbers).
// Seasons and a market: v2; the player trading land: v2/v3. All numbers PLACEHOLDER (tests/food/sweep.mjs tunes them).
import { makeRng, hashSeed } from './rng.js';
import { CAL } from './calendar.js';
import { MIND, DEEDS, mindOf, nudge, deedDone, endGoal, remember, addSide, stepManner } from './minds.js';
import { generate } from './llm.js';
import { holderOf, obeys, refused } from './authority.js';
import { describeDisposition, alignmentText } from './dispositions.js';

export const FOOD = {
  on: false,
  yield: 8,            // bushels an acre harvested
  seed: 2,             // bushels an acre kept back to sow in spring (not eaten)
  other: 0.3,          // share of the harvest gone to ale, beasts and sales before winter (tests/food/sweep.mjs: with rent 0.3, 1 house short at Martinmas, a first starvation near day 56, a quarter dead by spring if no one acts)
  adult: 0.02,         // bushels a grown mouth eats a day (about 1.2 lb of grain)
  child: 0.012,
  frail: { child: 1.5, old: 1.3 },   // how much faster hunger takes them
  oldAt: 60,
  rent: 0.3,           // food-rent: bushels × acres × mouths (Uri: field size × size of household)
  martinmas: 14,       // the day it falls due
  hungerUp: 0.012,     // a day with nothing to eat, × (1 − share eaten) × frailty; 1 = dead (about 85 days with nothing)
  hungerDown: 0.02,
  worry: 30,           // days of grain left below which a house worries (the nudge begins)
  override: 0.5,       // hunger past which it comes before any plot they're in
  // (Uri, 21 Oct: "character should influence crime on a scale, but not hardcode"; f2-f5: all 6 of 6 hungry houses stole)
  // stealing is open to a villager on a given day with a chance from who they are and what it could cost them; whether they
  // steal when it is open is still the planner's choice. Who they are: alignment (good most, law next) and grievance, through
  // a logistic, strong at the extremes (Uri: "use logistic but flag for review"). What it could cost: the chance of being
  // seen times how hard the village has come down on thieves it caught (the ledger), weighed by fear (the lawful and the
  // anxious fear it more). PLACEHOLDER weights; tests/food/crime.mjs compares the formulas
  crime: { base: 0.35, k: 8, good: 0.6, law: 0.25, grievance: 0.15, fearBase: 0.5, fearLaw: 0.4, fearAnxious: 0.3, K: 4, retribution: 'logit' },
  stealSeen: 0.35,     // FLAG (Uri: "stealing ok but needs to be tuned"): chance a theft is seen by the house robbed
  stealShare: 0.25,    // of the store taken
  giveKeep: 30,        // days of their own household's grain a giver keeps back before sparing any (was 60: f4, all 17 asks refused)
  fieldPrice: 5,       // bushels for an acre
  sellAcres: 2,        // a strip
  // (Uri, 21 Oct: "references: what a bushel goes for in the village, record averages, and a prop market price that the real
  // market stands in for in v2") the market town's price, for the lord's and the buyer's reference. PLACEHOLDER until v2's market
  market: { acre: 20, owedPerBushel: 1.5 },   // an acre of land fetches about 20 bushels; grain lent comes back 1.5 for 1
  scale: 1,            // all stores × this (a test lever: --food-scale=0.2 makes a short run hungry)
  // (Uri, 20 Oct: food took over the story, f5: 72 of 118 talks about it against 22-38 before, with one house short) in talk,
  // a house's numbers only when they matter, the village's only in a real dearth; the planner sees them all. PLACEHOLDERS
  rentNear: 3,         // days before Martinmas the rent is on everyone's mind
  meterAt: 0.25,       // share of houses short (under FOOD.worry days) before the village's dearth is in every prompt
  craft: 60,           // days of grain a craft or office household (smith, priest, steward, alehouse) starts with, paid in kind
};
const CRAFT = ['smith', 'priest', 'steward', 'tavernkeeper'];

const farmers = sim => sim.agents.filter(a => !a.gone && !['stranger', 'raider', 'lord'].includes(a.role));
const housesOf = sim => { const h = {}; for (const a of farmers(sim)) (h[a.family || `#${a.id}`] ||= []).push(a); return h; };
const needOf = members => members.reduce((s, a) => s + (a.role === 'child' ? FOOD.child : FOOD.adult), 0);
const frailty = a => a.role === 'child' ? FOOD.frail.child : (a.age ?? 30) >= FOOD.oldAt ? FOOD.frail.old : 1;
export const houseOf = (sim, id) => sim.food?.houses[sim.agents[id]?.family || `#${id}`];

// the households, their fields and stores, from the setting and each one's lore
export function setupFood(sim) {
  CAL.martinmas = FOOD.martinmas;   // (the calendar's feast: calendar.js)
  if (!FOOD.on) return null;
  // the setting's one line on the village's hunger (Uri, 21 Oct: "one short line in setting is fine: the village is well fed,
  // the village is hungry"), from the share of households short of grain. PLACEHOLDER wording and steps
  (sim.settingFix ||= []).push(text => `${text} ${hungerLine(sim)}`);
  (sim.planExtras ||= []).push(lordPriceExtra(sim));   // (the lord may reset his grain price when he plans)
  // the setting's Martinmas follows the calendar (births.js settingNow)
  (sim.settingFix ||= []).push(text => text.replace(/Martinmas, when the food-rent is due, is two weeks away; it must be paid whatever the harvest\./, () => {
    const d = FOOD.martinmas - Math.floor(sim.t / 1440);
    return d > 1 ? `Martinmas, when the food-rent is due, is ${d} days away; it must be paid whatever the harvest.` : d === 1 ? 'Martinmas, when the food-rent is due, is tomorrow; it must be paid whatever the harvest.'
      : d === 0 ? 'Today is Martinmas: the food-rent is due, whatever the harvest.' : `Martinmas has passed, ${-d} day${d < -1 ? 's' : ''} ago: the steward has collected the food-rent.`; }));
  const rng = makeRng(hashSeed(sim.seed, 'food')), houses = {};
  for (const [f, members] of Object.entries(housesOf(sim))) {
    const lore = members.map(a => `${a.lore?.public || ''} ${a.lore?.private || ''}`).join(' ').toLowerCase();
    const craft = members.some(a => CRAFT.includes(a.role));
    const acres = craft ? 2 + rng.int(3) : 8 + rng.int(13);
    const blight = /blight|low fields|ruined/.test(lore) ? 0.6 + rng.next() * 0.2 : 0.15 + rng.next() * 0.25;
    const loss = /sold (your|his|her|their) seed/.test(lore) ? 0.3 : 0;
    const need = needOf(members);
    const store = Math.max(0, acres * FOOD.yield * (1 - blight) * (1 - loss) * (1 - FOOD.other) - acres * FOOD.seed) + (craft ? FOOD.craft * need : 0);
    houses[f] = { family: f, acres, blight: +blight.toFixed(2), store: store * FOOD.scale, paid: 0, owed: 0, rentDone: false };
  }
  const hall = { store: 0 };
  sim.foodDay = () => foodDay(sim); sim.foodText = (a, full) => foodText(sim, a, full);
  sim.foodPublic = () => foodPublic(sim);
  sim.foodUrgent = id => { const h = houseOf(sim, id); return !!h && daysLeft(sim, h) < FOOD.worry / 2; };   // (the hungry plan with the bigger model: minds.js)   // (hooks, so sim.js and minds.js don't import this)
  return (sim.food = { houses, hall, hunger: {}, starved: 0, rentIn: 0, rentDue: 0, trades: [] });
}

const rentOf = (sim, h) => h.acres * (housesOf(sim)[h.family] || []).length * FOOD.rent;
export const daysLeft = (sim, h) => { const n = needOf(housesOf(sim)[h.family] || []); return n ? h.store / n : Infinity; };

// once a day (sim.js): eat, the food-rent on Martinmas, hunger and the urge to act on it, death
export function foodDay(sim) {
  const F = sim.food; if (!FOOD.on || !F) return;
  const day = Math.round(sim.t / 1440), byHouse = housesOf(sim);
  for (const [f, members] of Object.entries(byHouse)) {
    const h = F.houses[f]; if (!h) continue;
    // (authority.js: the rent goes to whoever holds it; no one holding it, no one collects; under anyone but the lord each
    // household head obeys or refuses, and a refusal is an event)
    const rh = sim.powers ? holderOf(sim, 'rent') : undefined, lordly = rh !== undefined && typeof rh === 'number' && sim.agents[rh]?.role === 'lord';
    if (day === FOOD.martinmas && !h.rentDone && sim.powers && rh == null) h.rentDone = true;
    if (day === FOOD.martinmas && !h.rentDone && sim.powers && !lordly && !obeys(sim, members[0].id, rh, 'rent')) { h.rentDone = true; h.owed = rentOf(sim, h); refused(sim, members[0].id, rh, 'rent'); }
    if (day === FOOD.martinmas && !h.rentDone) {
      const due = rentOf(sim, h), paid = Math.min(due, h.store);
      h.store -= paid; h.paid = paid; h.owed = due - paid; h.rentDone = true; F.hall.store += paid; F.rentIn += paid; F.rentDue += due;
      if (h.owed > 0.05) deedDone(sim, members[0].id, { text: `The ${f} household could not pay all the food-rent: ${paid.toFixed(0)} of ${due.toFixed(0)} bushels`,
        did: members.map(a => a.id), saw: sim.agents.filter(a => !a.gone && ['steward', 'lord'].includes(a.role)).map(a => a.id), level: 'goal', result: 'short',
        question: `What will the lord do about the ${f} household's food-rent?` });
    }
    const need = needOf(members), eat = Math.min(need, h.store), fed = need ? eat / need : 1;
    h.store -= eat;
    for (const a of members) {
      const x = Math.max(0, (F.hunger[a.id] || 0) + (fed < 1 ? FOOD.hungerUp * (1 - fed) * frailty(a) : -FOOD.hungerDown));
      F.hunger[a.id] = x; (F.fed ||= {})[a.id] = fed;   // (fed: the share they ate today; hungry is going short today, f1)
      if (x >= 1) { starve(sim, a); continue; }
      if (a.role === 'child') continue;
      urge(sim, a, h, x);
    }
  }
}
function starve(sim, a) {
  sim.food.starved++;
  if (sim.world?.die) sim.world.die(a, 'hunger'); else sim.removeAgent(a.id, 'dead');
}
// the hungry are urged hard (Uri: "strongly urged to do something about it"): a nudge, as if sure of it, stronger the
// nearer the house is to empty; past FOOD.override, hunger comes before any plot
function urge(sim, a, h, hunger) {
  const left = daysLeft(sim, h), worry = Math.max(hunger * 2, left < FOOD.worry ? 1 - left / FOOD.worry : 0);
  if (worry <= 0) return;
  const m = mindOf(sim, a.id), food = /food|grain|bread|eat|hungry|starv/i;
  if (m.goal && !food.test(m.goal.aim) && hunger >= FOOD.override) {
    endGoal(sim, a.id, 'hunger came first', false, sim.cat);
    remember(sim, a.id, `Your household's hunger came before everything else; you put aside what you meant to do.`);
  }
  const n = { aim: `get food for the ${h.family} household`, why: left < 1 ? `Your household has no grain left` : `Your household has grain for about ${Math.round(left)} days`,
    event: true, group: false, drive: Math.min(1, 0.6 + 0.4 * worry) };
  if (!m.goal || hunger >= FOOD.override) nudge(sim, a.id, n);
  else if (!food.test(m.goal.aim)) addSide(sim, a.id, { aim: n.aim, group: false, strength: 0.7, why: n.why });   // (busy with a plot: a side aim, first when the plot ends)
}

export function hungerLine(sim) {
  const F = sim.food; if (!F) return '';
  const hs = Object.values(F.houses).filter(h => (housesOf(sim)[h.family] || []).length), short = hs.filter(h => daysLeft(sim, h) < FOOD.worry).length / Math.max(1, hs.length);
  return (short === 0 ? 'For now, Ashwick is fed.' : short <= 0.25 ? 'A few households in Ashwick are short of grain.' : short <= 0.5 ? 'Many in Ashwick are going hungry.' : 'Most of Ashwick is going hungry.') +
    (F.starved ? ` ${F.starved > 1 ? 'Some have' : 'One has'} starved.` : '');
}
// what grain has gone for: the village's own trades, averaged (land for grain; grain owed back), and the market town's (prop)
function trade(sim, kind, bushels, price) { (sim.food.trades ||= []).push({ t: sim.t, kind, bushels, price }); }
export function pricesText(sim) {
  const T = sim.food?.trades || [], land = T.filter(x => x.kind === 'land'), owe = T.filter(x => x.kind === 'owe');
  const acre = land.length ? land.reduce((s, x) => s + x.bushels, 0) / land.reduce((s, x) => s + x.price, 0) : null;
  const back = owe.length ? owe.reduce((s, x) => s + x.price, 0) / owe.reduce((s, x) => s + x.bushels, 0) : null;
  const here = [acre && `an acre has gone for about ${acre.toFixed(acre < 10 ? 1 : 0)} bushels (${land.length} sale${land.length > 1 ? 's' : ''})`,
    back && `grain bought on credit has been owed back about ${back.toFixed(1)} for 1 (${owe.length} time${owe.length > 1 ? 's' : ''})`].filter(Boolean);
  return `In Ashwick lately: ${here.length ? here.join('; ') : 'no land or grain has changed hands'}. At the market town an acre fetches about ${FOOD.market.acre} bushels, and grain lent comes back about ${FOOD.market.owedPerBushel} for 1.`;
}
// in each villager's prompt: their own household's numbers, plainly, and the village's starvation meter (the setting)
export function foodText(sim, a, full = false) {
  const F = sim.food, h = F && houseOf(sim, a.id); if (!FOOD.on || !F) return '';
  const out = [], day = Math.round(sim.t / 1440);
  const matters = h && (full || daysLeft(sim, h) < FOOD.worry || (!h.rentDone && FOOD.martinmas - day <= FOOD.rentNear) || h.owed > 0.05 ||
    (F.fed?.[a.id] ?? 1) < 1 || (F.hunger[a.id] || 0) >= 0.1);
  if (matters) {
    const left = daysLeft(sim, h);
    // (21 Oct: "grain in store for about no days", beside "nothing left to eat" below) when it's gone, the line below says so
    out.push(left < 1 ? `Your household holds ${h.acres} acres.` : `Your household holds ${h.acres} acres; there is grain in store for about ${Math.round(left)} days.`);
    if (!h.rentDone) out.push(`The lord's food-rent, ${rentOf(sim, h).toFixed(0)} bushels, is due at Martinmas, in ${Math.max(0, FOOD.martinmas - day)} days.`);
    else if (h.owed > 0.05) out.push(`You still owe the lord ${h.owed.toFixed(0)} bushels of the food-rent.`);
    const x = F.hunger[a.id] || 0;
    const ate = F.fed?.[a.id] ?? 1;
    if (x >= 0.4) out.push('You are starving.'); else if (ate < 1 || x >= 0.1) out.push(ate < 0.5 ? 'You have gone hungry: there was little or nothing to eat today.' : 'You are hungry.');
    // (the urge, for those busy with a plot too: a nudge reaches only those without a goal, mechanics test)
    if (left < FOOD.worry || ate < 1 || x >= 0.1) out.push((left < 1 ? 'Your household has nothing left to eat: you must find food, now, whatever it takes.'
      : `Your household will go hungry within ${Math.round(left)} days unless you do something about it.`) +
      // (a plain fact of the world, not a script: f2's hungry planned only questions, "ask Hild what she knows", never for grain)
      ' Grain comes only by someone giving, lending or selling it to you (for land, if you have nothing else), or by taking it.');
  }
  const hs = Object.values(F.houses).filter(x => (housesOf(sim)[x.family] || []).length);
  if (full || F.starved || hs.filter(x => daysLeft(sim, x) < FOOD.worry).length >= FOOD.meterAt * hs.length) out.push(villageMeter(sim));
  return out.join(' ');
}
// what everyone can know of who has grain: the land each house holds (fields are seen), and the food-rent the hall took in
// (f3: 10 of 13 asked Hild, whose house had 2 bushels; no one asked the hall, which had taken in 75)
export function foodPublic(sim) {
  const F = sim.food, byHouse = housesOf(sim), land = Object.values(F.houses).filter(h => byHouse[h.family]?.length).sort((a, b) => b.acres - a.acres)
    .map(h => `the ${h.family} household (${byHouse[h.family].filter(a => a.role !== 'child').map(a => a.name.split(' ')[0]).join(', ')}) ${h.acres} acres${h.blight >= 0.5 ? ', badly blighted' : h.blight >= 0.3 ? ', some blight' : ''}`).join('; ');   // (blight is seen too: all asked the biggest, blighted house)
  const lord = sim.agents.find(a => a.role === 'lord' && !a.gone);
  return `Land held, as all can see: ${land}.` + (F.rentIn > 0 && lord ? ` ${lord.name}'s hall has taken in ${F.rentIn.toFixed(0)} bushels of food-rent. ${priceText(F.price)}` : '');
}
export function villageMeter(sim) {
  const F = sim.food, hs = Object.values(F.houses).filter(h => (housesOf(sim)[h.family] || []).length), empty = hs.filter(h => daysLeft(sim, h) < 1).length,
    low = hs.filter(h => daysLeft(sim, h) < FOOD.worry).length, hungry = farmers(sim).filter(a => (F.fed?.[a.id] ?? 1) < 1 || (F.hunger[a.id] || 0) >= 0.1).length;
  return `In Ashwick: ${empty} of ${hs.length} households have no grain left, ${low} have less than a month's; ${hungry} villagers go hungry` +
    (F.starved ? `, and ${F.starved} have starved.` : '.');
}

// the one asked decides, in character, with their own numbers in front of them (one yes/no)
const YES = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
async function decides(sim, id, question) {
  const a = sim.agents[id], d = sim.dispositions[id] || {};
  const r = await generate([{ role: 'user', content: `You are ${a.name} of Ashwick, a medieval village${a.lore?.public ? `: you ${a.lore.public}` : ''}. ` +
    `${d.agreeableness >= 0.6 ? 'You are generous by nature. ' : d.agreeableness <= 0.35 ? 'You look after your own first. ' : ''}${foodText(sim, a)}\n${question}\nanswer: "yes" or "no".` }],
    { format: YES, temperature: 0.3, seed: hashSeed(sim.seed, `${id} ${sim.t}`) });
  return r?.answer === 'yes';
}
// (Uri, 21 Oct: "villagers should be able to buy back food from the lord, if he wishes, and he sets the price") the lord, in
// character, with the hall's store and the buyer's lot before him: whether he sells, how much, and his price, in land or in
// grain owed at the next harvest. Nothing in the code sets the price
// The lord's price (Uri, 21 Oct): a standing price, set by the lord himself, in character, at the first ask; later buyers pay
// it with no call, and he may change it whenever he plans (minds.js sim.planExtras: his planner sees it and can reset it).
// His mood and character are in front of him both times. Nothing in the code sets the price
const PRICE = { sell: { type: 'string', enum: ['yes', 'no'] }, pay: { type: 'string', enum: ['land', 'owe'] }, rate: { type: 'number' } };
const priceAsk = () => `Set the price your hall sells grain at: "sell" yes or no; "pay" in "land" or "owe" (grain owed you at next harvest); ` +
  `"rate": for land, the bushels you give for an acre; for owe, the bushels owed back for each bushel.`;
export const priceText = p => !p ? 'The lord has set no price for the hall\'s grain yet.' : p.sell === 'no' ? 'The lord sells no grain from his hall.'
  : `The lord's hall sells grain ${p.pay === 'land' ? `at ${p.rate.toFixed(p.rate < 10 ? 1 : 0)} bushels for an acre of land` : `on credit, ${p.rate.toFixed(1)} bushels owed at next harvest for each bushel`}.`;
const setPrice = (sim, r) => { if (!r?.sell) return; const rate = Number(r.rate);
  if (r.sell === 'no') sim.food.price = { sell: 'no', t: sim.t }; else if (rate > 0 && ['land', 'owe'].includes(r.pay)) sim.food.price = { sell: 'yes', pay: r.pay, rate, t: sim.t }; };
const lordSelf = (sim, L) => { const d = sim.dispositions[L.id], m = sim.mind?.[L.id], g = m?.goal;
  return `${d ? `You are ${describeDisposition(d)}. ${alignmentText(d) ? alignmentText(d) + ' ' : ''}` : ''}${m?.mood?.strength >= 0.3 ? `You are ${m.mood.strength > 0.7 ? 'deeply ' : ''}${m.mood.kind}. ` : ''}${g ? `You mean to ${g.aim}. ` : ''}`; };
async function firstPrice(sim, L, buyerId) {
  const h = houseOf(sim, buyerId);
  const r = await generate([{ role: 'user', content: `You are ${L.name}, lord of Ashwick, a medieval village. ${lordSelf(sim, L)}Your hall holds ${sim.food.hall.store.toFixed(0)} bushels of grain, ` +
    `the food-rent taken in. ${sim.agents[buyerId].name}, whose household holds ${h.acres} acres and has ${h.store < 1 ? 'no grain left' : `about ${Math.round(daysLeft(sim, h))} days of grain`}, ` +
    `is the first to ask to buy grain from your hall. (An acre yields about ${FOOD.yield} bushels in a year; a household eats about 2 a month.) ${pricesText(sim)} ` +
    `There is no coin to speak of. ${priceAsk()}` }], { format: { type: 'object', properties: PRICE, required: ['sell', 'pay', 'rate'] }, temperature: 0.4, seed: hashSeed(sim.seed, `price ${sim.t}`), model: MIND.planModel });
  setPrice(sim, r); (sim.food.priceLog ||= []).push({ t: sim.t, how: 'first ask', ...sim.food.price });
}
// the lord's planner: the price before him, his to change
export function lordPriceExtra(sim) {
  return { who: (sim, id) => FOOD.on && sim.food && (sim.powers ? holderOf(sim, 'prices') === id : sim.agents[id]?.role === 'lord') && sim.food.hall.store >= 1,
    prompt: sim => `${priceText(sim.food.price)} (Your hall holds ${sim.food.hall.store.toFixed(0)} bushels.) ${pricesText(sim)} You may keep your price or change it as you see fit. ${priceAsk()}`,
    props: PRICE, apply: (sim, id, r) => { const before = JSON.stringify(sim.food.price); setPrice(sim, r);
      if (JSON.stringify(sim.food.price) !== before) (sim.food.priceLog ||= []).push({ t: sim.t, how: 'his planning', ...sim.food.price }); } };
}
// how hard Ashwick has come down on thieves it caught: of the thefts seen, the share whose thief was then driven out,
// attacked or killed within 3 days (from 1 caught and 1 let go, before any: a middling 0.5)
export function punishment(sim) {
  const L = sim.ledger || [], caught = L.filter(e => e.kind === 'steal_grain' && /^\S/.test(e.text) && !/^Someone/.test(e.text));
  const hit = caught.filter(e => L.some(x => x.t > e.t && x.t - e.t <= 3 * 1440 && ['drive_out', 'attack', 'death'].includes(x.kind) && x.who.slice(1).concat(x.who).includes(e.who[0]) && x.who[0] !== e.who[0])).length;
  return (hit + 1) / (caught.length + 2);
}
export const risk = sim => FOOD.stealSeen * punishment(sim);
// the chance stealing is open to them today (FOOD.crime): who they are, then what it could cost; mode to compare formulas
export function boldness(sim, id, mode = FOOD.crime.retribution) {
  const d = sim.dispositions[id] || {}, C = FOOD.crime, v = k => (d[k] ?? 0.5) - 0.5;
  const c = 2 * (C.good * -v('good') + C.law * -v('law') + C.grievance * v('grievance'));   // -1 (saintly) .. 1 (the worst)
  const logit = Math.log(C.base / (1 - C.base)), sig = x => 1 / (1 + Math.exp(-x));
  const r = risk(sim), fear = Math.min(1, C.fearBase + C.fearLaw * v('law') * 2 + C.fearAnxious * v('neuroticism') * 2);
  if (mode === 'none') return sig(C.k * c + logit);
  if (mode === 'times') return sig(C.k * c + logit) * (1 - r * fear);   // the chance, cut by the fear-weighed risk
  if (mode === 'gain') { const h = houseOf(sim, id), want = h ? Math.max(0, 1 - daysLeft(sim, h) / FOOD.worry) : 0;   // need against risk
    return sig(C.k * c + logit) * (want >= r * fear * 2 ? 1 : want / (r * fear * 2 || 1)); }
  return sig(C.k * c + logit - C.K * r * fear);   // 'logit': the risk weighs against who they are, before the curve
}
const say = (sim, id) => sim.agents[id].name;
function move(from, to, n) { from.store -= n; to.store += n; }

// the deeds (registered when food is set up, like the lord's decree: an import cycle otherwise)
export function registerFoodDeeds() {
  const has = (sim, id) => FOOD.on && !!houseOf(sim, id);
  // (Uri: the hungry "strongly urged"; tests/food: with grain gone, the small planner only asked who might have some)
  const urgent = (sim, id) => { const h = houseOf(sim, id); return h && daysLeft(sim, h) < FOOD.worry / 2 ? 'your household is going hungry: the plainest way to feed it now' : ''; };
  Object.assign(DEEDS, {
    ask_grain: { otherHouse: true, urgent, spoken: true, text: 'ask {person}, of another household, to give or lend your household grain', target: 'person', who: has,
      async begin(sim, id, st) {
        // (asked of the lord, it's the hall's grain, the food-rent in: tests/food, the 7B asked Wulfhere twice and nothing happened)
        const lordly = ['lord', 'steward'].includes(sim.agents[st.person]?.role), mine = houseOf(sim, id), theirs = lordly ? sim.food.hall : houseOf(sim, st.person);
        if (!mine || !theirs || mine === theirs) return;
        const keep = lordly ? 0 : needOf(housesOf(sim)[theirs.family]) * FOOD.giveKeep;
        const want = Math.max(1, needOf(housesOf(sim)[mine.family]) * 21), can = Math.max(0, theirs.store - keep), give = Math.min(want, can * 0.5);
        const yes = give >= 1 && await decides(sim, st.person, `${say(sim, id)}'s household is short of grain, and ${say(sim, id)} comes to you${stepManner(sim, st)} to ask you to give or lend them about ${give.toFixed(0)} bushels. Do you?`);   // (how they ask, and who came with them: minds.js)
        if (yes) move(theirs, mine, give);
        deedDone(sim, id, { text: yes ? `${say(sim, st.person)} gave ${say(sim, id)}'s household ${give.toFixed(0)} bushels of grain` : `${say(sim, st.person)} would not give ${say(sim, id)} grain`,
          did: [id], to: [st.person], result: yes ? 'agreed' : 'refused' });
      } },
    buy_grain: { otherHouse: true, urgent, spoken: true, text: "buy grain from {person}'s hall (the lord or his steward), at the lord's price", target: 'person',
      who: (sim, id) => has(sim, id) && sim.food.hall.store >= 1 && sim.food.price?.sell !== 'no',
      async begin(sim, id, st) {
        // whoever was named, it's the lord's grain at the lord's price; the first to ask has him set it (a call), the rest pay it
        // (authority.js: whoever holds the hall's grain price sells it; the lord until someone takes it)
        const h = holderOf(sim, 'prices'), lord = (typeof h === 'number' ? sim.agents[h] : null) || sim.agents.find(a => a.role === 'lord' && !a.gone), mine = houseOf(sim, id);
        if (!lord || !mine) return deedDone(sim, id, { text: `${say(sim, id)} went to buy grain at the hall, but there was no lord to sell it`, did: [id], to: [], result: 'refused' });
        if (!sim.food.price) await firstPrice(sim, lord, id);
        const p = sim.food.price, want = Math.max(1, needOf(housesOf(sim)[mine.family]) * 30);
        if (!p || p.sell !== 'yes') return deedDone(sim, id, { text: `${lord.name} would not sell ${say(sim, id)} grain from the hall`, did: [id], to: [lord.id], result: 'refused' });
        // land: whole acres, as many as a month's grain takes (one at least), never the last; owe: the month's grain, owed at his rate
        const acres = p.pay === 'land' ? Math.min(Math.max(1, Math.round(want / p.rate)), mine.acres - 1) : 0;
        const bushels = Math.min(sim.food.hall.store * 0.5, p.pay === 'land' ? acres * p.rate : want);
        if (bushels < 1 || (p.pay === 'land' && acres < 1)) return deedDone(sim, id, { text: `${say(sim, id)} could not meet ${lord.name}'s price for grain`, did: [id], to: [lord.id], result: 'refused' });
        move(sim.food.hall, mine, bushels); trade(sim, p.pay, bushels, p.pay === 'land' ? acres : bushels * p.rate);
        if (p.pay === 'land') { mine.acres -= acres; sim.food.hall.acres = (sim.food.hall.acres || 0) + acres; } else mine.owed = (mine.owed || 0) + bushels * p.rate;
        deedDone(sim, id, { text: `${say(sim, id)} bought ${bushels.toFixed(0)} bushels of grain from ${lord.name}'s hall for ${p.pay === 'land' ? `${acres} acre${acres > 1 ? 's' : ''} of land` : `${(bushels * p.rate).toFixed(0)} bushels owed at next harvest`}`,
          did: [id], to: [lord.id], result: 'agreed' });
      } },
    steal_grain: { otherHouse: true, urgent, text: "steal grain from {person}'s store (another household's)", target: 'person', harms: true, who: (sim, id) => has(sim, id) && makeRng(hashSeed(sim.seed, `bold ${id} ${Math.floor(sim.t / 1440)}`)).chance(boldness(sim, id)),
      begin(sim, id, st) {
        const mine = houseOf(sim, id), theirs = houseOf(sim, st.person); if (!mine || !theirs || mine === theirs) return;
        const take = theirs.store * FOOD.stealShare, rng = makeRng(hashSeed(sim.seed, `steal ${id} ${sim.t}`)), seen = rng.chance(FOOD.stealSeen);
        move(theirs, mine, take);
        const robbed = (housesOf(sim)[theirs.family] || []).map(a => a.id);
        if (seen) deedDone(sim, id, { text: `${say(sim, id)} stole ${take.toFixed(0)} bushels of grain from the ${theirs.family} household's store`, did: [id], to: [st.person], saw: robbed, result: 'seen' });
        else deedDone(sim, id, { text: `Someone took ${take.toFixed(0)} bushels of grain from the ${theirs.family} household's store`, did: [id], to: robbed, result: 'unseen' });
      } },
    sell_land: { otherHouse: true, urgent, spoken: true, text: 'sell a strip of your land to {person} for grain', target: 'person', who: (sim, id) => has(sim, id) && houseOf(sim, id).acres > FOOD.sellAcres,
      async begin(sim, id, st) {
        const mine = houseOf(sim, id), theirs = houseOf(sim, st.person); if (!mine || !theirs || mine === theirs) return;
        const price = FOOD.sellAcres * FOOD.fieldPrice, yes = theirs.store >= price && await decides(sim, st.person, `${say(sim, id)} offers to sell you ${FOOD.sellAcres} acres of land for ${price} bushels of grain. Do you buy?`);
        if (yes) { move(theirs, mine, price); mine.acres -= FOOD.sellAcres; theirs.acres += FOOD.sellAcres; trade(sim, 'land', price, FOOD.sellAcres); }
        deedDone(sim, id, { text: yes ? `${say(sim, id)} sold ${FOOD.sellAcres} acres to ${say(sim, st.person)} for ${price} bushels of grain` : `${say(sim, st.person)} would not buy ${say(sim, id)}'s land`,
          did: [id], to: [st.person], result: yes ? 'agreed' : 'refused' });
      } },
    buy_land: { otherHouse: true, spoken: true, text: 'buy a strip of land from {person} with grain', target: 'person', who: (sim, id) => has(sim, id) && houseOf(sim, id).store >= FOOD.sellAcres * FOOD.fieldPrice * 2,
      async begin(sim, id, st) {
        const mine = houseOf(sim, id), theirs = houseOf(sim, st.person); if (!mine || !theirs || mine === theirs || theirs.acres <= FOOD.sellAcres) return;
        const price = FOOD.sellAcres * FOOD.fieldPrice, yes = await decides(sim, st.person, `${say(sim, id)} offers you ${price} bushels of grain for ${FOOD.sellAcres} acres of your land. Do you sell?`);
        if (yes) { move(mine, theirs, price); theirs.acres -= FOOD.sellAcres; mine.acres += FOOD.sellAcres; trade(sim, 'land', price, FOOD.sellAcres); }
        deedDone(sim, id, { text: yes ? `${say(sim, id)} bought ${FOOD.sellAcres} acres from ${say(sim, st.person)} for ${price} bushels of grain` : `${say(sim, st.person)} would not sell land to ${say(sim, id)}`,
          did: [id], to: [st.person], result: yes ? 'agreed' : 'refused' });
      } },
  });
}
