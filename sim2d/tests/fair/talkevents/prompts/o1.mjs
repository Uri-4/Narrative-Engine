// The outcome reader, round 1: not in character, the principle only, no list of outcomes. f: { by, to, step, aim, move, dialogue }
// (first names; step and aim as the planner wrote them)
export const schema = move => ({ type: 'object', properties: {
  happened: { type: 'string' }, their_words: { type: 'string' }, goal: { type: 'string', enum: ['closer', 'further', 'neither'] },
  ...(move === 'convince' ? { answer: { type: 'string', enum: ['yes', 'no', 'undecided'] } } : {}),
  threat_by: { type: 'string' }, threat_words: { type: 'string' } },
  required: ['happened', 'their_words', 'goal', ...(move === 'convince' ? ['answer'] : []), 'threat_by', 'threat_words'] });
export const compose = f => [{ role: 'user', content:
  `${f.by} went to ${f.to} to ${f.step.replace(/^./, c => c.toLowerCase())}, wanting to ${f.aim}. What they said:\n${f.dialogue}\n\n` +
  `happened: what came of it between them, in one short sentence, as someone who was there would tell it after: what ${f.to} did ` +
  `or said back that counts, by name, in the past tense. Only what the lines show; if nothing came of it, say that.\n` +
  `their_words: ${f.to}'s own words that show it, copied exactly from one of ${f.to}'s lines.\n` +
  `goal: did it bring ${f.by}'s wish to ${f.aim} closer to coming about, further from it, or neither?\n` +
  (f.move === 'convince' ? `answer: in the end, did ${f.to} say yes to joining ${f.by}, no, or neither?\n` : '') +
  `threat_by: if one of them threatened the other with harm, their name; otherwise "none".\n` +
  `threat_words: the threat's words, copied exactly from that one's line; otherwise "none".` }];
