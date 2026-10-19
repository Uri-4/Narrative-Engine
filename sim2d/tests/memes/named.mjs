// Named memes take precedence (Uri, 19 Oct): a retelling naming who did it isn't merged into a nameless meme; the other
// way round merges. The catalogue's own checks, with a stand-in conversation. Needs Ollama (mxbai).  node tests/memes/named.mjs
import { Dups } from '../../src/catalogue.js';
let fails = 0;
const check = (name, ok, got) => { if (!ok) fails++; console.log(`${ok ? '  ok ' : '  ✗  '} ${name}${got !== undefined ? `: ${got}` : ''}`); };
const sim = { agents: ['Ceolwulf', 'Hild', 'Aldred'].map(n => ({ name: `${n} X` })) }, d = new Dups(sim, 'mxbai-embed-large');
const anon = { list: () => [{ id: 'a', label: 'Grain was loaded from store onto cart' }] }, named = { list: () => [{ id: 'b', label: 'Ceolwulf loads grain onto cart' }] };
const r1 = await d.nearest(anon, 'Ceolwulf loads grain onto cart'), r2 = await d.nearest(named, 'Grain was loaded from store onto cart');
check('a named retelling of a nameless meme is named over it (born a child, not merged)', r1?.namedOver === true, r1 && r1.score.toFixed(2));
check('a nameless retelling of a named meme is not (it merges into the named one)', r2 && !r2.namedOver, r2 && r2.score.toFixed(2));
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
