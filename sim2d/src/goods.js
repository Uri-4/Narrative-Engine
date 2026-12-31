// Goods in hand, and giving (Uri, 12 Nov: "make gift and inventory real as well as make wheat and coin and like, boar meat real
// you can put in inventory and exchange"). Coin and grain were already held (property.js: each person's a.inv, the stranger's
// sim.playerInv; food.js: a household's store) and passed when two agreed a bargain in talk (agreements.js). Here:
//  - meat is a third good: a wild hog killed leaves cuts of it with whoever killed it, and a household eats its meat before its grain;
//  - giving is an act of its own, needing no bargain: what is given leaves one's hands for another's; both remember it, those near
//    see it, and it is on the ledger like anything done. What the one given to makes of it is theirs (it is in their memory when
//    they next speak or choose): no rule turns a gift into goodwill;
//  - a villager may give as a step of a plan (the deed "give"); the stranger gives in the lab (the buttons in the talk box) and in a
//    headless play run (the move { to, give: { kind, n } }).
// All numbers PLACEHOLDER (tests: tests/world/goods.mjs).
import { record } from './ledger.js';
import { remember, when, DEEDS, deedDone } from './minds.js';
import { houseOf, FOOD } from './food.js';

export const GOODS = {
  on: true,
  kinds: { coin: { many: 'coin', said: /\b(coins?|penn(y|ies)|silver|money)\b/i }, grain: { many: 'bushels of grain', said: /\b(grain|bushels?|wheat|barley|oats|rye|bread|flour|meal|seed)\b/i },
    meat: { many: 'cuts of boar meat', said: /\b(meat|boar|pork|hog|flesh|bacon|ham)\b/i } },
  meatOf: { boar: 6 },   // cuts a creature of a kind leaves when killed
  meatFeeds: 0.5,        // bushels of grain a cut of meat is worth as food
  sight: 6,              // tiles: those this near see a thing given
  gift: { coin: 2, grain: 2, meat: 1 },   // what a villager's "give" step gives when no amount was named in it
};
const nameOf = (sim, id) => id === 'player' ? 'the stranger in the blue cloak' : sim.agents[id]?.name;
const first = (sim, id) => id === 'player' ? 'the stranger' : sim.agents[id]?.name.split(' ')[0];
const purse = (sim, id) => id === 'player' ? sim.playerInv : sim.agents[id]?.inv;
const HOUSE_KEY = { coin: 'coin', grain: 'store', meat: 'meat' };
const house = (sim, id) => id === 'player' ? null : houseOf(sim, id) || null;
// what one holds of a kind: in their own purse and, a villager, in their household's store
export const held = (sim, id, kind) => (purse(sim, id)?.[kind] || 0) + (house(sim, id)?.[HOUSE_KEY[kind]] || 0);
export const holdings = (sim, id) => Object.fromEntries(Object.keys(GOODS.kinds).map(k => [k, held(sim, id, k)]));
// n of a kind from one's hands to another's: from the purse, then the household's store; to a villager's purse (it was given to
// them), the stranger's own. Returns what passed (what one hasn't got can't be given)
export function pass(sim, from, to, kind, n) {
  if (!GOODS.kinds[kind] || !(n > 0) || from === to || !purse(sim, to)) return 0;
  let left = n;
  for (const [s, k] of [[purse(sim, from), kind], [house(sim, from), HOUSE_KEY[kind]]]) { if (!s) continue; const t = Math.min(s[k] || 0, left); s[k] = (s[k] || 0) - t; left -= t; }
  const got = n - left, dst = purse(sim, to); dst[kind] = (dst[kind] || 0) + got;
  return got;
}
const posOf = (sim, id) => id === 'player' ? sim.playerAt?.() : sim.agents[id];
export function near(sim, ids, r = GOODS.sight) {
  const ps = ids.map(i => posOf(sim, i)).filter(Boolean), skip = new Set(ids);
  return sim.agents.filter(a => !a.gone && !skip.has(a.id) && !a.inside && ps.some(p => !p.inside && Math.hypot(a.x - p.x, a.y - p.y) <= r)).map(a => a.id);
}
const amountText = (kind, n) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${GOODS.kinds[kind].many}`;
// the act: from gives to n of a kind. { got, text }. (noted: false when the caller records it as a deed of its own)
export function give(sim, from, to, kind, n, { noted = true } = {}) {
  if (!GOODS.on) return { got: 0, text: '' };
  const got = pass(sim, from, to, kind, n), X = nameOf(sim, from), Y = nameOf(sim, to);
  if (!got) return { got: 0, text: `${X} had no ${GOODS.kinds[kind]?.many || kind} to give ${Y}` };
  const text = `${X} gave ${Y} ${amountText(kind, got)}`;
  if (from !== 'player') remember(sim, from, `On ${when(sim.t)} you gave ${Y} ${amountText(kind, got)}.`);
  if (to !== 'player') remember(sim, to, `On ${when(sim.t)} ${X} gave you ${amountText(kind, got)}.`);
  if (noted) { const there = [from, to].filter(x => x !== 'player');
    record(sim, { kind: 'give', level: 'step', text, who: there, by: from === 'player' ? ['player'] : null, known: { ...Object.fromEntries(near(sim, [from, to]).map(k => [k, 'saw it'])), ...Object.fromEntries(there.map(k => [k, 'was there'])) } }); }
  return { got, text };
}
// what a text names to give, and how much: "give Hild two bushels of grain" → grain, 2
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 };
export function named(text) {
  const kind = Object.keys(GOODS.kinds).find(k => GOODS.kinds[k].said.test(text || '')) || null;
  const m = (text || '').toLowerCase().match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)\b/);
  return { kind, n: m ? (NUM[m[1]] ?? +m[1]) : 0 };
}
export function setupGoods(sim) {
  if (!GOODS.on) return;
  for (const a of sim.agents) { a.inv ??= { coin: 0, grain: 0, items: [] }; a.inv.meat ??= 0; }
  sim.playerInv ??= { coin: 0, grain: 0, items: [] }; sim.playerInv.meat ??= 0;
  for (const h of Object.values(sim.food?.houses || {})) h.meat ??= 0;
  // a creature killed leaves its meat with the one who killed it (world.js die): a villager's goes to their household's store
  sim.onKill = (b, by) => {
    const n = GOODS.meatOf[b.kind]; if (!n || !by) return;
    const id = by === 'player' || by.name === 'the stranger in the blue cloak' ? 'player' : by.id; if (id == null) return;
    const h = house(sim, id); if (h) h.meat = (h.meat || 0) + n; else if (purse(sim, id)) purse(sim, id).meat = (purse(sim, id).meat || 0) + n; else return;
    if (id !== 'player') remember(sim, id, `On ${when(sim.t)} you took ${amountText('meat', n)} from the hog you killed.`);
  };
  // flesh taken from a body (world.js bodies, 14 Dec): to the taker's house, as a hog's meat is
  sim.gainMeat = (id, n) => { const h = house(sim, id); if (h) h.meat = (h.meat || 0) + n; else if (purse(sim, id)) purse(sim, id).meat = (purse(sim, id).meat || 0) + n;
    remember(sim, id, `On ${when(sim.t)} you took ${n} cuts of flesh home from a body.`); };
  // a household eats its meat before its grain (food.js, the day's eating): how much of the need the meat meets, taken from the store
  sim.eatMeat = (h, need) => { const cuts = Math.min(h.meat || 0, need / GOODS.meatFeeds); h.meat = (h.meat || 0) - cuts; return cuts * GOODS.meatFeeds; };
}
// the deed: a villager gives something of theirs to someone, as a step of their plan
export function registerGoodsDeeds() {
  Object.assign(DEEDS, {
    give: { text: 'give {person} something of yours, freely: coin, grain or meat ({about}: what, and how much)', target: 'person', who: (sim, id) => GOODS.on && Object.values(holdings(sim, id)).some(v => v >= 1),
      begin(sim, id, st) {
        const w = named(`${st.about || ''} ${st.text || ''}`), kind = w.kind && held(sim, id, w.kind) >= 1 ? w.kind : Object.keys(GOODS.kinds).find(k => held(sim, id, k) >= 1);
        if (!kind || st.person == null) return deedDone(sim, id, { text: `${nameOf(sim, id)} had nothing to give`, did: [id], result: 'nothing' });
        const r = give(sim, id, st.person, kind, Math.min(w.kind === kind && w.n ? w.n : GOODS.gift[kind], held(sim, id, kind)), { noted: false });
        deedDone(sim, id, { text: r.text, did: [id], to: [st.person], saw: near(sim, [id, st.person]), result: r.got ? 'given' : 'nothing' });
      } },
  });
}
export const purseText = (sim, id) => Object.entries(holdings(sim, id)).filter(([, v]) => v >= 0.5).map(([k, v]) => amountText(k, Math.floor(v))).join(', ') || 'nothing';
