// round s1 (26 Oct, the extractor by story function; tests/fair/PLAN.md): today's plain prompt, its question changed from "what does
// it say is true?" to what the line does for the village's story. No list of kinds: the principle, in plain words.
const num = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n'), n = d => d.split('\n').length;
export const intro = 'A conversation in a medieval village, line by line';
export function compose(dialogue, lead = intro) {
  return [{ role: 'user', content: `${lead}:\n${num(dialogue)}\n\n` +
    `For every line: does it give someone in the village something they could act on, or change how someone in the village is seen? ` +
    `It may do so however it is said. If it does, first copy the words of the line that do it, then say what they put forward as one ` +
    `sentence in your own words, naming who. If it does neither, write none.\n\n` +
    `Answer with exactly ${n(dialogue)} numbered lines and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
}
