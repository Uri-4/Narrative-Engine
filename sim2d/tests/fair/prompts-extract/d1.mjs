// round d1 (3 Nov, D: two-part beliefs, tests/fair/PLAN.md): today's plain prompt ("what does it say is true? first copy..., then
// say it...") with one change: a line that says two things, each of which could stand alone, gives each its own answer, both under
// that line's number. Today's asks for exactly one answer a line, so a line of two matters comes back welded or half dropped.
const num = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n'), n = d => d.split('\n').length;
export const temperature = 0.1;
export function compose(dialogue) {
  return [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${num(dialogue)}\n\n` +
    `For every line: what does it say is true? First copy the words of the line that say it, then say it as one sentence in your own ` +
    `words, naming who. If a line says two things that could each be true without the other, answer each on its own, copying for each ` +
    `only the words that say it, both under that line's number. If it says nothing is true, write none.\n\n` +
    `Answer with numbered lines and nothing else, one for each thing said:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
}
