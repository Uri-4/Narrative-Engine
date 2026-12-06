// Belief births from conversation. A sampled encounter from the village is voiced by the LLM,
// then read back for any new claim, which is checked and, if it passes, born into the catalogue.
//
//   1. voice    — the LLM writes the exchange from both people's temperament and current beliefs
//   2. extract  — the LLM reads the exchange: did anyone assert something the village doesn't know?
//   3. dedupe   — word overlap with known claims, then a pairwise same-claim question on the nearest
//   4. judge    — would THIS person, with this temperament and history, believe it? (off by default: BIRTH.judge)
//   5. birth    — catalogue entry + the inventor starts holding it; normal gossip spreads it
//
// Every model receives the same births, so model comparison stays fair. The beliefs shown to the
// LLM are read through one "lens" model (BIRTH.lens), since the models disagree about who holds what.
import { towardYou } from './familiar.js';
import { generate, WORLD, LLM } from './llm.js';
import { describeDisposition, alignmentText } from './dispositions.js';
import { overlap, closestTopic, stems, Meaning, Dups } from './catalogue.js';
import { embed } from './llm.js';
import { P4B } from './prompts4b.js';
import { loreOf, peopleText } from './lore.js';
import { kinText, ageVoice, householdWord, oe } from './village.js';
import { nameLine } from './pcname.js';
import { warmth } from './fondness.js';
import { LORD, isLord } from './lord.js';
import { DRINK } from './drink.js';
import { MEME, childOf, chargeLook, chargeOf, pull, noteAttention, noteMet, attentionOf, moodPull, judgeOwn, settleStances } from './memes.js';
import { youLands, doersOf, judgeHarms } from './standing.js';
import { youAnswer } from './minds.js';
import { MIND, tagTarget, mindText, hearMinds, mindOf, stepNow, stepMeeting, standingOf, voiceWeight, slips } from './minds.js';
import { commonText, LEDGER, knownText } from './ledger.js';
import { retellText, knownContradiction } from './retell.js';
import { commonFactsText } from './facts.js';
import { meetingNow } from './appointments.js';

// What's going round: on a question, its answers by how many hold them; in open talk, the village's most-held new stories
// (born full strength). From the last hourly snapshot, under the watched rule.
function hearsay(sim, topic) {
  const lens = (sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0]).def.id;
  const snap = sim.history.at(-1)?.snap?.[lens] || {}, n = sim.agents.length;
  const say = (id, t) => { const c = sim.baseClaims.get(id); return c?.doubt ? 'there\'s nothing to it' : `"${c?.label}"`; };
  const many = x => x >= 0.4 ? 'many say' : x >= 0.15 ? 'some say' : 'a few say';
  if (!topic.open) {
    const ans = Object.entries(snap[topic.id]?.dom || {}).filter(([, x]) => x * n >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return ans.length ? `What people are saying about this: ${ans.map(([id, x]) => `${many(x)} ${say(id, topic)}`).join('; ')}.` : '';
  }
  const hot = sim.topics.filter(t => !t.open).flatMap(t => Object.entries(snap[t.id]?.dom || {}).filter(([id]) => id !== t.doubt && !sim.baseClaims.get(id)?.dull).map(([id, x]) => [id, x]))
    .sort((a, b) => b[1] - a[1]).filter(([, x]) => x * n >= 2).slice(0, 3);
  return hot.length ? `The talk of the village lately: ${hot.map(([id]) => `"${sim.baseClaims.get(id).label}"`).join('; ')}.` : '';
}
// What's on their mind, privately: their lore, or else a worry from their role; plus anything being said about them.
const ROLE_WORRY = { farmer: 'whether there will be enough grain to last the winter and pay the food-rent', smith: 'getting paid for work done on credit',
  priest: 'the souls of the village in a hard year', steward: "collecting the lord's tax from a village with little to give",
  tavernkeeper: 'thin custom and an emptying larder' };
function thoughts(sim, a) {
  const lore = loreOf(a)?.private || `You worry about ${ROLE_WORRY[a.role] || ROLE_WORRY.farmer}.`;
  const lens = (sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0]).def.id, snap = sim.history.at(-1)?.snap?.[lens] || {};
  const me = first(a), aboutMe = [...sim.baseClaims.byId.values()].filter(c => !c.gone && !c.doubt && new RegExp(`\\b${me}\\b`).test(c.label))
    .map(c => [c, snap[c.topic]?.dom[c.id] || 0]).filter(([, x]) => x * sim.agents.length >= 2).sort((x, y) => y[1] - x[1]).slice(0, 2);
  return lore + (aboutMe.length ? ` People are saying about you: ${aboutMe.map(([c]) => `"${c.label}"`).join('; ')}.` : '');
}

// Mechanism knobs.
export const BIRTH = {
  // (6 Nov, a TEST, off: null) at most this many of a villager's views go into a talk prompt: one per question they hold a view on,
  // so the prompt grew with every question raised (14,900 letters a 4B talk prompt on seed 5, 5,700 of them the two lists of views,
  // the talk the card's largest job). Kept: those held most firmly, newer questions first among equals. PLACEHOLDER
  heldMax: null,
  agreements: true,
  // (7 Nov, pod speed) the agreement read answers {"agreed": false} and stops when there is none, not every field for nothing
  // (most talks have none; the full read wrote ~99 tokens a call): tests/extractor/agreelean.mjs, the 4B on a pod (7 Nov): 22 tokens
  // a call against 91, 0.5 s against 2.9; written 5/7 both (the same two wrong), recorded talks (talks4b) 0 of 40 both. On.
  agreeLean: true,     // (Uri, 24 Oct) what the two agreed between themselves, read from each voiced talk with fixed choices: readAgreement
  agreeBefore: 4,       // PLACEHOLDER: exchanges with the stranger before this turn the agreement reader also sees (an offer made then, a yes now)
  agreeModel: 'plan',   // the model that reads it: 'plan', the planner's (the 7B: 5/7 and no false ones on 40 recorded talks; the 3B and the
                        // 4Bs 2-4/7, the 3B 2 false, gemma3 7: tests/extractor/agreements.mjs, 24 Oct); null: the dialogue model
  chance: 0.05,           // share of adult conversations voiced (~87 a day, so ~4)
  lens: 'evidence',       // which model's beliefs are put in the prompt
  inventorStrength: 1.5,  // how firmly the inventor holds a newborn claim (seed strength)
  selfStrength: 4,        // ...and how firmly, if the claim is about the inventor themselves (a defence of yourself, say).
                          // At 1.5, Isolde's "Beatrix is spreading lies about me" started below the rumour about her and died.
  dupOverlap: 0.6,        // share of content words in common that counts as "already known"
  askOverlap: 0.25,       // below dupOverlap but at least this: ask the LLM whether it's the same claim
  dupEmbed: 'mxbai-embed-large',   // a claim close in meaning (and about the same one) to a known meme is that meme (catalogue.js Dups); null: off
  dupAt: 0.8,             // ...this close: from the labelled pairs (0.78-0.82 best). PLACEHOLDER
  sameJudge: false,       // ...if on. OFF (19 Oct): the 3B said "same" 6 times in ~1150 asks on w21 (5/9 on a labelled test, "not the
                          // same" to everything) for 1.9 s a talk; word overlap still merges. To come: mxbai embeddings + a name check
                          // (55/60 on tests/memes, none wrongly joined, no call)
  seed: 1,                // LLM sampling seed, so a run can be repeated
  nudge: false,           // experimental: invite one speaker to voice a thought of their own (see lab report)
  sorting: 'meaning',     // which question a claim answers: 'meaning' (embeddings, catalogue.js Meaning) or 'words'
  meaningSame: 0.7,       // this close in meaning to a known claim → ask the LLM whether it's the same claim
  meaningMatch: 0.19,     // how alike (centred embeddings) a claim must be to the claim that raised a question to join it
                          // (mxbai, 21 Oct: 0.25 on nomic; 0.19 makes the same call on 93% of 1479 real cases, tests/memes/retune.mjs)
  settingRepeat: 0.6,     // a claim with this share of its words in one sentence of the setting is just repeating it
  strangerStrength: 1,    // how firmly a villager takes what you (the player) tell them, before credulity and wariness (placeholder)
  // Gossip check (15 Oct): one LLM call asks whether a new claim blames someone or claims a secret. One that doesn't is
  // still born, but weakly (dullStrength instead of inventorStrength), so it rarely spreads. On 48 claims marked by hand
  // (tests/interest/marks.json): 34 right, keeping 20 of 26 gossip claims and letting 8 of 22 dull ones through at full
  // strength. Embeddings did no better than chance (30-32/48); "is it interesting?" questions said yes to nearly all.
  // Storyline switches (overnight, 15 Oct): hearsay = a speaker hears what's going round on the question (or, in open talk,
  // the village's hottest stories) so they can take it up, twist it or push back; thoughts = each villager's private
  // worries, wants and secrets (lore.js, or a role worry) colour what they say without being said outright.
  hearsay: false,
  // 4 lines and no side-story call (overnight, 16 Oct): voicing twice as many short talks beat fewer long ones at about the same
  // running time (2 runs: 9 and 11 contested questions vs 2-7 for 6-line talks at the same budget). The amount of voiced talk
  // is what sets how much story there is.
  lines: 4,               // lines in a voiced conversation (each one LLM call)
  stepLines: 6,           // PLACEHOLDER: lines in a talk one of them came for (a bargain needs room: steptalk.mjs, 4 lines ended on "what work would you do?")
  side: false,            // the separate side-story extraction call
  director: false,        // story director: voice clashes between holders of different answers on hot questions
  directorBoost: 6, directorHeat: 0.15,
  retell: false,          // (retell.js) what a speaker passes on is what they hold, told their way; a claim against what they know isn't born. Headless --retell
  ab: false,             // a test (headless --ab): each talk voiced again with LEDGER.noteworthy the other way, kept as rec.ab
  hearSaid: false,        // the listener in a voiced talk takes in each claim the other made (heardStrength)
  heardStrength: 1,
  thoughts: false,
  gossipCheck: false,     // OFF (19 Oct): with gossipWide it found 1 claim dull of 1113 on w21 (0 of 226 on w22), for 2.4 s a talk. FLAGGED for
                          // Uri's redesign (selection by player attention and the director); scores on the marks in tests/interest/score.mjs
  gossipWide: true,      // ...and love, danger and a chance to rise count as interesting too, not only blame and secrets (the user, 19 Oct: a romance; fear, opportunity). false: blame or secret only
  // Gist (15 Oct, the user's call: beliefs should read like "Toll collectors are corrupt", "Piers is desperate"): each new
  // claim is boiled down to at most ~6 words before the checks. The small model sometimes distorts ("Lord Garen won't be
  // happy about late taxes" → "Lord Garen is a tyrant"), so a gist is only used if it is still at least gistFaithful alike
  // in meaning (raw embeddings): on 16 hand-checked gists, 0.73 kept every faithful one and caught 5 of 7 distortions.
  // An accusing example ("…becomes 'The baker's boy is a thief'") made it turn plain news into crimes ("Wat Hale was with a
  // man from the market town" → "Wat Hale is a thief"); with blame-free examples and "never make it harsher" it stays faithful.
  gist: false,           // (Uri, 25 Oct: "D good", tests/extractor/variants.mjs: the gist turned "I wonder if they're in cahoots" into "Edric and Tova conspire";
                          // the plain claim kept the meaning in about 17 of 20, the gisted ones about 10) off: claims stay whole sentences
  gistFaithful: 0.6,      // (mxbai, 21 Oct: nomic's 0.75 kept 594 of 600 real gists; at 0.6 mxbai drops 10, 9 of them distortions:
                          // "Hereward works for days without a scrap" → "Hereward rises before dawn")
                          // (nomic history:)     // was 0.73: "The troubles with the mill are suspicious" → "The miller rises before dawn" (copied from an example) scored 0.73
  gistStyle: 'plain',
  // (21 Oct, tests/extractor/methods.mjs, quote-embed.py) the extractor copies the words that say each claim, then words the claim,
  // and code checks the claim against those words: the line is the one the words are in (the model's numbers drift), the words
  // aren't a question, a "not" or a doubt isn't lost or added, a first-person "I" isn't put on someone else, and the claim
  // means the same as the words (mxbai, Uri's idea). On 25 hard talks: 9% of kept claims made up against 35%. Off until tested
  // in whole runs. ON since 22 Oct (Uri; fresh runs q2/q0: ~13% of kept claims bad against ~40%); headless --quote=false for the old way.
  quote: true,
  claimPrompt: 'plain',   // the extractor's request (with quote): 'plain', "what does this line say is true?" with no word caps (Uri, 25 Oct,
                          // variants.mjs d: 13/21 details kept, about 17/20 faithful); 'capped', the kinds list and the 15-word clause (9/21, about 8/20)
                          // 'whole': the statements only, each checked against its whole line (8 Nov, variants.mjs j: 101 tokens a talk against
                          // 235, claims 15/21 against 13/21, details 12 against 9, no known turnings). Held out (tests/extractor/whole.mjs, 20
                          // talks the 4B wrote, marked blind): 128 tokens a talk against 252, 69 faithful claims kept against 58, bad 13 (16%)
                          // against 25 (30%). The other 20 (tune, also blind): 126 tokens against 233, 64 faithful against 50, bad 15 (19%) against
                          // 30 (38%); many of plain's bad ones are its line numbers drifting (a claim filed under the next line). All 40: faithful
                          // 133 against 108, bad 17% against 34%. OFF for Uri's yes: it drops the model's copying, his guard; --claim-prompt=whole
  quoteSame: 0.6,         // claim and quoted words at least this close in meaning (mxbai); tuned on 75 claims (PLACEHOLDER)
  dullStrength: 0.5,      // how firmly a claim the gossip check found dull is held at its birth (and what you tell, then, by this share)
  reinventStrength: 2,    // someone who reaches a known claim on their own holds it this firmly (a hearing is 1)
  examples: true,         // the extractor prompt lists example kinds of claim (they may steer a small model)
  checkBudget: 6,         // per conversation, at most this many new-looking claims get the full checks (most novel first)
  topicMatch: 0.1,        // a claim joins the question of the closest known question/claim sharing at least this share of its words
  clash: false,           // reject a claim that clashes with what its speaker already believes. Off since 15 Oct: the speaker
                          // just said it, in character (each line is written as them), so a loyal villager voicing a doubt is a
                          // seed of doubt, not an error; the memory keeper decides if it grows. Off also skips the two side calls.
  clashLimit: 0.62,       // neuroticism above this lets someone hold a belief that clashes with one they have
  clashLean: 0.4,         // a clash needs both claims at least this far from the middle of the topic's scale, on opposite sides
  turns: 'one-shot',      // one call writes both sides ('turn-by-turn': each line its own call, as that villager). One call was
                          // dropped once: it leaked each one's private beliefs to the other, added stage directions and bent
                          // people out of character. Back 22 Oct for speed (Uri: that problem is gone), PROMPTS.dialogue
                          // rewritten with each speaker's whole part: a sim day 580 → 503 s; the A/B on 44 talks (runs/ab-turns,
                          // tests/talk/ab.py) 92 claims kept against 99, 53% leaning interesting against 51%, none softened
  blind: true,            // extractor sees topics but not known claims (shown them, it copied them verbatim)
  judge: false,           // ask the LLM whether the claim fits the person. Off: it said yes to 61 of 63 claims overnight, often
                          // with a reason arguing the opposite; in-character tests were near chance (10/15 in, 8/15 out passed).
                          // Each line is already written by the model AS that villager, so their own words fit them by construction.
};

