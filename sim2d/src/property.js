// Property (Uri, 24 Oct: "buying and selling of property and occupying of empty property however it came to be emptied"; "head of a
// household [owns it] and no he doesn't have to live there. Add currency. Give houses storage space for grain and coin as well as
// personal inventory. Empty means no owner. Ownership should be handled in the steward's ledger, so you must convince the steward
// (make this difficult: you need evidence)"; evidence: a deed of sale, witnesses, the book's own entries; the steward can be bribed,
// "and it can come out"; "if a family doesn't care if their house is stolen that's a huge bug").
//  - the steward's book (sim.book): who owns each building, as the steward wrote it. It is the steward's word, not the truth: it can
//    be stale (an owner dead) or wrong (a bribe). A house whose owner, as written, is dead or gone, or none, is empty: anyone may
//    move in, and anyone may ask the steward to write it to them.
//  - coin: a household's store holds coin beside its grain (food.js houses[family].coin); each person carries their own
//    (a.inv: coin, grain, items; the stranger's: sim.youInv). A sale gives the buyer a deed (an item).
//  - selling: the owner decides in character whether to sell at the price; the deed goes to the buyer. The book changes only when the
//    steward writes it: the buyer goes to the steward with what they have (the deed, who saw the sale, what the book says, coin if
//    they offer it), and the steward, a careful keeper who wants proof, decides in character. A bribe taken is a secret of the
//    steward's (and the giver's), which may slip in drink like any.
//  - the family cares: whoever the book took a house from, and their kin, hear at once, remember it and are moved to get it back
//    (an event nudge: whether they try is theirs); so for a house moved into.
// All numbers PLACEHOLDER (tests: tests/world/property.mjs).
import { DEEDS, deedDone, decide, remember, nudge, when, spreadEvent, MIND } from './minds.js';
import { record } from './ledger.js';
import { sexOf } from './village.js';

export const PROP = {
  on: true,
  coin: { household: 22, steward: 40, lord: 150, person: 3, you: 30 },   // to start with (a household's savings just buy a house)
  housePrice: 24,     // coin a house sells for
  bribe: 10,          // coin offered the steward with a claim, when one is offered
};
const first = a => a.name.split(' ')[0];
const nameOf = (sim, id) => id === 'you' ? 'the stranger in the blue cloak' : sim.agents[id]?.name ?? 'no one';
const houseName = (sim, b) => { const r = (sim.book?.[b.id]?.owner); return b.kind === 'house' ? `the house ${r != null && r !== 'you' && sim.agents[r] ? `of ${nameOf(sim, r)}` : 'by the ' + (b.door % sim.map.W < sim.map.W / 2 ? 'west' : 'east') + ' road'}` : `the ${b.kind === 'manor' ? 'hall' : b.kind === 'tavern' ? 'alehouse' : b.kind}`; };
export const houseLabel = houseName;
// the head of a household: its eldest grown man, else its eldest grown one (PLACEHOLDER)
const headAmong = list => [...list].sort((a, b) => ((sexOf(b) === 'm') - (sexOf(a) === 'm')) || ((b.age ?? 0) - (a.age ?? 0)))[0] || null;

