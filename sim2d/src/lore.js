// PLACEHOLDER CONTENT (overnight experiment, 15 Oct): character lore for the 16 adults of world 5. Who these people are,
// what they hide and want is the designer's call; this is a stand-in so the mechanism can be tested.
//   public:  known to everyone; goes into the setting as "People" when a scenario has lore
//   private: what's on their mind; never said outright, it colours what they say (Mary is hungry, so she talks about
//            the poor harvest and low stores). The narrative engine's "thoughts behind the claims".
export const LORE = {
  'Aldous Cotter': { public: 'the smith; does work on credit for half the village', private: 'Half the village owes you for ironwork and you need the coin before Martinmas. You suspect Geoffrey Reeve will never pay.' },
  'Mary Cotter': { public: "keeps the tavern; Aldous's wife", private: 'The tavern larder is nearly empty and you are hungry most days; you worry the winter will be worse. You overheard the steward and a stranger arguing about salt in your back room.' },
  'Wat Hale': { public: 'farms the low fields that blighted worst', private: 'Your wheat is ruined and you cannot pay the tax. You have been thinking of slipping away east before Martinmas, and have told no one.' },
  'Joan Hale': { public: "Wat's wife; the village midwife", private: 'You fear Wat is planning something rash. You saw Lettice Ashby at the old well at dawn, pouring something in.' },
  'Alice Marsh': { public: 'the priest of the chapel', private: 'The chapel bell cracked last month and you have told no one; you fear the village will read it as an omen. You think Lord Garen is losing God\'s favour.' },
  'Osric Marsh': { public: "farms by the stream; the priest's brother", private: 'You sold your seed grain to the eastern traders in secret for coin, and now you have none for spring.' },
  'Piers Thatch': { public: 'a farmer; quick to talk, quicker to blame', private: 'You are desperate: your family is short of food and you owe the miller. You want someone to blame, and the traders are easiest.' },
  'Isolde Thatch': { public: "Piers's wife", private: 'You think Piers is hiding how bad things are. Your mother said strangers on the road always bring sickness.' },
  'Geoffrey Reeve': { public: 'the reeve; keeps the tally of who owes what', private: 'The tallies do not add up: someone has been taking grain from the store, and you suspect it is the steward\'s household. If it comes out, you will be blamed.' },
  'Emma Reeve': { public: "Geoffrey's wife", private: 'You resent how Geoffrey covers for others and lets your own household go short. Widow Thorne told you her cow was fine the evening before it died.' },
  'Beatrix Fenn': { public: 'a farmer; sharp-eyed, misses nothing', private: 'You saw a cart with the lord\'s colours on the eastern road the night the salt cart vanished. You are afraid to say so.' },
  'Simon Fenn': { public: "Beatrix's husband; drinks at the tavern most nights", private: 'You lost coin at dice to one of the eastern traders and want it back. You think the traders cheat at everything.' },
  'Rose Brook': { public: 'a young farmer, newly married', private: 'You are with child and afraid of a hungry winter. You trust Lord Garen and think the village is ungrateful.' },
  'Tom Brook': { public: "Rose's husband", private: 'You want to be the one who finds out the truth about the salt cart; it would make your name. You think Piers talks too much.' },
  'Lettice Ashby': { public: "Lord Garen's steward; collects the tithe and the autumn tax", private: 'Lord Garen has ordered you to collect the full tax whatever the harvest, and you dread it. You have been moving grain from the village store to the manor at night on his orders.' },
  'Giles Ashby': { public: "a farmer; the steward's brother", private: 'People stop talking when you walk in because of your sister. You think she is hiding something for Lord Garen and want to know what.' },
};

// lore is written with the old names; with Old English names (village.js NAMES) it is renamed once, keys and text
import { NAMES, oe, sexOf, kinText } from './village.js';
let oeLore = null;
const lore = () => NAMES.style === 'oe' ? (oeLore ||= Object.fromEntries(Object.entries(LORE).map(([k, v]) => [oe(k), { public: oe(v.public), private: oe(v.private) }]))) : LORE;
// (someone who arrived mid-run, or a lore start, carries their own: a.lore; null = none, not looked up by name)
export const loreOf = a => ('lore' in a ? a.lore : lore()[a.name]) || null;