// ---------- prompts ----------
// Every prompt the pipeline sends is built here, so the bench can show the exact text before anything runs.
export const showPrompt = messages => messages.map(m => `[${m.role}]\n${m.content}`).join('\n\n');
// what a talk's prompt is made of (PROMPTS.dialogue), as plain strings
export function dialogueFacts(sim, A, B, topic, kind, who_) {
  // what A came to B for, if this talk is a step of A's plan (minds.js stepNow gives A the same, in their own part)
  const stepOf = (sim, A, B) => { const st = MIND.on && sim.mind?.[A.id]?.goal?.step; return st?.status === 'open' && st.person === B.id ? st.text.replace(/^./, c => c.toLowerCase()).replace(/\.$/, '') : ''; };
  const part = (me, other) => ({ name: first(me), who: who_(me.id), thoughts: BIRTH.thoughts ? thoughts(sim, me) : '', retell: BIRTH.retell ? retellText(sim, me) : '',
    nameLine: nameLine(sim, me.id), mind: [mindText(sim, me), stepNow(sim, me, other)].filter(Boolean).join(' '), age: ageVoice(me.age) });
  return { world: world(sim), A: part(A, B), B: part(B, A), aName: A.name, bName: B.name, told: !BIRTH.retell && BIRTH.hearsay ? hearsay(sim, topic) : '',
    step: stepOf(sim, A, B), place: PLACE[kind] || 'in the village', topic: topicWords(topic), lines: stepOf(sim, A, B) ? BIRTH.stepLines : BIRTH.lines, nudge: !!BIRTH.nudge };
}
export function dialogueFrom(f) {
  const part = p => [`── ${p.name}'s own mind ("you" here is ${p.name}) ──`, `You are ${p.who}`,
    p.thoughts ? `On your mind, privately: ${p.thoughts} Never say this outright; let it shape what you say, what you notice and whom you blame.` : '',
    p.retell, p.nameLine, p.mind, p.age].filter(Boolean).join('\n');
  const A = f.A.name, B = f.B.name;
  return [
    { role: 'system', content: `${f.world}\n\nYou write what two villagers say to each other, each from their own mind only. Output only the spoken lines, each as "Name: words". No narration, no stage directions.` },
    { role: 'user', content: `${part(f.A)}\n\n${part(f.B)}\n\n` + (f.told ? `${f.told} Either may take this up, add to it, twist it, or push back on it, as suits them.\n\n` : '') +
      // (G1, 25 Oct: Wynflaed came to Hild to ask for a loan of grain and they gossiped about Aldred; the purpose was one line in her
      // part, the talk told to be about the question) a talk one of them came for is about what they came for; what the other
      // says back is theirs
      (f.step ? `${f.aName} has come to ${f.bName} ${f.place} to ${f.step}. ${A} opens with it, plainly; ${B} answers as ${B} would, and they talk it out. `
        : `${f.aName} and ${f.bName} meet ${f.place} and talk about ${f.topic}. `) +
      `Write exactly ${f.lines} lines, alternating, starting with ${A}. Each speaks to the other as "you", never about them in the third person, ` +
      `and knows only their own mind above, not the other's. Each line is one or two short sentences of plain speech, as someone of their age and temperament, ` +
      `from what they hold, reacting to what the other just said. ` + (f.step ? '' : `Talk about particular people and things: what they saw, heard or suspect of someone, not general sayings about life. ` +
      `They may guess at a cause or blame someone, if it suits them.` + (f.nudge ? ` Neither just repeats what they already hold; if a thought of their own comes to them, they say it.` : '')) },
  ];
}

export const PROMPTS = {
  // one call writes the whole talk (BIRTH.turns 'one-shot'; rewritten 22 Oct, the speed audit, to carry everything the
  // turn-by-turn prompt gives each speaker): each one's own part, in their own "you", then the talk
  // (26 Oct, the 4B tuned for everything, tests/fair/PLAN.md) the talk's facts apart from how they are put: dialogueFacts gathers
  // them (plain strings, so a run can record them: sim.caseLog), dialogueFrom puts them as the 3B's prompt; prompts4b.js its own
  dialogue: (sim, A, B, topic, kind, who_) => { const f = dialogueFacts(sim, A, B, topic, kind, who_); sim.caseLog?.push({ job: 'talk', t: sim.t, facts: f });
    return (P4B.on(LLM.voiceModel || LLM.model) && P4B.talk ? P4B.talk : dialogueFrom)(f); },   // (the voice's own prompt)
  // turn by turn: the model is ONE villager, sees only their own temperament and beliefs, the other's name
  // and job, and the conversation so far
  turn: (sim, me, other, topic, kind, who_, sofar) => [
    // the world comes first: it's the same for every line, so the model reuses it from the last call (~150 ms a line)
    { role: 'system', content: `${world(sim)}\n\nYou are ${who_(me.id)}\n\n` +
      (BIRTH.thoughts ? `On your mind, privately: ${thoughts(sim, me)} Never say this outright; let it shape what you say, what you notice and whom you blame. ` +
        `Talk about particular people and things: what you saw, heard or suspect of someone, not general sayings about life.\n\n` : '') +
      (BIRTH.retell ? (retellText(sim, me) ? `${retellText(sim, me)}\n\n` : '')   // (retell.js: what they hold, told their way)
        : BIRTH.hearsay && hearsay(sim, topic) ? `${hearsay(sim, topic)} You may take this up, add to it, twist it, or push back on it, as suits you.\n\n` : '') +
      (nameLine(sim, me.id) ? `${nameLine(sim, me.id)}\n\n` : '') +
      ([mindText(sim, me), stepNow(sim, me, other)].filter(Boolean).join(' ') ? [mindText(sim, me), stepNow(sim, me, other)].filter(Boolean).join(' ') + '\n\n' : '') +
      `You are talking with ${other.name}${other.age != null ? `, ${other.age}` : ''}, ${other.role === 'child' ? 'a child' : other.role === 'farmer' ? 'a farmer' : `the village ${other.role}`}, ${PLACE[kind] || 'in the village'}, about ${topicWords(topic)}. ` +
      `${first(other)} is right there in front of you: speak to them as "you", never about them in the third person ("${first(other)} did…", "she…", "he…"). ` +
      `You only know your own mind, not theirs. Speak as yourself: one or two short sentences of plain speech, as someone of your age and temperament, from what you hold, ` +
      (ageVoice(me.age) ? `${ageVoice(me.age)} ` : '') +
      `reacting to what they just said. You may guess at a cause or blame someone, if it suits you. ` +
      (BIRTH.nudge ? `Don't just repeat what you already hold; if a thought of your own comes to you, say it. ` : '') +
      `Reply with your spoken words only: no name, no quotes, no narration.` },
    // the reminder is repeated here, where the line gets written: in the system text alone, a speaker bringing up a
    // rumour about the listener still talked about them as "Isolde"/"she" in 3 of 37 lines (6 of 31 without it)
    { role: 'user', content: (sofar.length ? `The conversation so far:\n${sofar.join('\n')}\n\nYour next line, ${first(me)}` : `You speak first, ${first(me)}. Your opening line`) +
      `, spoken to ${first(other)} as "you":` },
  ],
  // One claim per line, in one call. Tested on 19 hand-marked conversations (42 interesting items): it caught
  // 62–74% against 26–31% for "list up to 3 claims", which kept the first lines' headline argument and turned
  // specifics into generalities ("one of their lads snuck in at night" became "suspicious happenings").
  // Asking for topic and lean in the same call cost ~15 points, so those are asked later, only for new claims.
  extract: (sim, cat, A, B, dialogue) => [{ role: 'user', content:
    `A conversation in a medieval village, line by line:\n${dialogue.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
    `For EVERY line, give the main thing it asserts as true` +
    (BIRTH.examples ? ` (an accusation, something seen, something that happened, what someone is like, or what will happen)` : '') +
    `, as one short plain statement in the third person. Name who or what it is about (not "he" or "they") and keep every ` +
    `particular detail: names, places, times, objects. If a line only asks, prays, wishes or advises, write "none" for it.` +
    // plain numbered lines, not a JSON schema: Ollama's schema-bound decoding doubled this call (3.3 s against 0.95 s on
    // 12 talks, 16 Oct), with the same claims and none misread
    `\n\nAnswer with exactly ${dialogue.split('\n').length} numbered lines, one per line of the conversation, and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. <statement, or none>`).join('\n') }],
  // BIRTH.quote: the same, but each statement after the words of the line that say it
  // 'whole' (8 Nov, pod speed: the copied words were ~45% of what the 4B wrote here; tests/extractor/variants.mjs j): the statements
  // alone, and quoted() gives each its whole line as the copied words
  extractQuote: dialogue => P4B.on(LLM.model) && P4B.extract ? P4B.extract(dialogue) : BIRTH.claimPrompt === 'whole' ? [{ role: 'user', content:
    `A conversation in a medieval village, line by line:\n${dialogue.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
    `For every line: what does it say is true? Say it as one sentence in your own words, naming who. If the line only wonders or asks itself, ` +
    `say that it wonders. If it says nothing is true, write none.\n\nAnswer with exactly ${dialogue.split('\n').length} numbered lines and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. <statement>   (or: ${i + 1}. none)`).join('\n') }] : BIRTH.claimPrompt === 'plain' ? [{ role: 'user', content:
    `A conversation in a medieval village, line by line:\n${dialogue.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
    `For every line: what does it say is true? First copy the words of the line that say it, then say it as one sentence in your own words, naming who. ` +
    `If it says nothing is true, write none.\n\nAnswer with exactly ${dialogue.split('\n').length} numbered lines and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }] : [{ role: 'user', content:
    `A conversation in a medieval village, line by line:\n${dialogue.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
    `For EVERY line: first copy the exact words of that line which assert something as true, one whole clause of at most 15 words (an ` +
    `accusation, something seen, something that happened, what someone is like, or what will happen), then give it as one short plain ` +
    `statement in the third person. ` +
    `Name who or what it is about (not "he" or "they"), keep every "not" and every particular detail. If a line only asks, prays, wishes ` +
    `or advises, write none for it.\n\nAnswer with exactly ${dialogue.split('\n').length} numbered lines and nothing else:\n` +
    dialogue.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n') }],
  // for a claim that's about to be born: which topic it belongs to, and where it leans on that topic's scale
  // Rewritten 15 Oct: asked for a number, the model said 0 for nearly everything (9/28 sides right on tests/topic) and
  // filed most claims under "Lord Garen". Now: reason first, then the side by name, with each end spelled out.
  // The new question a claim raises, when it matches no known one. Writing a question was easy for the small model;
  // picking the right one from a list was not (it never chose "new", even for a missing boy or a wolf).
  // BIRTH.gistStyle: 'faithful' (never harsher), 'plain' (the user's default, 15 Oct: no damping rule), 'edgy' (gossip's edge)
  gist: claim => [{ role: 'user', content: `A villager in a medieval village says: "${claim}"\n\n` +
    `Say the same thing in at most 6 words, as a villager would pass it on: who or what it is about, and what is said of them. ` +
    `Use only what this villager said: keep their names and their meaning. ` +
    (BIRTH.gistStyle === 'faithful' ? `Never make it harsher, and never add blame, crimes or magic they did not say. ` : '') +
    `Drop "likely", "seems", who said it, and extra detail. ` +
    (BIRTH.gistStyle === 'edgy' ? `Say it the way gossip travels: blunt, with an edge. Examples of the form (about other things): ` +
      `"Folk say the bridge by the ford is bound to give way come spring" becomes "The ford bridge will collapse"; ` +
      `"I saw the baker's boy taking bread from the oven at night" becomes "The baker's boy is a thief".`
    : `Examples of the form (about other things): "Folk say the bridge by the ford is bound to give way come spring" becomes ` +
      `"The ford bridge will collapse"; "I've noticed the baker's been getting up before dawn every day this month" becomes "The baker rises before dawn".`) }],
  gossip: claim => [{ role: 'user', content: `A villager in a medieval village says: "${claim}"\n\nAnswer each question true or false:\n` +
    `blames: does it accuse or blame someone of doing wrong (cheating, stealing, lying, greed, neglect)?\n` +
    `secret: does it claim something hidden: a secret, a hidden motive, something someone is covering up?\n` +
    `heart: is it about love or longing: someone sweet on someone, a courtship, a match, jealousy, a broken promise between two people?\n` +
    `stakes: does it tell of a real danger to someone, or a chance for someone to gain or rise?` }],
  question: claim => [{ role: 'user', content:
    `A villager says: "${claim}"\n\nThis is one villager's answer in an argument. What is the argument about? Give the question in at most 8 words, ` +
    `naming who or what it is about, without taking a side. Ask about the matter itself, not about what someone said or predicted ` +
    // (the examples in the village's names: they were the old ones, "Lord Garen" among them, and a model copies names from examples)
    oe(`("Will Aldous run short this winter?", not "Will Giles' prediction come true?"). Examples: "Is Lord Garen just?", "Why did the harvest fail?", "Is the miller cheating us?"`) }],
  // (unused since the code match above; kept for the bench and comparison)
  // Topics are questions the village argues over; claims on one question are rivals (one main view per question).
  // A claim that answers none raises a new question, so later versions of that story can join it and compete.
  // (Each new claim opening its own topic left it with no rivals, so it took the whole village; forcing every claim
  // under the two starting topics made new stories lose to the old beliefs. Runs v2/v3, 15 Oct.)
  topic: (sim, claim) => [{ role: 'user', content:
    `A villager says: "${claim}"\n\nThe village argues over these questions:\n` +
    sim.topics.map(t => `- ${t.id}: ${t.question || t.label}`).join('\n') +
    `\n\nWhich question does the statement help answer, for or against? It counts if it is about the same people or event, even with new details. ` +
    `If it answers one, topic = its id and question = "". If it answers none, topic = "new" and question = the new question it raises: ` +
    `short and plain, naming who or what it is about (like "Is the miller cheating the village?"), not taking a side.\n` +
    `reason: one sentence first.` }],
  // which side of the topic's scale, asked apart and in both orders (A/B swapped); only an answer both orders agree on
  // counts. Asked together with the topic, sides from the other topic got mixed in and negations were misread.
  // the two ends are given as things villagers say (the topic's most extreme claims), not as abstract descriptions
  stance: (ends, claim, swap) => { const [a, b] = swap ? [ends[1], ends[0]] : ends; return [{ role: 'user', content:
    `A villager says: "${claim}"\n\nWhich of these would that villager more likely also say?\n` +
    `A: "${a}"\nB: "${b}"\nneither: it has nothing to do with either\n\n` +
    `Read it carefully: "would not", "never" and "no" turn its meaning around. reason: one sentence, then answer A, B or neither.` }]; },
  side: (cat, dialogue) => {
    const usualTalk = cat.list().slice().sort((p, q) => q.reinventions - p.reinventions).slice(0, 4).map(c => `"${c.label}"`).join('; ');
    return [{ role: 'user', content:
      (usualTalk ? `What the village usually says: ${usualTalk}.\n\n` : '') + `Conversation:\n${dialogue}\n\n` +
      `Did either speaker mention something ELSE, beyond the usual talk: a personal story, a person missing or sick, something seen, a new event? ` +
      `If so: found = true, who = the speaker's first name, claim = it as one short plain statement in the third person. Otherwise found = false.` }];
  },
  same: (a, b) => [{ role: 'user', content:
    `Two things villagers say:\nA: "${a}"\nB: "${b}"\n\nAre A and B the same claim, i.e. they blame the same party for the same deed or give the same explanation? ` +
    `Rewordings count as the same. A different culprit, a different deed, or a different cause means NOT the same. ` +
    `If B adds a specific new detail that A does not have (a person, a place, a time, an object, something seen), it is NOT the same.\nreason: a few words.` }],
  judge: (personText, saidText, label) => [{ role: 'user', content:
    `Villager: ${personText}\n\nThey just said:\n${saidText}\n\n` +
    `Candidate new belief for them: "${label}"\n\n` +
    `fits_person: is it believable that THIS person, given their temperament and what they already held, would come to believe this? ` +
    `It should follow from who they are, not contradict it (a devout person would not casually mock the Church; someone loyal to the lord would not lightly accuse him).\n` +
    `reason: first, one or two sentences weighing it; then answer.` }],
};