export function setupProperty(sim) {
  if (!PROP.on) return;
  sim.book = {};
  for (const b of sim.map.buildings) {
    if (b.kind === 'chapel') continue;   // (the Church's)
    const here = sim.agents.filter(a => !a.gone && a.home === b && a.role !== 'child');
    const lord = b.kind === 'manor' && sim.agents.find(a => a.role === 'lord');
    sim.book[b.id] = { owner: (lord || headAmong(here))?.id ?? null, since: 0, how: 'of old' };
  }
  for (const [fam, h] of Object.entries(sim.food?.houses || {})) h.coin ??= PROP.coin.household + (sim.agents.some(a => a.family === fam && a.role === 'steward') ? PROP.coin.steward : 0);
  if (sim.food?.hall) sim.food.hall.coin ??= PROP.coin.lord;
  for (const a of sim.agents) a.inv ??= { coin: PROP.coin.person, grain: 0, items: [] };
  sim.youInv ??= { coin: PROP.coin.you, grain: 0, items: [] };
  registerPropertyDeeds();
}
export const ownerOf = (sim, b) => { const o = sim.book?.[b.id]?.owner; return o == null || (o !== 'you' && sim.agents[o]?.gone) ? null : o; };   // (null: empty)
export const isEmpty = (sim, b) => b.kind !== 'chapel' && !!sim.book?.[b.id] && ownerOf(sim, b) == null;
const steward = sim => sim.agents.find(a => !a.gone && a.role === 'steward');
const purse = (sim, id) => id === 'you' ? sim.youInv : sim.agents[id]?.inv;
// what one can pay with: their own purse and, for a villager, their household's coin
const canPay = (sim, id, n) => (purse(sim, id)?.coin || 0) + (id !== 'you' ? sim.food?.houses?.[sim.agents[id].family]?.coin || 0 : 0) >= n;
function pay(sim, from, to, n) {
  let left = n; const p = purse(sim, from), h = from !== 'you' ? sim.food?.houses?.[sim.agents[from]?.family] : null;
  const take = s => { const k = Math.min(s?.coin || 0, left); if (s) s.coin -= k; left -= k; };
  take(p); take(h);
  const into = to === 'you' ? sim.youInv : sim.food?.houses?.[sim.agents[to]?.family] || sim.agents[to]?.inv; if (into) into.coin = (into.coin || 0) + n - left;
  return left === 0;
}
// those who'd care that the book took this house from them: the owner as written, and their kin
const careOf = (sim, owner) => owner == null || owner === 'you' ? [] : [owner, ...sim.agents.filter(o => !o.gone && o.role !== 'child' && o.id !== owner && o.family === sim.agents[owner]?.family).map(o => o.id)].filter(k => !sim.agents[k]?.gone);
function theyCare(sim, b, from, to, how) {   // (the owner as written, or the kin of one dead or gone)
  for (const k of careOf(sim, from)) {
    remember(sim, k, `On ${when(sim.t)} ${houseName(sim, b)} was ${how} ${nameOf(sim, to)}.`);
    nudge(sim, k, { aim: `get back ${k === from ? 'your' : 'your family\'s'} house from ${nameOf(sim, to)}`, why: `${houseName(sim, b)} was ${how} ${nameOf(sim, to)}`, event: true, group: true, target: nameOf(sim, to) });
  }
}

// ── selling: the owner decides in character; the buyer pays and gets a deed. The book is the steward's to change
export async function sellHouse(sim, buyer, seller, opts = {}) {
  const b = sim.map.buildings.find(x => sim.book?.[x.id]?.owner === seller && ownerOf(sim, x) === seller && x.kind === 'house');
  const no = text => ({ yes: false, text });
  if (!b) return no(`${nameOf(sim, seller)} owns no house to sell`);
  if (!canPay(sim, buyer, PROP.housePrice)) return no(`${nameOf(sim, buyer)} has not the ${PROP.housePrice} coin for ${houseName(sim, b)}`);
  const s = sim.agents[seller], d = await decide(sim, s, `${nameOf(sim, buyer)} offers you ${PROP.housePrice} coin for your house, ${houseName(sim, b)}${s.home === b ? ', where you live' : ''}. Think of your household and where you would live. Do you sell?`, opts);
  remember(sim, seller, `On ${when(sim.t)} ${nameOf(sim, buyer)} offered you ${PROP.housePrice} coin for your house, and you ${d.yes ? 'sold it' : 'would not sell'}${d.why ? ` (${d.why})` : ''}.`);
  if (!d.yes) return no(`${nameOf(sim, seller)} would not sell ${houseName(sim, b)} to ${nameOf(sim, buyer)}${d.why ? `: ${d.why}` : ''}`);
  pay(sim, buyer, seller, PROP.housePrice);
  const near = sim.agents.filter(o => !o.gone && o.id !== seller && Math.hypot(o.x - s.x, o.y - s.y) < 6).map(o => o.id);
  const text = `${nameOf(sim, seller)} sold ${houseName(sim, b)} to ${nameOf(sim, buyer)} for ${PROP.housePrice} coin`;
  const e = record(sim, { kind: 'sale', level: 'goal', text: text[0].toUpperCase() + text.slice(1), who: [seller, buyer].filter(x => x !== 'you'),
    known: { ...Object.fromEntries(near.map(k => [k, 'saw it'])), [seller]: 'was there', ...(buyer !== 'you' ? { [buyer]: 'did it' } : {}) } });
  purse(sim, buyer)?.items.push({ kind: 'deed', house: b.id, from: seller, to: buyer, t: sim.t, entry: e.id });
  spreadEvent(sim, sim.cat, e, seller, `Who owns ${houseName(sim, b)} now?`, null);
  return { yes: true, text, house: b.id };
}

