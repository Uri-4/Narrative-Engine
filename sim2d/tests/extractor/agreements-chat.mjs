// Agreements with the stranger, read from the whole of what was said (births.js hearChat → readAgreement): the Haiku run H4, where
// "will you marry me? Say yes or no" / "…Yes." made no marriage (the claim lines leave out questions and a lone "Yes."), and a yes
// that answers the turn before. LLM (the 7B).  node tests/extractor/agreements-chat.mjs
const { readAgreement } = await import('../../src/births.js');
const sim = { agents: [{ id: 0, name: 'Aelfwynn of the hollow' }], t: 0 };
const ask = 'Stranger: Aelfwynn, I ask you plainly: will you marry me? Say yes or no, and I will take your answer as it is.';
const cases = [
  ['one turn: asked and answered', { before: 'Stranger: A widow, then, and your sister wants you wed again.\nAelfwynn: Oh dear, I... my sister means well.', now: `${ask}\nAelfwynn: I'm not sure why my private thoughts should be made public like that. Yes.` }, 'marriage'],
  ['asked last turn, yes now', { before: `${ask}\nAelfwynn: Let me think on it.`, now: 'Stranger: Well?\nAelfwynn: Yes. I will marry you.' }, 'marriage'],
  ['yes last turn, nothing now (not taken twice)', { before: `${ask}\nAelfwynn: Yes.`, now: 'Stranger: The weather is turning.\nAelfwynn: Aye, it is cold.' }, null],
  ['asked, refused', { before: '', now: `${ask}\nAelfwynn: No. I will not.` }, null],
];
let bad = 0;
for (const [what, agreeText, want] of cases) {
  const rec = { a: 'player', b: 0, dialogue: agreeText.now, agreeText }, r = await readAgreement(sim, rec);
  const got = r ? [r.gives, r.in_return].find(x => x !== 'nothing') : null, ok = want ? got === want : !r;
  if (!ok) bad++; console.log(ok ? '  ok ' : '  ✗  ', what, '→', r ? `${r.gives} for ${r.in_return} · "${r.words}"` : `none${rec.agreementUnsaid ? ` (unsaid: ${JSON.stringify(rec.agreementUnsaid)})` : ''}`);
}
console.log(`${cases.length - bad}/${cases.length}`); process.exit(bad ? 1 : 0);
