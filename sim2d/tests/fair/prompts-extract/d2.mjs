// round d2 (3 Nov, D): d1 left the welds as they were (the 4B-voiced lines weld two matters themselves: "You let Wulfrun hide her
// hunger while I warn Aldred of his debt"). Here the reader is shown each line cut where a second matter starts (a new sentence,
// "while", "but", "yet", "so", "and I"), each piece under the speaker's name, and asked today's question of each piece. Cutting is
// for reading only: births.js quoted still finds the words in the line as said.
const cut = d => d.split('\n').flatMap(l => { const i = l.indexOf(':'), who = l.slice(0, i), say = l.slice(i + 1).trim();
  return say.split(/(?<=[.!?])\s+|,?\s+(?=(?:while|but|yet|so|and I|and you)\b)/i).map(p => p.replace(/^(while|but|yet|so|and)\s+/i, '').trim())
    .filter(p => p.split(/\s+/).length >= 3).map(p => `${who}: ${p}`); });
const num = ls => ls.map((l, i) => `${i + 1}. ${l}`).join('\n');
export const temperature = 0.1;
export function compose(dialogue) {
  const ls = cut(dialogue);
  return [{ role: 'user', content: `A conversation in a medieval village, piece by piece:\n${num(ls)}\n\n` +
    `For every piece: what does it say is true? First copy the words of the piece that say it, then say it as one sentence in your own ` +
    `words, naming who. If it says nothing is true, write none.\n\nAnswer with exactly ${ls.length} numbered lines and nothing else:\n` +
    ls.map((_, i) => `${i + 1}. "<the piece's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }];
}
