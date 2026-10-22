// PLACEHOLDER CONTENT — every claim, value, and seeding choice here is a stand-in so the
// mechanism has something to move. What the claims are, who starts believing them and how
// strongly is a meaning decision that belongs to the designer, not to this file.
//
// A claim is something that can be said about a topic. `value` places it on the topic's
// axis in [-1, 1]; continuous models (GBP, relative agreement, mixture) need that axis.
// Discrete models (evidence counts) mostly ignore it and only use it for colouring.

export const SCENARIO = {
  name: 'Autumn in Ashwick (placeholder)',
  topics: [
    // means: what each end of the scale covers, in plain words, for the LLM that sorts new claims onto topics
    // question: what the village argues about on this topic (a new claim either answers a question or raises a new one)
    { id: 'garen', label: 'Lord Garen', question: 'Is Lord Garen just, or does he wrong the village?', axis: ['Garen wrongs us', 'Garen is just'],
      means: ['blames, distrusts or criticises Lord Garen or his men', 'defends, trusts or praises Lord Garen or his men'] },
    { id: 'blight', label: 'The poor harvest', question: 'Why did the harvest fail?', axis: ['blame the road', 'blame the heavens'],
      means: ['blames the failed harvest on people from outside: travellers, traders or strangers on the east road, or sickness they brought',
              'blames the failed harvest on heaven: sin, God\'s judgement, a curse, lack of prayer'] },
  ],
  claims: [
    { id: 'garen-just',  topic: 'garen',  value:  0.7, label: 'Lord Garen is just and keeps us safe' },
    { id: 'garen-grain', topic: 'garen',  value: -0.8, label: "Garen's men took the seed grain" },
    { id: 'blight-sin',  topic: 'blight', value:  0.6, label: 'The blight was a judgement from heaven' },
    { id: 'blight-road', topic: 'blight', value: -0.6, label: 'Travellers on the east road brought the blight' },
  ],
  // who: role name, 'family:<name>', or 'random:<n>' (deterministic from the seed)
  events: [
    { day: 0, who: 'priest',        claim: 'garen-just',  strength: 3 },
    { day: 0, who: 'steward',       claim: 'garen-just',  strength: 3 },
    { day: 0, who: 'random:3',      claim: 'garen-grain', strength: 2 },
    { day: 0, who: 'priest',        claim: 'blight-sin',  strength: 2 },
    { day: 0, who: 'tavernkeeper',  claim: 'blight-road', strength: 2 },
    // Latent-revival probe: after the grain story has had time to win or lose,
    // re-whisper it to one person. Models that keep defeated beliefs as latent
    // mass should let it re-spread faster than models where losing = gone.
    { day: 10, who: 'random:1',     claim: 'garen-grain', strength: 1, note: 'revival probe' },
  ],
};

// Same world and topics, but nobody believes anything at the start: every claim has to be born
// in conversation. Topics stay (something has to be talked about); new ones can still be born.
export const BLANK = { ...SCENARIO, name: 'Autumn in Ashwick, no starting beliefs', claims: [], events: [] };

// PLACEHOLDER SETTING for an experiment (15 Oct): does a richer world spread talk over more subjects than Lord Garen?
// The setting text holds facts only. Things villagers merely believe are claims (`common`), held by most adults at the
// start and argued over like any other; a belief never joins the setting; once nearly everyone holds it, it becomes communal (sim.communal).
const commonBelief = (id, question, label) => ({
  topic: { id, label: question, question, axis: ['doubts it', label], doubt: `${id}-no` },
  claims: [{ id: `${id}-yes`, topic: id, value: 0.7, label }, { id: `${id}-no`, topic: id, value: -0.7, label: "There's nothing to it", doubt: true }],
  event: { day: 0, who: 'random:10', claim: `${id}-yes`, strength: 2 },
});
const COMMON = [
  commonBelief('strangers', 'Do strangers on the road bring trouble?', 'Strangers on the road bring trouble'),
  commonBelief('bell', 'Does the chapel bell keep ill luck away?', 'The chapel bell keeps ill luck away'),
  commonBelief('miller', 'Does the miller cheat the village?', 'The miller always takes more than his share'),
];
export const RICH = { name: 'Ashwick, a richer setting (placeholder)',
  world: `Village: Ashwick, a dozen farming households with a mill, a chapel and an alehouse, on the eastern road to the market town. ` +
    `Lord: Lord Garen, who holds the hall on the hill; his steward collects the food-rent (the feorm) the village owes him. ` +
    `Season: late autumn, the first frosts; Martinmas, when the food-rent is due, is two weeks away; it must be paid whatever the harvest. ` +
    `This year: the wheat blighted in the low fields and the harvest was poor, so a hungry winter is coming. Bandits have been raiding the eastern road; ` +
    `a cart of salt never arrived. Traders from the east passed through before harvest. The miller raised his toll. ` +
    `The old well by the chapel has started to taste of iron. Widow Thorne's cow died in the night.`,
  // the groups and places the setting names, by the name villagers and the model call them (minds.js entitiesOf; Uri, 22 Oct:
  // entities named in code, the list variable: a setting declares its own)
  // (also: the other words villagers use for each, matched whole)
  entities: [{ name: 'the miller', also: ['miller', "miller's"] }, { name: 'the bandits', also: ['bandit', 'bandits', 'raiders', 'robbers', 'outlaws'] },
    { name: 'the traders from the east', also: ['trader', 'traders', 'eastern trader', 'eastern traders', 'merchants', 'merchant'] },
    { name: "the lord's men", also: ["lord's men", "Wulfhere's men"] }, { name: 'the church', also: ['church'] }, { name: 'the mill', also: ['mill'] },
    { name: 'the well by the chapel', also: ['well', 'the well'] }, { name: 'the village stores', also: ['stores', 'village stores', 'the store', 'grain store'] }, { name: "the lord's hall", also: ['the hall', 'the manor', 'manor'] },
    { name: 'the eastern road', also: ['eastern road', 'the road'] }],
};

// No topics either: only the village, its people and the world line in llm.js. Villagers talk about whatever is on
// their minds ('open' is not a question, holds no claims and is never matched); every question has to emerge.
export const EMPTY = { ...SCENARIO, name: 'Autumn in Ashwick, nothing to start from', world: undefined, common: undefined,
  topics: [{ id: 'open', label: 'whatever is on their minds', open: true, axis: ['', ''] }], claims: [], events: [] };

// the empty start, in the richer setting
// (no starting beliefs: the user's call, 15 Oct; starting ones would capture the talk as Lord Garen did in run v4)
export const EMPTY_RICH = { ...EMPTY, ...RICH, name: 'Ashwick, richer setting, nothing to start from', common: undefined };
// the same, with the shared beliefs held by most adults at the start
export const COMMON_RICH = { ...EMPTY_RICH, name: 'Ashwick, richer setting, a few shared beliefs',
  topics: [...EMPTY.topics, ...COMMON.map(c => c.topic)], claims: COMMON.flatMap(c => c.claims), events: COMMON.map(c => c.event) };

// the richer setting plus character lore (lore.js): who everyone is goes into the setting; their private thoughts are used
// when BIRTH.thoughts is on. Placeholder, overnight experiment.
export const LORE_RICH = { ...EMPTY_RICH, name: 'Ashwick, richer setting with character lore', lore: true };
// half the village (4 households), with lore written for these 8 adults (lore.js LORE_SETS.small)
export const LORE_SMALL = { ...LORE_RICH, name: 'Ashwick, half the village, with character lore', loreSet: 'small', pop: { households: 4, adults: 2 } };
