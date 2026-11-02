// Talk events (src/talkevents.js, 2 Nov): the reader's answer through the code's guards, and what the news carries by TALK.news.
// No model: the reader's answers are stand-ins.   node tests/minds/talkevents.mjs
const { TALK, readOutcome, newsTail, copiedFrom } = await import('../../src/talkevents.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const dialogue = 'Edric: You hid grain at the mill.\nWulfric: I did no such thing, and I will not be accused by the likes of you.\nEdric: Then I will tell the lord.\nWulfric: Tell him, and I will burn your barn.';
const ans = r => async () => r, f = { by: 'Edric', to: 'Wulfric', step: 'confront Wulfric about the grain', aim: 'make Wulfric pay', move: 'confront', dialogue };
let o = await readOutcome(f, { generate: ans({ happened: 'Wulfric denied it.', their_words: 'I will not be accused by the likes of you', goal: 'further', threat_by: 'Wulfric', threat_words: 'I will burn your barn' }) });
ok(o.words === 'I will not be accused by the likes of you', 'their words, found in their own lines, kept');
ok(o.threat?.by === 'Wulfric' && o.threat.words === 'I will burn your barn', 'a threat in the threatener\'s own line is kept (read only)');
o = await readOutcome(f, { generate: ans({ happened: 'Wulfric denied it.', their_words: 'Then I will tell the lord', goal: 'further', threat_by: 'Edric', threat_words: 'I will burn your barn' }) });
ok(o.words === null, 'words that are the other one\'s (Edric\'s), not theirs: dropped');
ok(o.threat === null, 'a threat put in the wrong mouth: dropped');
ok(copiedFrom('I did no such thing and I will not be accused', ['I did no such thing, and I will not be accused by the likes of you.']), 'a near copy (a comma, a dropped word) passes');
ok(!copiedFrom('I never touched the grain', ['I did no such thing.']), 'words not said do not');
const c = await readOutcome({ ...f, move: 'convince' }, { generate: ans({ happened: 'Wulfric agreed.', their_words: 'Tell him', goal: 'closer', answer: 'yes', threat_by: 'none', threat_words: 'none' }) });
ok(c.answer === 'agreed', 'convince: the reader\'s yes is "agreed"');
o = { words: 'I will not be accused by the likes of you', happened: 'Wulfric denied it and sent Edric away' };
TALK.news = null; ok(newsTail(o, 'Wulfric') === '', 'news off: the move alone, as today');
TALK.news = 'words'; ok(newsTail(o, 'Wulfric') === '; Wulfric said: "I will not be accused by the likes of you"', `news as words: "${newsTail(o, 'Wulfric')}"`);
TALK.news = 'sentence'; ok(newsTail(o, 'Wulfric') === '; Wulfric denied it and sent Edric away', `news as the reader's sentence: "${newsTail(o, 'Wulfric')}"`);
ok(newsTail({ ...o, happened: 'Nothing came of it' }, 'Wulfric') === '', '"nothing came of it" adds nothing');
TALK.news = 'words'; ok(newsTail({ ...o, words: null }, 'Wulfric') === '', 'no words that pass: the move alone');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
