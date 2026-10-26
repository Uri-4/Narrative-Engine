// round 0 (26 Oct): extraction put for qwen3.5 ("#" sections, the rules last, the answer's form shown), its makers' sampling at a low
// temperature (a reading job). The answer is the sim's own form, read by births.js quoted.
export const sampling = { temperature: 0.2, top_p: 0.8, top_k: 20, presence_penalty: 0, repeat_penalty: 1.0 };
export function compose(dialogue) {
  const ls = dialogue.split('\n');
  return [{ role: 'user', content: `# A talk in a medieval village\n${ls.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
    `# Your task\nFor each line, say what the speaker states as true, if anything.\n\n# Rules\n` +
    `- Copy the words of that line that state it (at most 15 words, the line's own words), then say it as one plain sentence.\n` +
    `- In the sentence, name the speaker by the name before the colon, and name whom it is about (never "he", "she", "they").\n` +
    `- Keep "not", "if", "perhaps", "I think" as they are: a guess stays a guess, a question is not a statement.\n` +
    `- Add nothing that is not in the line.\n- A line that only asks, greets, prays, wishes or advises: none.\n\n` +
    `# Answer\nExactly ${ls.length} numbered lines and nothing else:\n` + ls.map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
}
