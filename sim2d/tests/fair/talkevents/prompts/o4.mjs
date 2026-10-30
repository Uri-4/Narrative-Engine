// Round 4: round 2's words, the order changed: the other one's words first, then what came of it read from them (rules added in
// round 3 made it worse). The answer's fields come in the order asked, so the sentence is written after the words are chosen.
export const schema = move => ({ type: 'object', properties: {
  their_words: { type: 'string' }, happened: { type: 'string' }, goal: { type: 'string', enum: ['closer', 'further', 'neither'] },
  ...(move === 'convince' ? { answer: { type: 'string', enum: ['yes', 'no', 'undecided'] } } : {}),
  threat_by: { type: 'string' }, threat_words: { type: 'string' } },
  required: ['their_words', 'happened', 'goal', ...(move === 'convince' ? ['answer'] : []), 'threat_by', 'threat_words'] });
export const compose = f => [{ role: 'user', content:
  `${f.by} went to ${f.to} to ${f.step.replace(/^./, c => c.toLowerCase())}, wanting to ${f.aim}. What they said:\n${f.dialogue}\n\n` +
  `their_words: the words of ${f.to}'s that count most in how it ended, copied exactly from one of ${f.to}'s lines.\n` +
  `happened: what came of it between them, in one short sentence, as someone who was there would tell it after: what ${f.to} did ` +
  `or said back, by name, in the past tense. Keep each thing with the one who said it, and say it as firmly as they did: ` +
  `a yes on a condition is a yes on that condition. Only what the lines show; if nothing came of it, say that.\n` +
  `goal: did it bring ${f.by}'s wish to ${f.aim} closer to coming about, further from it, or neither?\n` +
  (f.move === 'convince' ? `answer: in the end, did ${f.to} say yes to joining ${f.by}, no, or neither?\n` : '') +
  `threat_by: if one of them said they would do the other harm, their name; otherwise "none".\n` +
  `threat_words: the threat's words, copied exactly from that one's line; otherwise "none".` }];