// ── the book: one asks the steward to write a house to them; what they have to show is set before the steward, who decides in
// character (a careful keeper who wants proof). coin: a bribe offered with it (0: none)
export async function claimHouse(sim, claimant, b, coin = 0, opts = {}) {
  const st = steward(sim), entry = sim.book?.[b?.id], no = text => ({ yes: false, text });
  if (!b || !entry) return no('there is no such house in the book');
  if (!st) return no('there is no steward to keep the book');
  if (entry.owner === claimant) return no(`${houseName(sim, b)} is already written to ${nameOf(sim, claimant)}`);
  const was = entry.owner, wasName = nameOf(sim, was), wasGone = was != null && was !== 'you' && sim.agents[was]?.gone;
  const deeds = (purse(sim, claimant)?.items || []).filter(i => i.kind === 'deed' && i.house === b.id);
  const sale = deeds.map(d => sim.ledger.find(e => e.id === d.entry)).find(Boolean);
  const saw = sale ? Object.entries(sale.known || {}).filter(([k, v]) => (v.how ?? v) === 'saw it' && !sim.agents[k]?.gone).map(([k]) => nameOf(sim, +k)) : [];
  const facts = [
    `The book has ${houseName(sim, b)} written to ${was == null ? 'no one' : wasName}${entry.how === 'of old' ? ', as it has always been' : `, since ${when(entry.since)} (${entry.how})`}.`,
    wasGone ? `${wasName} is ${sim.agents[was].gone === 'dead' ? 'dead' : 'gone from Ashwick'}, as everyone knows.` : was != null ? `${wasName} is alive and in Ashwick.` : '',
    deeds.length ? `${nameOf(sim, claimant)} shows you a deed of sale for it from ${deeds.map(d => nameOf(sim, d.from)).join(', ')}, made ${when(deeds[0].t)}.` : `${nameOf(sim, claimant)} has no deed of sale for it.`,
    sale ? (saw.length ? `${saw.join(', ')} saw the sale and can say so.` : 'No one but the two of them saw the sale.') : '',
    deeds.length && deeds[0].from !== was ? `The deed is from ${nameOf(sim, deeds[0].from)}, not from ${wasName}, whom the book names.` : '',
    coin > 0 ? `${nameOf(sim, claimant)} presses ${coin} coin into your hand, for your trouble.` : '',
  ].filter(Boolean).join(' ');
  const d = await decide(sim, st, `You keep the steward's book of who owns what in Ashwick. You write a change only on proof, and a wrong entry is on your head. ${nameOf(sim, claimant)} asks you to write ${houseName(sim, b)} to them. ${facts} ` +
    `Do you write it to ${nameOf(sim, claimant)}?${coin > 0 ? ' (If you say no, you give the coin back.)' : ''}`, opts);
  remember(sim, st.id, `On ${when(sim.t)} ${nameOf(sim, claimant)} asked you to write ${houseName(sim, b)} to them in the book, and you ${d.yes ? 'wrote it' : 'would not'}${d.why ? ` (${d.why})` : ''}.`);
  const tookBribe = d.yes && coin > 0 && canPay(sim, claimant, coin) && pay(sim, claimant, st.id, coin);
  if (!d.yes) return no(`${st.name} would not write ${houseName(sim, b)} to ${nameOf(sim, claimant)}${d.why ? `: ${d.why}` : ''}`);
  const label = houseName(sim, b);
  sim.book[b.id] = { owner: claimant, since: sim.t, how: deeds.length ? 'bought' : tookBribe ? 'written for coin' : 'claimed' };
  const e = record(sim, { kind: 'book', level: 'goal', text: `${st.name} wrote ${label} to ${nameOf(sim, claimant)} in the steward's book`, who: [st.id, claimant].filter(x => x !== 'you'),
    known: Object.fromEntries([[st.id, 'did it'], ...(claimant !== 'you' ? [[claimant, 'was there']] : []), ...careOf(sim, was).map(k => [k, 'heard'])]) });
  spreadEvent(sim, sim.cat, e, st.id, `Who owns ${label} now?`, null);
  // (a sale the owner made, written on its deed: they are told; anything else, a house taken from them: they care, moved to get it back)
  if (deeds.some(d => d.from === was)) for (const k of careOf(sim, was)) remember(sim, k, `On ${when(sim.t)} the steward wrote ${label} to ${nameOf(sim, claimant)}, who bought it.`);
  else theyCare(sim, b, was, claimant, 'written in the steward\'s book to');
  if (tookBribe) {   // a secret of the steward's (and the giver's): it can slip in drink, like any (minds.js secrets, births.js voiceOdds)
    const bx = record(sim, { kind: 'bribe', level: 'step', text: `${st.name} took ${coin} coin from ${nameOf(sim, claimant)} to write ${label} to them`, who: [st.id], known: { [st.id]: 'did it', ...(claimant !== 'you' ? { [claimant]: 'was there' } : {}) } });
    spreadEvent(sim, sim.cat, bx, st.id, `Did ${st.name} take coin to write ${label}?`, null);
    for (const k of [st.id, claimant].filter(x => x !== 'you')) { const c = sim.cat?.entries?.get(bx.claim); if (c) ((sim.secrets ||= {})[k] ||= {})[c.topic] = { entry: bx.id, claim: bx.claim, text: bx.text, t: sim.t }; }
  }
  return { yes: true, text: `${st.name} wrote ${label} to ${nameOf(sim, claimant)} in the steward's book${tookBribe ? ` (for ${coin} coin)` : ''}`, bribe: !!tookBribe };
}