// Every LLM call goes through ask(), which records prompt and answer when opts.trace is an array.
async function ask(step, messages, opts = {}) {
  // villagers' own lines use the voice model; everything that reads or judges claims uses the judge model
  const voicing = /^line \d|^write the conversation/.test(step);
  const t0 = Date.now();
  const meta = opts.trace ? {} : undefined;
  const out = await generate(messages, { ...opts, meta, step: step.replace(/^line \d+.*/, 'line'), model: (voicing ? LLM.voiceModel : LLM.judgeModel) || undefined, sample: voicing ? LLM.voiceSample || undefined : undefined });
  opts.trace?.push({ kind: 'llm', step, prompt: showPrompt(messages), format: opts.format, output: out, ms: Date.now() - t0, ...meta });
  return out;
}

const sure = c => c > 0.8 ? 'is certain' : c > 0.55 ? 'believes' : c > 0.3 ? 'suspects' : 'half-wonders';
export const first = a => a.name.split(' ')[0];

function lensOf(sim) { return (sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0]).inst; }

export function heldText(sim, i, max = null) {
  const lens = lensOf(sim), out = [];
  let ts = sim.topics;
  if (max) { const n = ts.length, rank = new Map(ts.map((t, k) => { const v = lens.view(i, t.id); return [t, v.dominant ? v.conviction + 0.1 * k / n : -1]; }));   // (newness only tips near-equals)
    const keep = new Set([...ts].filter(t => rank.get(t) >= 0).sort((a, b) => rank.get(b) - rank.get(a)).slice(0, max)); ts = ts.filter(t => keep.has(t)); }
  for (const t of ts) {
    const v = lens.view(i, t.id);
    if (!v.dominant) continue;
    // a question's built-in "nothing to it" answer only makes sense next to the question
    const say = id => { const c = sim.baseClaims.get(id); return c.doubt ? `there's nothing to the talk about "${t.label}"` : c.label.toLowerCase(); };
    let s = `${sure(v.conviction)} that ${say(v.dominant)}`;
    const doubt = v.held.find(h => h.root !== v.dominant && h.w >= 0.1);
    if (doubt) s += ` (but part of them wonders whether ${say(doubt.root)})`;
    out.push(s);
  }
  return out.length ? out.join('; ') : 'no firm views on village matters';
}

function person(sim, i) {
  const a = sim.agents[i];
  const role = a.role === 'child' ? 'a child' : a.role === 'farmer' ? 'a farmer' : `the village ${a.role}`;
  const kin = kinText(sim.agents, a);
  return `${a.name}, ${a.age != null ? `${a.age} years old, ` : ''}${role} of the household ${householdWord(a)}${kin ? ` (${kin})` : ''}. ` +
    `Temperament: ${describeDisposition(sim.dispositions[i])}.${alignmentText(sim.dispositions[i]) ? ' ' + alignmentText(sim.dispositions[i]) : ''} Currently ${heldText(sim, i, BIRTH.heldMax)}.`;
}

// Topics only, no claims: given the claim list, the small extractor copied its newest entry verbatim.
// The scale ends are marked as labels: shown bare ("Garen wrongs us") the small model handed them back as
// claims nobody had made. assess() also drops any claim that is just a scale label.
function knownTopics(sim) {
  return sim.topics.map(t => `[${t.id}] ${t.label}` + (t.born ? ' (a rumour born in the village)'
    : ` (scale labels, not things anyone said: -1 means leaning toward "${t.axis[0]}", +1 toward "${t.axis[1]}")`)).join('\n');
}

function knownClaims(sim, cat) {
  return sim.topics.map(t => {
    const scale = t.born ? 'a rumour born in the village' : `scale -1 = "${t.axis[0]}", +1 = "${t.axis[1]}"`;
    const lines = cat.list().filter(e => e.topic === t.id).map(e => `  ${e.id}: ${e.label}`);
    return `[${t.id}] ${t.label} (${scale})\n${lines.join('\n')}`;
  }).join('\n');
}

// a born topic is a question ("Is Isolde a thief?"): they talk about the question, not about a label
const topicWords = t => t.open ? 'whatever is on your minds: news, worries, something you saw, someone you suspect'
  : t.born ? `the question going round the village: "${t.label}"` : t.label;
// the setting: the scenario's own (with what everyone takes for granted), or the one-line default
// the setting (facts) and, apart from it, what the whole village says (sim.promoteCommunal): framed as talk, not truth
// (Uri, 21 Oct: "scenario text needs to update"; f5's setting kept "Lord Wulfhere, who holds the hall" after he was driven
// out, and "Martinmas is two weeks away" after it) the setting's lines that the sim can make untrue follow it: the lord's,
// and whatever a module adds to sim.settingFix (food.js: Martinmas)
function settingNow(sim, text) {
  const lord = sim.agents.find(a => a.role === 'lord');
  if (lord?.gone) text = text.replace(/(Lord: [^,;]+), who holds the hall on the hill;/, `$1, who held the hall on the hill until he ${lord.gone === 'dead' ? 'died' : `was ${lord.gone}`};`);
  for (const fix of sim.settingFix || []) text = fix(text);
  return text;
}
export const world = sim => { const common = commonText(sim);   // (worked out once: it reads the whole ledger)
  // (Uri, 24 Oct: "where did Garen come from": the starts with no setting of their own fell back to llm.js WORLD, never renamed)
  return settingNow(sim, sim.scenario.world || oe(WORLD)) + (sim.scenario.lore ? `\nPeople: ${peopleText(sim.agents)}.` : '') + (sim.communal.length ? `\nWhat everyone in Ashwick says: ${sim.communal.map(f => f.label).join('; ')}.` : '') +
  // what has happened that nearly everyone knows (the ledger, ledger.js); the rest only those who know it are told
  (common ? `\nWhat everyone knows has happened: ${common}.` : '') +
  (commonFactsText(sim) ? `\nHow things stand, as everyone knows: ${commonFactsText(sim)}.` : ''); };   // (facts.js: the rest only to those who know it)
// (lookup.js) the world in parts: the setting's head stays in a prompt; this year's happenings, the people, what all say and know go
// to the store, to be brought up when they bear on the moment
export function worldParts(sim) {
  const set = settingNow(sim, sim.scenario.world || oe(WORLD)), cut = set.search(/\bThis year:/), common = commonText(sim), facts = commonFactsText(sim);
  const sentences = t => t.split(/(?<=[.;])\s+/).map(x => x.trim()).filter(x => x.length > 3);
  return { head: cut > 0 ? set.slice(0, cut).trim() : set, year: cut > 0 ? sentences(set.slice(cut).replace(/^This year:\s*/, '')) : [],
    people: sim.scenario.lore ? sim.agents.filter(a => !a.gone && loreOf(a)).map(a => { const k = kinText(sim.agents, a); return { id: a.id, text: `${a.name}: ${loreOf(a).public}${k ? ` (${k})` : ''}.` }; }) : [],
    communal: sim.communal.map(f => f.label), common: common ? sentences(common) : [], facts: facts ? sentences(facts) : [] };
}
const PLACE = { sought: 'where the first of them sought the other out', street: 'in the lane', family: 'at home', tavern: 'in the alehouse', manor: 'at the hall', smithy: 'at the smithy', sermon: 'after the sermon' };

// Freeze both people's temperament + beliefs at the moment they meet, so the sim can keep running
// while the LLM works and the conversation still reflects what they thought then.
export function capture(sim, enc) {
  enc.people = { [enc.speaker]: person(sim, enc.speaker), [enc.listener]: person(sim, enc.listener) };
  return enc;
}

// Should this encounter be voiced? Adults only, no sermons (one-way), ~BIRTH.chance of the rest: the odds, and whether it must be
// (a step meeting: unvoiced, the step never happens). wantsVoice rolls them once; the voicing budget (budget.js) draws by them
// Callers either hold the clock while voicing (headless) or capture() it first and keep running (browser).
export function voiceOdds(sim, e) {
  if (e.kind === 'sermon' || sim.agents[e.speaker].role === 'child' || sim.agents[e.listener].role === 'child') return { p: 0 };
  // Story director (BIRTH.director): two people who hold different answers to a question much of the village is talking
  // about are a scene worth voicing. Their talk is far likelier to be voiced, and it's about that question.
  // someone with a goal brings it up: their talk is likelier to be voiced, and it's about their goal's question (minds.js)
  // two who agreed to meet, meeting: always voiced, on what they talked of when they agreed (appointments.js)
  const ap = MIND.on && meetingNow(sim, e.speaker, e.listener); if (ap) { if (ap.topic && sim.topics.some(t => t.id === ap.topic)) e.topic = ap.topic; e.meeting = ap.id; return { p: 1, must: true }; }
  if (MIND.on) {
    // a step that names the other person: this meeting is the chance to do it
    const sm = stepMeeting(sim, e);
    if (sm && e.kind === 'sought') { if (sm.by !== e.speaker) [e.speaker, e.listener] = [e.listener, e.speaker]; e.topic = mindOf(sim, sm.by).goal.topic || e.topic; e.step = true; return { p: 1, must: true }; }
    // (a leader with standing gets more of the LLM's time: their step meetings are always voiced, their talk more often)
    if (sm) { if (sm.by !== e.speaker) [e.speaker, e.listener] = [e.listener, e.speaker]; e.topic = mindOf(sim, sm.by).goal.topic || e.topic; e.step = true; return { p: Math.max(MIND.stepChance, standingOf(sim, sm.by) >= 0.4 ? 1 : 0) }; }
    // (the boost slides down a plot: the leader all of it, its hardest believers most of the rest: minds.js voiceWeight)
    const [gi] = [e.speaker, e.listener].filter(i => { const g = mindOf(sim, i).goal; return g && g.strength >= 0.5 && sim.topics.some(t => t.id === g.topic); })
      .sort((x, y) => voiceWeight(sim, y) - voiceWeight(sim, x));
    if (gi != null) { e.topic = mindOf(sim, gi).goal.topic; e.goal = true; return { p: Math.min(1, BIRTH.chance * (1 + (BIRTH.directorBoost - 1) * voiceWeight(sim, gi)) * (1 + 2 * standingOf(sim, gi))) }; }
    // someone nudged toward an aim (no goal yet): their talk is likelier voiced, on that question, so they may say it
    const nOf = i => (sim.eventNudges?.[i] && sim.t - sim.eventNudges[i].t < MIND.nudgeDays * 1440 ? sim.eventNudges[i] : sim.nudges?.[i]);
    const ni = [e.speaker, e.listener].find(i => !mindOf(sim, i).goal && nOf(i));
    if (ni != null) { e.topic = nOf(ni).topic || e.topic; e.nudge = true; return { p: Math.min(1, BIRTH.chance * BIRTH.directorBoost) }; }
    // someone in drink who keeps a secret: a scene worth voicing, on the secret's question (whether it comes out is theirs: drink.js)
    const di = [e.speaker, e.listener].find(i => (sim.agents[i].drunk || 0) >= DRINK.drunk && Object.keys(sim.secrets?.[i] || {}).length);
    if (di != null) { const ts = Object.keys(sim.secrets[di]).filter(t => sim.topics.some(x => x.id === t)); if (ts.length) e.topic = ts[0]; e.drunk = true; return { p: Math.min(1, BIRTH.chance * BIRTH.directorBoost) }; }
  }
  // (19 Oct, Uri: selection by player attention and the director) a talk where someone holds a meme of a meme family the
  // player engaged with, on its question, is likelier voiced, by how much they engaged (up to the full boost at 5)
  if (MEME.on && sim.attention) {
    const lensM = sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0];
    const fam = id => sim.cat?.entries?.get(id)?.family ?? id;
    let bestT = null, bestA = 0;
    for (const t of sim.topics) { if (t.open || !sim.attentionTopic?.[t.id]) continue;
      for (const i of [e.speaker, e.listener]) { const d = lensM.inst.view(i, t.id).dominant, a = d ? sim.attention[fam(d)] || 0 : 0; if (a > bestA) { bestA = a; bestT = t.id; } } }
    if (bestT) { e.topic = bestT; e.yours = true; return { p: Math.min(1, BIRTH.chance * (1 + (BIRTH.directorBoost - 1) * Math.min(1, bestA / 5))) }; }
  }
  // the lord's talks are voiced more, by his heft (lord.js)
  if ([e.speaker, e.listener].some(i => isLord(sim.agents[i]))) return { p: Math.min(1, BIRTH.chance * (1 + (BIRTH.directorBoost - 1) * LORD.heft)) };
  if (BIRTH.director) {
    const lensM = sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0];
    const snap = sim.history.at(-1)?.snap?.[lensM.def.id] || {};
    const clash = sim.topics.filter(t => !t.open).map(t => {
      const heat = Object.values(snap[t.id]?.dom || {}).reduce((s, x) => s + x, 0);
      const a = lensM.inst.view(e.speaker, t.id), b = lensM.inst.view(e.listener, t.id);
      return a.dominant && b.dominant && a.dominant !== b.dominant && a.conviction > 0.3 && b.conviction > 0.3 ? { t, heat } : null;
    }).filter(x => x && x.heat >= BIRTH.directorHeat).sort((x, y) => y.heat - x.heat)[0];
    if (clash) { e.topic = clash.t.id; e.clash = true; return { p: Math.min(1, BIRTH.chance * BIRTH.directorBoost) }; }
  }
  return { p: BIRTH.chance };
}
export function wantsVoice(sim, e, rng) { const v = voiceOdds(sim, e); return v.must ? true : v.p > 0 ? rng.chance(v.p) : false; }

