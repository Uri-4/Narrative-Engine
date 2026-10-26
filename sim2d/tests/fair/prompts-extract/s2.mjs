// round s2 (26 Oct): today's plain prompt kept as it reads the claim ("what does it say...? first copy..., then say it..."), only
// what it drops changed. s1 asked what each line does for the story, and the 3B wrote about the line ("This puts forward that...",
// "This changes how X is seen") in place of the claim: wrong claims 72 and 89 (s1w) against today's 49, of ~150 kept.
const num = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n'), n = d => d.split('\n').length;
export function compose(dialogue) {
  return [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${num(dialogue)}\n\n` +
    `For every line: what does it put forward, however it is said? First copy the words of the line that say it, then say it as one ` +
    `sentence in your own words, naming who. If it puts forward nothing anyone in the village could act on, and changes no one's name, ` +
    `write none.\n\nAnswer with exactly ${n(dialogue)} numbered lines and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
}