// ── lore by household slot (the user, 17 Oct: lore that works with half as many). Keyed by name, the lore fitted only
// world 5: on world 13 half the adults had none, since names follow the children born before them. A slot is a family and
// its nth adult; {Hale.0} in a text is that person's full name, {Hale.0.first} their first name. Roles a slot's lore
// gives (the smith, the priest...) are given to that villager. PLACEHOLDER content, the designer's call.
const SLOT_OF = {}, FAMS = ['Cotter', 'Hale', 'Marsh', 'Thatch', 'Reeve', 'Fenn', 'Brook', 'Ashby'];
Object.keys(LORE).forEach((name, i) => { SLOT_OF[name] = `${FAMS[i >> 1]}.${i & 1}`; });
// kin words follow who holds the slot: {self.wife} is wife or husband by their sex, {Ashby.0.sister} / {Ashby.0.she} by that
// slot's (the lore was written for world 5, where every slot's sex matches; elsewhere "Mildrith, the priest's brother")
const KIN = [[/'s (wife|husband)\b/g, "'s {self.wife}"], [/'s brother\b/g, "'s {self.brother}"], [/\byour sister\b/g, 'your {Ashby.0.sister}'],
  [/\bshe is hiding\b/g, '{Ashby.0.she} is hiding'], [/^You are with child\b/, '{self.withchild}']];
const tokenize = text => KIN.reduce((t, [re, to]) => t.replace(re, to), Object.entries(SLOT_OF).reduce((t, [name, slot]) =>
  t.replace(new RegExp(`\\b${name}\\b`, 'g'), `{${slot}}`).replace(new RegExp(`\\b${name.split(' ')[0]}\\b`, 'g'), `{${slot}.first}`), text));
const WORDS = { his: ['his', 'her'], him: ['him', 'her'], wife: ['husband', 'wife'], brother: ['brother', 'sister'], sister: ['brother', 'sister'], she: ['he', 'she'], withchild: ['Your wife is with child', 'You are with child'] };
// a third adult in a house (village of 3 adults a house: --adults=3, or the lab's village size) is unmarried and young; five
// of them carry feelings (the user, 19 Oct: "let's see if we can get a romance"). The parts are given by sex, not by house
// (names carry sex here; the user: no same-sex matches in this setting): a suitor and a rival of one sex after one of the
// other, and a shy admirer and the one they admire. The keys are only the parts' tokens: {Hale.2} is the suitor, whoever
// that is. PLACEHOLDER content, the designer's call: who loves whom, and what stands in the way.
const ROMANCE = {
  'Hale.2': { part: 'suitor', public: "young and unmarried; {self.head}'s {self.brother}", private: "You are sweet on {Fenn.2} and mean to ask for {Fenn.2.his} hand before winter, but {Fenn.2.first}'s family thinks you have nothing to offer." },
  'Fenn.2': { part: 'beloved', public: "young and unmarried; {self.head}'s {self.brother}", private: "You are fond of {Hale.2} and look for {Hale.2.him} at the well. {self.head} wants you to make a better match, to {Ashby.2}, whose family has the steward's ear." },
  'Ashby.2': { part: 'rival', public: "young and unmarried; {self.head}'s {self.brother}", private: "You mean to marry {Fenn.2}: the match would suit your family, and you are not used to being refused. You have seen how {Fenn.2.first} looks at {Hale.2}." },
  'Brook.2': { part: 'shy', public: "young and unmarried; {self.head}'s {self.brother}", private: "You love {Marsh.2} and have told no one. You leave small gifts at the chapel door and cannot bring yourself to speak." },
  'Marsh.2': { part: 'admired', public: "young and unmarried; {self.head}'s {self.brother}; helps at the chapel", private: "Someone has been leaving small gifts at the chapel door, and you would very much like to know who." },
};
// who plays each part: from the unmarried third adults, the suitor's sex the one with more of them
function castRomance(at) {
  const thirds = Object.values(at).map(l => l[2]).filter(Boolean), by = x => thirds.filter(a => sexOf(a) === x);
  const [S, O] = by('m').length >= by('f').length ? [by('m'), by('f')] : [by('f'), by('m')];
  return { 'Hale.2': S[0], 'Ashby.2': S[1], 'Fenn.2': O[0], 'Brook.2': S[2], 'Marsh.2': O[1] };
}
export const LORE_SETS = {
  // the 16 of the full village (8 households x 2 adults), from LORE above
  full: { roles: { 'Cotter.0': 'smith', 'Cotter.1': 'tavernkeeper', 'Marsh.0': 'priest', 'Ashby.0': 'steward' },
    slots: { ...Object.fromEntries(Object.entries(LORE).map(([name, v]) => [SLOT_OF[name], { public: tokenize(v.public), private: tokenize(v.private) }])), ...ROMANCE } },
  // half the village (4 households x 2 adults): the same threads, among only these 8; the steward is a Thatch
  small: { roles: { 'Cotter.0': 'smith', 'Cotter.1': 'tavernkeeper', 'Marsh.0': 'priest', 'Thatch.0': 'steward' }, slots: {
    'Cotter.0': { public: 'the smith; does work on credit for half the village', private: 'Half the village owes you for ironwork and you need the coin before Martinmas. You suspect {Thatch.0} has been paying the lord\'s debts out of the village store.' },
    'Cotter.1': { public: "keeps the tavern; {Cotter.0.first}'s {self.wife}", private: 'The tavern larder is nearly empty and you are hungry most days; you worry the winter will be worse. You overheard the steward and a stranger arguing about salt in your back room.' },
    'Hale.0': { public: 'farms the low fields that blighted worst', private: 'Your wheat is ruined and you cannot pay the tax. You have been thinking of slipping away east before Martinmas, and have told no one.' },
    'Hale.1': { public: "{Hale.0.first}'s {self.wife}; the village midwife", private: 'You fear {Hale.0.first} is planning something rash. You saw {Thatch.0} at the old well at dawn, pouring something in.' },
    'Marsh.0': { public: 'the priest of the chapel', private: 'The chapel bell cracked last month and you have told no one; you fear the village will read it as an omen. You think Lord Garen is losing God\'s favour.' },
    'Marsh.1': { public: "farms by the stream; the priest's {self.brother}", private: 'You sold your seed grain to the eastern traders in secret for coin, and now you have none for spring. You think {Thatch.1} saw you with them.' },
    'Thatch.0': { public: "Lord Garen's steward; collects the tithe and the autumn tax", private: 'Lord Garen has ordered you to collect the full tax whatever the harvest, and you dread it. You have been moving grain from the village store to the manor at night on his orders.' },
    'Thatch.1': { public: "the steward's {self.wife}; sharp-eyed, misses nothing", private: 'You saw a cart with the lord\'s colours on the eastern road the night the salt cart vanished, and {Thatch.0.first} came home late that night. You are afraid to ask.' },
  } },
};
// give each adult their slot's lore (names filled in from who is there) and its role; adults with no slot get none
export function applyLore(sim, set = 'full') {
  const L = LORE_SETS[set], at = {};
  for (const a of sim.agents) if (a.role !== 'child' && a.family) (at[a.family] ||= []).push(a);
  const cast = L.slots['Hale.2'] ? castRomance(at) : {};
  const who = slot => slot in cast ? cast[slot] : (([f, k]) => at[f]?.[+k])(slot.split('.'));
  const word = (x, w) => WORDS[w][sexOf(x) === 'f' ? 1 : 0];
  const fill = (t, self) => oe(t).replace(/\{self\.(\w+)\}/g, (m, w) => w === 'head' ? (at[self.family]?.[0]?.name.split(' ')[0] || 'your kin') : word(self, w))
    .replace(/\{(\w+)\.(\d)(?:\.(\w+))?\}/g, (m, f, k, w) => { const x = who(`${f}.${k}`); return !x ? 'someone' : !w ? x.name : w === 'first' ? x.name.split(' ')[0] : word(x, w); });
  for (const [slot, role] of Object.entries(L.roles)) { const x = who(slot); if (!x) continue;
    for (const o of sim.agents) if (o.role === role && o !== x) o.role = 'farmer';   // (one of each)
    x.role = role; }
  for (const a of sim.agents) if (a.role !== 'child' && a.family) {
    const slot = Object.keys(L.slots).find(k => who(k) === a);
    a.lore = slot ? { public: fill(L.slots[slot].public, a), private: fill(L.slots[slot].private, a) } : null;
    if (a.lore && /\byoung\b/.test(a.lore.public) && a.age > 26) { a.age = 19 + (a.id % 6); const sp = a.spouse != null && sim.agents[a.spouse]; if (sp && sp.age > 30) sp.age = a.age + (sp.id % 5); }   // ("a young farmer" is young)
  }
}
// the "People" paragraph for the setting: what everyone knows about each other
export const peopleText = agents => agents.filter(a => !a.gone && loreOf(a)).map(a => { const k = kinText(agents, a); return `${a.name}: ${loreOf(a).public}${k ? ` (${k})` : ''}`; }).join('; ');   // (with who is whose: the user, 17 Oct)