// ── moving into an empty house (no owner in the book): anyone may; their kin of the last owner hear and care
export function takeHouse(sim, who, b) {
  if (!isEmpty(sim, b)) return { yes: false, text: `${houseName(sim, b)} is not empty: the book has it ${nameOf(sim, sim.book[b.id].owner)}'s` };
  const label = houseName(sim, b), was = sim.book[b.id].owner;
  if (who === 'you') sim.youHome = b.id; else sim.agents[who].home = b;
  const near = sim.agents.filter(o => !o.gone && o.home === b && o.id !== who).map(o => o.id);
  const e = record(sim, { kind: 'move in', level: 'goal', text: `${nameOf(sim, who)} moved into ${label}`, who: [who].filter(x => x !== 'you'),
    known: Object.fromEntries([...near.map(k => [k, 'saw it']), ...careOf(sim, was).map(k => [k, 'heard']), ...(who !== 'you' ? [[who, 'did it']] : [])]) });
  spreadEvent(sim, sim.cat, e, typeof who === 'number' ? who : (near[0] ?? 0), `Whose is ${label} now?`, null);
  theyCare(sim, b, was, who, 'moved into by');
  return { yes: true, text: `${nameOf(sim, who)} moved into ${label}` };
}

// ── the same, as villagers' deeds (offered to their planners, as selling land is: food.js)
let registered = false;
function registerPropertyDeeds() {
  if (registered) return; registered = true;
  const owns = (sim, id) => sim.map.buildings.some(b => b.kind === 'house' && ownerOf(sim, b) === id);
  Object.assign(DEEDS, {
    sell_house: { spoken: true, text: 'sell your house to {person} for coin', target: 'person', who: (sim, id) => PROP.on && !!sim.book && owns(sim, id),
      async begin(sim, id, st) { const r = await sellHouse(sim, st.person, id); deedDone(sim, id, { text: r.text, did: [id], to: [st.person], result: r.yes ? 'agreed' : 'refused' }); } },
    buy_house: { spoken: true, text: "buy {person}'s house for coin", target: 'person', who: (sim, id) => PROP.on && !!sim.book && canPay(sim, id, PROP.housePrice),
      async begin(sim, id, st) { const r = await sellHouse(sim, id, st.person); deedDone(sim, id, { text: r.text, did: [id], to: [st.person], result: r.yes ? 'agreed' : 'refused' }); } },
    claim_house: { spoken: true, text: "go to {person}, the steward, and have a house written to you in the book: one you bought, or one that stands empty", target: 'person',
      who: (sim, id) => PROP.on && !!sim.book && (sim.agents[id].inv?.items.some(i => i.kind === 'deed') || sim.map.buildings.some(b => isEmpty(sim, b))),
      async begin(sim, id, st) {
        const deed = sim.agents[id].inv?.items.find(i => i.kind === 'deed'), b = deed ? sim.map.buildings[deed.house] : sim.map.buildings.find(x => isEmpty(sim, x) && x.kind === 'house');
        const r = await claimHouse(sim, id, b); deedDone(sim, id, { text: r.text, did: [id], to: [st.person], result: r.yes ? 'agreed' : 'refused' }); } },
    take_house: { text: 'move into a house that stands empty', target: 'none', who: (sim, id) => PROP.on && !!sim.book && sim.map.buildings.some(b => isEmpty(sim, b) && b.kind === 'house'),
      async begin(sim, id) { const b = sim.map.buildings.find(x => isEmpty(sim, x) && x.kind === 'house'); const r = b ? takeHouse(sim, id, b) : { yes: false, text: 'no house stands empty' };
        deedDone(sim, id, { text: r.text, did: [id], result: r.yes ? 'done' : 'failed' }); } },
  });
}
