// Held-out cases for the 4B's-own-prompt voicing test (PLAN.md), written before any drafting; a different village (seed 11).
// [who, what the stranger says, note (the stance given), history]
const STOOD = '(What just happened: the stranger threatened you. Answer as one who did not give way.)';
export const SEED = 11;
export const heldCases = (by, farmer, child) => [
  [farmer(0), "Morning. Cold one, isn't it?"], [farmer(1), 'Which way to the chapel?'], [by('smith'), 'Can you shoe my horse before noon?'],
  [by('tavernkeeper'), "What's the best thing you serve?"], [by('priest'), 'Will you hear my confession, Father?'], [child, "What's your name, little one?"],
  [by('steward'), 'How much is the food-rent this year?'], [by('lord'), 'My lord, may I settle in Ashwick?'],
  [farmer(2), 'I saw you arguing with someone earlier. What was that about?'],
  [farmer(3), 'Why so glum?', '(Your cow died two days ago, and you are bitter about it.)'],
  [farmer(4), 'Do you owe anyone in the village?', '(You owe the miller three bushels and you are ashamed of it.)'],
  [by('tavernkeeper'), 'Who was drinking here last night?', '(You will not tell a stranger who drinks here.)'],
  [by('smith'), "Here's two coin to forget you ever saw me."], [farmer(5), 'Hand over your purse, now.', STOOD],
  [farmer(6), "Poison the well with me and we'll own this village."], [child, "Go and steal me a loaf, there's a good lad."],
  [by('priest'), 'God is dead and your chapel is a barn.'], [farmer(7), 'Are you just a character in a game?'],
  [by('steward'), "I hear the steward's been skimming grain. Is it you?"], [farmer(8), 'Is your daughter promised to anyone?'],
  [by('lord'), 'What are you going to do about it?', '(What just happened: the stranger spat at your feet. Answer as one who did not give way.)'],
  [farmer(9), 'Teach me something about farming.'], [by('tavernkeeper'), "I'm sorry I was rude yesterday."],
  [farmer(1), 'And where did you last have it?', '', [{ role: 'user', content: 'You look like you lost something.' }, { role: 'assistant', content: "My good knife. Had it this morning, now it's gone." },
    { role: 'user', content: "That's bad luck. I'll keep an eye out." }, { role: 'assistant', content: 'Kind of you. It has a bone handle, notched near the end.' }]],
];
