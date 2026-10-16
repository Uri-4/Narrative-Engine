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
import { NAMES, oe } from './village.js';
let oeLore = null;
const lore = () => NAMES.style === 'oe' ? (oeLore ||= Object.fromEntries(Object.entries(LORE).map(([k, v]) => [oe(k), { public: oe(v.public), private: oe(v.private) }]))) : LORE;
// (someone who arrived mid-run carries their own: a.lore, world version)
export const loreOf = a => a.lore || lore()[a.name] || null;
// the "People" paragraph for the setting: what everyone knows about each other
export const peopleText = agents => agents.filter(a => !a.gone && loreOf(a)).map(a => `${a.name}: ${loreOf(a).public}`).join('; ');
