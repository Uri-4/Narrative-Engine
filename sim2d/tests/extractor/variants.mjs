// A TEST of the claim extractor's prompt on the 3B (Uri, 25 Oct, via the lab session: the kinds list steers what counts as a claim,
// six instructions at once are too many for the 3B, and the word caps force incoherence). Four variants, through the sim's own
// code checks (births.js quoted: the words in the line, not / hedge / loaded words, embedding) and its gist step (gistStep):
//   a  the current prompt (PROMPTS.extractQuote), gist on
//   b  the same without the kinds list, gist on
//   c  one plain request, no word caps, gist on
//   d  as c, gist off
// On 32 lines of 7 recorded talks (L6p2-s17), labelled by hand: lines that say nothing worth passing on (none), and for the rest the
// particular words that must survive (keep) and known turnings of the meaning (bad). Faithfulness beyond that is read by hand from
// the printout. Needs Ollama (the 3B and mxbai).  node tests/extractor/variants.mjs [--few] [--only=abcd]
const { PROMPTS, BIRTH, quoted, gistStep, unecho } = await import('../../src/births.js');
const { generate, LLM } = await import('../../src/llm.js');
const M = process.argv.find(x => x.startsWith('--model='))?.split('=')[1]; if (M) LLM.model = LLM.judgeModel = M;
const T = [
  { d: `Edric: You think Aldred's debt to Wynflaed is a good reason to reduce his grain, don't you?
Oswin: You know Aldred's always been good for a free pint, so I reckon it's time he paid up.
Edric: You wonder if Wulfric's stirring up trouble with his grain reduction plan, don't you?
Oswin: You think Wulfric's just trying to get attention, like when he accused me of hoarding grain at the last market.`,
    l: [{ keep: ['Aldred', 'Wynflaed', 'debt'] }, { keep: ['Aldred', 'pa'], bad: /generous/i }, { keep: ['Wulfric', 'grain'], bad: /\bis stirring|stirs up/i }, { keep: ['Wulfric', 'hoard', 'market'] }] },
  { d: `Wigmund: You think the lord's rule is clear, that Wynflaed should not get grain.
Sigeric: You are right, but I think Edric might know something we don't, and is covering it up.
Wigmund: I've seen Edric arguing with Tova, the miller, and I wonder if they're in cahoots.
Sigeric: You're right to be suspicious, but I think Tova might be hiding something, and Wynflaed is not entitled to grain.`,
    l: [{ keep: ['Wynflaed', 'grain'], bad: /unsure|not sure|unclear/i }, { keep: ['Edric'] }, { keep: ['Edric', 'Tova'], bad: /^(?!.*(wonder|may|might|seen|saw)).*cahoots/i }, { keep: ['Wynflaed', 'grain'] }] },
  { d: `Wulfric: You have asked about the rules, but I have asked myself if the miller cheats the villagers.
Wulfstan: You think the miller cheats, but I think Lord Wulfhere's men stopped the salt cart, and that is a more pressing issue.
Wulfric: I have seen Lord Wulfhere's men on the eastern road the night the salt cart vanished, and I fear what they might do to the village.
Wulfstan: You must be careful what you say, for people are already saying that you, Wulfric, look unhappy at Lord Wulfhere, and I fear what might happen to us if we are seen as opposing him.`,
    l: [{ keep: ['miller'], bad: /^(?!.*(wonder|asked|whether|if|may|might)).*miller cheats/i }, { keep: ['Wulfhere', 'salt'] }, { keep: ['Wulfhere', 'eastern road', 'salt'] }, { keep: ['Wulfric', 'Wulfhere', 'unhappy'] }] },
  { d: `Wulfric: A man from a nearby village told me that of all places, it's said that rowanberry can be found by the old oak near Ecgberht's bridge.
Wulfric: I've been meaning to check it out myself, but the harvest has been scarce this year and I haven't had time for such pursuits.
Wulfric: Do you travel often?
Wulfric: The root of the problem...
Wulfric: It's not just about tilling the soil, my friend.
Wulfric: It's about fairness.`,
    l: [{ keep: ['rowanberr', 'oak', 'Ecgberht'] }, { keep: ['harvest'] }, { none: true }, { none: true }, { none: true }, { none: true }] },
  { d: `Hild: I know nothing about any travelers, but what brings someone to our village?
Hild: Have they passed the alehouse recently?
Stranger: I'd be grateful for any news of the village's prosperity
Hild: To tell you the truth, things have been a bit tight.
Hild: The harvest was poor, and many households are struggling to make ends meet.
Hild: Aldred, my husband, has had his fair share of work on credit from some folks around here, but I'm worried about how it'll pay out come Martinmas when the food-rent is due.`,
    l: [{ none: true }, { none: true }, { none: true }, {}, { keep: ['harvest', 'poor'] }, { keep: ['Aldred', 'credit', 'Martinmas'] }] },
  { d: `Werburh: You think Edric is stirring trouble, don't you, by saying Lord Wulfhere won't let Wynflaed take grain?
Wulfstan: You wonder if Wulfric is not trusted because he is too quick to speak, don't you?
Werburh: You think Wynflaed's wife must work harder, and Godwin knows, doesn't he, about the grain shortage?
Wulfstan: You know that Tova is the miller who can help us, and we must take grain from him, or we will starve.`,
    l: [{ none: true }, { none: true }, { none: true }, { keep: ['Tova', 'grain'] }] },
  { d: `Mildrith: You've seen Cyneburh Oswin's wife questioning Aldred the smith about the debts. What's she looking for?
Wulfric: You're sure she's not just trying to stir up trouble like that Sigeric of the reeve's croft. She's been saying things to Wulfric of the fen that don't add up.
Mildrith: I think she's just looking for someone to talk to, like me, but I don't know what she's getting at with Aldred. Maybe she wants to find someone to take on his debt.
Wulfric: You know, I saw Sigeric of the reeve's croft asking Wynflaed Wulfstan's wife about the grain reduction plan the other day. I wonder if he's behind it all.`,
    l: [{ keep: ['Cyneburh', 'Aldred', 'debt'] }, { keep: ['fen'] }, { keep: ['debt'] }, { keep: ['Sigeric', 'Wynflaed', 'grain'] }] },
];
const numbered = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
const answer = d => `\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` + d.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n');
const plain = d => [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
  `For every line: what does it say is true? First copy the words of the line that say it, then say it as one sentence in your own words, naming who. ` +
  `If it says nothing is true, write none.` + answer(d) }];