const EXTRACT = {
  type: 'object',
  properties: { lines: { type: 'array', maxItems: 6, items: { type: 'object', properties: { line: { type: 'integer' }, claim: { type: 'string' } }, required: ['line', 'claim'] } } },
  required: ['lines'],
};
const TOPIC = (sim) => ({ type: 'object', properties: { reason: { type: 'string' }, topic: { type: 'string', enum: [...sim.topics.map(t => t.id), 'new'] },
  question: { type: 'string' } }, required: ['reason', 'topic', 'question'] });
const QUESTION = { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] };
const GIST = { type: 'object', properties: { gist: { type: 'string' } }, required: ['gist'] };
const GOSSIP = { type: 'object', properties: { blames: { type: 'boolean' }, secret: { type: 'boolean' }, heart: { type: 'boolean' }, stakes: { type: 'boolean' } }, required: ['blames', 'secret', 'heart', 'stakes'] };
const STANCE = { type: 'object', properties: { reason: { type: 'string' }, answer: { type: 'string', enum: ['A', 'B', 'neither'] } }, required: ['reason', 'answer'] };
// Where a claim sits on a topic's scale: -1, 0 or +1. Two calls, A/B swapped; disagreement means 0.
export async function leanOn(sim, t, claim, opts = {}) {
  if (!t || t.born) return 0;
  const own = sim.scenario.claims.filter(c => c.topic === t.id).sort((p, q) => p.value - q.value);
  if (own.length < 2 || own[0].value >= 0 || own.at(-1).value <= 0) return 0;
  const ends = [own[0].label, own.at(-1).label];
  const one = async swap => { const r = await ask(`which side? (${swap ? 'B/A' : 'A/B'})`, PROMPTS.stance(ends, claim, swap), { ...opts, format: STANCE, temperature: 0 });
    const v = r?.answer === 'A' ? -1 : r?.answer === 'B' ? 1 : 0; return swap ? -v : v; };
  const x = await one(false), y = await one(true);
  globalThis.lastStance = { a: x, b: y };   // for tests/topic
  return x === y ? x : 0;
}
const JUDGE = {
  type: 'object',
  // reason comes first so the small model argues before it decides; booleans-first contradicted their own reasons
  // no "specific" question any more: the judge called most named claims vague ("Garen wrongs us"); the code check below is enough
  properties: { reason: { type: 'string' }, fits_person: { type: 'boolean' } },
  required: ['reason', 'fits_person'],
};
const SIDE = { type: 'object', properties: { found: { type: 'boolean' }, who: { type: 'string' }, claim: { type: 'string' } }, required: ['found', 'who', 'claim'] };
const SAME = { type: 'object', properties: { reason: { type: 'string' }, same: { type: 'boolean' } }, required: ['reason', 'same'] };

// Pairwise "is this the same claim?" A 3B model given a list to pick from tends to pick *something*,
// so the list version merged unrelated ideas. One pair at a time it is strict (misses loose
// rewordings), which is why word overlap runs first and catches those.
async function sameClaim(a, b, opts) {
  if (!BIRTH.sameJudge) return null;
  const r = await ask('same claim?', PROMPTS.same(a, b), { ...opts, format: SAME, temperature: 0 });
  return r?.same ? r.reason : null;
}

// Voice one encounter and maybe birth a belief. Returns the talk record (also stored on cat.talks).
// You, the player, in a conversation: not a villager, so nothing is stored in your head. What you say is heard by the
// villager you're talking to, more readily the more credulous and the less wary of strangers they are (placeholder).
export const STRANGER = { id: 'player', name: 'Stranger', role: 'stranger', family: '' };
// (d: as they are toward you now: familiar.js)
// (Uri, 25 Oct: the player earns influence) × your influence with them (standing.js), where it was one flat weight for all
const tellStrength = (sim, to) => { const d = towardYou(sim, to); return BIRTH.strangerStrength * MIND.pcWeight * youLands(sim, to) * (0.5 + d.credulity) * (1.5 - d.wariness); };   // (× the player's narrative weight)

// A chat with the player, through the same extractor and checks as a village conversation: the villager's claims are
// born in their head, the player's are heard by the villager. exchange: [player line, villager reply].
// Each sentence goes in as its own line: the extractor takes one claim per line, and a chat message mixes a greeting, a
// rumour and a question ("Good day. I heard the miller waters his flour. What do you make of that?" gave only "Stranger is
// in the village"). Up to 3 sentences a side, within the 6 lines a conversation is read to.
const sentences = text => (text.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*["'”’]?/g) || []).map(x => x.trim()).filter(x => x.split(' ').length >= 3);
// (no reply: they walked off or said nothing, but heard you; 20 Oct, spread-21-1: the player's grain-theft accusation was lost)
export function chatLines(said, reply, name) {
  // (the whole message stands in only when it can't be split into sentences, never when it is all questions: t8, "Osgyth, did the
  // lord's men take your grain? Has anyone made it right?" was born as the player's claim "The lord's men took Osgyth's grain")
  const silent = !reply || reply === '...', all = sentences(said), mine = all.filter(x => !x.endsWith('?')).slice(0, 3), theirs = silent ? [] : sentences(reply).slice(0, 3);
  // (said empty: a villager who came up to you spoke first, curiosity.js)
  return [...(mine.length ? mine : all.length || /\?\s*$/.test(said) || !said.trim() ? [] : [said]).map(x => `Stranger: ${x}`), ...(silent ? [] : theirs.length ? theirs : /\?\s*$/.test(reply) ? [] : [reply]).map(x => `${name}: ${x}`)];   // (t8: "Witchcraft?" → "Hild practices witchcraft")
}
// one exchange [said, reply], or several [[said, reply], …] read in one go (22 Oct speed audit: a player turn's two exchanges each
// went through extraction and the claim-check line; now once). rec.pairLines: how many lines each exchange gave, in order
export async function hearChat(sim, cat, agent, pairs, trace) {
  const list = Array.isArray(pairs[0]) ? pairs : [pairs], parts = list.map(([said, reply]) => chatLines(said, reply, first(agent)));
  // (the Haiku run H4: "will you marry me? Say yes or no" / "…Yes." and no marriage: the lines above are cut for claims, questions and
  // a lone "Yes." left out, and a yes can answer the turn before) the agreement reader gets the whole of what was said, with the last
  // few exchanges before it; the yes must be in this turn's, so one yes isn't taken twice
  const whole = list.map(([said, reply]) => [said?.trim() && `Stranger: ${said}`, reply && reply !== '...' && `${first(agent)}: ${reply}`].filter(Boolean).map(l => l.replace(/\s*\n\s*/g, ' ')).join('\n')).filter(Boolean);
  // (Uri, 25 Oct: "player may join plots") one who came to win you over hears your answer in what you say (minds.js youAnswer)
  if (MIND.on && sim.playerAsked?.[agent.id]) await youAnswer(sim, cat, agent.id, list.map(([said]) => said || '').join(' ')).catch(() => null);
  const before = ((sim.playerSaid ||= {})[agent.id] ||= []), agreeText = { before: before.slice(-BIRTH.agreeBefore).join('\n'), now: whole.join('\n') };
  before.push(...whole); before.splice(0, Math.max(0, before.length - BIRTH.agreeBefore));
  const rec = await voice(sim, cat, { t: sim.t, speaker: 'player', listener: agent.id, topic: sim.topics[0].id, kind: 'street', trace,
    dialogue: parts.flat().join('\n'), agreeText });
  if (rec) rec.pairLines = parts.map(p => p.length);
  return rec;
}

export async function voice(sim, cat, enc) {
  const A = enc.speaker === 'player' ? STRANGER : sim.agents[enc.speaker], B = enc.listener === 'player' ? STRANGER : sim.agents[enc.listener];
  // (Uri: villagers took him for Wilfrith Wanderer, the other stranger, lodging at the alehouse: world.js) told apart, as minds.js YOU_NAME
  const others = sim.agents.filter(o => o.role === 'stranger' && !o.gone).map(o => o.name);
  const who_ = i => i === 'player' ? `the stranger in the blue cloak, passing through${others.length ? ` (not ${others.join(' or ')})` : ''}` : enc.people?.[i] ?? person(sim, i);
  // a queued conversation's question can be retired before the LLM gets to it: fall back to the first question
  const topic = sim.topics.find(t => t.id === enc.topic) || sim.topics[0];
  const rec = { t: enc.t, a: A.id, b: B.id, topic: topic.id, kind: enc.kind, outcome: 'nothing', ...(enc.agreeText ? { agreeText: enc.agreeText } : {}) };
  // (Uri, 25 Oct: "plans should go into the sim") a talk one of them came to have, for a step of their plan (asking for grain,
  // bargaining for land or a house), is read for what was agreed, as the stranger's are
  if (MIND.on && A.id !== 'player' && B.id !== 'player' && stepMeeting(sim, { speaker: A.id, listener: B.id })) rec.stepTalk = true;
  cat.talks.push(rec);
  const opts = { seed: BIRTH.seed + cat.talks.length, trace: enc.trace };

  // flip ([object, key, value], BIRTH.ab): set only while a prompt is written and its call sent, both synchronous, then put back, so
  // a talk voiced beside this one, or a look at minds, never sees it (22 Oct sweep: set across the whole wait for the model, it
  // reached the other talk in flight and could be left set by it: ab2's switch was off, yet 44 of 97 re-voicings ran with it off)
  const under = (flip, f) => { if (!flip) return f(); const [o, k, v] = flip, was = o[k]; o[k] = v; try { return f(); } finally { o[k] = was; } };
  // the turn-by-turn voicing, line by line, into lines
  async function turns(lines, flip = null) {
    if (under(flip, () => BIRTH.turns) === 'one-shot') {   // (one call for the whole talk: their lines, by name, alternating as written)
      const n = rec.stepTalk ? BIRTH.stepLines : BIRTH.lines;
      const out = await under(flip, () => ask('write the conversation', PROMPTS.dialogue(sim, A, B, topic, enc.kind, who_), { ...opts, temperature: 0.9, max: 80 * n }));
      for (const l of (out || '').split('\n')) {
        const m = l.replace(/^\*+|\*+(?=:)/g, '').trim().match(/^([^:]{1,40}):\s*(.+)$/), me = m && [A, B].find(p => m[1].trim().toLowerCase().startsWith(first(p).toLowerCase()));
        const words = me && m[2].replace(/\([^)]*\)|\*[^*]*\*/g, ' ').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim();
        if (words && lines.length < n) lines.push(`${first(me)}: ${words}`);
      }
      return;
    }
    for (let i = 0; i < BIRTH.lines; i++) {
      const me = i % 2 ? B : A, other = i % 2 ? A : B;
      const said = await under(flip, () => ask(`line ${i + 1}: ${first(me)}`, PROMPTS.turn(sim, me, other, topic, enc.kind, who_, lines), { ...opts, temperature: 0.9 }));
      if (!said) break;
      // keep their first spoken line, without a name prefix or quotes the model added anyway
      const words = said.split('\n').map(l => l.trim()).filter(Boolean)[0]?.replace(new RegExp(`^${first(me)}\\s*:\\s*`, 'i'), '').replace(/^["“]|["”]$/g, '').trim();
      if (words) lines.push(`${first(me)}: ${words}`);
    }
  }
  // 1. voice (enc.dialogue, if given, is used as-is: for testing the later steps on a known exchange)
  if (enc.dialogue) rec.dialogue = enc.dialogue;
  else {
    const lines = rec.partial = [];   // (shown as they come: the lab's villager card)
    await turns(lines);
    rec.dialogue = lines.join('\n'); delete rec.partial;
    // (BIRTH.ab, a test: the same two, the same moment, voiced again with LEDGER.noteworthy the other way; kept beside the talk,
    // claims read from it with the quote extractor, nothing of it reaching the sim)
    if (BIRTH.ab) {
      // (which switch is flipped: BIRTH.ab 'noteworthy' (true, the first) or 'retell')
      // ('voice:<model>': the same talk voiced by another model, LLM.voiceModel; extraction stays as it is)
      const vm = typeof BIRTH.ab === 'string' && BIRTH.ab.startsWith('voice:') ? BIRTH.ab.slice(6) : null;
      // ('turns': the same talk written the other way, one call or line by line)
      const [o, k] = vm ? [LLM, 'voiceModel'] : BIRTH.ab === 'retell' ? [BIRTH, 'retell'] : BIRTH.ab === 'turns' ? [BIRTH, 'turns'] : [LEDGER, 'noteworthy'], was = o[k];
      const now = vm || (k === 'turns' ? (was === 'one-shot' ? 'turn-by-turn' : 'one-shot') : !was), flip = [o, k, now];
      const alt = [], knownAlt = under(flip, () => [A, B].map(x => x.id === 'player' ? '' : knownText(sim, x.id)));
      await turns(alt, flip);
      rec.ab = { flipped: k, [k]: now, noteworthy: k === 'noteworthy' ? now : LEDGER.noteworthy, dialogue: alt.join('\n'), knownAlt, known: [A, B].map(x => x.id === 'player' ? '' : knownText(sim, x.id)) };
      const xt2 = alt.length ? await ask('extract claims (quoted, A/B)', PROMPTS.extractQuote(rec.ab.dialogue), { ...opts, temperature: 0.1, max: (BIRTH.claimPrompt === 'plain' ? 120 : 90) * alt.length }) : null;
      const un2 = [], x2 = xt2 ? await quoted(sim, { ...rec, dialogue: rec.ab.dialogue }, xt2, un2) : { lines: [] };
      rec.ab.claims = x2.lines.map(l => ({ claim: l.claim, quote: l.quote })); rec.ab.unsaid = un2.map(u => ({ claim: u.label, why: u.why }));
    }
  }
  if (!rec.dialogue) { rec.outcome = 'failed'; return rec; }
  Object.defineProperty(rec, 'voicedAt', { value: Date.now(), enumerable: false });   // (the lab shows a talk as live for a while after; not saved)
  // Small models run long; keep the first six spoken lines by these two people.
  const speakers = [first(A), first(B)].map(s => s.toLowerCase());
  rec.dialogue = rec.dialogue.split('\n').map(l => l.replace(/^\*+|\*+(?=:)/g, '').trim())
    .filter(l => speakers.some(s => l.toLowerCase().startsWith(s))).slice(0, 6).join('\n');
  if (!rec.dialogue) { rec.outcome = 'failed'; return rec; }
  // what each speaker said about how they feel and what they mean to do (minds.js; off unless MIND.on)
  // (read alongside the extraction below, which doesn't depend on it: two model calls at once take about the time of one)
  const minds = hearMinds(sim, rec, opts, cat).then(() => warmth(sim, rec, opts));   // (warmth after: it uses what the mind read found, fondness.js)   // (and whether they warmed to each other: fondness.js)

  // 2. extract: up to three separate claims. One per conversation threw away the rest: Maud's
  // restated grain story hid her dead father's "false prophecies" in the same exchange.
  const n = rec.dialogue.split('\n').length;
  const [xt, side] = await Promise.all([BIRTH.quote ? ask('extract claims (quoted)', PROMPTS.extractQuote(rec.dialogue), { ...opts, temperature: 0.1, max: (BIRTH.claimPrompt === 'plain' ? 120 : 90) * n })
    : ask('extract claims', PROMPTS.extract(sim, cat, A, B, rec.dialogue), { ...opts, temperature: 0.1, max: 60 * n }),
    // A second, narrow question for side stories (a cousin gone missing, a dead father's visions): the main
    // extractor sticks to the headline argument and skipped them even when told not to.
    BIRTH.side ? ask('side stories', PROMPTS.side(cat, rec.dialogue), { ...opts, format: SIDE, temperature: 0.1 }) : null]);
  await minds;
  // an agreement between the two (readAgreement), read when the stranger is in the talk or someone in it said a plan of their own,
  // and taken up by the world (agreements.js)
  if (BIRTH.agreements && MIND.on && (rec.a === 'player' || rec.b === 'player' || rec.stepTalk || (rec.minds || []).some(x => x.said || x.goal || x.side))) {
    const ag = await readAgreement(sim, rec, opts).catch(() => null);
    if (ag) await (await import('./agreements.js')).applyAgreement(sim, rec, ag, opts).catch(e => { rec.agreementError = e.message; });
  }
  if (!xt) { rec.outcome = 'failed'; return rec; }
  const unsaid = [];
  const x = BIRTH.quote ? await quoted(sim, rec, xt, unsaid) : { lines: [...xt.matchAll(/^\s*(\d+)[.)]\s*(.+)$/gm)].map(m => ({ line: +m[1], claim: m[2].trim() })).filter(l => l.line >= 1 && l.line <= n) };
  // each line's claim belongs to that line's speaker; the side story names its own speaker
  const lineOf = s => rec.dialogue.split('\n')[s - 1] || '';
  const speakerOf = line => [A, B].find(p => line.toLowerCase().startsWith(first(p).toLowerCase() + ':'));
  // (retell.js) a retelling may invent, but not against what the teller knows
  if (BIRTH.retell) x.lines = x.lines.filter(l => { const p = speakerOf(lineOf(l.line)), why = p && p.id !== 'player' ? knownContradiction(sim, l.claim, p.id, cat) : '';
    if (why) unsaid.push({ outcome: 'unsaid', line: l.line, label: l.claim, why: `against what they know: ${why}` }); return !why; });
  const seen = new Set();
  const raw = [
    // one claim per real line: a runaway list once gave 16 fragments for a 6-line conversation
    ...(x.lines || []).filter((l, i, all) => l?.claim?.trim() && !/^none\.?$/i.test(l.claim.trim()) && speakerOf(lineOf(l.line))
      && all.findIndex(o => o.line === l.line) === i).map(l => ({ claim: l.claim, line: l.line, by: speakerOf(lineOf(l.line)).id, ...(l.quote ? { quote: l.quote } : {}) })),
    ...(side?.found && side.claim?.trim() ? [{ ...side, topic: 'new', lean: 0, side: true }] : []),
  ].filter(c => !seen.has(c.claim.trim().toLowerCase()) && seen.add(c.claim.trim().toLowerCase()));
  // the claims the checks found unsaid are shown with the talk's candidates
  const withUnsaid = r => { if (unsaid.length) r.candidates = [...unsaid.map(u => ({ ...u, by: speakerOf(lineOf(u.line))?.id })), ...(r.candidates || [])]; return r; };
  if (!raw.length) return withUnsaid(rec);
  // (talks are voiced two at a time, births-headless.js: each checks its claims against the catalogue in turn, so a duplicate
  // is still caught as it's made; only the writing and the reading run side by side)
  const release = await checkTurn(cat, A.id === 'player' || B.id === 'player');
  try { return withUnsaid(await checkClaims(sim, cat, rec, raw, A, B, who_, opts)); } finally { release(); }
}

// ── BIRTH.quote: the extractor's answer read as (words, statement) per line, and each statement checked against its words.
// The answers came in several layouts ("N. "q" => s", "N. q => s", the words on one line and the statement on the next, each
// number written twice): each numbered part is read as the words, then the statement.
// ── agreements (Uri, 24 Oct: "once extraction sees that an agreement exists, then it can be picked up and change variables"):
// what the two in a talk agreed between themselves, as fixed choices (who gives, who gets, what, what in return), the words where
// it was agreed copied and checked in code. Noted only here (rec.agreement, sim.agreements); the world takes it up elsewhere.
// (A free-text line in the claims extraction got who gave and who got backwards, and made up promises: tests/extractor/agreements.mjs)
export const THINGS = ['coin', 'grain', 'meat', 'land', 'a house', "writing a house in the steward's book", 'marriage', 'easing a debt or a rent', "carrying out one of the lord's powers at someone's word", 'keeping quiet', 'a task or a favour', 'nothing'];   // (easing a rent: read as 'a house' in the Haiku run)
export async function readAgreement(sim, rec, opts = {}) {
  const said = rec.agreeText, now = said?.now ?? rec.dialogue, text = said?.before ? `${said.before}\n--- now ---\n${now}` : now;
  if (!BIRTH.agreements || !now) return null;
  const nm = i => i === 'player' ? 'Stranger' : sim.agents[i]?.name.split(' ')[0];
  const A = nm(rec.a), B = nm(rec.b); if (!A || !B) return null;
  // (an agreement takes two: the words of the one who offers or asks, and of the other who accepts, each in their own lines. Asked
  // for one quote, the 3B called 16 of 40 recorded talks agreements, all of them one speaker's line)
  const fmt = { type: 'object', properties: { agreed: { type: 'boolean' }, offered_by: { type: 'string', enum: [A, B] }, offer_words: { type: 'string' },
    accept_words: { type: 'string' }, giver: { type: 'string', enum: [A, B] }, gives: { type: 'string', enum: THINGS }, what: { type: 'string' },
    in_return: { type: 'string', enum: THINGS } }, required: ['agreed', 'offered_by', 'offer_words', 'accept_words', 'giver', 'gives', 'what', 'in_return'] };
  const fmt_ = !BIRTH.agreeLean ? fmt : { anyOf: [{ type: 'object', properties: { agreed: { const: false } }, required: ['agreed'], additionalProperties: false },
    { ...fmt, properties: { ...fmt.properties, agreed: { const: true } }, additionalProperties: false }] };
  const r = await generate([{ role: 'user', content: `A talk in a medieval village:\n${text}\n\n` +
    `agreed: did ${A} and ${B} make an agreement between themselves in this talk: one offering or asking to give or do something, and the ` +
    `other saying yes to it${said?.before ? ' after "--- now ---"' : ''}? Agreeing with an opinion, or a plan of one's own, is no.\n` +
    `offered_by: who offered or asked. offer_words: copy their exact words of the offer. accept_words: copy the other one's exact words saying yes ` +
    `(or "" if no one said yes).\ngiver: who gives or does the thing. gives: what. what: it in a few words (how much, which house, what task). ` +
    `in_return: what the other gives back (or nothing).` + (BIRTH.agreeLean ? ' If agreed is false, write only agreed.' : '') }], { format: fmt_, temperature: 0, seed: opts.seed, model: (BIRTH.agreeModel === 'plan' ? MIND.planModel : BIRTH.agreeModel) || undefined, urgent: rec.a === 'player' || rec.b === 'player' });
  if (!r?.agreed || r.gives === 'nothing') return null;
  const norm = x => (x || '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const linesOf = (who, from = text) => norm(from.split('\n').filter(l => l.split(':')[0].trim().split(' ')[0] === who).map(l => l.replace(/^[^:]+:/, '')).join(' / '));
  const other = r.offered_by === A ? B : A, ow = norm(r.offer_words), aw = norm(r.accept_words);
  if (ow.split(' ').length < 2 || !linesOf(r.offered_by).includes(ow) || !aw || !linesOf(other, now).includes(aw)) { rec.agreementUnsaid = r; return null; }
  // (tests/extractor/agreements-chat.mjs: "will you marry me?" / "No. I will not." was read as agreed, the no copied as the yes) the
  // answer asked apart, only here: as a field of the read above it put the written cases at 3/7 from 5/7
  const ans = await generate([{ role: 'user', content: `${r.offered_by}: "${r.offer_words.trim()}"\n${other}: "${r.accept_words.trim()}"\n\nDid ${other} say yes to it?` }],
    { format: { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no', 'not answered'] } }, required: ['answer'] }, temperature: 0, seed: opts.seed,
      model: (BIRTH.agreeModel === 'plan' ? MIND.planModel : BIRTH.agreeModel) || undefined, urgent: rec.a === 'player' || rec.b === 'player' });
  if (ans?.answer !== 'yes') { rec.agreementUnsaid = { ...r, answer: ans?.answer }; return null; }
  // (tests/minds/steptalk.mjs: grain lent read as gives "a house", what "a small amount of grain", 2 of 3) the thing picked must fit the
  // reader's own words for what passes: if it doesn't and exactly one other thing does, that one (checked late, in code)
  const fits = { coin: /\b(coins?|penn(y|ies)|silver|pay(ment)?)\b/i, grain: /\b(grain|bushels?|wheat|barley|oats|rye|food|bread|flour|meal)\b/i, meat: /\b(meat|boar|pork|hog|flesh|bacon|ham)\b/i, land: /\b(land|acres?|strips?|fields?)\b/i, 'a house': /\b(house|home|cottage|hut|dwelling)\b/i };
  for (const k of ['gives', 'in_return']) if (fits[r[k]] && !fits[r[k]].test(r.what || '')) { const alt = Object.keys(fits).filter(t => fits[t].test(r.what || '')); if (alt.length === 1 && alt[0] !== r[k === 'gives' ? 'in_return' : 'gives']) { (rec.agreementFixed ||= []).push(`${k}: ${r[k]} → ${alt[0]}`); r[k] = alt[0]; } }
  const giver = r.giver === A ? rec.a : rec.b, gets = giver === rec.a ? rec.b : rec.a;
  rec.agreement = { giver, gets, gives: r.gives, what: (r.what || '').trim(), in_return: r.in_return, words: `${r.offer_words.trim()} / ${r.accept_words.trim()}`, t: sim.t };
  (sim.agreements ||= []).push(rec.agreement);
  return rec.agreement;
}
function quotePairs(out) {
  const parts = [];
  for (const l of (out || '').split('\n').map(l => l.trim()).filter(Boolean)) {
    const m = l.match(/^(\d+)[.)]\s*(.*)$/), text = (m ? m[2] : l).trim(), last = parts.at(-1);
    if (m && (!last || last.n !== +m[1] || last.bits.length >= 2 || /=>/.test(last.bits[0] || ''))) parts.push({ n: +m[1], bits: [] });
    parts.at(-1)?.bits.push(text);
  }
  return parts.map(({ n, bits }) => { const all = bits.join(' => ').split(/\s*=>\s*/);
    // (6 Nov, the one-model runs: the 4B, asked "what does it say is true?", began statements with it: "True Wulfhere hides grain
    // secretly", "True the people discussed...") a leading "true" or "it is true that" is the question's echo, not the claim
    const st = (all.slice(1).join(' ') || '').trim().replace(/^(?:it is )?true(?: that\b)?[,:]?\s+(?!love|friends?|believers?\b)/i, '');
    return { n, q: (all[0] || '').replace(/^["'“]|["'”]$/g, '').trim(), s: st.charAt(0).toUpperCase() + st.slice(1) }; })
    .filter(x => x.q && x.s && !/^none\.?$/i.test(x.s) && !/^none\.?$/i.test(x.q));
}
const QSTOP = new Set('the a an and or but of to in on at by for with from as is are was were be been has have had do does did will would that this it he she they his her their him them i we you our us my your there what who'.split(' '));
const qwords = t => new Set((t.match(/[A-Za-z]+/g) || []).filter(w => w.length > 2 && !QSTOP.has(w.toLowerCase())).map(w => w.toLowerCase().replace(/s$/, '')));
// (a word matches another that starts the same: "talks" and "talkative")
const shared = (a, b) => [...a].filter(w => [...b].some(v => v === w || (Math.min(v.length, w.length) >= 4 && (v.startsWith(w) || w.startsWith(v))))).length;
const PARTS = /,|;| - |\u2014|\bbut\b|\band\b/i;
// phrases that only look negative or doubtful; a "not"; a doubt or hedge in the words, and one kept in the claim
const LOOKS = /\b(might be right|may be right|not just|not only|nothing compared|not surprising|no wonder|no more than|more often than not)\b/gi;
const LOADED = /\b(dead|died|dies|death|kill\w*|murder\w*|slain|thie\w+|theft|steal\w*|stole\w*|betray\w*|lie[sd]?|liars?|witch\w*|curse\w*|poison\w*|cheat\w*|hoard\w*|traitor\w*|adulter\w*|sin|sins|sinful|sinned|sinner|devil\w*|plague|guilty|crim\w+|bribe\w*|smuggl\w*|spy|spies|spying)\b/gi;
const NOT = /\b(not|no|never|nothing|none|nobody|cannot|nor|doubts?|denies|hardly|unable|fail(s|ed|ing)?|refus\w*|lack\w*|without)\b|n't\b/i;
const HEDGE = /\b(not so sure|not sure|don'?t recall|do not recall|don'?t know if|do not know if|don'?t think|do not think|doubt|might|maybe|what if|if anyone|i wonder|perhaps)\b/i;
const KEPT = /\b(not sure|unsure|doubts?|does not know|doesn'?t know|does not recall|doesn'?t recall|does not think|may|might|maybe|wonders?|possibl[ey]|perhaps|suspects?|thinks?|believes?)\b/i;
export function unsaidWhy(sim, quote, claim, speaker, line = quote) {
  const q = quote.replace(LOOKS, ' '), c = claim.replace(LOOKS, ' '), cw = qwords(c);
  // the sentence of the line the words are in, not the words as copied (q1: "Has the eastern trader been to our stream to trade",
  // its "?" left off, became "The eastern trader has visited our stream")
  const sentence = (line.match(/[^.!?…]+[.!?…]*/g) || [line]).map(x => x.trim()).sort((a, b) => shared(qwords(b), qwords(q)) - shared(qwords(a), qwords(q)))[0] || quote;
  // (a sentence that only ends on a tag, "…, don't you think?", is still a statement: q2 dropped many such)
  const asks = /^(?:(?:but|and|so|well|then|oh|now)[, ]+)?(what|why|how|who|whom|whose|where|when|which|is|are|was|were|do|does|did|can|could|would|will|shall|should|has|have|had|isn't|aren't|don't|doesn't|didn't|won't|wouldn't|couldn't)\b/i;
  if (/\?\s*$/.test(quote) || /\?\s*["'”’]?\s*$/.test(sentence) && (asks.test(sentence) || asks.test(quote.trim()))) return 'the words are a question';
  // a scrap of a few words can't carry a claim (q1, quotes capped at 8 words: "the rent itself" → "The rent is itself")
  if (quote.trim().split(/\s+/).length < 4) return 'too few words';
  // a doubt counts in the part of the words the claim comes from; a bare one ("but I'm not so sure") counts for all of them
  // the part of the words the claim comes from (q2: "they don't know Beorn's wife, she's always been very kind to me" → "Beorn's wife
  // is always kind to Saethryth" was read against the "don't" part)
  const own = new Set([...cw].filter(w => w !== speaker.toLowerCase()));
  const best = q.split(PARTS).sort((a, b) => shared(qwords(b), own) - shared(qwords(a), own))[0] || q;
  if (!KEPT.test(c) && (HEDGE.test(best) || q.split(PARTS).some(p => HEDGE.test(p) && qwords(p.replace(HEDGE, ' ')).size <= 1))) return 'a doubt made certain';
  if (NOT.test(c) && !NOT.test(q)) return 'a not added';
  if (!NOT.test(c) && NOT.test(best) && shared(qwords(best), own) >= Math.min(2, Math.ceil(own.size / 2))) return 'a not lost';
  // "I asked about grain for you" → "Godgifu asked about grain": an I put on someone the words don't name
  const who = sim.agents.find(a => new RegExp(`^${first(a)}\\b`, 'i').test(claim.trim()));
  // (not when a he / she in the words may be them: "I've seen him drink… he's usually not that eager" → "Beorn is…")
  if (who && /\b(i|i'm|i've|i'd|i'll|me|my)\b/i.test(quote) && !/\b(he|she|him|her|his|hers)\b/i.test(quote) && first(who) !== speaker && !new RegExp(`\\b${first(who)}\\b`, 'i').test(quote)) return `"I" put on ${first(who)}`;
  return null;
}
export async function quoted(sim, rec, out, unsaid) {   // (exported for tests/extractor/variants.mjs)
  const lines = rec.dialogue.split('\n'), text = l => l.replace(/^[^:]+:\s*/, ''), lines_ = [];
  // (claimPrompt 'whole') the model wrote only the statements: each one's copied words are its whole line
  const pairs = quotePairs(BIRTH.claimPrompt !== 'whole' ? out : (out || '').split('\n').map(l => { const m = l.match(/^\s*(\d+)[.)]\s*(.*)$/);
    return !m || /^none\.?$/i.test(m[2].trim()) || /=>/.test(m[2]) || !lines[+m[1] - 1] ? l : `${m[1]}. "${text(lines[+m[1] - 1])}" => ${m[2].trim()}`; }).join('\n'));
  // the words as the claim would say them: "I've been working hard" → "Wulfric has been working hard" (q1: 0.54 as copied)
  const other = who => lines.map(l => l.split(':')[0].trim()).find(n => n !== who);
  const third = (p, who) => (!who || who === 'Stranger' ? p.q : p.q.replace(/\bI'm\b/gi, `${who} is`).replace(/\bI've\b/gi, `${who} has`)
    .replace(/\bI'll\b/gi, `${who} will`).replace(/\bI'd\b/gi, `${who} would`).replace(/\bI\b/g, who).replace(/\b(my|My)\b/g, `${who}'s`).replace(/\bme\b/g, who))
    .replace(/\b(you|You)\b/g, other(who) && other(who) !== 'Stranger' ? other(who) : '$1').replace(/\b(your|Your)\b/g, other(who) && other(who) !== 'Stranger' ? `${other(who)}'s` : '$1');
  const whoOf = p => { const qw = qwords(p.q); return lines.map(l => [l, shared(qw, qwords(text(l)))]).sort((a, b) => b[1] - a[1])[0]?.[0].split(':')[0].trim(); };
  const v = pairs.length ? await embed(pairs.flatMap(p => [third(p, whoOf(p)), p.s])) : null;
  const cos = (a, b) => { const m = x => Math.hypot(...x); return a.reduce((t, x, i) => t + x * b[i], 0) / m(a) / m(b); };
  pairs.forEach((p, k) => {
    // the line is the one the words are in, whatever number the model gave it (its numbers drift by one)
    const qw = qwords(p.q), fit = lines.map((l, i) => ({ i, k: shared(qw, qwords(text(l))) })).sort((a, b) => b.k - a.k || Math.abs(a.i + 1 - p.n) - Math.abs(b.i + 1 - p.n))[0];
    const line = fit.i + 1, speaker = lines[fit.i].split(':')[0].trim(), same = v ? cos(v[2 * k], v[2 * k + 1]) : 1;
    const why = fit.k < Math.max(1, 0.8 * qw.size) ? 'the words are in no line' : unsaidWhy(sim, p.q, p.s, speaker, text(lines[fit.i]))
      || (same < BIRTH.quoteSame ? `not what the words say (${same.toFixed(2)})` : null);
    if (why) unsaid.push({ outcome: 'unsaid', line, label: p.s, why: `${why} ← "${p.q}"` });
    else lines_.push({ line, claim: p.s, quote: p.q });
  });
  return { lines: lines_ };
}
// one talk at a time through the claim checks: resolves to the function that lets the next one in. urgent (the player's chat,
// 22 Oct speed audit: it waited 78-141 s behind every queued talk and the 7B's family settling) goes to the front of the line;
// it still waits for the check in progress, so nothing is checked side by side
function checkTurn(cat, urgent = false) {
  const q = (cat._checkQ ||= { busy: false, waiting: [] });
  return new Promise(resolve => {
    const grant = () => { q.busy = true; resolve(() => { const w = q.waiting.shift(); if (w) w(); else q.busy = false; }); };
    if (!q.busy) grant(); else if (urgent) q.waiting.unshift(grant); else q.waiting.push(grant);
  });
}
async function checkClaims(sim, cat, rec, raw, A, B, who_, opts) {
  // most novel first (least like any known claim), so the check budget goes to what's new
  raw.sort((p, q) => (p.side ? -1 : 0) - (q.side ? -1 : 0) || cat.nearest(p.claim).score - cat.nearest(q.claim).score);
  opts.budget = { left: BIRTH.checkBudget };
  rec.candidates = [];
  for (const c of raw) {
    if (!c.claim?.trim()) continue;   // (the extractor sometimes returns a blank claim: p7 logged an empty "vague")
    const cand = await assess(sim, cat, rec, c, A, B, who_, opts);
    if (cand) {
      rec.candidates.push(cand); opts.trace?.push({ kind: 'claim', cand });
      // the listener heard it said: what was actually said passes to them (BIRTH.hearSaid), not only to the one who said it
      const heard = cand.with ?? (cand.by === A.id ? B.id : A.id);
      if (BIRTH.hearSaid && cand.claim && ['born', 'duplicate', 'restated'].includes(cand.outcome) && cand.by !== 'player' && typeof heard === 'number' && sim.baseClaims.get(cand.claim))
        sim.whisper(heard, cand.claim, BIRTH.heardStrength * (cand.gossip === false ? 0.5 : 1) * (isLord(sim.agents[cand.by]) ? 1 + LORD.heft : 1)   // (the lord's word lands harder: lord.js)
          * (MEME.on ? pull(chargeOf(sim, cand.claim)) * (1 + MEME.attention * Math.log1p(attentionOf(sim, cat, cand.claim))) * moodPull(sim, cand.by) : 1), 'heard said', cand.by);   // (charge, attention, the teller's mood: memes.js)
    }
  }
  // the talk's headline outcome is its best candidate's
  const RANK = ['born', 'duplicate', 'restated', 'pending', 'rejected', 'vague', 'unchecked', 'failed'];
  if (MIND.on) rec.slipped = slips(sim, rec);   // a secret let slip in what was said (minds.js)
  if (MEME.on) {
    await chargeLook(sim, cat);   // (new memes' charge, at once)
    // the player engaged with what they said themselves (t6: counting every claim in their talks, the villagers' replies too,
    // the taste predicted their next pick 59/100; their own lines only, 68: tests/memes/tastepredict.mjs OWN=1). What a
    // villager tells them counts once they take it up
    if (rec.a === 'player' || rec.b === 'player') noteAttention(sim, cat, rec.candidates.filter(c => c.claim && c.by === 'player').map(c => c.claim));
    if (rec.a === 'player' || rec.b === 'player') noteMet(sim, cat, rec.a === 'player' ? rec.b : rec.a, rec.candidates.filter(c => c.claim).map(c => c.claim));
  }
  rec.candidates.sort((p, q) => RANK.indexOf(p.outcome) - RANK.indexOf(q.outcome));
  const best = rec.candidates[0];
  if (best) {
    rec.outcome = best.outcome; rec.candidate = best; rec.claim = best.claim; rec.why = best.why; rec.judge = best.judge;
  }
  return rec;
}

// One extracted claim through the checks. Returns the candidate with its own outcome.
// (exported for tests/extractor/variants.mjs)
export async function gistStep(cand, opts = {}) {
  if (BIRTH.gist && cand.label.trim().split(/\s+/).length > 6) {   // (already gist-length: no call, 22 Oct speed)
    const g = (await ask('gist', PROMPTS.gist(cand.label), { ...opts, format: GIST, temperature: 0 }))?.gist?.trim().replace(/^["']|["'.]+$/g, '');
    const n = g ? g.split(/\s+/).length : 0;
    if (g && n >= 2 && n <= 8 && g.toLowerCase() !== cand.label.toLowerCase().replace(/\.$/, '')) {
      const v = await embed([g, cand.label]);
      const same = v && (() => { const [a, b] = v.map(x => { const m = Math.hypot(...x); return x.map(y => y / m); }); return a.reduce((s, x, i) => s + x * b[i], 0); })();
      cand.gistTried = { text: g, same: same == null ? null : +same.toFixed(2) };
      // a gist that borrows the examples' words is the model copying them, not shortening the claim
      const copied = /\b(before dawn|rises|ford|bridge|collapse|baker)\b/i.test(g) && !/\b(before dawn|rises|ford|bridge|collapse|baker)\b/i.test(cand.label);
      if (copied) cand.gistTried.copied = true;
      // a gist may not add a charge the claim doesn't carry, or lose or add a not (21 Oct, hear.mjs: "…since Edric and Eadgyth were
      // young" → "Edric and Eadgyth are dead"; "…too well to be swayed by empty promises" → "The village elder will betray")
      const loaded = t => new Set((t.toLowerCase().match(LOADED) || []).map(w => w.slice(0, 5)));
      const adds = [...loaded(g)].filter(w => !loaded(cand.label).has(w));
      if (adds.length || NOT.test(g) !== NOT.test(cand.label)) cand.gistTried.unfaithful = adds.length ? `adds ${adds.join(', ')}` : 'a not lost or added';
      if (same != null && same >= BIRTH.gistFaithful && !copied && !cand.gistTried.unfaithful) { cand.full = cand.label; cand.label = g.charAt(0).toUpperCase() + g.slice(1); }
    }
  }
}
// (6 Nov, l10: 567 of 3,886 claims began "True the miller…") the 4B, asked what a line says is true, answers "Hild says it is true
// that the miller…" or "Hild states the fact that…": the question's echo, with or without the speaker's frame, goes first, as a whole.
// Left to the rules below, "Hild says" went and the cleft rule ("it was X that…") turned "it is true that" into "True"
export const unecho = (text, names) => text.replace(new RegExp(`^(?:(?:${names.join('|')})(?:\\s+\\w+)?\\s+(?:says|said|declares|states|asserts|claims|confirms|notes|insists|admits|reports)\\s+)?` +
  `(?:(?:it is|it's)\\s+(?:true|a fact|the case)\\s+that|(?:the fact|as a fact)\\s+that|true\\b(?:\\s+that\\b)?[,:]?)\\s+(?!love|friends?|believers?\\b)`, 'i'), '');
async function assess(sim, cat, rec, x, A, B, who_, opts) {
  // Credit whoever's own lines share the most words with the claim; the small model often mixes up who said what.
  const linesOf = p => rec.dialogue.split('\n').filter(l => l.toLowerCase().startsWith(first(p).toLowerCase())).join(' ');
  // topic names ("Lord Garen") are in everyone's lines and say nothing about who made the claim
  const ignore = new Set(sim.topics.filter(t => !t.born).flatMap(t => t.label.toLowerCase().split(/\W+/)));
  const [sa, sb] = [A, B].map(p => overlap(linesOf(p), x.claim, ignore));
  const named = [A, B].find(p => x.who && p.name.toLowerCase().includes(x.who.toLowerCase().split(' ')[0]));
  // a line's claim belongs to that line's speaker; only the side story needs the word-overlap guess
  const who = x.by !== undefined ? [A, B].find(p => p.id === x.by) : sa > sb ? A : sb > sa ? B : named || A;
  // Reported speech ("She thinks Lord Garen wrongs us") is unwrapped first; it's the claim inside that counts.
  const names = [A, B].map(p => first(p)).join('|');
  let text = unecho(x.claim.trim().replace(/^["']|["']$/g, ''), sim.agents.map(a => a.name.split(' ')[0]))
    .replace(/^(he|she|they|i|we)\s+(thinks?|believes?|says?|reckons?|suspects?|knows?|is sure)\s+(that\s+)?/i, '')
    // "Piers believes that…" → the claim itself; "I've seen…" / "Piers sees…" → "Piers has seen…" (a sighting is a claim)
    .replace(new RegExp(`^(${names})\\s+(thinks|believes|says|claims|reckons|suspects|knows|fears|is sure|is certain)\\s+(that\\s+)?(?!\\S+(\\s+\\S+)?\\s+of\\s)`, 'i'), '')
    .replace(/^i(?:'ve| have)?\s+(?:seen|saw)\s+/i, `${first(who)} has seen `)
    .replace(new RegExp(`^(${names})\\s+(?:sees|saw)\\s+`, 'i'), `${first(who)} has seen `)
    .replace(/^i(?:'ve| have)?\s+heard\s+/i, `${first(who)} heard `)
    .replace(/^(?:he|she)(?:'s| has)\s+(?:seen|saw)\s+/i, `${first(who)} has seen `)
    .replace(/^it\s+(?:was|is|were)\s+(.+?)\s+(?:who|that)\s+/i, '$1 ')
    // any villager's report, not only the speakers' ("Aldous Cotter always says that the miller's tolls…") → the claim itself
    .replace(new RegExp(`^(?:${sim.agents.map(a => a.name.split(' ')[0]).join('|')})(?:\\s+\\w+)?\\s+(?:always\\s+|often\\s+)?(?:says|said|is saying|thinks|believes|reckons|swears|told me|confirms|speculates|suggests|claims|insists|mentions|notes|admits|is sure|knows|states|asserts)\\s+(?:that\\s+)?`, 'i'), '')
    // "Some villagers believe X" → X
    .replace(/^(?:some|many|most|other)\s+(?:villagers|folks?|people|men|women)\s+(?:believe|think|say|reckon|suspect)\s+(?:that\s+)?/i, '')
    // "Isolde worries that X" → X (without "that" it's a feeling, filtered below)
    .replace(new RegExp(`^(${names})\\s+(?:worries|is worried|is afraid|suspects|doubts)\\s+that\\s+`, 'i'), '')
    // "Isolde accuses Beatrix of spreading lies about her" → "Beatrix has been spreading lies about Isolde": the accusation
    // itself, not the report that it was made (as a report it read like a fact about the accuser)
    .replace(new RegExp(`^(${names})\\s+(?:accuses|is accusing|blames|suspects)\\s+(.+?)\\s+(?:of|for)\\s+(being\\s+)?(.+)$`, 'i'),
      (m, n, y, being, rest) => { const many = /^(the|those|these|some|his|her|their)\b.*s$/i.test(y);   // "the traders", not "Aldous"
        return `${y} ${being ? (many ? 'are' : 'is') : (many ? 'have been' : 'has been')} ${rest.replace(/\b(her|him|herself|himself)\b/gi, n)}`; });
  // the extractor padded claims with a made-up setting ("…in the village of medieval England during medieval times",
  // "…of Willowdale", "…of Ashwood"): the place is always the village, so a trailing "in the village of X" goes
  text = text.replace(/\s+(?:during|in)\s+medieval\s+times(?=[.!]?$)/i, '')
    .replace(/\s+(?:in|of|from|around)\s+(?:the\s+)?village\s+of\s+[\w ]+?(?=[.!]?$)/i, '');
  // the small extractor sometimes tags words: "burying (action) chest (object)"
  text = text.replace(/\s*\([^)]*\)/g, '');
  // (21 Oct: "Brihtric: The lord's house will burn", 21 of 759 in f5) a speaker's tag, carried over from the talk, dropped
  { const tag = text.match(/^([A-Z]\w+):\s+/); if (tag && sim.agents.some(o => first(o) === tag[1])) text = text.slice(tag[0].length); }   // (only a villager's name: 834 of 834 tags in the saved runs were)
  text = text.replace(/^(still|but|and|so|well|aye|nay|yes|no|ah|oh)\b[,!]?\s+/i, '').replace(/\s*[,;:…-]+$/, '').trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);
  text = text.replace(/^(my|our)\s+/i, `${first(who)}'s `);
  // you, in a claim: "Stranger has seen X" is your eyewitness story, told on as "A stranger has seen X"; "Stranger is in the
  // village" (made from a greeting, test chat 1) says nothing. A villager's claim about you ("the stranger is up to no
  // good") is real gossip and stays.
  if (/^(the\s+)?stranger\b/i.test(text)) {
    if (who === STRANGER && !/^(the\s+)?stranger\s+(has\s+seen|saw|has\s+heard|heard|says|claims)\b/i.test(text)) text = '';
    else text = text.replace(/^(the\s+)?stranger\b/i, who === STRANGER ? 'A stranger' : 'The stranger');
  }
  const cand = {
    raw: x.claim, line: x.line, ...(x.quote ? { quote: x.quote } : {}), scores: { [first(A)]: +sa.toFixed(2), [first(B)]: +sb.toFixed(2) }, llmWho: x.who,
    by: who.id, with: (who === A ? B : A).id, label: text,
    topic: sim.topics.some(t => t.id === x.topic) ? x.topic : null,
    from: cat.entries.has(x.grew_from) ? x.grew_from : null,
  };

  // Not a claim that can travel: a bare pronoun (the listener wouldn't know who), a question,
  // the speaker talking about themselves, or a hedge ("Maybe…"). Stops garbage before it is born.
  const isScaleLabel = sim.topics.some(t => !t.born && t.axis.some(a => overlap(a, text) >= 0.99 && overlap(text, a) >= 0.99 && text.split(/\s+/).length <= a.split(/\s+/).length + 1));
  // the speaker's feelings, doubts or part in the talk ("Alice is worried about…", "Tom doubts Beatrix's theory", "Beatrix is trying to
  // figure out…"): about the conversation, not the world. These were born, and as claims "about themselves" got the self boost.
  const aboutTalk = new RegExp(`^(${names})\\s+(worries|is worried|is afraid|is scared|doubts|does not know|doesn't know|is not sure|isn't sure|` +
    `is trying|tries|is warning|warns|is accusatory|is accusing|accuses|would have|agrees|disagrees|is asking|asks|is telling|tells|is confused|is upset|is angry|` +
    `is concerned|is frustrated|is preoccupied|advises|should|is noticing|expresses|is surprised|reacts|responds|replies|wonders)\\b`, 'i').test(text);
  // talk about the talk: "Lord Garen is being discussed", "People are talking about the traders"
  const aboutGossip = /\b(is being discussed|are talking about|is talking about|have been talking about|has been talking about|people are saying)\b/i.test(text);
  // just repeating the setting ("The miller is raising his toll again"): already a fact everyone knows, not news.
  // On run v7: 2 of 78 born claims, both right.
  const fromSetting = (sim.scenario.world || '').split(/(?<=[.;])\s+/).some(x => { const A = [...stems(text)], B = stems(x); return A.length && A.filter(w => B.has(w)).length / A.length >= BIRTH.settingRepeat; });
  // a general saying, not news about anyone: "Desperation drives desperate acts", "Some people blame others" (private
  // thoughts, overnight run v13-full, turned into proverbs; they took up whole questions)
  const saying = /^(some |many |most |all |such )?(people|folk|folks|men|women|man|desperation|fear|greed|hunger|pride|the system|life|times|everyone|everybody|nobody|no one|a man|a woman|those who|anyone)\b/i.test(text);
  const notClaim = !text ? 'only says you are here or talking, not something about the world'
    : saying ? 'a general saying, not news about anyone in particular'
    : fromSetting ? 'only repeats the setting, which everyone already knows'
    : aboutTalk ? "about the speaker's feelings or part in the talk, not the world"
    : aboutGossip ? 'only says people are talking, not what is true'
    : isScaleLabel ? "only the topic's scale label, not something anyone said"
    // (Uri, 21 Oct: "filter junk"; f5: "Relying on others' generosity will happen." held by 15)
    : /\b(\w+ \w+ \w+ \w+)\b.*\b\1\b/i.test(sim.agents.reduce((s, o) => s.split(o.name).join('X'), text)) ? 'garbled: says the same thing twice'
    : /^[a-z]+ing\b/i.test(text) && !sim.agents.some(o => new RegExp(`\\b(${first(o)}${o.family ? `|${o.family}` : ''})\\b`, 'i').test(text)) ? 'a general saying, not news about anyone in particular'
    : /\b(will happen|is happening|happens)\W*$/i.test(text) ? 'says only that something happens'
    // (t8: "The stranger is a stranger" grew a family of 13; q1: "The rent is itself", "The troubles we had last year happened")
    : /^(?:the |a |an )?([\w']+(?: [\w']+)?) (?:is|are|was|were) (?:a |an |the )?(?:\1|itself|themselves|himself|herself)\W*$/i.test(text) ? 'says nothing: it is what it is'
    : /^(?:the |a |an )?[\w' ]{1,40} (?:happened|happens|exists?|occurred)\W*$/i.test(text) && !/\b(to|with|at|in|on|by)\b/i.test(text) ? 'says only that something happened'
    : /\b(said|says|told|tells|that)(\s+[A-Z]\w*){0,2}\W*$/.test(text) ? 'cut off: ends before saying what'
    : text.endsWith('?') ? 'only a question'
    : text.split(/\s+/).length < 3 || /^a (personal )?story\b/i.test(text) ? 'too short to say anything'
    : /^(if|unless|whether)\b/i.test(text) ? 'only a what-if'
    : /^(with|on|in|at|and|or|to|from|so|without|for|of|by|but|than|as)\b/i.test(text) ? 'a fragment, not a whole statement'
    : new RegExp(`^(${names})\\s+(wishes|hopes|prays|wants|wonders|fears|feels)\\b`, 'i').test(text) ? 'a wish or feeling, not a claim about the world'
    : /^(i|i'm|i've|i'd|i'll|my|me)\b/i.test(text) ? 'about the speaker, not the world'
    : /^(maybe|perhaps|possibly|what if|i wonder)\b/i.test(text) ? 'only a guess'
    // (unless someone is named after all: "There's more to Wilfrith helping Aldred unload goods than meets the eye", run w16)
    // (or one of two: "His and Hereward's goals are similar", p5)
    : (/^(they|them|he|she|it|we|you|her|his|their|those|these|someone|everyone|this|that|there|what)\b/i.test(text) && !sim.agents.some(o => new RegExp(`\\b${first(o)}\\b`, 'i').test(text)) ||
      /^(he|she|they|his|her|their|him|them) and\b/i.test(text)) ? 'opens on a pronoun, so it names no one (or only one of two)'
    : null;
  if (notClaim) {
    cand.outcome = 'vague';
    cand.why = `not a claim: ${notClaim}`;
    cat.rejected.push({ ...cand, t: rec.t, reason: cand.why });
    return cand;
  }

  // 2b. gist: the claim as a villager would pass it on, kept only if it still means the same (BIRTH.gist)
  await gistStep(cand, opts);

  // 3. dedupe: close rewording by shared words, otherwise ask about the nearest known claim
  const near = cat.nearest(cand.label);
  if (near.entry) cand.near = { id: near.entry.id, label: near.entry.label, score: +near.score.toFixed(2) };
  // (named memes take precedence: one that names who did it isn't merged by words into one that names no one)
  const namedOverWords = MEME.on && near.entry && (cat.dups ||= new Dups(sim, BIRTH.dupEmbed || 'mxbai-embed-large')).subject(cand.label) && !cat.dups.subject(near.entry.label);
  if (near.score >= BIRTH.dupOverlap && !namedOverWords) return reinvent(sim, cat, cand, near.entry, `shares ${Math.round(near.score * 100)}% of its words`);
  // the same meme in other words, about the same one (mxbai embeddings, no model call: catalogue.js Dups)
  if (BIRTH.dupEmbed) {
    const d = await (cat.dups ||= new Dups(sim, BIRTH.dupEmbed)).nearest(cat, cand.label);
    if (d) cand.nearDup = { id: d.entry.id, label: d.entry.label, score: +d.score.toFixed(2) };
    // (memetics: in its meme family, the same story or a child of it? Asked of the bigger model in a batch at the next minds
    // look, when it's loaded for planning anyway: memes.js; until then the claim waits, unborn)
    // (Uri, 19 Oct: named memes take precedence) a retelling that names who did it, close to one that names no one, is never
    // merged into it: it's born a sharper child of it, in its meme family, at once. The other way round, nameless into named, merges
    // (MEME.ownJudge, a test: the catalogue merges only the obvious; one story or two is each holder's: memes.js judgeOwn)
    if (MEME.on && MEME.ownJudge) { if (d && d.score >= MEME.exactAt) return reinvent(sim, cat, cand, d.entry, `the same words in meaning (${d.score.toFixed(2)})`); }
    else if (MEME.on && d && d.score >= MEME.childAt && d.namedOver) cand.child = { parent: d.entry.id, family: d.entry.family ?? d.entry.id, topic: d.entry.topic, rel: 'sharper', named: true, score: d.score };
    else if (MEME.on && MEME.familyJudge && d && d.score >= MEME.childAt) {
      (cat.pendingFamily ||= []).push({ cand, x, near, who, A, B, who_, rec, parent: d.entry, score: d.score });
      cand.outcome = 'pending'; cand.why = `in the meme family of "${d.entry.label}" (${d.score.toFixed(2)}): same, or a child? asked at the next look`;
      return cand;
    }
    if (!(MEME.on && MEME.ownJudge) && d && d.score >= BIRTH.dupAt && !cand.child) return reinvent(sim, cat, cand, d.entry, `close in meaning (${d.score.toFixed(2)}), about the same one`);
    // close, about the same one, but not the same: a child meme in its parent's meme family, on its question (memes.js)
    if (!(MEME.on && MEME.ownJudge)) cand.child ||= await childOf(cat, cand, d);
  }
  if (near.score >= BIRTH.askOverlap && !(MEME.on && MEME.ownJudge)) {
    const why = await sameClaim(cand.label, near.entry.label, opts);
    if (why) return reinvent(sim, cat, cand, near.entry, `judge: ${why}`);
  }
  // the same claim in other words ("The miller's tolls have increased recently" / "…raising his tolls unfairly"): close
  // in meaning though few words are shared. The LLM still decides. (Only asked with the same-claim judge on: off, the whole
  // catalogue was embedded and compared for each claim and the answer thrown away, 22 Oct sweep)
  if (BIRTH.sorting === 'meaning' && BIRTH.sameJudge) {
    const m = await (cat.meaning ||= new Meaning(sim)).nearestClaim(cat, cand.label);
    if (m && m.score >= BIRTH.meaningSame && m.entry !== near.entry) {
      cand.nearMeaning = { id: m.entry.id, label: m.entry.label, score: +m.score.toFixed(2) };
      const why = await sameClaim(cand.label, m.entry.label, opts);
      if (why) return reinvent(sim, cat, cand, m.entry, `judge (close in meaning, ${m.score.toFixed(2)}): ${why}`);
    }
  }

  return finish(sim, cat, rec, cand, x, near, who, A, B, who_, opts);
}
// Settle the claims waiting in a meme family (memes.js): one question each to the bigger model, all at once ("B retells A:
// higher, lower or the same stakes?", 25/26 on the labelled family pairs with qwen2.5:7b; the 3B called every pair
// changed). The same story: it's that meme, said again. Higher or lower: a child meme, sharper or softer, born on its
// parent's question in its meme family. Called at the minds look, when the planner has the bigger model loaded
// (Uri, 25 Oct, meme families: tighter merging) a fourth answer, "different": on 116 labelled pairs it wrongly joined 3 where the
// three answers joined 6, merging as many retellings (tests/memes/PLAN-merge.md, merge.mjs: 90 against 83); a lower bar didn't pay
const STAKES = { type: 'object', properties: { stakes: { type: 'string', enum: ['same', 'higher', 'lower', 'different'] } }, required: ['stakes'] };
export async function settleFamilies(sim, cat) {
  // (MEME.ownJudge) the villagers' own judgements of which versions are one story, asked now, when the bigger model is loaded
  if (MEME.ownJudge) await judgeOwn(sim, (m, o) => generate(m, { ...o, model: MEME.familyJudge }), describeDisposition);
  // (memes.js lineage) the stance of memes born of another, read now too
  await settleStances(sim, cat, generate, MEME.familyJudge);
  // (standing.js, flagged) how each who knows of a harm takes its doer, in character
  await judgeHarms(sim, generate, d => [describeDisposition(d), alignmentText(d)].filter(Boolean).join(' '), MEME.familyJudge);
  const todo = cat.pendingFamily || [];
  if (!todo.length) return [];
  cat.pendingFamily = [];
  const release = await checkTurn(cat);
  try {
    const asks = await Promise.all(todo.map(p => generate([{ role: 'user', content: `A: "${p.parent.label}"\nB: "${p.cand.label}"\n\n` +
      `Is B the same story as A: the same charge or happening, about the same one? stakes: "same" if B only rewords A, "higher" if B tells A's story but makes it more serious, "lower" if less serious, "different" if B is another story.` }],
      { format: STAKES, temperature: 0, model: MEME.familyJudge })));
    const out = [];
    for (const [i, p] of todo.entries()) {
      const r = asks[i]?.stakes, { cand } = p;
      if (r === 'different') await finish(sim, cat, p.rec, cand, p.x, p.near, p.who, p.A, p.B, p.who_, { seed: BIRTH.seed + i });   // (its own story)
      else if (!r || r === 'same' || !cat.entries.has(p.parent.id) || !sim.topics.some(t => t.id === p.parent.topic)) reinvent(sim, cat, cand, p.parent, `the same story as "${p.parent.label}" (${p.score.toFixed(2)})`);
      else { cand.child = { parent: p.parent.id, family: p.parent.family ?? p.parent.id, topic: p.parent.topic, rel: r === 'higher' ? 'sharper' : 'softer', score: p.score };
        await finish(sim, cat, p.rec, cand, p.x, p.near, p.who, p.A, p.B, p.who_, { seed: BIRTH.seed + i }); }
      const heard = cand.with ?? (cand.by === p.A.id ? p.B.id : p.A.id);   // (the listener heard it said, as at the talk: checkClaims)
      if (BIRTH.hearSaid && cand.claim && ['born', 'duplicate', 'restated'].includes(cand.outcome) && cand.by !== 'player' && typeof heard === 'number' && sim.baseClaims.get(cand.claim))
        sim.whisper(heard, cand.claim, BIRTH.heardStrength * (isLord(sim.agents[cand.by]) ? 1 + LORD.heft : 1) * pull(chargeOf(sim, cand.claim)), 'heard said', cand.by);
      out.push(cand);
    }
    await chargeLook(sim, cat);
    return out;
  } finally { release(); }
}
// the rest of a claim's checks, for one that's new (or a child meme): its question, the judge, its birth
async function finish(sim, cat, rec, cand, x, near, who, A, B, who_, opts) {
  // past the per-conversation budget, a new-looking claim isn't checked (or born)
  if (opts.budget && opts.budget.left-- <= 0) { cand.outcome = 'unchecked'; cand.why = `not checked: over the ${BIRTH.checkBudget}-claim budget for one conversation`; return cand; }

  // grew from: the closest known claim, if it's close enough to be a twist on it
  if (near.entry && near.score >= BIRTH.askOverlap) cand.from = near.entry.id;
  // (Uri, 25 Oct: lineage) a claim of no known line, naming whoever did a harm the speaker knows of lately, is of that deed's news: a
  // counter-reading of it ("Beorn's lot are bullies") is born into its line, and its stance read like any (memes.js settleStances).
  // LIMIT (Uri's audit, 25 Oct): identity by wording. A first name, or "stranger"/"blue cloak" for the player: it misses "the cloaked
  // man", is fooled by a shared name (a player called Godwin, as the priest is), and breaks once the player's looks can be chosen. The
  // bundled call's "about whom", as ids, is to replace it
  if (!cand.from && MEME.on && MEME.lineage.on && typeof cand.by === 'number') {
    const e = [...(sim.ledger || [])].reverse().find(e => e.claim && e.harm && e.known?.[cand.by] && sim.t - e.t < 3 * 1440 && doersOf(e).some(d => d !== cand.by && (d === 'player' ? /stranger|blue cloak/i : new RegExp(`\\b${sim.agents[d]?.name.split(' ')[0]}\\b`)).test(cand.label)));
    if (e) cand.from = e.claim;
  }
  // topic and lean: asked only now, for a claim that's genuinely new. Side stories too: they used to open a topic of
  // their own every time, so versions of one story (the traders, 3 topics) never met and couldn't compete.
  {
    // by meaning (embeddings) if switched on and reachable, else by words + subject
    const onParent = cand.child && sim.topics.some(t => t.id === cand.child.topic);   // (a child meme competes on its parent's question)
    const byMeaning = !onParent && BIRTH.sorting === 'meaning' && await (cat.meaning ||= new Meaning(sim)).closest(cat, cand.label);
    const m = onParent ? { topic: cand.child.topic, score: 1 } : byMeaning || closestTopic(sim, cat, cand.label);
    cand.topicMatch = { ...m, by: onParent ? 'parent meme' : byMeaning ? 'meaning' : 'words' };
    cand.topic = onParent || m.score >= (byMeaning ? BIRTH.meaningMatch : BIRTH.topicMatch) ? m.topic : null;
    if (cand.child) cand.from = cand.child.parent;
    if (!cand.topic) cand.question = (await ask('new question', PROMPTS.question(cand.label), { ...opts, format: QUESTION, temperature: 0 }))?.question?.trim();
    // the side is only needed for the clash check (and the line-based rules' placing); off, it saves two calls
    x.lean = BIRTH.clash ? await leanOn(sim, sim.topics.find(t => t.id === cand.topic), cand.label, opts) : 0;
  }
  // related beliefs: a claim that joins a question grew out of the talk there; without a closer source, it's linked to
  // the answer leading on that question at the time (storyline trees)
  if (cand.topic && !cand.from) {
    const lens = (sim.models.find(m => m.def.id === BIRTH.lens) || sim.models[0]).def.id;
    const lead = Object.entries(sim.history.at(-1)?.snap?.[lens]?.[cand.topic]?.dom || {}).filter(([id]) => cat.entries.has(id)).sort((a, b) => b[1] - a[1])[0];
    if (lead && lead[1] > 0) cand.from = lead[0];
  }
  const t = sim.topics.find(t => t.id === cand.topic);
  cand.value = t?.born ? 0.7 : t ? Math.max(-1, Math.min(1, Number(x.lean) || 0)) : 0.7;
  if (!t) cand.newTopic = cand.question && cand.question.length > 8 ? cand.question.replace(/^["']|["']$/g, '') : cand.label;

  // 4a. clash: does it contradict a belief they already hold on this topic (main view or doubt)?
  // A clash = the two sit clearly on opposite ends of the topic's scale (e.g. "Garen is just" vs "Garen sold our grain").
  // Asking the LLM "do these contradict?" was unreliable on real claims (best wording 7/12, with 4 false clashes that
  // blocked real beliefs); the scale test got 8/12 with 1 false clash, and needs no extra call (the lean is already asked).
  if (BIRTH.clash && cand.topic && !sim.topics.find(t => t.id === cand.topic)?.born && Math.abs(cand.value) >= BIRTH.clashLean) {
    const held = lensOf(sim).view(who.id, cand.topic).held.filter(h => h.w >= 0.1 && sim.baseClaims.get(h.root));
    const opposite = held.find(h => { const v = sim.baseClaims.get(h.root).value; return Math.abs(v) >= BIRTH.clashLean && Math.sign(v) !== Math.sign(cand.value); });
    if (opposite) cand.clashWith = opposite.root;
  }
  // A clash is only allowed for an anxious, easily torn (neurotic) person, who can hold both.
  if (cand.clashWith) {
    if ((sim.dispositions[who.id].neuroticism ?? 0) <= BIRTH.clashLimit) {
      cand.outcome = 'rejected';
      cand.why = `clashes with what they already believe (“${sim.baseClaims.get(cand.clashWith).label}”), and they are steady enough not to hold both`;
      cat.rejected.push({ ...cand, t: rec.t, reason: cand.why });
      return cand;
    }
    cand.heldBoth = true;
  }

  // 4b. judge (off by default, see BIRTH.judge): is it believable for this person
  const theirLines = rec.dialogue.split('\n').filter(l => l.toLowerCase().startsWith(first(who).toLowerCase())).join('\n');
  let j = null;
  if (BIRTH.judge) {
    j = await judge(who_(who.id), theirLines || rec.dialogue, cand.label, opts);
    if (!j) { cand.outcome = 'failed'; return cand; }
    cand.judge = j;
    if (!j.fits_person) {
      cand.outcome = 'rejected';   // out of character
      cat.rejected.push({ ...cand, t: rec.t, reason: j.reason });
      return cand;
    }
  }

  // 4c. gossip check: dull claims are born weak (BIRTH.gossipCheck)
  // RETHINK (flagged by the user, 16 Oct): blames-or-secret is a narrow, made-up idea of "interesting", never scored
  // against human marks (the gossip marking page is unmarked), and the passing share moves run to run (54–74%).
  if (BIRTH.gossipCheck) {
    const g = await ask('gossip?', PROMPTS.gossip(cand.label), { ...opts, format: GOSSIP, temperature: 0 });
    cand.gossip = g ? !!(g.blames || g.secret || (BIRTH.gossipWide && (g.heart || g.stakes))) : true;   // the LLM failing doesn't hold a claim back
  }
  const strength = cand.gossip === false ? BIRTH.dullStrength : null;

  // 5. birth
  const partner = who === A ? B : A;
  if (who === STRANGER) {   // the player's claim: born into the village through the villager who heard it
    const e = cat.birth({ label: cand.label, topic: cand.topic, newTopic: cand.newTopic, value: cand.value, from: cand.from,
      origin: { kind: 'player', t: rec.t, by: 'player', with: partner.id, excerpt: theirLines } });
    if (cand.child) { e.family = cand.child.family; e.parent = cand.child.parent; e.rel = cand.child.rel; }
    tagTarget(sim, e);
    sim.whisper(partner.id, e.id, tellStrength(sim, partner.id) * (strength ? BIRTH.dullStrength : 1), 'told by you', 'player'); (sim.playerClaims ||= []).push({ id: e.id, t: sim.t });   // (what you hold, as you've said it)
    cand.outcome = 'born'; cand.claim = e.id;
    return cand;
  }
  cand.aboutSelf = aboutSelf(who, cand.label);
  const e = cat.birth({ label: cand.label, topic: cand.topic, newTopic: cand.newTopic, value: cand.value, from: cand.from, about: cand.aboutSelf ? who.id : undefined, origin: {
    kind: 'conversation', t: rec.t, by: who.id, with: partner.id, excerpt: theirLines, why: j?.reason } });
  if (cand.child) { e.family = cand.child.family; e.parent = cand.child.parent; e.rel = cand.child.rel; }
  tagTarget(sim, e);
  sim.whisper(who.id, e.id, cand.aboutSelf ? BIRTH.selfStrength : strength ?? BIRTH.inventorStrength, 'born');
  if (strength) sim.baseClaims.get(e.id).dull = true;   // born weak by the gossip check: left out of the village's hot talk
  cand.outcome = 'born'; cand.claim = e.id;
  return cand;
}

// A known claim from someone who already held it (as main view or doubt, under the lens) is just them
// restating it: no reinvention, no extra strength. Without this, voicing propped up whatever was winning.
// Is a claim about the person who said it? Their name anywhere but as the opening "Name has seen…" of an eyewitness
// report ("Beatrix has seen Isolde eyeing the stores" is about Isolde; "Isolde accuses Beatrix of lies about her" and
// "Isolde would rather die than steal" are about Isolde, when Isolde says them).
export function aboutSelf(who, label) {
  const name = first(who), rest = label.replace(new RegExp(`^${name}\\b`), '');
  if (new RegExp(`\\b${name}\\b`).test(rest)) return true;
  if (rest === label) return false;   // doesn't open with their name
  return !/^\s*(has|had)?\s*(seen|saw|heard|recalls|remembers|noticed|watched|knows|believes|thinks|says|said)\b/i.test(rest);
}

// The plausibility judge on its own, so it can be tested apart from a conversation.
export async function judge(personText, saidText, label, opts = {}) {
  return ask('judge', PROMPTS.judge(personText, saidText, label), { ...opts, format: JUDGE, temperature: 0 });
}
export { person, EXTRACT, SIDE, SAME, JUDGE, TOPIC, STANCE, QUESTION };

function reinvent(sim, cat, cand, entry, why) {
  cand.claim = entry.id; cand.why = why;
  if (cand.by === 'player') {   // the player repeating a known story: the villager hears it from them
    // A story you tell more than once is one you're pursuing: it counts as gossip, at full strength (the user's call).
    entry.toldByYou = (entry.toldByYou || (entry.origin.by === 'player' ? 1 : 0)) + 1;
    if (entry.toldByYou >= 2) { entry.pursued = true; cand.pursued = true; }
    sim.whisper(cand.with, entry.id, tellStrength(sim, cand.with) * (entry.pursued ? 1.5 : 1), 'told by you', 'player'); (sim.playerClaims ||= []).push({ id: entry.id, t: sim.t });
    cand.outcome = 'duplicate';
    return cand;
  }
  const v = lensOf(sim).view(cand.by, entry.topic);
  if (v.held.some(h => h.root === entry.id && h.w >= 0.1)) { cand.outcome = 'restated'; return cand; }
  entry.reinventions++;
  sim.whisper(cand.by, entry.id, BIRTH.reinventStrength, 'reinvented');   // reaching it on your own counts for more than hearing it
  cand.outcome = 'duplicate';
  return cand;
}