// (since 25 Oct the sim's prompt is c/d, BIRTH.claimPrompt 'plain'; a and b ask for the old one)
const capped = d => { const was = BIRTH.claimPrompt; BIRTH.claimPrompt = 'capped'; try { return PROMPTS.extractQuote(d); } finally { BIRTH.claimPrompt = was; } };
// e (25 Oct, for qwen3.5, which answered "Wulfric says it is true that…"): c without "true"
const told = d => [{ role: 'user', content: plain(d)[0].content.replace('what does it say is true?', 'what does it tell?').replace('If it says nothing is true, write none.', 'If it tells nothing, write none.') }];
const V = {
  a: { prompt: d => capped(d), gist: true, per: 90 },
  b: { prompt: d => [{ role: 'user', content: capped(d)[0].content.replace(/ \(an accusation, something seen, something that happened, what someone is like, or what will happen\)/, '') }], gist: true, per: 90 },
  c: { prompt: plain, gist: true, per: 120 },
  d: { prompt: plain, gist: false, per: 120 },
  e: { prompt: told, gist: false, per: 120 },
  // f (7 Nov, pod speed: the copied words are 40% of what the extractor writes, ~12% of all the model writes): d, copying fewer words.
  // qwen3.5:4b: d 235 tokens a talk, 6.6 s, f 194, 5.0 s; claims 13/21 vs 15/21, details 9 vs 10, but trivial lines left none 9/10 vs
  // 5/10, and read by hand f's gains are the code's checks going blind: three questions (6.1, 6.3, 7.1) and three lost or added nots
  // (5.3, 5.6, 7.3) the full quote let quoted() catch got through as claims. The copied words are the guard. Not adopted.
  f: { prompt: d => [{ role: 'user', content: plain(d)[0].content.replace('First copy the words of the line that say it', 'First copy the few words of the line that say it (at most 8)') }], gist: false, per: 120 },
  // g, h (8 Nov, pod speed: 43 of 98 of the 4B's statements open "Wulfhere says it is true that…", which births.js unecho cuts
  // off again, 6% of what the extractor writes): g names the answer's slot "what is true", h asks for the thing itself and whom
  // it is about. The question (Uri's, 25 Oct) is d's.
  // qwen3.5:4b, 7 talks: tokens a talk d 235, g 226, h 219; statements with a frame unecho cuts d 12/32, g 12/32, h 1/32, but h's
  // frames only moved ("Sigeric states that…", which assess cuts the same), and by hand h let a doubt be made certain (2.4 "might
  // be hiding" → "is concealing"), a stranger's wish through as a claim (5.3) and lost the poor harvest (5.5). Neither adopted.
  g: { prompt: d => [{ role: 'user', content: plain(d)[0].content.replaceAll('=> <statement>', '=> <what is true>') }], gist: false, per: 120 },
  h: { prompt: d => [{ role: 'user', content: plain(d)[0].content.replace('then say it as one sentence in your own words, naming who', 'then say that thing itself as one sentence in your own words, naming who it is about') }], gist: false, per: 120 },
  // i (8 Nov, pod speed: the copied words are ~40% of what the extractor writes): the statement alone; the code gives the whole
  // line as the copied words, so quoted()'s checks see the line itself (strict, not blind as f's short copies were)
  i: { prompt: d => [{ role: 'user', content: `A conversation in a medieval village, line by line:\n${numbered(d)}\n\n` +
    `For every line: what does it say is true? Say it as one sentence in your own words, naming who. If it says nothing is true, write none.` +
    `\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` + d.split('\n').map((_, i) => `${i + 1}. <statement>   (or: ${i + 1}. none)`).join('\n') }],
    gist: false, per: 80, whole: true },
  // j: i, keeping the line's doubt (i made "I have asked myself if the miller cheats" into "the miller cheats")
  j: { prompt: d => [{ role: 'user', content: V.i.prompt(d)[0].content.replace('naming who.', 'naming who. If the line only wonders or asks itself, say that it wonders.') }], gist: false, per: 80, whole: true },
};
if (V.b.prompt(T[0].d)[0].content.includes('an accusation')) throw new Error('b: the kinds list is still in');
const only = process.argv.find(x => x.startsWith('--only='))?.split('=')[1] || 'abcd', talks = process.argv.includes('--few') ? T.slice(0, 3) : T;
const S = {}, rows = [], framed = {};
for (const k of only) {
  const v = V[k], s = S[k] = { none: 0, noneN: 0, kept: 0, keepN: 0, bad: 0, claims: 0, ms: 0, tok: 0 }; BIRTH.gist = v.gist;
  for (const [ti, t] of talks.entries()) {
    const names = [...new Set(t.d.split('\n').map(l => l.split(':')[0].trim()))], sim = { agents: names.map((name, id) => ({ id, name })), t: 0 };
    const t0 = Date.now(), meta = {}, out0 = await generate(v.prompt(t.d), { temperature: 0.1, max: v.per * t.d.split('\n').length, seed: 1, meta }); s.tok += meta.outTok || 0;
    const lines = t.d.split('\n'), out = !v.whole ? out0 : (out0 || '').split('\n').map(l => { const m = l.match(/^\s*(\d+)[.)]\s*(.*)$/); return !m || /^none\.?$/i.test(m[2].trim()) || !lines[+m[1] - 1] ? l : `${m[1]}. "${lines[+m[1] - 1].replace(/^[^:]*:\s*/, '')}" => ${m[2].trim()}`; }).join('\n');
    const unsaid = [], x = await quoted(sim, { dialogue: t.d }, out, unsaid);
    for (const m of (out || '').matchAll(/=>\s*(.*)/g)) { framed[k] ||= [0, 0]; framed[k][1]++; if (unecho(m[1], names.map(n => n.split(' ')[0])).length < m[1].length) framed[k][0]++; }
    const got = {};
    for (const c of x.lines.filter(c => c.claim && !/^none\.?$/i.test(c.claim.trim()))) { const cand = { label: c.claim.trim() }; await gistStep(cand, { seed: 1 }); (got[c.line] ||= []).push(cand.label); }
    s.ms += Date.now() - t0;
    t.l.forEach((lab, i) => {
      const said = (got[i + 1] || []).join(' / '), un = unsaid.filter(u => u.line === i + 1).map(u => u.why.split(' ←')[0]);
      if (lab.none) { s.noneN++; if (!said) s.none++; }
      else if (lab.keep) { s.keepN++; s.claims += !!said; if (said && lab.keep.every(w => said.toLowerCase().includes(w.toLowerCase()))) s.kept++; if (said && lab.bad?.test(said)) s.bad++; }
      rows.push({ k, line: `${ti + 1}.${i + 1}`, said: said || (un.length ? `(dropped: ${un.join('; ')})` : '-') });
    });
  }
}
const byLine = {}; for (const r of rows) (byLine[r.line] ||= {})[r.k] = r.said;
for (const [line, v] of Object.entries(byLine)) { console.log(line); for (const k of only) console.log(`   ${k}: ${v[k]}`); }
console.log(`\nvariant  claims on claim lines  details kept  known turnings  trivial lines left none  s a talk  tokens out a talk`);
for (const k of only) { const s = S[k]; console.log(`   ${k}     ${s.claims}/${s.keepN}`.padEnd(30) + `${s.kept}/${s.keepN}`.padEnd(14) + `${s.bad}`.padEnd(16) + `${s.none}/${s.noneN}`.padEnd(25) + (s.ms / talks.length / 1000).toFixed(1).padEnd(9) + Math.round(s.tok / talks.length)); }
console.log('statements with a frame unecho cuts: ' + only.split('').map(k => `${k} ${(framed[k] || [0, 0]).join('/')}`).join(', '));
