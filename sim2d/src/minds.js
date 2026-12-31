// Minds (16 Oct): what villagers feel and mean to do, on top of what they believe. Three layers, of which this file holds
// the first two (actions come next):
//   mood   angry / afraid / sad, from what a villager says; fades day by day
//   goal   the overarching aim ("drive the steward out"), in words; only a strong thread grants one, or the villager
//          saying outright that they mean to do something. A goal that needs others is a plotline: members, each with a part.
//   step   the next concrete step toward a goal, chosen by a planner call (MIND.planModel, the bigger model) only when
//          something changes: a new goal, someone joining, a step done, a step gone stale. Planner calls queue up and run
//          together at the next update, so the bigger model is loaded once per batch (a swap costs ~3.5 s here).
//          The talk steps (convince / ask / confront / tell someone) are carried out the next time the two meet: that
//          meeting is voiced, about the goal, and the speaker is told to do it. watch / meet need movement: not built yet.
// Goals and moods feed talk: the speaker's prompt says what they mean to do and how they feel, and they steer
// conversations toward the question their goal grew from. Each villager's part is kept in their own memory (the lines
// thoughts() adds to their private lore); only a plotline's overall points will go into the setting, once it acts.
// PLACEHOLDER thresholds and words: what counts as strong, how fast things fade, the mood words, are the designer's call.
import { seemWith, seemAgainst, storyOf, seemText } from './heard.js';
import { generate, embed, LLM } from './llm.js';
import { makeRng, hashSeed } from './rng.js';
import { record, know, hearLedger, knownText } from './ledger.js';
import { mentionsName, PCNAME } from './pcname.js';
import { sexOf, kinText, oe } from './village.js';
import { describeDisposition } from './dispositions.js';
import { at, timed, ago, nowText } from './calendar.js';
import { fondText, unwed, canFond, FOND } from './fondness.js';
import { alignmentText } from './dispositions.js';
import { sanityText } from './sanity.js';
import { drinkText } from './drink.js';
import { heftOf, isLord } from './lord.js';
import { STAND, standingIn, youLands } from './standing.js';
import { MEME, planCharge, pull, chargeLook, progressPull, moodPull, branchOf, lineOf, noteYield } from './memes.js';
import { CURIOUS } from './curiosity.js';
// (curiosity.js, PROPOSED) the planner may name you, the player, as the one a talk step goes to: they come to you at a player turn
const YOU_NAME = 'the stranger in the blue cloak', YOU = { id: 'player', name: YOU_NAME };
const youHere = sim => CURIOUS.on && !!sim.hasPlayer;
import { dreamNight, ambitionText } from './dreams.js';
// (a setting from the environment when run under node; none in the browser, where `process` doesn't exist: the lab didn't load from
// 21 Oct, ba02f10, to the 22 Oct sweep)
const env = k => typeof process !== 'undefined' ? process.env[k] : undefined;
import { P4B } from './prompts4b.js';
import { factsText } from './facts.js';
import { readMeeting } from './appointments.js';
import { TALK, talkEventsOn, readOutcome, newsTail } from './talkevents.js';
import { AIM_PROMPTS, AIM_FORMAT } from './prompts-aims.js';

export const MIND = {
  on: false,
  hotShare: 0.3,       // a belief is a strong thread once this share of the village holds it as their main view
  nudgeShare: 0.1,     // (the user, 19 Oct: goals from one person or a small group) a belief held by this share is enough to nudge its sure, driven believers (PLACEHOLDER)
  nudgeDrive: 0.3,     // ...those driven at least this much (driveOf; 0.45 until 22 Oct: about conviction 0.6 for an even temper)
  nudgeDays: 3,        // days a nudge from an event stays in their prompt
  // (the user, 19 Oct: goal formation much more likely, at the belief and mood levels and in talk) a nudge is taken up the way a
  // belief is: each look it stays, it adds its drive to their resolve; strong feeling adds more; a want they voice in talk adds
  // more again; at MIND.resolve the aim is their own. Saying it out loud is still the quick way (hearMinds). PLACEHOLDERS
  resolve: 1.2,        // resolve at which a nudge becomes one's goal (a driven believer: two or three looks, 12-18 sim hours)
  moodResolve: 0.6,    // anger or grief adds this share of the drive again, times the mood's strength (fear half of it)
  wantGain: 0.5,       // a want read from what they said (the mind read's wants_done) adds this
  resolveFade: 0.5,    // resolve kept per look with no nudge
  minConviction: 0.5,  // ...and only its believers at least this sure take up the goal
  aimWho: 'resolve',   // with aimWording 'entities': 'resolve' (Uri, 22 Oct: no list in the prompt; the model answers in its own words,
                       // code finds the entity: resolveEntity; on 107 beliefs ~81 right, ~14 wrong, against 54 aims kept and no
                       // target known before: tests/minds/aimresolve.mjs). Tried: 'about' / 'blame' (a forced pick from the list,
                       // never "none"), 'named' (the list in the prompt), 'keys' (key = name pairs: the list pulled answers to it)
  aimWording: 'entities',     // threadAim's question ('truth-first' until 22 Oct): 'change' puts finding out the truth last (threadAim). Tried 22 Oct on 107
                               // beliefs: 65 aims kept against 54, but it copied its own examples ("Hild works long hours" → "Hild
                               // made to answer for it"); not taken (tests/minds/aimwording.mjs, runs/aimwording.txt)
  aimSeverity: 0.03,     // (23 Oct) a belief milder than this (its severity, memes.js measure) gets no aim: below it nearly every aim
                         // was trivia ("Leofrun seems joyful" → "seems more joyful", "Cuthbert eats thin food" → "lose weight"); above
                         // it, grain refused, hogs, bandits, tolls. Asked anyway; unmeasured passes
  nudgeConviction: 0.4, // a believer this sure can be nudged (was minConviction 0.5; 22 Oct: it let 5 of 41 believers through,
                        // runs/gates-s13. With 0.4 and nudgeDrive 0.3, seeds 13/7/17 one day: nudges 3/0/1 → 13/7/5, goals 3/3/3 →
                        // 6/6/4, plotlines 0/0/0 → 1/2/0, joins still 0: runs/nudge-*)
  goalFloor: 0.25,     // a goal fading below this is dropped
  goalFade: 0.85,      // goal strength kept per day (unless something feeds it)
  moodFade: 0.5,       // mood strength kept per day
  declared: 0.8,       // strength of a goal the villager said out loud
  switchMargin: 0.15,  // PLACEHOLDER: a new goal must be this much stronger to replace the one held (at 0, long-a's villagers
                       // swapped between 4 near-equal goals every 6 hours from day 17 and took no step: 2 plans on day 24)
  topicWeight: 3,      // how strongly a goal pulls talk toward its question (like salience)
  voiceSlide: 0.5,     // the story director's goal boost, down a plot's members: the leader gets it all, the one who holds the
                       // plot's question hardest this share of it, the next this share again, and so on (births.js wantsVoice)
  every: 360,          // sim minutes between looks for strong threads
  plotMin: 2,          // members for a group goal to count as a plotline
  gate: true,          // read a speaker's mood and plans only if their lines carry a plan phrase, or they matter (a sure
                       // believer of a strong thread, or holding a goal); most conversations are on hot questions, so
                       // gating on the question saved nothing
  planModel: env('PLANNER') || 'qwen2.5:7b',   // the planner's model (null: the default; PLANNER=... to try another: tests/minds/planners.sh)
  planSmall: true,     // ...only for leaders of standing (MIND.deliberate) and the lord; the rest plan with the small model
  outcomeBar: 'A clue or a suspicion is not enough.',   // the planner's bar for a goal come about (Uri's call: tests/minds/evidence.mjs measures it)
  prefetch: true,      // the objective checks of everyone queued asked at once at the look (runPlans), before the steps in turn
  stepChance: 0.7,     // chance a meeting with the person your step names is voiced
  staleDays: 1,        // a step not done in this long is planned again
  actionable: false,   // a goal forms only if the planner model judges it can be pursued with the moves the sim has (talk moves).
                       // OFF: on 12 test aims neither model could judge it (Qwen kept "make the rain stop"; 5-7/12 either model,
                       // three prompt forms, 16 Oct). Kept for a stronger model (Claude Haiku via serve.py, once there's a key)
  convinceGain: 0.15,  // a yes to "join me" strengthens the asker's goal by this; a no weakens it by the same
  convinceLoss: 0.15,  // (the user's rule, 16 Oct); no answer weakens it by a third of that
  news: true,          // a step that happens is news: a belief born into the two who were there and anyone nearby
  newsWitness: 1,      // (Uri, 21 Oct: "nerf news"; was 4: event news was most of the widest-held memes, put in by code, never
                       // retold, v2/f5) ...at this strength for bystanders, as heard said (BIRTH.heardStrength); the two in it hold it at newsSelf. What you saw or did is held as
  newsSelf: 4,         // firmly as a belief about yourself (BIRTH.selfStrength), the user's rule, 16 Oct (was 1.2 / 1.5)
  witnessRadius: 5,    // tiles, in the open; indoors, everyone in the same building
  standingDays: 3,     // days a plan must run for its leader's standing to count in full (standingOf)
  // (Uri, 23 Oct: "what if the planning prompt is not given hard options") the planner says in its own words what they do, told only
  // what the simulation can play out (no menu); a second call reads it as one of the sim's steps (planRead). A plot's starter is
  // told they lead it; to have a member do something they go and tell them (the step 'order'), and what the member does with it is
  // the member's to plan. false: the menu of moves, the old way
  planFree: true,
  // (10 Nov, tests/minds/threatread) the step reader says first whether the plan's own words name a blade or force, reads a demand
  // in words as confronting, and is not shown the want. false: the reader as it was (most threats were its own addition). Not yet
  // tried in a whole-village run
  readBlade: true,
  readKnife: true,    // the blade asked alone, before the read (planRead)
  // (7 Nov, speed: tests/minds/noreason.mjs) the free planner's "reason" sentence before its action: never read, and without it the
  // 4B writes 55% fewer tokens; its actions change no more than a new seed changes them, and a blind read found them no worse.
  // true: the sentence back (births-headless --plan-reason)
  planReason: false,
  // the mind read in short field names, the three feelings as one (7 Nov, pod speed: an empty read wrote 47 tokens, all field names).
  // tests/minds/readcompact.mjs, the 4B: 33 tokens a read against 54 (-39%); feelings 21/27 against 23/27 (two "I fear for..." lost),
  // means to act 17/27 both; plans 78/104 both, but other errors: 6/28 plans read against 2/28 (its quote keeps the "I'll", which
  // the long one drops), 4/76 aims where there's none against 0 (that plans run had 1 call lost to the laptop running out of memory).
  // 'names': the short names, feelings still one by one: 46 tokens (-15%), feelings 22/27, act 18/27 (its plans run void: Ollama
  // killed for memory). On a pod (A5000, 7 Nov): long 54 / 52 tokens (reads / plans), names 45 / 46; reads 23/17/8 against
  // 22/18/7 (feeling, act, group); plans 78/104 against 80/104 (plans read 2/28 against 6/28, aims where there's none 0 against 2/76).
  // As good, fewer tokens: 'names' on. (true, the feelings as one, loses two "I fear for..."; false: the long names)
  readCompact: 'names',
  // (7 Nov, pod speed) with readCompact 'names': no aim and together when the quote is "" (two shapes, as BIRTH.agreeLean).
  // Pod, the 4B: 39 / 41 tokens (reads / plans) against 45 / 46, every score the same (22/18/7, 80/104). On.
  readLean: true,
  // the objective step writes only what the code reads (7 Nov, pod speed): with no objective yet, no evidence and objective_now (the
  // code knows: 'none'); with one still open, "" for next_objective, not the objective again (the code keeps the old one then).
  // l10 b-s5: ~8 of ~368 looks settled one, so nearly every call copied ~15 tokens back for nothing. madeup.mjs passes (LEAN=1);
  // On a pod (A5000, 7 Nov, tests/minds/objlean.mjs): no tokens saved (69.3 against 69.5 a call: the 4B wrote "" there already), but
  // evidence.mjs 34/36 against 22/36: an outcome they were told of was met 16/18 against 4/18 (the "evidence: \"\"" and
  // "objective_now: \"still open\"" lines put it off), fresh goals met 0 both, objectives 12/12 both. On.
  objLean: true,
  objCompact: false,      // (8 Nov, pod speed) planObjective under short field names (status, proof, done, news, next), as readCompact. objlean.mjs
                          // on the 4B (laptop), LEAN=1: 54.2 tokens a call against 68.3 (-21%); evidence 30/36 against 32/36 (told and met 12/18 against
                          // 14/18, fresh met 0 both), objectives 12/12 against 10/12: 42/48 both. Off until a pod run (temperature 0.3, small samples)
  acting: true,        // (Uri, 23 Oct) a plot is under way once its leader has done something with members beside them (planActs)
  // (Uri, 23 Oct: "give actions emotional intensifiers that can be read off model output via code and applied. if that doesn't work
  // extend reader") how hot a step is: read in code (mxbai, nearer a furious demand than a gentle request) it ranked 20 hand-rated
  // actions right (0.92), but not the planner's own: "visits Osric, the priest, to demand grain" read plain, the rest of the
  // sentence drowning the one word. So the reader gives it: gently / plainly / firmly / in anger
  // (Uri: "why can't they [act together]?") a leader's step may take those who follow them along: the ones named in it, if about
  // and not doubting how they go about it, walk with them and are there when it's done
  think: env('THINK') !== '0',   // leaders and the lord write their reasoning before the step (THINK=0 to test without: about 2 s a leader step)
  deliberate: 0.5,     // standing from which a leader's planner thinks it through first (more tokens, a better plan)
  chooser: null,       // (tests: a stand-in for the model in choose())
  secretBase: 0.1,     // chance someone with a stake keeps a step to themselves, before character and its nature (keepSecret). PLACEHOLDER
  joinConviction: 0.5, // holding a plan's 'for' (or 'against', or 'the wrong way') this firmly is joining (standing against, breaking away). PLACEHOLDER
  planHeard: 1.5,      // strength of hearing of a plan from one in it
  setbackDoubt: 1.5,   // strength a setback lends 'the wrong way' in each member
  fractureGap: 3,      // days after a split before the same plotline (or its splinter) can split again: w12 and long-b split one plot 3-4 times in 2-3 days, leaving one-person splinters. PLACEHOLDER
  // (Uri, 25 Oct, approved, his own: personal goals) a villager may take up a goal from any meme they hold firmly, however few share
  // it: asked in character (temperament, memory, mood), the aim theirs or none, and whether it needs others (a plot: a rally). No share
  // gate, no one aim per thread (threadAim retired). ASK-AT-THRESHOLD, flagged by Uri ("OK, but flag it. I'm not so sure"): the code
  // picks whom to ask (no goal, or see personalBusy below; a view held at nudgeConviction, drive at nudgeDrive, the firmest first, personalAsk a look, each view
  // once), the villager whether. Off: the thread way. PLACEHOLDER numbers
  // (Uri, 3 Nov, B, yes: "need better goalmaking"; 116 asks in 6 days for 39 people) everyone who holds a view firmly is asked
  // (personalAsk Infinity; 6 a look before), and one with a goal too, about a view held firmer than their goal by switchMargin
  // (personalBusy; before, only those with no goal)
  personal: true, personalAsk: Infinity, personalBusy: true, talkOverOwn: false,
  aimPrompt: null,     // the personal-goal ask's prompt: null the old one, 'r2' or 's1' (prompts-aims.js; which is the default is Uri's fork)
  youAskWait: 60,      // game minutes the player has to answer one who came to win them over (youAnswer). PLACEHOLDER
  // (ASK-AT-THRESHOLD, flagged by Uri, in plots too: holding a plan's 'for' at joinConviction is joining it (planLook); one asked to join answers in the talk
  // (joinVerdict); whether a plan helps the one it names is asked once a plot (helpsTarget))
  pcWeight: 1,         // the player's narrative weight (the user's note 7, 17 Oct): how hard what you tell a villager lands, and how few
                       // need hold a story you started or keep telling for it to give goals (hotShare / weight). 0 = you don't count. PLACEHOLDER
  kinHear: true,       // the kin of someone killed, driven out or harmed know of it at once (the user, 17 Oct: a toggle; --kin-hear=false)
  urge: true,          // plot starters are told to say plainly what they mean to do and ask others to join
  react: true,         // learning of someone's goal (being there, seeing it, hearing it told, or hearing them say it) can make
                       // you join it or set yourself against it: one rule however you learned it (the user's rule, 16 Oct)
  reactDrive: 0.45,    // drive needed to act on it (as for a strong thread)
  heldShare: 0.3,      // you know of a step once its news is at least this share of what you hold on its question
  // (targetStrength 0.7 and kinConviction 0.6, read by nothing since joining and standing against became beliefs, 19 Oct:
  // planQuestions, MIND.planHeard; taken out in the 22 Oct sweep)
  sideAims: { base: 1, more: 2, witAt: 0.6 },   // (Uri, 20 Oct) aims held beside the goal, never planned: 1, 2 for the quick-witted and leaders of standing
  sideDays: 5,         // a side aim not renewed for this long fades
  viable: false,       // TENTATIVE (Uri, 20 Oct: "only viable goals planned"): a goal with little support that two plans in a row
                       // moved nowhere coasts (keeps its step, fades as goals do) and is planned again only when something happens
  viableAfter: 2,      // ...plans in a row with no new objective (13 runs: lone goals took 72% of plans, 17% got anywhere)
  viableSupport: 3,    // ...plots this big always plan (7+ members: 67% got somewhere)
  viableCharge: 0.8,   // ...and a goal this charged (its rank among the memes, memes.js) always plans: the lone revenge or betrayal
                       // keeps going (PLACEHOLDER)
  impossibleAfter: 2,  // looks in a row with no step the planner can name: the aim is dropped (PLACEHOLDER)
  patience: 3,         // setbacks taken before giving up, for a middling villager holding a goal at 0.5; see patienceOf
};

const DECLARE = /\b(i'm going to|i am going to|i'll|i will|i mean to|i want to|i intend|i've a mind to|let's|let us|meet me|come with me|join me|we're going to|we will|we'll|i've been meaning to|i've been thinking we should|i aim to|i mean to find)\b/i;
// Mood and declared aims are read by the model, one call per speaker per conversation. A word list was tried first and
// failed on real lines: "I fear" is mostly a hedge ("I fear the signs point to trouble"), and talk about others' fear
// ("folk are too afraid to speak") isn't the speaker's mood.
const first = a => a.name.split(' ')[0];
const lensOf = sim => sim.models.find(m => m.def.id === sim.lens) || sim.models[0];
export function mindOf(sim, id) {
  sim.mind ||= {};
  return sim.mind[id] ||= { mood: null, goal: null, memory: [] };
}
// (a leader with standing remembers more: up to 12 lines)
export const remember = (sim, id, text) => { const m = mindOf(sim, id); m.memory.push({ t: sim.t, text }); if (m.memory.length > 6 + Math.round(6 * Math.max(standingOf(sim, id), heftOf(sim, id)))) m.memory.shift(); };   // (the lord too: lord.js)
// ── standing (the user's rule, 16 Oct): the one who leads a strong plan becomes a fuller, abler character, more so the longer
// the plan runs. 0..1, from how hard they hold it, how many are with them, how long it has run, and their influence (a belief
// they started becoming what the village says: sim.js promoteCommunal). It buys them more compute and more weight:
// their meetings are voiced, their planner thinks it through (MIND.deliberate) and remembers more; those they ask are
// told they have a following, hearers join more readily, an undecided answer may tip to yes; they take more setbacks.
// PLACEHOLDER weights
export function standingOf(sim, id, viewer) {
  const g = sim.mind?.[id]?.goal;
  const plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
  const leads = g && g.strength >= 0.5 && (!plot || plot.members[id]?.part === 'started it');
  if (!STAND.on) {
    if (!leads) return 0;
    const members = plot ? Object.keys(plot.members).length : 1, days = (sim.t - (g.t ?? sim.t)) / 1440;
    return Math.min(1, 0.3 * g.strength + 0.3 * Math.min(1, (members - 1) / 4) + 0.25 * Math.min(1, days / MIND.standingDays) + Math.min(0.3, sim.influence?.[id] || 0));
  }
  // (Uri, 25 Oct: relational) in a viewer's eyes, from the deeds of theirs they know and the following they know of (standing.js);
  // no viewer: the village's
  return standingIn(sim, id, viewer, leads ? { g, plot, standingDays: MIND.standingDays, aware: v => !!plot?.topic && !!lensOf(sim).inst.view(v, plot.topic).dominant } : null);
}
// a moment in a memory: a mark, worded from whenever it's read (calendar.js: "yesterday evening", "on Tuesday"), never "day N"
export const when = t => at(t);
// what they remember, its moments worded from now
export const memText = (sim, m) => m.memory.map(x => timed(x.text, sim.t)).join(' ');
// how much of the story director's goal boost a villager's talk gets, 0..1 (the user, 19 Oct: not all ten members of a plot at
// the full 6x, which gave one plot most of the voiced talk; the leader and the top holders of its belief, on a sliding scale).
// A goal of one's own, or leading a plot: 1. A member: MIND.voiceSlide ** (their rank among the members, by how hard they hold
// the plot's question, the hardest first)
export function voiceWeight(sim, id) {
  const g = sim.mind?.[id]?.goal;
  if (!g || g.strength < 0.5) return 0;
  const plot = g.plot && sim.plots?.find(p => p.id === g.plot);
  if (!plot || !plot.members[id] || starterOf(plot) === id) return 1;
  const lens = lensOf(sim), conv = k => lens.inst.view(k, plot.topic).conviction || 0;
  const rank = Object.keys(plot.members).map(Number).filter(k => k !== starterOf(plot) && conv(k) > conv(id)).length;
  return MIND.voiceSlide ** (rank + 1);
}

// ── what a villager's goal and mood add to their prompt
// (lookup.js: with memory false, what they remember comes by what the moment calls for, not as a block)
export function mindText(sim, a, { memory = true } = {}) {
  const fond = [sanityText(sim, a), drinkText(a), fondText(sim, a), matchNudge(sim, a)].filter(Boolean).join(' ');   // (sanity.js first: it colours the rest)   // (drink: a plain fact, drink.js)   // (fondness, what a match could mean: with or without minds)
  if (!MIND.on) return fond;
  const m = mindOf(sim, a.id), out = fond ? [fond] : [];
  if (m.mood && m.mood.strength >= 0.3) out.push(`You are ${m.mood.strength > 0.7 ? 'deeply ' : ''}${m.mood.kind}.`);
  if (m.goal && m.goal.strength >= MIND.goalFloor) {
    const plot = m.goal.plot && sim.plots?.find(p => p.id === m.goal.plot);
    const others = plot ? Object.keys(plot.members).map(Number).filter(i => i !== a.id).map(i => sim.agents[i].name) : [];
    const starter = plot && plot.members[a.id]?.part === 'started it';
    out.push(`What you want to come about: ${m.goal.aim}.` + (others.length ? ` ${others.join(', ')} ${others.length > 1 ? 'want' : 'wants'} the same.` : '') +
      (MIND.urge && (starter || (m.goal.group && !plot)) ? ` You started this: say plainly what you mean to do, and ask them to join you.` : ` Bring it up when it fits, and sound out whether the other would join you.`));
    if (plot?.doubts?.[a.id] && Object.keys(plot.members).length) out.push(`You doubt ${sim.agents[starterOf(plot)].name}'s way of going about it, and you aren't shy of saying so.`);
    if (starter && standingOf(sim, a.id) >= 0.4) out.push(`People have begun to follow you in this; you speak with more weight than before.`);
    const lead = plot ? mindOf(sim, starterOf(plot))?.goal : m.goal;
    if (lead?.objective) out.push(`What you are working toward now: ${lead.objective}.`);
    const step = m.goal.step || (plot && mindOf(sim, starterOf(plot))?.goal?.step);
    if (step) out.push(m.goal.step ? `Your next step: ${step.text}.` : `The plan: ${step.text}.`);
  }
  const n = !m.goal && nudgeOf(sim, a.id);
  if (n && !n.dream && !(n.from && sim.baseClaims.get(n.from)?.gone)) out.push(n.event ? `${n.why}. Some in your place would want to ${n.aim}.` : `You are sure that ${n.why.replace(/\.$/, '')}. Some who think so want to ${n.aim}.`);   // (no "say so": the wording alone steers the model, the user, 19 Oct)
  if (m.side?.length) out.push(`You also mean to ${m.side.map(x => x.aim).join(', and to ')}, when you can.`);   // (side aims)
  if (ambitionText(sim, a)) out.push(ambitionText(sim, a));   // what they want from life, as their dreams have put it (dreams.js)
  if (sim.foodText) out.push(sim.foodText(a));   // their household's grain, the food-rent, their hunger, the village's (food.js)
  if (sim.authText?.(a)) out.push(sim.authText(a));   // a grudge they bear for a threat (authority.js)
  if (memory && m.memory.length) out.push(`Lately: ${memText(sim, m)}`);
  const known = knownText(sim, a.id);
  if (known) out.push(`What you know has happened: ${known}.`);
  const facts = factsText(sim, a.id);
  if (facts) out.push(facts);   // (facts.js: how things stand, as they know it, beyond what everyone knows)
  const kept = secretsText(sim, a.id);
  if (kept) out.push(`You keep this to yourself and very much do not want it known: ${kept}.`);   // (no hint that it may slip: the model takes such hints as leave to; the user, 19 Oct)
  return out.join(' ');
}
const starterOf = plot => Number(Object.keys(plot.members).find(k => plot.members[k].part === 'started it') ?? Object.keys(plot.members)[0]);
// leaving a plotline (another goal took over, or a member gave up): off the list; the lead passes to the one most set on
// it; with no one left it is over, and came to nothing (long-a, day 25: of 13 "open" plotlines 10 had no one still on them,
// their member lists only grew, and none had ever ended)
function leavePlot(sim, id, plotId, why, said = 'left off') {
  const plot = sim.plots?.find(p => p.id === plotId && p.status !== 'over');
  if (!plot || !plot.members[id]) return;
  const led = plot.members[id].part === 'started it';
  plot.left ||= {};
  for (const k of Object.keys(plot.members).map(Number))   // this one, and any who moved on before
    if (k === id || mindOf(sim, k).goal?.plot !== plot.id) { plot.left[k] = { t: sim.t, why: k === id ? why : 'moved on' }; delete plot.members[k]; delete plot.doubts?.[k]; }
  const rest = Object.keys(plot.members).map(Number);
  if (!rest.length) {
    plot.status = 'over'; plot.ended = { t: sim.t, how: 'came to nothing', met: false };
    record(sim, { kind: 'came to nothing', level: 'goal', text: `The plan to ${plot.aim} came to nothing`, who: [id],
      known: Object.fromEntries(Object.keys(plot.left).map(k => [k, 'with them'])), cause: { by: id, aim: plot.aim, plot: plot.id } });
    return;
  }
  if (led) {
    const next = rest.sort((x, y) => mindOf(sim, y).goal.strength - mindOf(sim, x).goal.strength)[0];
    plot.members[next].part = 'started it';
    remember(sim, next, `On ${when(sim.t)} ${sim.agents[id].name} ${said}, and you took the lead in the plan to ${plot.aim}.`);
    needPlan(sim, next, 'took the lead');
  }
}
// someone gone for good (sim.removeAgent: dead, driven out, moved on): their goal goes with them and they leave any plotline, its
// lead passing at once to the one most set on it (Uri, 22 Oct: a plot's dead or driven-out lead stayed its lead until their goal
// faded, about a week, and its members were still told "The plan:" with the gone one's step). Not a giving up: nothing in the ledger
const GONE_SAID = { dead: 'died', 'driven out': 'was driven out of Ashwick', 'moved on': 'left Ashwick' };
export function departed(sim, id, how) {
  const m = sim.mind?.[id], g = m?.goal;
  sim.planQueue?.delete(id);
  // (a step that names them can't be done now: planned again at the next look, not left to go stale for a day)
  for (const [k, o] of Object.entries(sim.mind || {})) if (o.goal?.step?.status === 'open' && o.goal.step.person === id) needPlan(sim, +k, `${first(sim.agents[id])} is gone`);
  // (PROPOSED, authority.js silence) quiet kept under their threat is theirs to break now
  for (const [k, S] of Object.entries(sim.secrets || {})) for (const [t, s] of Object.entries(S)) if (s.by === id) {
    delete S[t]; remember(sim, +k, `On ${when(sim.t)} ${sim.agents[id].name} ${GONE_SAID[how] || `was gone (${how})`}, and with them the threat that kept you quiet.`); }
  if (!g) return;
  if (g.plot) leavePlot(sim, id, g.plot, how, GONE_SAID[how] || `is gone (${how})`);
  (sim.goalsDone ||= []).push({ t: sim.t, who: id, aim: g.aim, how, met: false, plot: g.plot, objectives: g.objectives });
  m.goal = null; m.side = [];
}
// what to tell a speaker who is meeting the very person their step names
export function stepNow(sim, a, other) {
  const st = MIND.on && sim.mind?.[a.id]?.goal?.step;
  if (st && st.person === other.id && st.status === 'open')
    return `${first(other)} is in front of you now: this is your chance to ${st.text.replace(/^./, c => c.toLowerCase())}. Do it in this conversation${TONES[st.heat ?? 1] ? `, ${TONES[st.heat]}` : ''}. ` +
      ((st.with || []).length ? `${(st.with).map(k => first(sim.agents[k])).join(' and ')} came with you and stand behind you. ` : '') +
      `Say outright what you mean to do ("I mean to...", "I'll..."), and ${st.move === 'convince' ? `ask ${first(other)} plainly to join you.` : 'say why.'}`;
  // the one being asked: what the other wants of them
  const theirs = MIND.on && sim.mind?.[other.id]?.goal;
  if (theirs?.step?.status === 'open' && theirs.step.person === a.id && !['order', 'convince'].includes(theirs.step.move) && stepManner(sim, theirs.step))
    return `${first(other)} has come to you${stepManner(sim, theirs.step).replace(/behind them$/, `behind ${first(other)}`)}.`;   // (context only: what they say back is theirs)
  if (theirs?.step?.status === 'open' && theirs.step.move === 'order' && theirs.step.person === a.id)
    return `${first(other)}, who leads you in this (${theirs.aim}), has come to tell you what to do.`;
  if (theirs?.step?.status === 'open' && theirs.step.move === 'convince' && theirs.step.person === a.id)
    // context only: they answer by the usual rules (an instruction to answer plainly yes or no was the user's call against, 16 Oct)
    return `${first(other)} has come to convince you to join them: ${theirs.aim}.` + (theirs.target ? ` Joining would set you against ${theirs.target}.` : '') +
      (standingOf(sim, other.id, a.id) >= 0.4 ? ` ${first(other)} has a following now; people have been listening to them.` : '');
  return '';
}
// the extra pull a goal gives its question when choosing what to talk about (sim.chooseTopic)
export const goalPull = (sim, id, topic) => {
  if (!MIND.on) return 0;
  const g = sim.mind?.[id]?.goal;
  return g && g.topic === topic ? MIND.topicWeight * g.strength : 0;
};

// ── after a voiced conversation: each speaker's mood and any aim they said out loud
export async function hearMinds(sim, rec, opts = {}, cat = null) {
  if (!MIND.on || !rec.dialogue) return;
  rec.minds = [];
  // (both speakers are read at once: the model serves two calls in about the time of one)
  const reads = [rec.a, rec.b].map(i => sim.agents[i]).filter(Boolean).map(who => {   // (the player has no mind here: a chat with 'player' threw)
    const lines = rec.dialogue.split('\n').filter(l => l.toLowerCase().startsWith(first(who).toLowerCase() + ':'));
    if (!lines.length) return null;
    const m = mindOf(sim, who.id);
    if (MIND.gate && !DECLARE.test(lines.join(' ')) && !m.goal && !nudgeOf(sim, who.id) && !sureBeliever(sim, who.id)) { rec.mindsSkipped = (rec.mindsSkipped || 0) + 1; return null; }
    const other = sim.agents[who.id === rec.a ? rec.b : rec.a];
    return { who, m, read: readMind(first(who), lines, { ...opts, names: sim.agents.map(first), toward: other ? first(other) : null }) };
  }).filter(Boolean);
  for (const { who, m, read } of reads) {
    const r = await read;
    rec.mindsRead = (rec.mindsRead || 0) + 1;
    if (!r) continue;
    if (r.toward) (rec.toward ||= {})[who.id] = r.toward;   // (fondness.js warmth uses it: no call of its own)
    if (r.feeling) {
      m.mood = { kind: r.feeling, strength: Math.min(1, (m.mood?.kind === r.feeling ? m.mood.strength : 0) + 0.6), t: sim.t };
      rec.minds.push({ who: who.id, mood: r.feeling });
    }
    // saying a plan out loud: someone who already has a goal is only strengthened in it (their stated words were mostly that
    // goal in passing, and taken as new aims they split Emma's plot in two: "get to the bottom", "not jump off at ... straw
    // dogs"); only someone without a goal takes up what they said
    // (perception, 19 Oct: a plan heard must be about the matter talked of: it names someone, a household or a creature, or shares a
    // word with the question. "Go get some work done" was read as a plan on w22 and four joined it)
    if (r.aim && !grounded(sim, r.aim, rec)) { rec.minds.push({ who: who.id, said: r.aim, ungrounded: true }); r.aim = null; }
    if (r.aim && m.goal) { m.goal.strength = Math.max(m.goal.strength, MIND.declared); m.goal.said = (m.goal.said || 0) + 1; rec.minds.push({ who: who.id, said: r.aim });
      // (an aim of their own beside the goal: kept as a side aim; the readMind aim is often the goal said again, word for word or near)
      // (L5: "bet you a penny you can't guess what Aldred found out" kept as a side aim, then a goal) a side aim too must be one
      // they could pursue
      if (r.aim !== m.goal.aim && words(r.aim).filter(w => words(m.goal.aim).includes(w)).length < 2 && (await actionable(r.aim, { ...opts, sim })).ok && addSide(sim, who.id, { aim: r.aim, topic: rec.topic && !sim.topics.find(t => t.id === rec.topic)?.open ? rec.topic : null, group: r.group, strength: MIND.declared, why: 'said it' }))
        rec.minds.push({ who: who.id, side: r.aim }); }
    else if (r.aim && !(await actionable(r.aim, { ...opts, sim })).ok) { (sim.unactionable ||= []).push({ t: sim.t, who: who.id, aim: r.aim }); rec.minds.push({ who: who.id, said: r.aim, unactionable: true }); }
    else if (r.aim) {
      const topic = rec.topic && !sim.topics.find(t => t.id === rec.topic)?.open ? rec.topic : null, n = nudgeOf(sim, who.id);
      // (what they said may be the thread's aim in their own words: it keeps the thread, so its believers share one plotline)
      const fromNudge = n && (n.topic === topic || r.aim === n.aim || n.event) ? n : null;
      await setGoal(sim, who.id, { aim: r.aim, group: r.group || !!fromNudge?.group, topic: topic || fromNudge?.topic || null, from: fromNudge?.from || null, strength: MIND.declared, why: 'said it' });
      if (sim.nudges) delete sim.nudges[who.id];
      if (sim.eventNudges) delete sim.eventNudges[who.id];
      rec.minds.push({ who: who.id, goal: r.aim, group: r.group });
    }
    // what they showed they want done adds to their resolve toward it (no goal yet): enough, and it is their aim
    if (!r.aim && r.want && !m.goal && (await actionable(r.want, { ...opts, sim })).ok) {   // (a want too must be something they could pursue)
      const g = resolveToward(sim, who.id, { aim: r.want, topic: rec.topic && !sim.topics.find(t => t.id === rec.topic)?.open ? rec.topic : null, group: true }, MIND.wantGain);
      if (g) { await setGoal(sim, who.id, g); rec.minds.push({ who: who.id, goal: g.aim, group: g.group, wanted: true }); }
    }
    // the other one heard them say it (unless this is the speaker's step talk with them: that's settled in stepOutcome)
    const other = who.id === rec.a ? rec.b : rec.a, g = m.goal;
    if (r.aim && g && !(g.step?.status === 'open' && g.step.person === other)) {
      const re = await react(sim, other, goalShot(sim, who.id, g), `heard ${who.name} say they mean to ${r.aim}`);
      if (re) rec.minds.push({ ...re, reacted: true });
    }
  }
  await stepOutcome(sim, rec, opts, cat);
  // (appointments.js) a place and a time to meet, if the talk set one
  await readMeeting(sim, rec, opts).catch(() => null);
}
// how widely a belief must be held to be a strong thread: less for one the player started or keeps telling, by their weight
// (19 Oct, Uri: more outcomes from what the player does; selection by their attention) a story counts as the player's if
// they started it, pursued it, it names them, or it's in a meme family they started or engaged with: villagers' retellings
// of your rumour carry your weight too, more the more you've engaged with it
const famRootOf = (sim, cid) => sim.cat?.entries?.get(cid)?.family ?? cid;
const famAttention = (sim, cid) => sim.attention?.[famRootOf(sim, cid)] || 0;
export const fromPC = (sim, cid) => sim.baseClaims.get(cid)?.by === 'player' || sim.cat?.entries?.get(famRootOf(sim, cid))?.origin?.by === 'player' || famAttention(sim, cid) > 0
  || !!sim.cat?.entries?.get(cid)?.pursued || mentionsName(sim, sim.baseClaims.get(cid)?.label);   // (or names the stranger: pcname.js)
export const hotShareOf = (sim, cid) => { if (!fromPC(sim, cid)) return MIND.hotShare;
  // (Uri, 25 Oct) × your influence among those who hold it (standing.js), where it was one flat weight
  const c = sim.baseClaims.get(cid), lens = lensOf(sim), holders = c ? sim.agents.filter(a => !a.gone && a.role !== 'child' && lens.inst.view(a.id, c.topic).dominant === cid) : [];
  const w = MIND.pcWeight * (holders.length ? holders.reduce((s, a) => s + youLands(sim, a.id), 0) / holders.length : 1) * (mentionsName(sim, sim.baseClaims.get(cid)?.label) ? PCNAME.strength : 1)   // (about the stranger by name: stronger still)
    * (1 + MEME.attention * Math.log1p(famAttention(sim, cid)));   // (and the more you've engaged with it: memes.js)
  return w > 0 ? Math.min(0.95, Math.max(0.05, MIND.hotShare / w)) : Infinity; };
const sureBeliever = (sim, id) => {
  const lens = lensOf(sim), snap = sim.history.at(-1)?.snap?.[lens.def.id] || {};
  return sim.topics.some(t => { if (t.open) return false; const v = lens.inst.view(id, t.id);
    return v.dominant && v.conviction >= MIND.minConviction && (snap[t.id]?.dom?.[v.dominant] || 0) >= hotShareOf(sim, v.dominant); });
};

// Asked as separate plain questions, quote first: one long instruction with a feeling list made the small model tag
// nearly every line with a feeling (7/22 right on tests/minds) and miss plain "I'll keep an eye on..." aims.
export const READ = { type: 'object', properties: {
  plan_quote: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' },
  wants_done: { type: 'string' },
  plainly_angry: { type: 'boolean' }, plainly_afraid: { type: 'boolean' }, plainly_grieving: { type: 'boolean' } },
  required: ['plan_quote', 'aim', 'needs_others', 'wants_done', 'plainly_angry', 'plainly_afraid', 'plainly_grieving'] };
export const readPrompt = (name, lines) => P4B.on(LLM.model) && P4B.read ? P4B.read(name, lines) : [{ role: 'user', content: `What ${name}, a villager, said in a conversation:\n${lines.join('\n')}\n\n` +
  `plan_quote: copy the words where ${name} says what THEY will do or want to do ("I'll...", "I mean to...", "meet me...", "let's go..."), or "" if there are none. ` +
  `Telling others what they ought to think or be careful of is not a plan.\n` +
  `aim: that plan in at most 8 words, starting with a verb; "" if plan_quote is "".\n` +
  `needs_others: does the plan need several villagers together?\n` +
  `wants_done: what ${name} wants to see done about what they speak of, in at most 8 words starting with a verb, naming who it is about; "" if their words show no such want.\n` +
  `plainly_angry / plainly_afraid / plainly_grieving: does ${name} show that feeling openly, in their own words (cursing, "I'm sick of", ` +
  `"I'm frightened", weeping)? Most people in most lines show none of these: answer false unless it is plain. "I fear that..." meaning "I think that..." is false.` }];
// opts.toward (22 Oct speed audit: the warmth check rides on this read instead of two calls of its own, fondness.js): also
// whether they were kind or hurtful to the one they spoke with
const READ_TOWARD = { ...READ, properties: { ...READ.properties, kind: { type: 'boolean' }, hurtful: { type: 'boolean' } }, required: [...READ.required, 'kind', 'hurtful'] };
// MIND.readCompact: the same questions in short names; the answer is put back in the long ones
const READ_C = { type: 'object', properties: { quote: { type: 'string' }, aim: { type: 'string' }, together: { type: 'boolean' }, want: { type: 'string' },
  feeling: { type: 'string', enum: ['none', 'angry', 'afraid', 'grieving'] } }, required: ['quote', 'aim', 'together', 'want', 'feeling'] };
// (readCompact 'names': the short names only, the three feelings still asked one by one)
const READ_N = { type: 'object', properties: { quote: { type: 'string' }, aim: { type: 'string' }, together: { type: 'boolean' }, want: { type: 'string' },
  angry: { type: 'boolean' }, afraid: { type: 'boolean' }, grieving: { type: 'boolean' } }, required: ['quote', 'aim', 'together', 'want', 'angry', 'afraid', 'grieving'] };
// (MIND.readLean) the plan's fields only when a plan is quoted
const leanOf = f => { const { aim, together, ...rest } = f.properties; return { anyOf: [
  { type: 'object', properties: { ...rest, quote: { const: '' } }, required: f.required.filter(k => k !== 'aim' && k !== 'together'), additionalProperties: false },
  { ...f, properties: { ...f.properties, quote: { type: 'string', minLength: 1 } }, additionalProperties: false }] }; };
const READ_N_TOWARD = { ...READ_N, properties: { ...READ_N.properties, kind: { type: 'boolean' }, hurtful: { type: 'boolean' } }, required: [...READ_N.required, 'kind', 'hurtful'] };
const READ_C_TOWARD = { ...READ_C, properties: { ...READ_C.properties, kind: { type: 'boolean' }, hurtful: { type: 'boolean' } }, required: [...READ_C.required, 'kind', 'hurtful'] };
export const compactRead = (name, m) => [{ ...m[0], content: m[0].content.replace(/\bplan_quote\b/g, 'quote').replace('needs_others:', 'together:').replace('wants_done:', 'want:')
  .replace(/plainly_angry \/ plainly_afraid \/ plainly_grieving: does (.+?) show that feeling openly, in their own words \((.+?)\)\? Most people in most lines show none of these: answer false unless it is plain\. "I fear that\.\.\." meaning "I think that\.\.\." is false\./,
    (_, who, eg) => MIND.readCompact === 'names' ? `angry / afraid / grieving: does ${who} show that feeling openly, in their own words (${eg})? Most people in most lines show none of these: answer false unless it is plain. "I fear that..." meaning "I think that..." is false.`
      : `feeling: angry, afraid or grieving if ${who} shows that feeling openly, in their own words (${eg}). Most people in most lines show none of these: answer none unless it is plain. "I fear that..." meaning "I think that..." is none.`) }];
export async function readMind(name, lines, opts = {}) {
  const c = MIND.readCompact, msgs = c ? compactRead(name, readPrompt(name, lines)) : readPrompt(name, lines);
  if (opts.toward) msgs[0].content += `\nkind: is ${name} kind, warm or thoughtful toward ${opts.toward}?\nhurtful: is ${name} unkind, cold or hurtful toward ${opts.toward}?`;
  const r0 = await generate(msgs, { format: c === 'names' ? (MIND.readLean ? leanOf(opts.toward ? READ_N_TOWARD : READ_N) : opts.toward ? READ_N_TOWARD : READ_N) : opts.toward ? (c ? READ_C_TOWARD : READ_TOWARD) : c ? READ_C : READ, temperature: 0, seed: opts.seed });
  if (!r0) return null;
  const r = !c ? r0 : { ...r0, plan_quote: r0.quote, needs_others: r0.together, wants_done: r0.want,
    plainly_angry: r0.angry ?? r0.feeling === 'angry', plainly_afraid: r0.afraid ?? r0.feeling === 'afraid', plainly_grieving: r0.grieving ?? r0.feeling === 'grieving' };
  const feeling = r.plainly_angry ? 'angry' : r.plainly_grieving ? 'sad' : r.plainly_afraid ? 'afraid' : null;
  // a plan only counts if the speaker said one in plain words: the quote is really in their lines and carries a plan phrase
  // (DECLARE). On a 4-day run without these the model wrote aims like "Take", "no", "warns" for lines with no plan in them.
  const said = lines.join(' '), low = said.toLowerCase(), q = (r.plan_quote || '').toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
  // (MIND.declareBefore, a TEST, 25 Oct: qwen3.5 copied "drive the wild hogs out of our fields" without the "I mean to" before it,
  // which the 3B always copies) the plan phrase may also stand just before the copied words in the line
  const at0 = low.indexOf(q.slice(0, 3).join(' ')), before = at0 > 0 ? low.slice(Math.max(0, at0 - 30), at0) : '';
  const quoted = q.length >= 2 && q.filter(w => low.includes(w)).length / q.length >= 0.8 && (DECLARE.test(r.plan_quote) || !!MIND.declareBefore && DECLARE.test(before));
  // The model says whether there's a plan; the words are taken from the line itself, from the plan phrase to the end of its
  // clause (21 Oct, tests/minds/planread.mjs: the model's quote was too short, "I mean to find out", or the whole run-on
  // sentence; its own aim was mostly one word, "Monitor", or "yes"). The phrase nearest the quote is the one.
  const at = Math.max(0, low.indexOf(q.slice(0, 3).join(' ')));
  // ("let us" only opening a clause: "is the lord just going to let us rot" is no plan)
  const m = [...said.matchAll(new RegExp(DECLARE.source, 'gi'))].filter(x => !/^let us/i.test(x[0]) || !/[a-z]\s*$/i.test(said.slice(0, x.index))).sort((x, y) => Math.abs(x.index - at) - Math.abs(y.index - at))[0];
  let own = !m ? '' : said.slice(m.index + m[0].length).split(/[.!?;:,\u2014]| - |\b(?:because|if|unless|while|when|before|until|till|so that|or else|without|but)\b/i)[0]
    .trim().replace(/^(need to|have to|must|ought to|should|got to)\s+/i, '');
  // (a long one is cut at its first "and": "go talk to Eadburh Thatch about that sickness and her husband's farm being hit by wild hogs")
  if (own.split(/\s+/).length > 12) own = own.split(/\s+and\s+/i)[0];
  const named = t => (opts.names || []).some(n => new RegExp(`\\b${n}\\b`).test(t || ''));
  // (and only one short clause: t6, "we'll need to tread carefully, what we say has to be true, and not just some whispered
  // rumors, or it'll be Lord Wulfhere's word against ours" became a goal and a plotline word for word)
  const short = t => t.split(/\s+/).length <= 12 && !/[,;:\u2014]| - /.test(t);
  // turns of speech aren't plans ("I'll be honest with you", "I'll tell the truth", "we'll all be in trouble"), nor is asking the
  // one they're talking to ("I mean to find out if you're hiding something": that's this talk, not something to go and do)
  // (t8: "believe that you're not just trying to cover for someone", and the model's own "we will help the poor")
  const speech = t => /^(yes|no|none|tell you|tell the truth|say|admit|ask you|be|all|wager|warrant|grant|press you|believe|think|hope|wish|i|we|you)\b/i.test(t) ||
    /^(ask|know|find out|hear|learn|press|understand)\b.*\byour?\b/i.test(t);
  // The model's aim stands in only when the own words are too few, or name no one where it names someone and it is the same
  // plan ("find out what happened" → "find Wynflaed", run w12: they share a word). Taking it over unrelated own words made
  // up aims: "I want to know what you did with your fields" → "ask Aldred about crop protection".
  const mAim = r.aim?.trim().replace(/\.$/, '') || '', share = words(own).some(w => w.length > 3 && words(mAim).includes(w));
  const a = speech(own) || /^(i|we|you)\b/i.test(own) ? '' : own.split(/\s+/).length < 3 ? (m ? mAim : '') : !named(own) && named(mAim) && share ? mAim : own;
  // ...and says what or whom it's about: "give them that", "clear their names" became plotlines on the 40-day run (16 Oct):
  // an aim leaning on them / it / that with no villager named in it is the talk's, not a goal ("those wild hogs" is not)
  const vague = /\b(them|their|they|him|her|his|it)\b|\b(that|this|those|these)\b(?!\s+[a-z])/i.test(a) && !named(a);
  const aim = quoted && !vague && !speech(a) && a.split(/\s+/).length >= 3 && short(a) ? a.charAt(0).toLowerCase() + a.slice(1) : null;
  // a want is what their words show they'd like done, said as a plan or not: it adds to their resolve (MIND.wantGain).
  // It must name someone (then a verb and the name is enough: "punish Aldred")
  const w = (r.wants_done || '').trim().replace(/\.$/, ''), wNamed = named(w);
  const want = w.split(/\s+/).length >= 2 && w.split(/\s+/).length <= 10 && wNamed && !/^(yes|no|none|nothing|tell you|say|admit|ask you)\b/i.test(w) ? w.charAt(0).toLowerCase() + w.slice(1) : null;
  return { feeling, aim, want, group: !!(aim && r.needs_others), quote: r.plan_quote?.trim() || '', ...(opts.toward ? { toward: r.kind && !r.hurtful ? 'warmer' : r.hurtful && !r.kind ? 'cooler' : 'same' } : {}) };
}

// a villager takes up a goal: kept if stronger than the one they have; a group goal joins (or starts) a plotline
const TRIVIAL_OBJ = /\b(aware|knows?|told|informed|heard|learns?|understands?)\b.*\b(desire|wish|want|intention|request|plan|concern|feeling|need|hope)s?\b/i;
// (Uri, 22 Oct: "speaking to may be an aim": no longer refused; kept for tests and logs) an aim that is only a word with someone
export const TALK_ONLY = /^(go and |go to )?(speak|talk|have a word|chat|ask|tell|complain|mention it)\b(?!.*\b(into|to give|to stop|to pay|to leave|to return)\b)/i;   // ("talk Wulfric into giving grain" is a goal)
// (MIND.personal) whom to ask, and what each says they mean to do about what they hold
const PERSONAL = { type: 'object', properties: { aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['aim', 'needs_others'] };
// what a personal-goal ask is made of (personalLook), as plain strings, and the planner's prompt from them (unchanged from before)
export function personalFacts(sim, a, c) { const m = mindOf(sim, a.id), dd = sim.dispositions[a.id] || {};
  return { name: a.name, A: first(a), temperament: describeDisposition(dd), alignment: alignmentText(dd) || '', mood: m.mood?.kind || '', memory: m.memory.length ? memText(sim, m) : '',
    holds: c.label.replace(/\.$/, ''), people: sim.agents.filter(x => !x.gone && x.role !== 'child' && x.id !== a.id).map(x => x.name),
    story: storyOf(sim, a.id, c.id), seem: seemText(sim, a.id, c.id, 'it') }; }   // (heard.js: how they came to it, who seems to hold it too)
export function personalFrom(f) {
  return [{ role: 'user', content: `${f.name}, a villager of Ashwick. Temperament: ${f.temperament}.${f.alignment ? ' ' + f.alignment : ''}` +
    (f.mood ? ` Just now ${f.A} is ${f.mood}.` : '') + (f.memory ? `\nWhat has happened to ${f.A} lately: ${f.memory}` : '') +
    `\n${f.A} holds that ${f.holds}.\n\naim: being who ${f.A} is, what, if anything, does ${f.A} mean to do about it? 4 to 10 words, starting with a verb, ` +
    `naming whom it is about; or "none" if ${f.A} would let it be. needs_others: does it need several villagers together?` }]; }
export async function personalLook(sim, opts = {}) {
  const lens = lensOf(sim), asked = (sim.personalAsked ||= {}), cands = [];
  for (const a of sim.agents) {
    // (TALK.toTarget, talkevents.js) a talk step was aimed at them: asked about its news first, goal or no goal, whatever their
    // conviction (ASK-AT-THRESHOLD: being the one it was done to); their answer is theirs, and setGoal keeps the stronger goal
    const due = sim.personalDue?.[a.id]; if (due) delete sim.personalDue[a.id];
    const dc = due && !a.gone && a.role !== 'child' && sim.baseClaims.get(due.claim), dt = dc && !dc.gone && !asked[`${a.id}|${dc.id}`] && sim.topics.find(t => t.id === dc.topic);
    if (dt) { cands.push({ a, c: dc, t: dt, conviction: Math.max(MIND.nudgeConviction, lens.inst.view(a.id, dt.id).conviction || 0), drive: Infinity, due: true }); continue; }
    const goal = mindOf(sim, a.id).goal;
    if (a.gone || a.role === 'child' || goal && !MIND.personalBusy) continue;
    const d = sim.dispositions[a.id] || {}, mood = mindOf(sim, a.id).mood;
    for (const t of sim.topics) { if (t.open) continue;
      const v = lens.inst.view(a.id, t.id), c = v.dominant && sim.baseClaims.get(v.dominant);
      if (!c || c.doubt || c.dull || c.gone || c.plan || asked[`${a.id}|${c.id}`] || sim.goalOver?.[c.id]?.[a.id] != null) continue;
      // ASK-AT-THRESHOLD, flagged by Uri: held firmly and driven enough
      if (v.conviction < MIND.nudgeConviction || goal && (c.id === goal.from || v.conviction < (goal.strength ?? 0) + MIND.switchMargin)) continue;
      const drive = driveOf(v.conviction, d, mood); if (drive < MIND.nudgeDrive) continue;
      cands.push({ a, c, t, conviction: v.conviction, drive });
    } }
  cands.sort((x, y) => y.drive - x.drive);
  const out = [], seen = new Set(), todo = [];
  for (const x of cands) { if (todo.length >= MIND.personalAsk || seen.has(x.a.id)) continue; seen.add(x.a.id); todo.push(x); asked[`${x.a.id}|${x.c.id}`] = sim.t; }
  // (26 Oct, the aims test, tests/fair/PLAN.md) each ask's facts, put by personalFrom; recorded with the answer under --case-log
  const asks = todo.map(({ a, c }) => personalFacts(sim, a, c));
  const ap = AIM_PROMPTS[MIND.aimPrompt];   // (prompts-aims.js: r2 or s1, the tests' chosen prompts; null the old one)
  // (P4B.personal, 6 Nov: the 4B on the planner's jobs marked almost no aim as needing others, and nothing gathered) its own ask
  const p4 = !ap && P4B.on(MIND.planModel) && P4B.personal;
  const got = await Promise.all(asks.map(f => (opts.generate || generate)(ap ? ap(f) : p4 ? p4.compose(f) : personalFrom(f), { format: ap ? AIM_FORMAT : p4 ? p4.format : PERSONAL, temperature: 0, seed: opts.seed, model: MIND.planModel || undefined })))
    .then(rs => p4 ? rs.map(r => r && { ...r, needs_others: p4.group(r) }) : rs);
  if (sim.caseLog) asks.forEach((f, k) => sim.caseLog.push({ job: 'personal', t: sim.t, facts: f, answer: got[k] || null }));
  sim.personalCalls = (sim.personalCalls || 0) + todo.length;
  for (const [k, { a, c, t, conviction }] of todo.entries()) {
    // (6 Nov, runs/g6: the 4B wrote 34 aims as sentences, "she will burn Saethryth's books", "she seeks to burn the merchant books",
    // and the village told them so: "set about the plan to she will burn") the aim is the deed: a leading she/he will, seeks to... cut
    const r = got[k], aim = r?.aim?.trim().replace(/\.$/, '').replace(/^(?:she|he|they|i|we)\s+(?:will|would|shall|must|(?:means?|seeks?|plans?|wants?|intends?|aims?)\s+to)\s+/i, '')
      .replace(/^(?:she|he)\s+([a-z]+?)(?:(?<=sh|ch|x|ss|o)es|s)\b/i, '$1').replace(/^to\s+/i, '').replace(/^[A-Z][a-z]+\b/, w => sim.agents.some(o => first(o) === w) ? w : w.toLowerCase());   // (the run: "Confront Wulfric" became "see Confront Wulfric" in setGoal)
    if (!aim || /^none\b/i.test(aim) || VAGUE_AIM.test(aim) || aboutSelf(a, aim) || !grounded(sim, aim, { topic: t.id, claim: c.label })) continue;
    if (await setGoal(sim, a.id, { aim, group: !!r.needs_others, topic: t.id, from: c.id, strength: conviction, why: c.label, part: 'their own' })) {
      (sim.personalGoals ||= { solo: 0, group: 0 })[r.needs_others ? 'group' : 'solo']++;
      out.push({ who: a.id, goal: aim, own: true, group: !!r.needs_others });
    }
  }
  return out;
}
export async function setGoal(sim, id, g) {
  const m = mindOf(sim, id);
  // (m3: "Beorn is right to Godwin's land measured", "Osgyth is right to Beorn fed") an aim with no verb, a state wanted, is to see it so
  if (/^[A-Z]/.test(g.aim || '')) g = { ...g, aim: `see ${g.aim}` };
  // no courting someone of one's own sex (the user, 19 Oct: no same-sex relationships in this setting)
  if (g.match ? sexOf(sim.agents[g.match.a]) === sexOf(sim.agents[g.match.b]) : MATCH.test(g.aim) && sim.agents.some(o => o.id !== id && sexOf(o) === sexOf(sim.agents[id]) && new RegExp(`\\b${first(o)}\\b`).test(g.aim))) return false;
  if (m.goal && m.goal.aim !== g.aim && g.strength < m.goal.strength + (g.part || MIND.talkOverOwn && g.group && g.why === 'said it' && m.goal.part === 'their own' ? 0 : MIND.switchMargin)) return false;   // (won over in talk: no margin)
  // (MIND.talkOverOwn, a TEST for Uri's fork (a), 6 Nov: with B everyone holds an aim of their own, and a group aim said aloud in
  // talk lost to it by the margin, so no plot began in talk) a group aim said aloud takes no margin over an aim of one's own
  // a refresh keeps what the goal has been through (step, repeats, said): rebuilt bare every 6 hours, its repeat count
  // never reached the limit and Isolde asked Wat the same thing 6 times (run v21-seek-g)
  const same = m.goal?.aim === g.aim;
  if (!same && m.goal?.plot) leavePlot(sim, id, m.goal.plot, `took up: ${g.aim}`);
  m.goal = same ? { ...m.goal, ...g, t: m.goal.t, plot: m.goal.plot } : { ...g, t: sim.t, plot: null, step: null };
  if (!same) noteYield(sim, g.from);   // (a goal taken up from a story: it led somewhere, memes.js fatigue)
  if (!same) remember(sim, id, `On ${when(sim.t)} you resolved to ${g.aim}${g.why === 'said it' ? ', and said so' : ''}.`);
  if (g.group && !m.goal.plot) {
    sim.plots ||= [];
    let plot = g.joinPlot ? sim.plots.find(p => p.id === g.joinPlot) : g.from ? sim.plots.find(p => p.from === g.from && p.status !== 'over') : null;
    if (!plot) {   // a declared aim joins an open plotline that means the same thing (a stand against one only a stand against:
                   // "stand against Emma's plan to..." is close in words to Emma's plan itself)
      const open = sim.plots.filter(p => p.status !== 'over' && !!p.vs === !!g.vs);
      if (open.length) {
        const v = await embed([g.aim, ...open.map(p => p.aim)]);
        if (v) { const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b);
          // (mxbai, 21 Oct: 0.8 on nomic; 0.7 by tests/memes/retune.mjs on 266 real pairs, and only aims about the same people:
          // both models joined "clear Godwin's name" with "clear Beorn's name")
          const names = sim.agents.map(a => first(a)), named = t => names.filter(n => new RegExp(`\\b${n}\\b`).test(t)), mine = named(g.aim);
          const best = open.map((p, i) => [p, cos(v[0], v[i + 1])]).filter(([p]) => { const th = named(p.aim); return !mine.length && !th.length || th.some(n => mine.includes(n)); }).sort((a, b) => b[1] - a[1])[0];
          if (best && best[1] >= 0.7) plot = best[0]; }
      }
    }
    if (!plot) { plot = { id: `p${sim.plots.length + 1}`, aim: g.aim, from: g.from, topic: g.topic, members: {}, t: sim.t, status: 'forming', vs: g.vs ? g.vs.plot || true : undefined }; sim.plots.push(plot); }
    if (!plot.members[id]) {
      plot.members[id] = { part: Object.keys(plot.members).length ? (g.part || 'joined') : 'started it', t: sim.t };
      if (Object.keys(plot.members).length > 1) needPlan(sim, starterOf(plot), `${sim.agents[id].name} joined`);
    }
    m.goal.plot = plot.id;
    if (Object.keys(plot.members).length >= MIND.plotMin && plot.status === 'forming') plot.status = 'gathering';
  }
  // a new goal gets a first step: the plot's starter plans for the plot, a lone villager for themselves
  if (!same && (!m.goal.plot || sim.plots.find(p => p.id === m.goal.plot).members[id].part === 'started it')) needPlan(sim, id, 'new goal');
  sim.pushLog?.({ t: sim.t, kind: 'mind', ev: 'goal', who: id, aim: g.aim, plot: m.goal.plot });
  return true;
}

// ── every MIND.every minutes: moods and goals fade; strong threads grant goals to their surest believers
// the wronged and the angry act; the content and the loyal hold back
export const driveOf = (conviction, d, mood) => conviction * (0.5 + 0.5 * d.grievance) * (mood?.kind === 'angry' ? 1 + 0.5 * mood.strength : 1) * (1.2 - 0.4 * d.loyalty);
// how many setbacks (objectives lost, steps that got nowhere) a villager takes before giving a goal up: more for the
// wronged and the angry and those set hard on it, fewer for the anxious, the afraid and the grieving (the user's rule, 16 Oct)
// PLACEHOLDER weights
export function patienceOf(sim, id) {
  const d = sim.dispositions[id], m = mindOf(sim, id), g = m.goal, mood = m.mood;
  const moodF = !mood ? 1 : mood.kind === 'angry' ? 1 + 0.4 * mood.strength : mood.kind === 'afraid' ? 1 - 0.3 * mood.strength : 1 - 0.2 * mood.strength;
  const x = MIND.patience * (0.5 + (g?.strength ?? 0.5)) * (0.8 + 0.6 * d.grievance - 0.4 * d.neuroticism) * moodF;
  return Math.max(1, Math.min(6, Math.round(x)));
}
// what someone sure of a strong thread would want to come of it, asked once per thread: the outcome, not the first step
// (the aims used to come out as talk errands, "ask Wat Hale about iron taste": the prompt asked what they'd do, and forbade
// any charge the belief didn't name. Both dropped on the user's call, 16 Oct)
// (the examples of outcomes were dropped: run v24-ledger-a turned a belief about the stream into "find out who fouled the well",
// word for word from them)
const VAGUE_AIM = /^(clear up|clear|resolve|settle|address|handle|deal with|sort out|ease|calm|end|smooth over|put to rest|fix|mend)( the| their| our| this| that| any| all| some)? (\w+ )?(misunderstandings?|mix-ups?|muddle|quarrels?|arguments?|disagreements?|tensions?|issues?|matters?|problems?|things|disputes?|conflicts?|differences?|concerns?|troubles?|rumou?rs?|situation|air|confusion|bad blood)( (about|over|between|with|among|in) \S+( \S+)?)?( (publicly|openly|quietly|peacefully|for good|at last))?$/i;   // a tail of a name or two is still vague; "over the mill boundary" isn't
// the entity named in a text, by its name in code: the one named first (the "who" before the outcome, the object before the rest:
// "drive out the wild hogs from Aldred's fields"), the longer name where two start at once ("the lord's men" over "the lord");
// a villager also by their first name when only one villager has it ("Aldred" for "Aldred the smith")
export function namedIn(ents, text) {
  const firsts = ents.filter(n => /^[A-Z]/.test(n)).map(n => n.split(' ')[0]);
  const at = n => { const i = text.toLowerCase().indexOf(n.toLowerCase()); if (i >= 0) return i;
    const f = n.split(' ')[0]; if (!/^[A-Z]/.test(n) || firsts.filter(x => x === f).length > 1) return -1;
    const m = text.match(new RegExp(`\\b${f}\\b`)); return m ? m.index : -1; };
  return ents.map(n => [n, at(n)]).filter(([, i]) => i >= 0).sort((x, y) => x[1] - y[1] || y[0].length - x[0].length)[0]?.[0] ?? null;
}
// short keys for entities, one each and unique, from the words of the name that tell it apart (Uri, 22 Oct: key-value pairs,
// so no confusion): "Aldred the smith" → aldred_smith, "Aldred of the ash farm" → aldred_ash_farm, "the wild hogs" → wild_hogs,
// "the lord's men" → lord_men, "the traders from the east" → traders_east
export function entityKeys(ents) {
  const seen = {};
  return ents.map(n => { const k = n.toLowerCase().replace(/'s\b/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w && !['the', 'of', 'from', 'a', 'an', 'by'].includes(w)).join('_');
    seen[k] = (seen[k] || 0) + 1; return [seen[k] > 1 ? `${k}_${seen[k]}` : k, n]; });
}
export async function threadAim(label, opts = {}) {
  // MIND.aimWording 'change' (22 Oct): the old wording's first option, finding out the truth, came back for nearly every belief
  // ("The miller takes advantage of villagers", "The lord's men took grain") and was dropped as vague; this one asks what
  // they'd want changed and puts the truth last (tests/minds/aimwording.mjs)
  // MIND.aimWording 'entities' (Uri, 22 Oct: give entities a name in code and have the model use it; the examples list nerfs
  // the answer): no examples; who is one of the entities code knows (opts.entities), so the aim's target is known in code
  const ents = MIND.aimWording === 'entities' && opts.entities?.length ? opts.entities : null;
  const r = ents ? await generate([{ role: 'user', content: `In a medieval village, many people now believe: "${label}"\n\n` +
    `Some of them are sure enough to want something to come of it. What would they want to come of it?\n` +
    (MIND.aimWho === 'resolve' ? `who: whom or what it is about, by name, or "none". `
      : MIND.aimWho === 'keys' ? `People and things here, as key = name:\n${entityKeys(ents).map(([k, n]) => `${k} = ${n}`).join('\n')}\n` +
        `Write anyone or anything from this list as its key in square brackets, e.g. [${entityKeys(ents)[0][0]}]. who: the key of whom or what it is about, or "none". `
      : MIND.aimWho === 'named' ? `Call anyone or anything by its name in this list, if it is in the list: ${ents.join(', ')}. who: whom or what it is about, or "none". `
      : MIND.aimWho === 'blame' ? `who: whom or what the believers blame, or want changed, by the name in this list: ${ents.join(', ')}; "none" if it is no one in the list. `
      : `who: whom or what it is about, by the name in this list: ${ents.join(', ')}; or "none". `) +
    (MIND.aimWho === 'keys' ? `outcome: what the believers want, as they would put it, 4 to 10 words, starting with a verb.\n`
      : MIND.aimWho === 'resolve' ? `outcome: what the believers want, as they would put it, 4 to 10 words, starting with a verb and naming who it is about.\n`
      : `outcome: what the believers want, as they would put it, 4 to 10 words, starting with a verb and calling who it is about by that name.\n`) +
    `needs_others: does it need several villagers together?` }],
    // (MIND.aimWho 'named': who isn't forced from the list, the model only uses the names; code reads them back out (namedIn).
    // A forced pick never said "none": the harvest, the drought and a murdered cow went to "the village stores" or "the lord")
    { format: ['named', 'keys', 'resolve'].includes(MIND.aimWho) ? goalFormat() : { ...goalFormat(), properties: { ...goalFormat().properties, who: { type: 'string', enum: [...ents, 'none'] } } }, temperature: 0, seed: opts.seed, model: MIND.planModel || undefined })
  : MIND.aimWording === 'change' ? await generate([{ role: 'user', content: `In a medieval village, many people now believe: "${label}"\n\n` +
    `Some of them are sure enough to want something to come of it. What would they want changed?\n` +
    `who: the person or group it is about, by name, or "none". outcome: the change the believers want, as they would put it, 4 to 10 ` +
    `words, starting with a verb and naming who it is about (no "them" or "their": name them): someone made to answer for it, ` +
    `stopped or driven out, a wrong put right, a name cleared, the village warned, a danger or a pest got rid of, two people wed or ` +
    `kept apart. Finding out the truth only if nobody can say who is behind it.\n` +
    `needs_others: does it need several villagers together?` }], { format: goalFormat(), temperature: 0, seed: opts.seed, model: MIND.planModel || undefined })
  : await generate([{ role: 'user', content: `In a medieval village, many people now believe: "${label}"\n\n` +
    `Some of them are sure enough to want something to come of it. What outcome would they want?\n` +
    `who: the person or group it is about, by name, or "none". outcome: what the believers want to bring about, as they would put it, ` +
    `4 to 10 words, starting with a verb and naming who it is about (no "them" or "their": name them). It might be finding out the truth, ` +
    `someone made to answer for it, someone stopped or driven out, a wrong put right, a name cleared, the village warned, or a danger ` +
    `or a pest got rid of, or two people wed or kept apart. Only finding out the truth if the truth is really in doubt.\n` +
    `needs_others: does it need several villagers together?` }], { format: goalFormat(), temperature: 0, seed: opts.seed, model: MIND.planModel || undefined });   // once per thread: the bigger model
  if (!r?.outcome?.trim()) return null;
  // ('resolve': the entity found in code, from the model's own words: its who, then its outcome, then the belief itself)
  if (ents && MIND.aimWho === 'resolve') {   // (and the aim stays in the model's words: the who-rewriting below is skipped)
    const e = resolveEntity(opts.entityObjs || ents.map(n => ({ name: n, also: [] })), /^(none|no one|nobody)$/i.test(r.who?.trim() || '') ? '' : r.who, r.outcome, label);
    const aim = r.outcome.trim().replace(/\.$/, '').replace(/^to\s+/i, '');
    if (/^find out the truth$/i.test(aim) || VAGUE_AIM.test(aim)) return null;
    // (the aim in the model's words; its target added where the words don't name it: "lower his prices (the miller)")
    const { aim: said2, t } = aimWords(aim, e, opts.entityObjs || ents.map(n => ({ name: n, also: [] })));
    return { aim: said2, target: t?.name ?? null, targetId: t?.id ?? null, group: !!r.needs_others };
  }
  if (ents && MIND.aimWho === 'named') r.who = namedIn(ents, `${r.who || ''} ${r.outcome}`) ?? 'none';
  if (ents && MIND.aimWho === 'keys') {   // keys back to names; who is the key given, else the first key in the outcome
    const map = Object.fromEntries(entityKeys(ents)), key = x => map[String(x).replace(/[\[\]\s]/g, '').toLowerCase()];
    const first = (r.outcome.match(/\[([^\]]+)\]/) || [])[1];
    r.who = key(r.who) ?? (first && key(first)) ?? 'none';
    r.outcome = r.outcome.replace(/\[([^\]]+)\]/g, (m, k) => key(k) ?? k);
  }
  let aim = r.outcome.trim().replace(/\.$/, '').replace(/^to\s+/i, ''), who = r.who?.trim();
  if (!who || /^(none|no one|nobody)$/i.test(who)) who = null;
  // the model drops the subject ("driven out of the village", "be made to answer"): see who it's about made so
  if (who && /^(be |made |driven |stopped |brought |forced |punished |exposed |cast )/i.test(aim)) aim = `see ${who} ${aim.replace(/^be /i, '')}`;
  // "see them punished" with who = Piers → "see Piers punished"
  // ...and "clear his name" → "clear Giles Ashby's name"; an aim that still doesn't say who gets "about <who>" ("find out the truth")
  // (who is sometimes the whole belief: used only when it's a name or two; named means any of its words is in the aim)
  if (who && who.split(/\s+/).length > 3 && !ents) who = null;   // (an entity's name from the list is kept whatever its length)
  const names = who ? who.toLowerCase().split(/\s+/).filter(w => w.length > 2 && !['the', 'and'].includes(w)) : [];
  if (who && !names.some(w => aim.toLowerCase().includes(w.replace(/s$/, '')))) {
    const was = aim;
    aim = aim.replace(/\b(his|their)\b/i, `${who}'s`);
    if (aim === was) aim = aim.replace(/\b(them|him|her|she|he|they)\b/i, who);
    // ...unless it already names a villager ("find Piers' whereabouts" with who = Isolde became "... about Isolde Thatch", run v25)
    const namesSomeone = (opts.names || []).some(n => new RegExp(`\\b${n}\\b`).test(aim));
    // (and only to a bare aim: "drive out the wild hogs" got "about Osric Marsh", run w3)
    // (and only to one about knowing: "stop taking strangers" became "... about Aldred Cotter", run w13)
    if (aim === was && !namesSomeone && aim.split(/\s+/).length <= 3 && !/\babout\b/i.test(aim) && /^(find out|learn|discover|uncover|know|get to the bottom of|expose|reveal|tell)\b/i.test(aim)) aim = `${aim} about ${who}`;
  }
  // aims that say nothing: no goal from them ("confrontation resolved", "resolve the dispute", "find out the truth": run w2)
  // (also an outcome with nothing in it but a vague noun, "about" whoever: "clear up misunderstandings about Wynflaed",
  // run w8; or nothing but a pronoun: "give them that", run long-a; or one about them / their with no one named: "find out
  // their intentions", w10)
  if (/^(resolve|settle|address|handle|deal with|sort out) the (\w+ )?(issue|dispute|matter|problem|situation|question)$|^find out the truth$|^\w+(tion|ment|ness)\b/i.test(aim.trim()) ||
    VAGUE_AIM.test(aim.trim()) || (/\b(them|their|they|him|his|her)\b/i.test(aim) && !(opts.names || []).some(n => new RegExp(`\\b${n}\\b`).test(aim))) || /^\w+( \w+)? (them|him|her|it|that|this)( \w+)?$/i.test(aim.trim())) return null;
  // a verb starts lower case; a name doesn't ("aldous faces justice")
  if (!(opts.names || []).some(n => aim.startsWith(n))) aim = aim.charAt(0).toLowerCase() + aim.slice(1);
  return { aim, target: who, group: !!r.needs_others };
}
const GOAL = { type: 'object', properties: { who: { type: 'string' }, outcome: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['who', 'outcome', 'needs_others'] };
const goalFormat = () => GOAL;   // (the belief's kind, asked first until 26 Oct, fed factions only: gone with them)
export async function updateMinds(sim, opts = {}) {
  if (!MIND.on) return [];
  const k = MIND.every / 1440;
  for (const [id, m] of Object.entries(sim.mind || {})) {
    if (m.mood && (m.mood.strength *= MIND.moodFade ** k) < 0.15) m.mood = null;
    // (ended, not dropped: dropped, its plotline never heard of it)
    // (a goal being pursued, with a step taken in the last staleDays, doesn't fade: given up only past patience. Uri, 19 Oct: good
    // aims were fading too fast)
    const pursued = m.goal?.step?.t != null && sim.t - m.goal.step.t < MIND.staleDays * 1440;
    if (m.goal && !pursued && (m.goal.strength *= MIND.goalFade ** k) < MIND.goalFloor) endGoal(sim, +id, 'it faded', false, opts.cat, { passOn: true });
  }
  // (dreams.js) at midnight, those whose day left new memories dream what they want from life
  const dreams = sim.t % 1440 === 0 ? await dreamNight(sim, opts) : [];
  const lens = lensOf(sim), snap = sim.history.at(-1)?.snap?.[lens.def.id] || {};
  sim.threadGoals ||= {};
  const granted = [];
  sim.nudges = {};   // (looked at afresh: a belief no longer held nudges no one)
  // (22 Oct: where believers drop out on the way to a nudge, counted per look for --timing: sim.nudgeGates)
  const gate = k => { (sim.nudgeGates ||= {})[k] = (sim.nudgeGates[k] || 0) + 1; };
  // (memetics, 19 Oct: a meme family's believers on a question count together, under its root meme; p3's steward story was
  // spread over versions none of which reached the bar)
  // (Uri, 25 Oct: lineage + stance) one side of one story counts together, under the version most hold on this question
  const famOf = id => branchOf(opts.cat || sim.cat, id);
  if (MIND.personal) granted.push(...await personalLook(sim, opts));
  else for (const t of sim.topics.filter(t => !t.open)) for (const [cid, share] of Object.values(Object.entries(snap[t.id]?.dom || {})
      .reduce((m, [id, x]) => { const f = famOf(id), g = (m[f] ||= [id, 0, 0]); g[1] += x; if (x > g[2]) { g[0] = id; g[2] = x; } return m; }, {})).map(([id, s]) => [id, s])) {
    const c = sim.baseClaims.get(cid);
    if (!c || c.doubt || c.dull || c.gone || c.plan) continue;
    if (share < hotShareOf(sim, cid) * MIND.nudgeShare / MIND.hotShare) { gate('belief: too few hold it'); continue; }
    gate('belief: held widely enough');
    // one aim per thread, asked once: what someone who believes this would want done
    if (!(cid in sim.threadGoals)) {
      const ents = entitiesOf(sim);
      const g0 = await threadAim(c.label, { ...opts, names: sim.agents.map(first), entities: ents.map(e => e.name), entityObjs: ents });
      if (g0?.target) g0.targetId = ents.find(e => e.name === g0.target)?.id ?? null;   // (the entity in code, with aimWording 'entities')
      // (the same grounding as a plan said aloud: "prove himself superior" names no one and became p3's only plotline)
      const sev = (opts.cat || sim.cat)?.entries?.get(cid)?.severity, mild = sev != null && sev < MIND.aimSeverity;
      if (g0 && mild) (sim.unactionable ||= []).push({ t: sim.t, from: cid, aim: g0.aim, reason: `too mild (${sev.toFixed(2)})` });
      const g = g0 && !mild && grounded(sim, g0.aim, { topic: t.id, claim: c.label }) ? g0 : null;
      if (g0 && !mild && !g) (sim.unactionable ||= []).push({ t: sim.t, from: cid, aim: g0.aim, reason: 'not about anyone or the matter' });
      const ok = g && await actionable(g.aim, { ...opts, sim });
      if (g && !ok.ok) (sim.unactionable ||= []).push({ t: sim.t, from: cid, aim: g.aim, reason: ok.reason });
      sim.threadGoals[cid] = g && ok.ok ? g : null;
    }
    const g = sim.threadGoals[cid];
    if (!g) { gate('belief: no actionable aim'); continue; }
    // (the user, 19 Oct: goals are not handed out) a sure, driven believer is only nudged: what someone who thinks so might
    // want done goes into their prompt (mindText); a goal forms if they say they mean to (hearMinds)
    for (const a of sim.agents) {
      if (a.role === 'child' || mindOf(sim, a.id).goal) continue;
      const v = lens.inst.view(a.id, t.id), d = sim.dispositions[a.id], mood = mindOf(sim, a.id).mood;
      if (!v.dominant || famOf(v.dominant) !== famOf(cid) && v.dominant !== cid) continue;
      if (v.conviction < MIND.nudgeConviction) { gate('believer: not sure enough'); continue; }
      if (g.target && new RegExp(`\\b${first(a)}\\b`, 'i').test(g.target)) continue;   // (not a goal against themselves)
      if (aboutSelf(a, g.aim)) continue;
      if (sim.goalOver?.[cid]?.[a.id] != null) continue;   // they've been through it already
      const drive = driveOf(v.conviction, d, mood);
      if (drive < MIND.nudgeDrive) { gate('believer: not driven enough'); continue; }
      gate('believer: nudged');
      const n = (sim.nudges ||= {})[a.id];
      if (!n || n.drive < drive) { sim.nudges[a.id] = { aim: g.aim, why: c.label, from: cid, topic: t.id, group: g.group, drive, t: sim.t }; granted.push({ who: a.id, nudged: g.aim }); }
    }
  }
  granted.push(...dreams.map(d => ({ who: d.who, dream: d })));
  await resolveLook(sim, granted);
  if (MEME.on) await chargeLook(sim, opts.cat || sim.cat);   // (plans' and memes' charge: memes.js)
  if (MIND.news) granted.push(...(await reactToNews(sim)));
  granted.push(...(await planLook(sim, opts)));
  return granted;
}

// ── can a goal be pursued with what villagers can do now? Asked of the planner model once, when the goal forms
// (the user's rule, 16 Oct: "if so let it ride"). Run v21-seek-c spent its four days on "talk less with trader about Piers".
// TENTATIVE (Uri, 19 Oct: flag this quality bar as tentative). (19 Oct, Uri: the quality bar for an aim is that it's actionable; on: junk aims like "go get some work done" became a
// plotline others joined on w22.) Two steps, as Uri set them out:
//  1. code: the aim must name a villager, a household or a creature ("get some work done" names none: out, no call)
//  2. the model fills in blanks, it doesn't judge: whom they'd go to first (from the real list) and what would change;
//     code judges the answer: someone real, and a change in words of its own. The moves listed are the sim's real ones.
// Scored on real aims from w20-w22: tests/minds/actionable.mjs. Asked once per aim (cached)
const plainMove = t => t.replace(/\{person\}/g, 'someone').replace(/\{kind\}/g, 'a kind of beast').replace(/\{about\}/g, 'a matter').replace(/\{place\}/g, 'a place');
// everything a belief or an aim can be about, each with one name in code, as it stands now (Uri, 22 Oct): the living adults,
// their households, the offices someone holds, the creatures about, and the setting's own groups and places
// (scenario.entities). [{ id, name }]; the model is asked to use the name, and code reads the id back
export function entitiesOf(sim) {
  const live = sim.agents.filter(a => !a.gone && a.id !== 'player');   // (children too; Wilfrith the stranger is a villager here)
  const firsts = live.map(a => a.name.split(' ')[0]), unique = f => firsts.filter(x => x === f).length === 1;
  const OFFICE = ['lord', 'steward', 'priest', 'smith', 'tavernkeeper', 'reeve'];
  return [...live.map(a => { const f = a.name.split(' ')[0];
      return { id: `a${a.id}`, name: a.name, also: [...(unique(f) ? [f] : []), ...(OFFICE.includes(a.role) && live.filter(b => b.role === a.role).length === 1 ? [`the ${a.role}`, a.role === 'smith' ? 'blacksmith' : a.role === 'tavernkeeper' ? 'alewife' : a.role] : [])] }; }),
    ...[...new Set(live.map(a => a.family).filter(Boolean))].map(h => ({ id: `h:${h}`, name: `the ${h} household`, also: [`${h} household`, `the ${h}s`] })),
    ...(MIND.targets?.(sim) || []).map(t => ({ id: `c:${t}`, name: t, also: MIND.targetAlso?.(t) || [] })),
    ...(sim.scenario?.entities || []).map(e => typeof e === 'string' ? { id: `s:${e}`, name: e, also: [] } : { id: `s:${e.name}`, name: e.name, also: e.also || [] })];
}
// a claim's target, as it's born: the entity its words are about, by id (Uri's plan of 22 Oct); kept on the claim and its catalogue entry, null if it names none
export function tagTarget(sim, e) {
  const t = resolveEntity(entitiesOf(sim), e.label), c = sim.baseClaims.get(e.id);
  e.target = t?.id ?? null; if (c) c.target = e.target;
  return t;
}
// the entity a text is about, by its names in code (entitiesOf): whole names only, the one named first, the longer name where two
// start at once ("the lord's men" over "the lord"), an owner only if nothing else is named. texts: tried in order (the model's
// "who", its outcome, then the belief itself); null if none
// threadAim's aim in words the planner reads right: the model's outcome, with its target (e, found from its who) when the words
// don't name it, or what the words do name instead (tests/minds/aimwords.mjs)
export function aimWords(aim, e, objs) {
  // (the outcome naming someone or something else is what it acts on: "punish the wild hogs" is at the hogs, not at Aldred whose
  // strip they rooted up; with "(Aldred the smith)" after it the planner sent Edric to confront Aldred four times, plan-s13)
  // (a name the model wrote in lower case, "wilfrith should be punished", is still a name: the bracket after it doubled it)
  const firstNames = new Set(objs.map(o => o.name.split(' ')[0]));
  let said = aim.charAt(0).toLowerCase() + aim.slice(1);
  said = said.replace(/^([a-z][\w']*)/, w => firstNames.has(w[0].toUpperCase() + w.slice(1)) ? w[0].toUpperCase() + w.slice(1) : w);
  const named = e && resolveEntity([e], said);
  // (not one it is done for: "increase support for Aldred", "justice for Edric")
  const other = !named && resolveEntity(objs, said.replace(/\bfor\s+[A-Z][\w']*(\s+(of|the)?\s*[\w']+)*/, '')), t = other || e;
  // (an aim with no one in it, "should be dismissed (Ceolwulf the steward)", read as "Wulfhere's plan to should be dismissed":
  // with its one named, as a want) "see Ceolwulf the steward dismissed", "get Godwin the priest to regulate salt"
  // (and one that is a sentence about them, "Beorn should confess", "Dunstan faces consequences", as a want too)
  const want = (who, m) => m[3] && !m[2] ? `see ${who} ${m[4]}` : `get ${who}${m[2] ? ' not' : ''} to ${m[3] ? 'be ' : ''}${m[4]}`;
  const bare = t && !named && !other && said.match(/^(should|must|ought to)( not)?( be)? (.+)$/);
  const lead = said.match(/^([A-Z][\w']*) (should|must|ought to)( not)?( be)? (.+)$/), be = said.match(/^([A-Z][\w']*) be (.+)$/);
  const does = said.match(/^([A-Z][\w']*) (\w+?)(ies|es|s) (.+)$/), IRR = { has: 'have', does: 'do', goes: 'go', is: 'be' };
  const base = (v, end) => end === 'ies' ? v + 'y' : end === 'es' && /(ss|sh|ch|x|o)$/.test(v) ? v : v + (end === 'es' ? 'e' : '');
  const firstNamed = m => m && firstNames.has(m[1]);
  // (L7: "suffers less (Hild the alewife)", 139 times, the run's biggest plot; "closes the alehouse", "seeks grain") the sentence
  // about them with their name left out, as a want: "see Hild the alewife suffer less" (not "address", "discuss": verbs in ss)
  // (nor a plural noun that is the sentence's subject: "accusations clarified", "fields need protection")
  const headless = t && !named && !other && !/^\w*(ss|us|is)\b/.test(said) && !/^\w+ (\w+ed|need|are|were|have|remain|go|get)\b/.test(said) && said.match(/^([a-z]+?)(ies|es|s) (.+)$/);
  const wanted = bare ? want(t.name, bare) : firstNamed(lead) ? want(lead[1], [null, null, lead[3], lead[4], lead[5]])
    : firstNamed(be) ? `see ${be[1]} ${be[2]}` : firstNamed(does) && !/^(is|was|has)$/.test(does[2] + does[3]) ? `see ${does[1]} ${IRR[does[2] + does[3]] || base(does[2], does[3])} ${does[4]}`
    : headless ? `see ${t.name} ${IRR[headless[1] + headless[2]] || base(headless[1], headless[2])} ${headless[3]}` : null;
  return { aim: wanted || (t && !named && !other ? `${said} (${t.name})` : said), t };
}

export function resolveEntity(ents, ...texts) {
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const text of texts.filter(Boolean)) {
    const hits = ents.flatMap(e => [e.name, ...(e.also || [])].map(n => { const m = text.match(new RegExp(`(^|[^A-Za-z'])${esc(n)}(?![A-Za-z])`, /^[A-Z]/.test(n) ? '' : 'i'));
      return m ? { e, at: m.index + m[1].length, len: n.length, owner: text.slice(m.index + m[0].length).startsWith("'s") } : null; })).filter(Boolean);
    // (an owner, "Wulfhere's steward", "Aldred's cart", only when nothing else is named)
    const best = hits.sort((x, y) => x.owner - y.owner || x.at - y.at || y.len - x.len)[0];
    if (best) return best.e;
  }
  return null;
}
// what an aim may name: villagers' first names, households, the kinds of creature about (MIND.targets: "the wild hogs" → hog/hogs)
export function namesIn(sim, aim) {
  const people = sim.agents.filter(a => !a.gone).map(a => a.name.split(' ')[0]), houses = [...new Set(sim.agents.map(a => a.family).filter(Boolean))];
  const kinds = ((MIND.creatureTargets || MIND.targets)?.(sim) || []).map(t => t.replace(/^the /, '').split(' ').at(-1).replace(/s$/, ''));
  const ent = resolveEntity(entitiesOf(sim), aim);   // (and anything else named in code: the bandits, the miller)
  return [...(ent ? [ent.name] : []), ...people.filter(n => new RegExp(`\\b${n}\\b`).test(aim)), ...houses.filter(f => new RegExp(`\\b${f}s?\\b`).test(aim)),
    ...kinds.filter(k => new RegExp(`\\b${k}s?\\b`, 'i').test(aim))];
}
export const actPrompt = (sim, aim) => {
  const { done, ...talk } = MOVES, deeds = Object.entries(DEEDS).filter(([, d]) => !d.who).map(([, d]) => plainMove(d.text));
  const lordOnly = Object.entries(DEEDS).filter(([, d]) => d.who).map(([, d]) => plainMove(d.text));
  return [{ role: 'user', content: `In a medieval village, a villager wants this to come about: "${aim}".\n\n` +
    `What villagers can do: ${[...Object.values(talk).map(plainMove), ...deeds].join('; ')}.` + (lordOnly.length ? ` The lord alone may also ${lordOnly.join('; ')}.` : '') + `\n\n` +
    `Some aims, and how they'd begin:\n` +
    oe(`- "make Wat pay back the grain he took": go first to Wat; what would change: Wat returns the grain to the store.\n`) +   // (examples in the village's names)
    `- "drive the foxes from the hen yard": go first to the foxes; what would change: the hens are safe.\n` +
    `- "sort things out": go first to no one; what would change: nothing clear.\n` +
    `- "keep my head down": go first to no one; what would change: nothing clear.\n\n` +
    `go_first_to: who they would go to first for this aim. what_would_change: what would be different in the village if it came about, in a few words, or "nothing clear".` }];
};
const ACT = sim => ({ type: 'object', properties: {
  go_first_to: { type: 'string', enum: [...new Set([...sim.agents.filter(a => !a.gone && a.role !== 'child').map(a => a.name), ...(MIND.targets?.(sim) || []), 'no one'])] },
  what_would_change: { type: 'string' } }, required: ['go_first_to', 'what_would_change'] });
const actSeen = new Map();
export async function actionable(aim, opts = {}) {
  if (!MIND.actionable) return { ok: true };
  const sim = opts.sim;
  if (sim && !namesIn(sim, aim).length) return { ok: false, reason: 'names no villager, household or creature' };
  if (actSeen.has(aim)) return actSeen.get(aim);
  if (!sim) return { ok: true };
  const r = await generate(actPrompt(sim, aim), { format: ACT(sim), temperature: 0, seed: opts.seed, model: MIND.planModel || undefined });
  if (!r) return { ok: true, reason: 'no answer' };   // (the model failing doesn't hold an aim back)
  const change = (r.what_would_change || '').trim();
  const ok = r.go_first_to !== 'no one' && change.split(/\s+/).length >= 2 && !/nothing clear|^(nothing|unclear|unknown|none)\b/i.test(change);
  const out = { ok, reason: `${r.go_first_to} → ${change}` };
  actSeen.set(aim, out);
  return out;
}

// ── steps: planned by the bigger model, only when something changed
// what happened that a coasting goal is planned again for: someone joined, agreed or broke away, a new lead, a new goal
const EVENT = /joined|agreed|took the lead|broke away|new goal|told them what to do|went with/;
// a goal coasts (MIND.viable) when it has little support, got nowhere at its last plans, and nothing has happened since; the
// player's stories, a large plot and the hungry always plan
export function coasts(sim, id, why) {
  const g = mindOf(sim, id).goal; if (!g || EVENT.test(why) || (g.flat || 0) < MIND.viableAfter) return false;
  const plot = g.plot && sim.plots?.find(p => p.id === g.plot);
  if ((plot ? Object.keys(plot.members).length : 1) >= MIND.viableSupport) return false;
  if (g.from != null && famAttention(sim, g.from) > 0) return false;
  if (planCharge(sim, plot, g) >= MIND.viableCharge) return false;
  return !sim.foodUrgent?.(id);
}
function needPlan(sim, id, why) { if (!sim.agents[id]?.gone && !sim.agents[id]?.leaving) (sim.planQueue ||= new Map()).set(id, why); }   // (the gone don't plan: w14, Hild planned on after she was driven out)

const MOVES = {
  convince: 'talk {person} into joining you',
  ask: 'ask {person} what they know about {about}',
  confront: 'confront {person} about {about}',
  tell: 'tell {person}, who has authority, about {about}',
  question: 'question {person} hard about {about}, to get out what they hide',
  // (Uri, 23 Oct: "the members need to hear organically. one of the leader's steps can be relaying the orders") a leader's only:
  // they go and tell one who follows them what to do, in a talk; the one told hears it and plans for themself
  order: 'go to {person}, who follows your lead, and tell them what to do: {about}',
  done: 'stop: your aim is met, or you have done all that talking can do',
};
// not offered yet: they need moves the sim can't make (all 12 plans on run v21-seek-c were "watch", and went stale)
//   watch: 'watch {person} or {place} at a time, to find something out',  meet: 'call those with you to meet at {place}',
const TALK_MOVES = new Set(['convince', 'ask', 'confront', 'tell', 'question', 'order']);
// ── deeds (world version): moves that aren't talk, registered by a world module (world/world.js) as data:
//   DEEDS[name] = { text: 'what it is, with {person} / {kind} / {about}', target: 'person' | 'kind', begin(sim, id, step) }
// The planner offers them beside the talk moves; MIND.targets(sim) adds what can be named besides villagers (a kind of
// creature: "the wild hogs"). The world carries a deed out and reports back with deedDone().
export const DEEDS = {};
// (a deed at a kind names what's there: "hunt {person}" read as hunting a villager, and the planner never chose it)
export const movesNow = (sim, id) => { const { done, order, ...rest } = MOVES, kinds = (sim && (MIND.creatureTargets || MIND.targets)?.(sim)) || [];   // (id: a deed only some may do, lord.js decree)
  const bodies = (sim && MIND.bodyTargets?.(sim)) || [];   // (world.js: bodies lying about, 14 Dec)
  const talk = leads(sim, id) ? { ...rest, order } : rest;   // (order: only one leading a group with someone in it)
  // (deeds first: listed after the talk moves, Qwen took "convince" every time, tests 16 Oct)
  return { ...Object.fromEntries(Object.entries(DEEDS).filter(([, d]) => (d.target !== 'kind' || kinds.length) && (d.target !== 'body' || bodies.length) && (!d.who || (id != null && d.who(sim, id))))
    .map(([k, d]) => [k, (d.target === 'kind' ? d.text.replace('{kind}', `${kinds.join(' or ')} (person: ${kinds.join(' / ')})`)
      : d.target === 'body' ? d.text.replace('{body}', `${bodies.join(' or ')} (person: ${bodies.join(' / ')})`) : d.text) + (d.urgent?.(sim, id) ? ` (${d.urgent(sim, id)})` : '')])), ...talk, done }; };   // (urgent: food.js, the hungry)
const PLACES = ['the alehouse', 'the chapel', 'the hall', 'the smithy', 'the old well', 'the mill', 'the low fields', 'the eastern road', 'home'];
// who has left the village for good: run w14, the plotters drove Hild out and went on planning to drive her out, and the
// outcome check never saw that "stop Hild's interference" had come about
const goneText = sim => sim.agents.filter(x => x.gone && x.role !== 'child').map(x => `${x.name} (${x.gone}, ${ago(x.goneAt, sim.t)})`).join('; ');
// why they want it, in words: the reason the goal came with (a nudge's: "Your household has no grain left"), never a code
// ("came to it", "said it": 22 Oct prompts printed them as what people were saying)
const CODES = /^(came to it|said it|came to be (for|against) it)$/;
const whyText = g => [g.because, g.why].find(x => x && !CODES.test(x)) || '';
export function planPrompt(sim, id) {
  if (MIND.planFree) return planFreePrompt(sim, id);
  const a = sim.agents[id], m = mindOf(sim, id), g = m.goal;
  const plot = g.plot && sim.plots.find(p => p.id === g.plot);
  const lens = lensOf(sim), names = i => sim.agents[i].name;
  const adults = sim.agents.filter(x => !x.gone && x.role !== 'child' && x.id !== id);
  const withMe = plot ? Object.keys(plot.members).map(Number).filter(i => i !== id) : [];
  const v = g.topic ? lens.inst.view(id, g.topic) : null;
  // (Uri, 26 Oct: learned, not known) who seems to hold as they do, and who otherwise: from what each told them (heard.js)
  const held = g.from ?? v?.dominant, ids = new Set(adults.map(x => x.id));
  const same = held != null ? seemWith(sim, id, held).filter(x => ids.has(x.id) && !withMe.includes(x.id)).map(x => names(x.id)) : [];
  const other = held != null ? seemAgainst(sim, id, held).filter(x => ids.has(x.id)).map(x => names(x.id)) : [];
  const refused = plot ? Object.entries(plot.refused || {}).map(([i]) => names(+i)) : [];
  const asked = Object.entries(m.asked || {}).filter(([, t]) => sim.t - t < 1440).map(([i]) => names(+i));
  const people = adults.map(x => `${x.name} (${x.role === 'farmer' ? 'farmer' : x.role})`).join('; ');
  return [{ role: 'user', content: `You are ${a.name}, ${a.role === 'farmer' ? 'a farmer' : `the village ${a.role}`}, in the village of Ashwick.${alignmentText(sim.dispositions[id]) ? ' ' + alignmentText(sim.dispositions[id]) : ''}${sanityText(sim, a) ? ' ' + sanityText(sim, a) : ''}\n` +
    `What you want to come about: ${g.aim}.` + (whyText(g) ? ` Why: ${whyText(g)}.` : '') + '\n' +
    (g.objective ? `What you are working toward now: ${g.objective}.\n` : '') +
    (withMe.length ? `With you: ${withMe.map(names).join(', ')}.\n` : '') +
    (same.length ? `Seem to think as you do, but not with you yet: ${same.join(', ')}.\n` : '') +
    (refused.length ? `Refused to join: ${refused.join(', ')}.\n` : '') +
    (plot && Object.keys(plot.doubts || {}).length ? `With you but doubting how you go about it: ${Object.keys(plot.doubts).map(i => names(+i)).join(', ')}.\n` : '') +
    (asked.length ? `Asked lately, no answer yet (leave them a while): ${asked.join(', ')}.\n` : '') +
    (other.length ? `Seem to think otherwise: ${other.join(', ')}.\n` : '') +
    (ambitionText(sim, a) ? `${ambitionText(sim, a)}\n` : '') +   // (dreams.js)
    (m.memory.length ? `What has happened so far: ${memText(sim, m)}\n` : '') +
    ((m.moves || []).slice(-2).length === 2 && m.moves.at(-1) === m.moves.at(-2) ? `Your last two steps were both "${m.moves.at(-1)}": unless it is plainly working, try another way.\n` : '') +
    (knownText(sim, id) ? `What else you know has happened: ${knownText(sim, id)}.\n` : '') +
    (sim.foodText ? `${sim.foodText(a, true)}\n` : '') + (hungry(sim, id) && sim.foodPublic ? `${sim.foodPublic()}\n` : '') +   // (f1: the planner never saw the house's grain, and no food deed was ever chosen)
    (sim.authText?.(a) ? `${sim.authText(a)}\n` : '') +   // (a grudge for a threat: authority.js)
    `Villagers: ${people}.\n` + (youHere(sim) ? `Also in Ashwick: ${YOU_NAME}, not of the village.\n` : '') + (goneText(sim) ? `No longer in Ashwick: ${goneText(sim)}.\n` : '') + '\n' +
    // (alone only: with the push at fewer than 3, the planner chose "convince" every time, even with a deed to hand)
    (g.group && withMe.length < 1 ? `This needs others, and you have no one with you: ` +
      `unless something more pressing has happened, your next step is to convince someone to join you` +
      (same.length ? `, best one of those who seem to think as you do` : `, someone who isn't against you and hasn't refused`) + ` (not someone already with you).\n` : '') +
    (Object.keys(DEEDS).length ? `Talk is not the only way: when talking has done what it can, or the matter is a deed, not a word, choose a deed.\n` : '') +
    `Choose your next step, one of:\n${Object.entries(movesNow(sim, id)).map(([k, t]) => `- ${k}: ${t}`).join('\n')}\n` +
    `person: who or what it is aimed at (a name from the villagers${youHere(sim) ? `, or ${YOU_NAME}` : ''}${(MIND.targets?.(sim) || []).length ? `, or one of: ${MIND.targets(sim).join(', ')}` : ''}, or "none"); the move must be the one the step is: ` +
    `if the step is a hunt, the move is hunt; place: where, if it matters; about: what it is about, in a few words that can follow the word "about" (a thing or a matter, not a verb); ` +
    oe(`step: the step in at most 12 words, as you'd put it to yourself ("get Simon to stand with me at the reeve's door").`) }];   // (the example in the village's names: a model copies names)
}
// ── the free planner (MIND.planFree). It is told what it is: the planning step of a simulation, not a villager talking; what
// they do must be a thing Ashwick can play out, as the village is described to it; and nothing else is listed. A plot's starter
// is told plainly that they lead it, who is in it, and that they may give each of them an order, or act against anyone.
// (Uri, 23 Oct: "optimize the prompt to make sense to 7b") short labelled parts, the village first and the task last, one reason
// before the action, a leader's orders as a list of {who, action}
const TONES = ['gently', '', 'firmly', 'in anger'], HOW = ['gently', 'plainly', 'firmly', 'in anger'];
// those who follow a leader that the leader's words name for this step, about and not doubting the lead
function companions(sim, id, text) {
  const g = mindOf(sim, id).goal, plot = g?.plot && sim.plots.find(p => p.id === g.plot);
  if (!plot || starterOf(plot) !== id) return [];
  return Object.keys(plot.members).map(Number).filter(k => k !== id && !sim.agents[k].gone && !sim.agents[k].act && !plot.doubts?.[k]
    && new RegExp(`\\b${first(sim.agents[k])}\\b`).test(text));
}
// how a step is done, as said to those it's done to: " in anger, with Oswin and Eadburh behind them" ('' for a plain step alone)
export function stepManner(sim, st) {
  const tone = TONES[st?.heat ?? 1], w = (st?.with || []).filter(k => !sim.agents[k]?.gone).map(k => first(sim.agents[k]));
  return (tone ? ` ${tone}` : '') + (w.length ? `, with ${w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}` : w[0]} behind them` : '');
}
// what stands in the way of the goal, as far as they know (Uri: "tell it what counterplots or obstacles exist in neutral terms, as
// long as the character knows this"): the one it's aimed at, their office and the powers they hold, their household (all of it
// in plain sight), and a group against the plan, if word of it has reached them (they've heard its question talked of)
function obstaclesText(sim, id) {
  const g = mindOf(sim, id).goal, out = [];
  const t = resolveEntity(entitiesOf(sim), g.target, g.aim), x = t?.id?.startsWith('a') && sim.agents[+t.id.slice(1)];
  if (x && x.id !== id && !x.gone) {
    const powers = sim.powersHeld?.(x.id) || [];   // (authority.js)
    const house = sim.agents.filter(o => !o.gone && o.id !== x.id && o.role !== 'child' && o.family && o.family === x.family).map(o => o.name);
    out.push(`${x.name}${['farmer', 'child'].includes(x.role) || new RegExp(`\\b${x.role}\\b`, 'i').test(x.name) ? '' : `, the ${x.role}`}${powers.length ? `, who holds ${powers.join(' and ')}` : ''}${house.length ? `; of their household: ${house.join(', ')}` : ''}`);
  }
  const mine = g.plot, lens = lensOf(sim);
  for (const p of (sim.plots || []).filter(p => p.status !== 'over' && mine && p.vs === mine)) {
    const heard = p.members[id] || (p.topic && lens.inst.view(id, p.topic)?.held?.length) || (p.q?.join && lens.inst.view(id, p.q.join)?.held?.length);
    if (heard) out.push(`a group led by ${sim.agents[starterOf(p)].name} stands against your plan (${Object.keys(p.members).map(k => first(sim.agents[+k])).join(', ')})`);
  }
  return out.join('; ');
}
export function planFreeFacts(sim, id) {
  const a = sim.agents[id], m = mindOf(sim, id), g = m.goal, plot = g.plot && sim.plots.find(p => p.id === g.plot);
  const lens = lensOf(sim), names = i => sim.agents[i].name, lead = plot && starterOf(plot) === id, A = first(a);
  const adults = sim.agents.filter(x => !x.gone && x.role !== 'child' && x.id !== id);
  const withMe = plot ? Object.keys(plot.members).map(Number).filter(i => i !== id && !sim.agents[i].gone) : [];
  const v = g.topic ? lens.inst.view(id, g.topic) : null;
  // (Uri, 26 Oct: learned, not known) who seems to hold as they do, and who otherwise: from what each told them (heard.js)
  const held = g.from ?? v?.dominant, ids = new Set(adults.map(x => x.id));
  const same = held != null ? seemWith(sim, id, held).filter(x => ids.has(x.id) && !withMe.includes(x.id)).map(x => names(x.id)) : [];
  const other = held != null ? seemAgainst(sim, id, held).filter(x => ids.has(x.id)).map(x => names(x.id)) : [];
  const refused = plot ? Object.keys(plot.refused || {}).map(i => names(+i)) : [], doubt = plot ? Object.keys(plot.doubts || {}).map(i => names(+i)) : [];
  const asked = Object.entries(m.asked || {}).filter(([, t]) => sim.t - t < 1440).map(([i]) => names(+i));
  const member = i => `${names(i)}${doubt.includes(names(i)) ? ' (doubts how you go about it)' : ''}`;
  const nature = [alignmentText(sim.dispositions[id]), sanityText(sim, a)].filter(Boolean).join(' ');
  const mine = (m.moves || []).slice(-2), kinds = (MIND.creatureTargets || MIND.targets)?.(sim) || [], bodies = (sim.bodies || []).filter(b => !b.hidden || b.hidden === id);
  const L = [];   // [label, value], in order; empty values are left out when put
  const line = (k, x) => (L.push([k, x || '']), '');
  line('Nature', nature); line('Temperament', describeDisposition(sim.dispositions[id] || {}));
  line('Mood', m.mood && m.mood.strength >= 0.3 ? `${m.mood.strength > 0.7 ? 'deeply ' : ''}${m.mood.kind}` : '');
  line(lead ? 'Leads a group that wants' : 'Wants', g.aim); line('Why', whyText(g)); line('Working toward now', g.objective);
  if (lead) line('The group, who follow your lead', withMe.map(member).join('; '));
  else if (plot && withMe.length) { line(`In a group led by ${names(starterOf(plot))}, with`, withMe.filter(i => i !== starterOf(plot)).map(names).join(', ') || 'no one else');
    if (plot.doubts?.[id]) line('You doubt', `how ${names(starterOf(plot))} goes about it`); }
  if (g.group && !withMe.length) line('With you', 'no one yet; this needs others');
  if (plot?.status === 'acting') line('Under way; done together so far', (plot.did || []).map(d => timed(`On ${when(d.t)} ${d.step.replace(/^./, c => c.toLowerCase())}, with ${d.with.map(k => first(sim.agents[k])).join(' and ')}`, sim.t)).join('; '));
  line('Who or what could stop it, as far as you know', obstaclesText(sim, id));
  line('Seem to think as you do, not with you', same.join(', ')); line('Refused to join', refused.join(', '));
  line('Asked lately, no answer yet', asked.join(', ')); line('Seem to think otherwise', other.join(', '));
  line('What you want from life', ambitionText(sim, a).replace(/^What you want from life: (to )?/, '').replace(/\.$/, ''));   // (dreams.js)
  line('What has happened', memText(sim, m)); line('Also known', knownText(sim, id));
  line('Household', sim.foodText?.(a, true)); line('Grudge', sim.authText?.(a));
  // (12 Nov, Uri: "we need more meetings"; of 7,721 free plans 148 spoke of gathering and 1 named an hour) two facts of the sim,
  // put where they are true, and with either the planner is told a gathering can be called (f.call): a leader whose group has
  // never been called together, and a villager who set out to see someone hours ago and has not reached them. PLACEHOLDER 6 hours
  const called = (sim.appointments || []).some(ap => ap.open && [id, ...withMe].includes(ap.who[0]));
  const st0 = g.step, unreached = st0?.status === 'open' && typeof st0.person === 'number' && !sim.agents[st0.person]?.gone && sim.t - st0.t >= (MIND.unreached ?? 360);
  const together = lead && withMe.length >= 2 && !called;
  if (together) line('The group together', `${withMe.length} stand with you; they have never been called together in one place`);
  if (unreached) line('Set out to see, and not reached', `${names(st0.person)}, since ${when(st0.t)}`);
  // (14 Dec: in the lab, Aldred called "a gathering about the hogs in Hild's fields" 8 times and Wulfhere one about the well 4,
  // each time alone: the planner never saw how the last ones went) the gatherings this one called, and who came, as facts
  const mineCalled = (sim.appointments || []).filter(ap => ap.open && ap.who.includes(id) && ap.status === 'over').slice(-2);
  if (mineCalled.length) line('Gatherings you called', mineCalled.map(ap => { const came = Object.keys(ap.came || {}).filter(k => +k !== id);
    return `${when(ap.at)} at ${ap.place.label}${ap.about ? `, about ${ap.about}` : ''}: ${came.length ? `${came.length} came (${came.map(k => k === 'player' ? YOU_NAME : names(+k)).join(', ')})` : 'no one came but you'}`; }).join('; '));
  // (14 Dec, Uri: bodies, a thing in the world) the dead not yet buried, where they lie and how far gone: what they do about it is theirs
  if (bodies.length) line('Lying unburied', bodies.map(b => `${b.label}${b.hidden === id ? ', hidden by you' : ''}, dead since ${when(b.at)} (${sim.t - b.at < 360 ? 'fresh' : sim.t - b.at < 860 ? 'rotting' : 'little more than bones'})`).join('; '));
  line('Your last two steps', mine.length === 2 && mine[0] === mine[1] ? `both "${mine[0]}"` : '');
  line('Last plan, which the village could not play out', g.unplayable);
  return { now: nowText(sim.t), people: adults.map(x => `${x.name} (${x.role === 'farmer' ? 'farmer' : x.role})`).join('; '), animals: kinds.join(', '),
    you: youHere(sim) ? YOU_NAME : '', gone: goneText(sim), food: hungry(sim, id) && sim.foodPublic ? sim.foodPublic() : '',
    name: a.name, role: a.role === 'farmer' ? 'a farmer' : `the ${a.role}`, A, aim: g.aim, lead: !!lead, call: !!(together || unreached) && !!DEEDS.gather, rows: L,
    // (not in the 7B's prompt: for reading a plan into a step, planRead, in tests/fair) the moves open now and whom a step may name
    menu: (({ done, ...m }) => m)(movesNow(sim, id)), targets: [...new Set([...adults.map(x => x.name), ...(youHere(sim) ? [YOU_NAME] : []), ...kinds, ...bodies.map(b => b.label)])] };
}
// (26 Oct, the 4B tuned for everything) the planner's facts (planFreeFacts, recorded in a run's case log) put as the 7B's prompt;
// prompts4b.js its own
export function planFreePrompt(sim, id) { const f = planFreeFacts(sim, id); sim.caseLog?.push({ job: 'plan', t: sim.t, who: id, facts: f });
  const msgs = (P4B.on(MIND.planModel) && P4B.plan ? P4B.plan : planFreeFrom)(f);
  return MIND.planReason ? msgs : msgs.map(m => ({ ...m, content: m.content.replace(/\n?reason: one sentence: what stands in the way[^\n]*\n/, '\n') })); }
export function planFreeFrom(f) {
  const A = f.A, lead = f.lead, line = (k, x) => x ? `- ${k}: ${x}\n` : '';
  return [{ role: 'user', content:
    `You plan for a simulation of a medieval village. This is not a conversation: you decide what one person does, not what they say.\n\n` +
    `THE VILLAGE\nNow: ${f.now}.\nAshwick. Only what is in Ashwick exists: its people, their households, grain, land and goods, and the animals about it. ` +
    `There is no town, market, court or help from outside to go to or send for.\n` +
    `People: ${f.people}.\n` +
    (f.animals ? `Animals: ${f.animals}.\n` : '') + (f.you ? `Also in Ashwick: ${f.you}, not of the village.\n` : '') +
    (f.gone ? `Gone from Ashwick for good: ${f.gone}.\n` : '') + (f.food ? `${f.food}\n` : '') +
    `\n${f.name.toUpperCase()}, ${f.role} (written to ${A}: "you" means ${A})\n` +
    f.rows.map(([k, x]) => line(k, x)).join('') +
    `\nTASK\nDecide what ${A} does next toward: ${f.aim}. It must be:\n` +   // (the aim again, where the 7B reads it: Saethryth, fed, planned on the village's shortage when she meant to clear a name)
    `- one plain thing ${A} can do now, in Ashwick, to or with someone or something named above;\n` +
    `- something the simulation can play out: going to someone to talk with them, or doing something to someone or something here.\n` +
    (lead ? `${A} leads the group. To have a member do something, ${A} goes to them and tells them; what they do then is theirs. ` +
      `Members ${A} names in the action come along (if they are about and don't doubt ${A}). ${A} may also act against anyone, members too.\n` : '') +
    (f.call ? `${A} may also call all who will come to gather, naming a place in the village and an hour.\n` : '') +
    `How ${A} does it shows in the words (gently, firmly, in anger...), and the simulation plays it out that way.\n` +
    `\nreason: one sentence: what stands in the way of it coming about, and what would get past it.\n` +
    `action: what ${A} does there (not only where ${A} goes), in at most 15 words, naming who or what it is aimed at` + (lead ? ` and any members who come along` : '') + `; "stop" if there is nothing more to be done.\n` }];
}
const freeSchema = deep => { const why = deep ? 'thinking' : MIND.planReason ? 'reason' : null;
  return { type: 'object', properties: { ...(why ? { [why]: { type: 'string' } } : {}), action: { type: 'string' } }, required: [...(why ? [why] : []), 'action'] }; };
// leading a plot with someone in it besides them
const leads = (sim, id) => { const g = id != null && sim?.mind?.[id]?.goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
  return !!plot && starterOf(plot) === id && Object.keys(plot.members).some(k => +k !== id && !sim.agents[+k].gone); };
// what the free plan is, as the simulation can play it out: one call (the planner's own model, still loaded) that reads the action
// as one of the sim's steps, or as none; the menu is here, never in the planner's prompt. { move, person, about, step }
// MIND.readBlade (10 Nov, tests/minds/threatread): in the l10 runs 359 plans were read as a knifepoint threat, and in most the
// villager's own words only demanded, confronted or told (Uri: "threats should be possible but not common unless things get heated
// first"). Three things drew them in. The threat's line named its purposes (hand over grain, keep quiet, obey), and any plan about
// grain or silence was matched to it: here it says only the blade, and a demand in words is named under confronting. The reader
// was never asked what the words say: it is asked first (blade, the first field of its answer) whether they name a weapon or force.
// And with "X wants: threaten Y" above the plan it played the want, not the plan (a visit to Z read as a threat to Y): the want is
// left out. Held out: plans not meant as threats read as one, 6 of 75 (was 41); threats meant, kept 19 of 28 (was 24: the rest are
// "confronts X at bladepoint", read as confronting). On the 6 Nov cases (tests/fair, all moves marked): right 74 of 96 (was 63).
const READ_AS = { threaten: 'hold a blade to {person}, or lay hands on them, to make them do as you say: they may give way or stand firm',
  confront: 'confront {person} about {about}, or demand it of them, in words alone, no weapon drawn' };
export function planReadPrompt({ menu, name, first, aim, action, knife = null }) {
  const B = MIND.readBlade;   // knife: asked apart (MIND.readKnife), so no blade field here
  return `In a simulation of the village of Ashwick, what someone does is played out as one of these kinds of step:\n` +
    Object.entries(menu).map(([k, t]) => `- ${k}: ${(B && READ_AS[k]) || t}`).join('\n') +
    `\n- none: nothing the village can play out (it needs somewhere or someone not in Ashwick, or no plain thing is done)\n\n` +
    (B ? '' : `${name} wants: ${aim}.\n`) + `${name} means to: "${action}"\n\n` +   // (the aim, before readBlade: "go to Cuthbert, with Oswin" is read by what they want of him)
    (B && knife == null ? `blade: whether the words of what ${name} means to do name a blade, a knife, a blow, laying hands on someone or threatening them: yes or no; ` : '') +
    `move: which kind of step it is, by what is meant (talking with someone to help them is not confronting them${B ? '; a demand made in words is confronting, and it is threatening only where a blade, a blow or a threat is named' : ''}); person: who or what it is aimed at (one of the people of Ashwick, or "none"); about: what it is about, in a few words that can follow the word "about" (a thing or a matter, not a verb); ` +
    `step: it in at most 12 words, as a plain command to ${first}, starting with the verb, without ${first}'s name; how: how ${first} goes about it, by the words: gently, plainly, firmly or in anger.`;
}
// MIND.readKnife (6 Dec, tests/minds/threatread menu.mjs, read.mjs split3): the blade field, asked inside the read, followed whatever
// else was on the menu: with give and gather added (12 Nov) plain demands were read as knifepoint threats again (goods2-s5: 18 of 82
// plans, about 4 meant). Asked alone, of the plan's words only, it holds: held out (75 not meant, 28 meant) threats not meant 0
// (live 8), meant read as a threat 17 and as an attack 2 (live 16); fresh, run goods3-s5 (labelled by a word rule set first: 74 not
// meant, 12 meant) 0 against 12, meant read as a harm 10 of 12 both. A yes leaves only the harms to read it as; a no, no threat
const HARMS = ['threaten', 'attack', 'drive_out'];
async function planRead(sim, id, action, big, opts) {
  const { done, ...menu } = movesNow(sim, id), A = sim.agents[id], model = big ? MIND.planModel || undefined : undefined;
  const people = [...new Set([...sim.agents.filter(x => !x.gone && x.role !== 'child' && x.id !== id).map(x => x.name), ...(youHere(sim) ? [YOU_NAME] : []), ...(MIND.targets?.(sim) || [])])];
  let knife = null;
  if (MIND.readBlade && MIND.readKnife) {
    const k = await generate([{ role: 'user', content: `"${action}"\n\nweapon_or_threat: does this name a weapon (a blade, a knife, an axe, "at bladepoint"), a blow, laying hands on someone, or threatening them? yes or no.` }],
      { format: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] }, temperature: 0, seed: opts.seed, model, max: 8 });   // (free words: an enum of yes/no said no to "threaten him for grain")
    knife = /^\s*yes/i.test(k?.answer || '');
    if (!knife) delete menu.threaten;
  }
  const prompt = planReadPrompt({ menu, name: A.name, first: first(A), aim: mindOf(sim, id).goal?.aim, action, knife });
  const harms = knife ? Object.keys(menu).filter(m => HARMS.includes(m)) : [], blade = MIND.readBlade && knife == null;
  const fmt = { type: 'object', properties: { ...(blade ? { blade: { type: 'string', enum: ['yes', 'no'] } } : {}), move: { type: 'string', enum: harms.length ? harms : [...Object.keys(menu), 'none'] }, person: { type: 'string', enum: [...people, 'none'] },
    about: { type: 'string' }, step: { type: 'string' }, how: { type: 'string', enum: HOW } }, required: [...(blade ? ['blade'] : []), 'move', 'person', 'about', 'step', 'how'] };
  const x = await generate([{ role: 'user', content: prompt }], { format: fmt, temperature: 0, seed: opts.seed, model });
  if (sim.planCalls?.length) sim.planCalls.at(-1).read = { prompt, answer: x || null, knife };
  return x;
}
const planSchema = (sim, deep, id) => ({ type: 'object', properties: {
  ...(deep ? { thinking: { type: 'string' } } : {}),
  move: { type: 'string', enum: Object.keys(movesNow(sim, id)) }, person: { type: 'string', enum: [...new Set([...sim.agents.filter(x => !x.gone && x.role !== 'child').map(x => x.name), ...(youHere(sim) ? [YOU_NAME] : []), ...(MIND.targets?.(sim) || []), 'none'])] },
  place: { type: 'string', enum: [...PLACES, 'none'] }, about: { type: 'string' }, step: { type: 'string' } },
  required: [...(deep ? ['thinking'] : []), 'move', 'person', 'place', 'about', 'step'] });
// ── the objective: one thing that must come true next to bring the outcome closer (a state of affairs, not an action).
// At each plan it is judged from what the villager knows: got, lost (thwarted), or still open; once settled a new one
// forms. Whether the outcome itself has come about is judged here too. No storyline is laid out ahead (an ordered list of
// milestones was tried and dropped as a hard-coded storyline, the user's call, 16 Oct).
const OBJ = { type: 'object', properties: { evidence: { type: 'string' }, objective_now: { type: 'string', enum: ['got it', 'lost it', 'still open'] },
  outcome_evidence: { type: 'string' }, outcome_come_about: { type: 'boolean' }, what_happened: { type: 'string' }, next_objective: { type: 'string' } },
  required: ['evidence', 'objective_now', 'outcome_evidence', 'outcome_come_about', 'what_happened', 'next_objective'] };
const OBJ_FIRST = { ...OBJ, properties: Object.fromEntries(Object.entries(OBJ.properties).filter(([k]) => k !== 'evidence' && k !== 'objective_now')),
  required: OBJ.required.filter(k => k !== 'evidence' && k !== 'objective_now') };   // (MIND.objLean, no objective yet)
// MIND.objCompact (8 Nov, pod speed, as readCompact): the same questions under short names, the answer put back in the long ones
const OBJ_SHORT = { objective_now: 'status', outcome_evidence: 'proof', outcome_come_about: 'done', what_happened: 'news', next_objective: 'next' };
const OBJ_LONG = Object.fromEntries(Object.entries(OBJ_SHORT).map(([k, v]) => [v, k]));
const objShort = t => Object.entries(OBJ_SHORT).reduce((x, [k, v]) => x.replace(new RegExp(`\\b${k}\\b`, 'g'), v), t);
const objShortFmt = f => ({ ...f, properties: Object.fromEntries(Object.entries(f.properties).map(([k, v]) => [OBJ_SHORT[k] || k, v])), required: f.required.map(k => OBJ_SHORT[k] || k) });
// who plans with the bigger model: everyone, or with MIND.planSmall only leaders of standing and the lord
// (and the hungry: on food, the small model only asked who might have grain, 4 of 4; the bigger asked for it, 4 of 4)
const hungry = (sim, id) => !!sim.foodUrgent?.(id);
// (MIND.planFree, 23 Oct probes: written for the 7B, the small model read "what stands in the way" as where Cuthbert lives and planned
// Saethryth into asking for grain when she meant to clear Oswin's name) the free planner plans with the bigger model for everyone
const bigPlanner = (sim, id) => !MIND.planSmall || MIND.planFree || standingOf(sim, id) >= MIND.deliberate || isLord(sim.agents[id]) || hungry(sim, id);
export async function planObjective(sim, id, opts = {}) {
  const a = sim.agents[id], m = mindOf(sim, id), g = m.goal, known = knownText(sim, id);
  const mem = m.memory.map(x => timed(x.text, sim.t).replace(/\byou\b/g, first(a)).replace(/\byour\b/g, `${first(a)}'s`)).join(' '), knew = known.replace(/\(you (saw it|heard)\)/g, ''), gone = goneText(sim);
  const prompt = `In the medieval village of Ashwick, ${a.name} wants to ${g.aim}.` +
    (whyText(g) ? ` Why: ${whyText(g)}.` : '') + '\n' +
    (g.objective ? `What ${first(a)} has been working toward: ${g.objective}.\n` : '') +
    (mem ? `What has happened to ${first(a)}: ${mem}\n` : '') +
    (knew ? `What else ${first(a)} knows has happened: ${knew}.\n` : '') +
    (gone ? `No longer in Ashwick: ${gone}. They are gone for good and can do nothing more in Ashwick: whatever needed them gone, stopped or silenced has come about; whatever needed them here can't.\n` : '') + '\n' +
    (g.objective ? `evidence: copy the words above that show "${g.objective}" has come true or can't, or "" if none do.\n` : MIND.objLean ? '' : `evidence: "".\n`) +
    (g.objective ? `objective_now: going only by the evidence, has "${g.objective}" come true (got it), become impossible or been ` +
      `refused for good (lost it), or neither yet (still open)?\n` : MIND.objLean ? '' : `objective_now: "still open".\n`) +
    `outcome_evidence: copy the words above (including who is no longer in Ashwick) that show "${g.aim}" has itself fully come about (not just a step toward it), or "" if none do.\n` +
    `outcome_come_about: going only by the outcome evidence, has it come about? ${MIND.outcomeBar}\n` +
    `what_happened: if the objective was got or lost, or the outcome came about: one plain sentence in the past tense, as the village ` +
    `would tell it, saying what came about and who brought it about or stood in the way, by name. Otherwise "".\n` +
    ((g.objectives || []).length ? `Already done or failed: ${g.objectives.map(o => `${o.text} (${o.status === 'got' ? 'got' : 'failed'})`).join('; ')}.\n` : '') +
    `next_objective: the one thing that must come true next to bring it closer, and a step further than what is already got (not the same thing in other words): a state of affairs, not an action (` +
    `who believes something, who has taken a side, who has been made to answer, what has been found out, what has been done), at most 12 words, ` +
    `and something that can come true in Ashwick itself, among its people: there is no town, market or anyone from outside to turn to. ` +
    (Object.keys((sim.plots || []).find(p => p.id === g.plot)?.members || {}).length >= 3 ? `There are already enough with ${first(a)}: not another person won over.` : '') +
    (g.objective ? MIND.objLean ? `If objective_now is "still open", write "" for next_objective.` : `If objective_now is "still open", repeat the objective.` : '');
  const fmt = MIND.objLean && !g.objective ? OBJ_FIRST : OBJ, C = MIND.objCompact;
  const r0 = await generate([{ role: 'user', content: C ? objShort(prompt) : prompt }],
    { format: C ? objShortFmt(fmt) : fmt, temperature: 0.3, seed: opts.seed, model: bigPlanner(sim, id) ? MIND.planModel || undefined : undefined });   // (the 7B for leaders and the lord only, as the step: planSmall)
  if (!r0) return null;
  const r = C ? Object.fromEntries(Object.entries(r0).map(([k, v]) => [OBJ_LONG[k] || k, v])) : r0;
  // (met needs the evidence quoted: asked bare, Beatrix "found out who took the salt cart" from one sighting, tests/minds plan)
  // (20 Oct, p9: Wulfrun "cleared Osgyth's name" at her first look, before any step: the evidence was made up) the evidence
  // must be words from what they know (with the aim and objective cut out: quoting the aim back passed), most of its words
  // there, checked in code. PLACEHOLDER: 3 words, 80%
  // (22 Oct sweep: "what they know" was the whole prompt, its instructions too, so evidence made of them passed: with only a
  // sighting near the mill known, "Wynflaed has been made to answer" met "see Wynflaed made to answer". Now only what they
  // know: their memory, what else they know has happened, who is gone, and their own name)
  const n = x => (x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const facts = new Set([g.aim, g.objective].filter(Boolean).reduce((t, x) => t.split(n(x)).join(' '), n([a.name, mem, knew, gone].join(' '))).split(' '));
  const quoted = ev => { const w = n(ev).split(' ').filter(x => x.length >= 4); return w.length >= 3 && w.filter(x => facts.has(x)).length >= 0.8 * w.length; };
  const status = g.objective ? ({ 'got it': 'got', 'lost it': 'lost' }[r.objective_now] || 'open') : 'none';
  return { status: status !== 'open' && status !== 'none' && !quoted(r.evidence) ? 'open' : status, met: !!r.outcome_come_about && quoted(r.outcome_evidence), said: { come: !!r.outcome_come_about, evidence: r.outcome_evidence },
    news: trueToLedger(sim, (r.what_happened || '').trim().replace(/\.$/, '')), next: (r.next_objective || '').trim().replace(/\.$/, '') };
}
// The planner's account of what happened may not make up a death: one that speaks of someone's death must name someone really dead
// and agree with the ledger on how (who killed them, or the sickness). t6 told Aelfwynn's killing by Wulfric as "killed by wild hogs,
// brought about by Aldred's inaction" and "killed by Edric's back turn". Otherwise "" (the plain wording is used).
const DEATH = /\b(kill(ed|ing)?|died|dies|dead|death|demise|slain|slew|murder(ed)?|perished|buried)\b/i;
export function trueToLedger(sim, news) {
  if (!news || !DEATH.test(news)) return news;
  const deaths = (sim.ledger || []).filter(e => e.kind === 'death');
  const named = sim.agents.filter(a => new RegExp(`\\b${first(a)}\\b`).test(news));
  const ok = deaths.some(e => {
    const dead = e.who.map(i => sim.agents[i]).filter(a => a?.gone === 'dead');
    if (!dead.some(a => named.includes(a))) return false;
    const others = e.who.map(i => sim.agents[i]).filter(a => a && !dead.includes(a));   // the killer, if any
    return others.length ? others.some(a => named.includes(a)) && !/\bby (wild )?(hogs?|boars?|wolves|sickness)\b/i.test(news)
      : /sick|fever|plague|illness/i.test(e.text) ? /sick|fever|plague|illness/i.test(news) : true;
  });
  return ok ? news : '';
}
// those who share a goal's news without a news claim (an objective): the holder and their plot
const circle = (sim, id) => { const g = mindOf(sim, id).goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
  return Object.fromEntries([id, ...(plot ? Object.keys(plot.members).map(Number) : [])].map(i => [i, i === id ? 'did it' : 'with them'])); };
export async function planStep(sim, id, opts = {}) {
  const deep = MIND.think && (standingOf(sim, id) >= MIND.deliberate || isLord(sim.agents[id]));   // (the lord always thinks it through: lord.js)
  const msgs = planPrompt(sim, id), extras = (sim.planExtras || []).filter(x => x.who(sim, id));   // (food.js: the lord's grain price)
  for (const x of extras) msgs[0].content += `\n${x.prompt(sim)}`;
  if (deep) msgs[0].content += `\nthinking: first think it through in a few sentences: who is with you and against you, what you know, ` +
    `what has failed, and which step would move things most. Then choose.`;
  // (surgical compute, 19 Oct: the bigger model plans for leaders of standing and the lord; everyone else plans with the
  // small one. p3's looks took 44 s each, mostly the 7B planning twelve goals)
  const big = !MIND.planSmall || MIND.planFree || deep || hungry(sim, id);   // (the free planner: the bigger model for everyone, bigPlanner)
  if (MIND.planFree) return planFreeStep(sim, id, msgs, extras, deep, big, opts);
  const fmt = planSchema(sim, deep, id);
  for (const x of extras) { Object.assign(fmt.properties, x.props); fmt.required.push(...Object.keys(x.props)); }
  const r = await generate(msgs, { format: fmt, temperature: 0.3, seed: opts.seed, model: big ? MIND.planModel || undefined : undefined, max: deep ? 400 : undefined });
  for (const x of extras) x.apply(sim, id, r || {});
  // (Uri, 21 Oct, relayed: the foundation for distilling the planner and learning from the player) every planner call kept
  // whole: who, the goal, the prompt, the model, the answer; its outcome and the player's attention are joined at save
  if (sim.planCalls) sim.planCalls.push({ t: sim.t, who: id, aim: mindOf(sim, id).goal?.aim, from: mindOf(sim, id).goal?.from ?? null, model: big ? MIND.planModel : 'small', deep, prompt: msgs.map(m => m.content).join('\n'), answer: r || null });
  return stepFrom(sim, id, r);
}
// the free planner's step: its words read as the sim's steps (planRead); its own the step, the rest (a leader's) orders, kept on it.
// Nothing the village can play out: remembered on the goal, said at the next plan ("couldn't play that out"), and no step
async function planFreeStep(sim, id, msgs, extras, deep, big, opts) {
  const fmt = freeSchema(deep);
  for (const x of extras) { Object.assign(fmt.properties, x.props); fmt.required.push(...Object.keys(x.props)); }
  const r = await generate(msgs, { format: fmt, temperature: 0.3, seed: opts.seed, model: big ? MIND.planModel || undefined : undefined, max: deep ? 500 : 200,
    sample: big && P4B.on(MIND.planModel) && P4B.plan ? P4B.planSampling : undefined });
  for (const x of extras) x.apply(sim, id, r || {});
  if (sim.planCalls) sim.planCalls.push({ t: sim.t, who: id, aim: mindOf(sim, id).goal?.aim, from: mindOf(sim, id).goal?.from ?? null, model: big ? MIND.planModel : 'small', deep, free: true, prompt: msgs.map(m => m.content).join('\n'), answer: r || null });
  const g = mindOf(sim, id).goal, action = (r?.action || '').trim();
  if (!action) return null;
  if (/^stop\b/i.test(action)) return { move: 'done', text: 'stop', t: sim.t };
  const read = await planRead(sim, id, action, big, opts);
  // (going back with others behind you is a new step, not the same one again: plan-s13, Edric named Eadburh for his third
  // confronting of Aldred and planTalk's repeat rule made it a setback, so no one walked)
  if (read && g.step?.status === 'done' && !(g.step.with || []).length && companions(sim, id, action).length) g.repeats = 0;
  const st = read && read.move !== 'none' ? stepFrom(sim, id, read) : null;
  if (!st) { g.unplayable = action.slice(0, 120); return null; }
  delete g.unplayable;
  if (st.move !== 'done') { st.heat = Math.max(0, HOW.indexOf(read.how)); if (read.how == null) st.heat = 1; const w = companions(sim, id, action).filter(k => k !== st.person); if (w.length) st.with = w; }
  return st;
}
// an answer (the menu's, or one read from the free planner's words) checked and made a step, or null
// a step as a plain command: the reader sometimes gives it third-person, with the doer's name ("Edric confronts Aldred at the
// forge"), which memory made "you edric confronts Aldred" (plan-s13)
const IRREG = { has: 'have', is: 'be', does: 'do', goes: 'go' };
export function plainStep(name, step) {
  const full = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), one = name.split(' ')[0];
  let s = step.trim().replace(new RegExp(`^(${full}|${one})\\s+`, 'i'), '');
  if (s === step.trim()) return s;
  return s.replace(/^(\w+)/, v => IRREG[v.toLowerCase()] || v.replace(/(ss|sh|ch|x|o)es$/i, '$1').replace(/ies$/i, 'y').replace(/([^s])s$/i, '$1'));
}
function stepFrom(sim, id, r) {
  if (r?.step) r.step = plainStep(sim.agents[id].name, r.step);
  if (r?.move === 'done' || r?.move === 'stop') return { move: 'done', text: r.step?.trim() || 'stop', t: sim.t };
  if (!r?.step?.trim()) return null;
  if (DEEDS[r.move]) {   // a deed: at a villager, or at a kind of thing the world has
    const d = DEEDS[r.move], who = sim.agents.find(x => x.name === r.person && x.id !== id && !x.gone), kind = (MIND.targets?.(sim) || []).includes(r.person) ? r.person : null;
    if (d.target === 'person' ? !who : d.target === 'none' ? false : !kind && !who) return null;   // ('none': a decree, to all)
    if (who && aboutSelf(sim.agents[id], who.name)) return null;
    if (who && d.otherHouse && who.family === sim.agents[id].family) return null;   // (grain from your own household is no deed: food.js)
    // a step worded as talk is talk, whatever move was picked (run w5: "convince Hild to join in driving out the hogs"
    // came as drive_out, and Aldred drove his own kinswoman out of Ashwick)
    const talk = who && !d.spoken && TALK_WORDS.find(([re]) => re.test(r.step.trim()));   // (a spoken deed, asked or offered, is the deed: food.js)
    if (talk) return planTalk(sim, id, { ...r, move: talk[1] });
    // harm to your own kin or those with you only if the aim names them
    const plot = g0(sim, id)?.plot && sim.plots.find(p => p.id === g0(sim, id).plot);
    if (who && d.harms && (who.family === sim.agents[id].family || (plot?.members[who.id] && !(MIND.planFree && starterOf(plot) === id))) && !new RegExp(`\\b${first(who)}\\b`, 'i').test(g0(sim, id).aim)) return null;
    return { move: r.move, deed: true, person: who?.id ?? null, kind: who ? null : kind, about: r.about?.trim() || '', text: r.step.trim().replace(/\.$/, ''), t: sim.t, status: 'open' };
  }
  return planTalk(sim, id, r);
}
const g0 = (sim, id) => mindOf(sim, id).goal;
const TALK_WORDS = [[/^(convince|persuade|urge|beg|plead with|win over|get \w+( \w+)? to)\b/i, 'convince'], [/^(ask|find out)\b/i, 'ask'],
  [/^confront\b/i, 'confront'], [/^question\b/i, 'question'], [/^(tell|warn|explain|talk|speak|discuss)\b/i, 'tell']];
function planTalk(sim, id, r) {
  const person = r.person === YOU_NAME && youHere(sim) ? YOU : sim.agents.find(x => x.name === r.person && x.id !== id);
  if (TALK_MOVES.has(r.move) && !person) return null;   // a talk step needs someone to talk to (checked first: run v21-seek-i crashed)
  // (Uri, 25 Oct: "player may join plots and factions") they may come to win you over too; your answer is in what you say to them (youAnswer)
  // asked within the day with no answer: Emma asked Wat 8 times running on run v21-seek-d
  if (r.move === 'convince' && sim.t - (mindOf(sim, id).asked?.[person.id] ?? -1e9) < 1440) return null;
  // the same step with the same person as the one just done ends the goal (Piers, Tom and Osric asked Alice the same
  // thing 12 times on run v21-seek-e: the goal was itself one step)
  // (a second time is allowed: on run v21-seek-f ending at once cut Emma's plot after one talk)
  const g = mindOf(sim, id).goal, last = g.step;
  if (last?.status === 'done' && last.move === r.move && last.person === person?.id) {
    g.repeats = (g.repeats || 0) + 1;
    // a setback, not the end: the objective counts as lost and a new one forms (ending the goal here cut Isolde's plot on
    // run v24-ledger-a while she had objectives left)
    if (g.repeats >= 2) { g.repeats = 0; return { move: 'setback', text: `going to ${person.name} again got nowhere`, t: sim.t }; }
  } else g.repeats = 0;
  const plot = mindOf(sim, id).goal.plot && sim.plots.find(p => p.id === mindOf(sim, id).goal.plot);
  if (r.move === 'convince' && plot && (plot.members[person.id] || (person === YOU && plot.player) || plot.refused?.[person.id] != null)) return null;   // already in, or said no
  if (r.move === 'order' && !(plot && starterOf(plot) === id && plot.members[person?.id])) return null;   // (only to one who follows them)
  // never recruit the one the goal is aimed at (Geoffrey "convinced" Lettice to join making Lettice care, run v21-seek-h)
  const tgt = mindOf(sim, id).goal.target;
  if (r.move === 'convince' && tgt && person !== YOU && new RegExp(`\\b${first(person)}\\b`, 'i').test(tgt)) return null;
  return { move: r.move, person: person?.id ?? null, place: r.place === 'none' ? null : r.place, about: r.about?.trim() || '', text: r.step.trim().replace(/\.$/, ''), t: sim.t, status: 'open' };
}
// a goal is over: remembered by its holder (and, for a plot's starter, by every member: the plot ends)
// what a ledger entry was for: the goal behind it (only those in on the goal are told this; see ledger.js knownText)
const causeOf = (sim, id) => { const g = mindOf(sim, id).goal; return g ? { by: id, aim: g.aim, plot: g.plot || null } : null; };
// a goal-level entry becomes news: a claim born into those who know it, so it spreads by talk like any other
function spread(sim, cat, e, by, question, from) {
  if (!cat || !MIND.news) return;
  const c = cat.birth({ label: e.text, topic: null, newTopic: question, value: 0.7, from: from || null, origin: { kind: 'event', t: sim.t, by, with: by, move: e.kind } });
  e.claim = c.id;
  // (memes.js lineage: friction) a harm lands on those it was done to: its story is contested between them and its doers
  if (e.harm && from) { const did = e.by || [by]; for (const v of (e.who || []).filter(w => !did.includes(w))) for (const d of did) ((sim.landed ||= {})[v] ||= {})[d] = lineOf(cat, from).root; }
  for (const [k, how] of Object.entries(e.known)) sim.whisper(+k, c.id, how === 'saw it' || how === 'heard' ? MIND.newsWitness : MIND.newsSelf, how);
}
// ── marriage (the user, 19 Oct): weddings and new households are events that can happen; nothing in the code decides who
// weds whom or how anyone takes it ("no hardcoding story elements, only encouraging"). The code sets out the situation and
// nudges; the villagers decide, in character, through the model.
//  - nudges (matchNudge, in mindText): an unwed grown villager, or the head of their house for an unwed one of it, is told what
//    a match could mean: a family of standing, need (widowed with children, older and unwed). Whether anyone acts on it is theirs.
//  - a goal to wed (said aloud, or a thread's aim), met, is put to those it concerns, each in character with their temperament:
//    the one asked; for an unwed woman under a head of house (the setting's custom), that head too, knowing her wish; if the
//    head refuses a match she wants, she is asked what she will do; if the head made the match and she is unwilling, they are
//    asked whether they insist. Their answers decide; nothing is rolled.
//  - a wedding is recorded before the village (so it reaches the setting); the wife goes to the husband's house; births follow.
// Only a man and a woman (the user). PLACEHOLDER: the reasons, their wording and bar, who moves house
export const MATCH = /\b(marry|marriage|wed|wedding|betroth\w*|hand in marriage|court\w*|win \w+('s)? (heart|hand))\b/i;
export const MARRY = { nudge: true, at: 0.4, family: 0.4, need: 0.4, older: 30, familyHead: true };
const STANDING_ROLES = new Set(['steward', 'reeve', 'smith', 'priest', 'tavernkeeper']);
const widowedOf = (sim, a) => a.spouse != null && sim.agents[a.spouse]?.gone === 'dead';   // (driven out is not widowed: fondness.js unwed)
export function matchReasons(sim, a, b) {
  const family = sim.agents.some(o => o.family === b.family && !o.gone && STANDING_ROLES.has(o.role)) ? 1 : 0;
  const widowed = widowedOf(sim, a) && sim.agents.some(c => c.role === 'child' && !c.gone && c.parents?.includes(a.id));
  const need = widowed ? 1 : (a.age ?? 0) >= MARRY.older ? 0.5 : 0;
  return { family, need, widowed, score: MARRY.family * family + MARRY.need * need };
}
const bestMatch = (sim, a) => sim.agents.filter(b => canFond(sim, a, b)).map(b => [b, matchReasons(sim, a, b)]).sort((x, y) => y[1].score - x[1].score)[0];
export const headOf = (sim, a) => sim.agents.find(o => o.id !== a.id && o.home === a.home && o.family === a.family && !o.gone && o.role !== 'child' && o.spouse != null && !sim.agents[o.spouse]?.gone);
// for a villager's prompt: what a match could mean (reasons only; never who to love or what to do)
export function matchNudge(sim, a) {
  if (!MARRY.nudge) return '';
  const out = [];
  if (unwed(sim, a)) { const m = bestMatch(sim, a);
    if (m && m[1].score >= MARRY.at) out.push(`You are unwed${m[1].widowed ? ', widowed with children to feed' : m[1].need ? ' and no longer young' : ''}` +
      (m[1].family ? `; a match with ${m[0].name}, whose family stands well, would be no bad thing.` : '; a match would be no bad thing.')); }
  for (const x of sim.agents.filter(o => o.id !== a.id && unwed(sim, o) && headOf(sim, o) === a)) { const m = bestMatch(sim, x);
    if (m && m[1].family) out.push(`${x.name} of your house is unwed; a match with ${m[0].name}'s family would serve your house.`); }
  return out.join(' ');
}
const YN = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] }, why: { type: 'string' } }, required: ['answer', 'why'] };
// one villager decides, in character: who they are, their temperament, what they remember, how they feel
export async function decide(sim, x, ask, opts = {}) {
  if (MIND.decider) return MIND.decider(sim, x, ask);   // (tests: a stand-in for the model)
  const mem = memText(sim, mindOf(sim, x.id)), mood = mindOf(sim, x.id).mood;
  const r = await generate([{ role: 'user', content: `You are ${x.name}, ${x.age ?? ''} years old, in the village of Ashwick. ${x.lore?.private || ''}\n` +
    `Your temperament: ${describeDisposition(sim.dispositions[x.id] || {})}.\n` + (mem ? `Lately: ${mem}\n` : '') + (mood ? `You feel ${mood.kind}.\n` : '') +
    `${ask}\nAnswer as you truly would. answer: yes or no. why: a few words.` }], { format: YN, temperature: 0, seed: opts.seed });
  return { yes: r?.answer === 'yes', why: r?.why?.trim() || '' };
}
// one villager chooses among options, in character (the user, 19 Oct: what people do is theirs; the code only gives the moment)
export async function choose(sim, x, ask, options, opts = {}) {
  if (MIND.chooser) return MIND.chooser(sim, x, ask, options);   // (tests: a stand-in for the model)
  const mem = memText(sim, mindOf(sim, x.id)), mood = mindOf(sim, x.id).mood;
  const r = await generate([{ role: 'user', content: `You are ${x.name}, ${x.age ?? ''} years old, in the village of Ashwick. ${x.lore?.private || ''}\n` +
    `Your temperament: ${describeDisposition(sim.dispositions[x.id] || {})}.\n` + (mem ? `Lately: ${mem}\n` : '') + (mood ? `You feel ${mood.kind}.\n` : '') +
    `${ask}\nAnswer as you truly would. choice: one of ${options.map(o => `"${o}"`).join(', ')}. why: a few words.` }],
    { format: { type: 'object', properties: { choice: { type: 'string', enum: options }, why: { type: 'string' } }, required: ['choice', 'why'] }, temperature: 0, seed: opts.seed, model: MIND.choiceModel || undefined });
  return { choice: options.includes(r?.choice) ? r.choice : options.at(-1), why: r?.why?.trim() || '' };
}
const who = (sim, y) => `${y.name}: ${y.lore?.public || y.role}${kinText(sim.agents, y) ? ` (${kinText(sim.agents, y)})` : ''}`;
const feel = (sim, x, y) => { const f = sim.fond?.[x.id]?.[y.id] || 0; return f >= FOND.deep ? ` You love ${first(y)}.` : f >= FOND.at ? ` You are fond of ${first(y)}.` : ''; };
// who a goal to wed would wed: the two named, or the holder and the one named
function pairOf(sim, id, g) {
  if (g.match) return [sim.agents[g.match.a], sim.agents[g.match.b]];
  const named = sim.agents.filter(o => o.id !== id && new RegExp(`\\b${first(o)}\\b`).test(g.aim));
  return named.length >= 2 ? named.slice(0, 2) : [sim.agents[id], named[0]];
}
async function matchOf(sim, id, g, opts = {}) {
  if (!MATCH.test(g.aim)) return null;
  const [a, b] = pairOf(sim, id, g), asker = sim.agents[id];
  if (!unwed(sim, a) || !unwed(sim, b)) return null;   // (a married one courting is a story, not a wedding)
  if (sexOf(a) === sexOf(b)) return null;   // (the user, 19 Oct: no same-sex marriage in this setting)
  const note = (x, text) => remember(sim, x.id, `On ${when(sim.t)} ${text}.`), no = (x, why) => ({ pair: [a.id, b.id], yes: false, partner: x.id, why });
  let defied = null;
  for (const [x, y] of [[b, a], [a, b]]) {
    if (x.id === id) continue;
    const head = MARRY.familyHead && sexOf(x) === 'f' && !widowedOf(sim, x) ? headOf(sim, x) : null;
    const her = await decide(sim, x, `${asker.id === y.id ? y.name : asker.name} asks for you to marry ${who(sim, y)}.${feel(sim, x, y)} Think of your heart, your family and how you would live. Will you?`, opts);
    note(x, `you were asked to marry ${y.name}, and said ${her.yes ? 'yes' : 'no'}${her.why ? ` (${her.why})` : ''}`);
    if (!head) { if (!her.yes) return no(x, her.why); continue; }
    if (head.id === id) {   // the match is her house's own: she is unwilling, so they decide whether to insist
      if (her.yes) continue;
      const h = await decide(sim, head, `You arranged for ${first(x)} of your house to marry ${who(sim, y)}. ${first(x)} is unwilling (${her.why || 'she says no'}). Do you insist on the match?`, opts);
      note(head, `${first(x)} would not have ${y.name}, and you ${h.yes ? 'insisted' : 'let it be'}${h.why ? ` (${h.why})` : ''}`);
      if (!h.yes) return no(x, her.why);
      note(x, `${head.name} insisted you marry ${y.name}`); continue;
    }
    // asked of her: her head gives her or not, knowing her wish
    const h = await decide(sim, head, `${asker.name} asks for ${first(x)}'s hand, of your house, for ${who(sim, y)}. ${first(x)} ${her.yes ? 'is willing' : `is unwilling (${her.why || 'she says no'})`}. ` +
      `Think of your house's standing and needs, and of ${first(x)}. Do you give her in marriage?`, opts);
    note(head, `you were asked for ${first(x)}'s hand for ${y.name}, and ${h.yes ? 'gave it' : 'refused'}${h.why ? ` (${h.why})` : ''}`);
    if (h.yes) continue;
    if (!her.yes) return no(head, h.why);
    // she wants him and her head says no: what will she do?
    const d = await decide(sim, x, `${head.name} has refused to give you to ${y.name} (${h.why || 'no reason given'}).${feel(sim, x, y)} Will you marry ${first(y)} anyway, against ${first(head)}'s will?`, opts);
    note(x, `${head.name} refused ${y.name} for you, and you ${d.yes ? 'chose to marry him anyway' : 'gave way'}${d.why ? ` (${d.why})` : ''}`);
    if (!d.yes) return no(head, h.why);
    defied = head;
  }
  return { pair: [a.id, b.id], yes: true, defied: defied?.id ?? null };
}
export function wed(sim, x, y, cat = null, defied = null) {
  const a = sim.agents[x], b = sim.agents[y];
  a.spouse = b.id; b.spouse = a.id;
  const [stay, go] = sexOf(a) === 'f' ? [b, a] : [a, b];   // (the wife to the husband's house)
  if (stay.home && go.home !== stay.home) go.home = stay.home;
  const e = record(sim, { kind: 'wedding', level: 'goal', text: `${a.name} and ${b.name} were wed${defied != null ? `, though ${sim.agents[defied].name} had refused it` : ''}`, who: [x, y],
    known: Object.fromEntries(sim.agents.filter(o => !o.gone && o.role !== 'child').map(o => [o.id, o.id === x || o.id === y ? 'did it' : 'at the wedding'])) });
  for (const o of [a, b]) remember(sim, o.id, `On ${when(sim.t)} you and ${(o === a ? b : a).name} were wed.`);
  // a goal to wed either of them can no longer come about (how they take it is theirs)
  for (const o of sim.agents) { const g = mindOf(sim, o.id).goal;
    if (o.id !== x && o.id !== y && g && MATCH.test(g.aim) && [a, b].some(p => new RegExp(`\\b${first(p)}\\b`).test(g.aim))) endGoal(sim, o.id, `${first(a)} and ${first(b)} were wed`, false, cat); }
  return e;
}
// ── the stranger's wife (Uri, 24 Oct: "marry, and become lord of Ashwick"): a marriage agreed in talk (agreements.js) makes it; a man weds a
// woman (the user, 19 Oct); the stranger is a man (YOU_SEX, PLACEHOLDER: villagers already call him "the man in the blue cloak")
export const YOU_SEX = 'm';
// the wedding, before the village, as wed(): she stays in her house (the stranger has none)
export function wedYou(sim, id, defied = null) {
  const x = sim.agents[id];
  x.spouse = 'player'; sim.playerSpouse = id;
  const text = `the stranger in the blue cloak and ${x.name} were wed${defied != null ? `, though ${sim.agents[defied].name} had refused it` : ''}`;
  const e = record(sim, { kind: 'wedding', level: 'goal', text: text[0].toUpperCase() + text.slice(1), who: [id], by: [id, 'player'],
    known: Object.fromEntries(sim.agents.filter(o => !o.gone && o.role !== 'child').map(o => [o.id, o.id === id ? 'did it' : 'at the wedding'])) });
  remember(sim, id, `On ${when(sim.t)} you and the stranger in the blue cloak were wed.`);
  spread(sim, sim.cat, e, id, 'Whom has the stranger in the blue cloak wed?');
  for (const o of sim.agents) { const g = mindOf(sim, o.id).goal;
    if (o.id !== id && g && MATCH.test(g.aim) && new RegExp(`\\b${first(x)}\\b`).test(g.aim)) endGoal(sim, o.id, `${first(x)} wed the stranger in the blue cloak`, false, sim.cat); }
  return { yes: true, text, wedding: e.id };
}
export function endGoal(sim, id, how, met = false, cat = null, opts = {}) {
  const m = mindOf(sim, id), g = m.goal; if (!g) return;
  remember(sim, id, met ? `On ${when(sim.t)} what you wanted came about: ${g.aim}.` : `On ${when(sim.t)} you stopped trying to ${g.aim}: ${how}.`);
  (sim.goalsDone ||= []).push({ t: sim.t, who: id, aim: g.aim, how, met, plot: g.plot, objectives: g.objectives });
  // a plotline met by any of its members is met for all (run w5: Hild, Godwin and Godgifu each recorded "Aldred drove
  // Hild out" as their own outcome, at 06:00, 12:00 and 18:00)
  const plot = g.plot && sim.plots.find(p => p.id === g.plot && p.status !== 'over'), starts = plot && (met || plot.members[id]?.part === 'started it' &&
    !(opts.passOn && Object.keys(plot.members).some(k => +k !== id && mindOf(sim, +k).goal?.plot === plot.id)));   // a lead that fades passes on
  // in the ledger: a plotline's end is news (it spreads); a lone villager's end, or a member leaving, stays with them
  const X = sim.agents[id].name, text = met ? (opts.news || `${X} got what they wanted: to ${g.aim}`) : `${X} gave up trying to ${g.aim}`;
  const known = starts ? circle(sim, id) : { [id]: 'did it' };
  const e = record(sim, { kind: met ? 'outcome' : 'gave up', level: 'goal', text, who: Object.keys(known).map(Number), known, cause: causeOf(sim, id), after: g.last || null });
  if (starts) spread(sim, cat, e, id, `What came of ${first(sim.agents[id])}'s plan to ${g.aim}?`, g.from);
  if (starts) {
    plot.status = 'over'; plot.ended = { t: sim.t, how, met };
    for (const k of Object.keys(plot.members).map(Number).filter(k => k !== id)) {
      remember(sim, k, met ? `On ${when(sim.t)} what you and ${X} wanted came about: ${g.aim}.` : `On ${when(sim.t)} ${X} gave up trying to ${g.aim}.`);
      if (mindOf(sim, k).goal?.plot === plot.id) mindOf(sim, k).goal = null;
    }
  }
  if (plot && !starts) leavePlot(sim, id, plot.id, how);
  m.goal = null; sim.agents[id].seek = null;
  // the thread that gave it isn't handed out again to them
  if (g.from) ((sim.goalOver ||= {})[g.from] ||= {})[id] = sim.t;
}
// an objective got or lost: into the ledger (as news, worded as the village would tell it), into memory; a loss is a
// setback, and past the villager's patience the goal is given up. Returns true if the goal ended.
function settle(sim, id, status, news, cat, out, why, how = '') {
  // (t2: "Oswin of the marsh was made to keep quiet by Oswin himself") the planner's news with someone doing it to themselves: not used
  if (news && /\bby (\w+)(?: [\w']+){0,3} (himself|herself|themselves)\b/i.test(news) || news && (n => n && new RegExp(`^${n}\\b.*\\bby ${n}\\b`).test(news))(news.match(/^(\w+)/)?.[1])) news = '';
  // (t8: "Hereswith force him to admit it in front of all villagers": the planner wrote the step, not what happened) news whose
  // doer is followed by a bare verb is not news
  const after = news && sim.agents.map(a => [a.name, first(a)]).flat().sort((a, b) => b.length - a.length).reduce((t, n) => t.startsWith(n + ' ') ? t.slice(n.length + 1) : t, news);
  const verb = after && after !== news ? after.split(/\s+/)[0].toLowerCase() : '';
  if (verb && /^[a-z]+$/.test(verb) && !/(ed|s)$/.test(verb) && !/^(was|had|got|made|took|gave|saw|told|went|came|left|found|lost|kept|held|said|met|ran|fell|won|stood|began|brought|could|would|did|might|swore|wrote|spoke|knew|thought|sent|paid|sold|bought|caught|fought|hid|stole|drove|struck|let|put|set|hit|cut|hurt|beat|shut|quit|spread)$/.test(verb)) news = '';
  const m = mindOf(sim, id), g = m.goal, X = sim.agents[id].name;
  const text = news || (status === 'got' ? `${X} brought about: ${g.objective}` : `${X} failed to bring about: ${g.objective}${how ? ` (${how})` : ''}`);
  const e = record(sim, { kind: status === 'got' ? 'objective got' : 'setback', level: 'goal', text, who: [id], known: circle(sim, id), cause: causeOf(sim, id), after: g.last || null });
  g.last = e.id;
  if (status === 'got' || news) spread(sim, cat, e, id, `How did ${first(sim.agents[id])} come to ${status === 'got' ? 'it' : 'fail'}?`, g.from);
  remember(sim, id, `On ${when(sim.t)} you ${status === 'got' ? 'got' : 'failed to get'}: ${g.objective}.`);
  const sp = status === 'lost' && g.plot && sim.plots?.find(p => p.id === g.plot && p.q);
  if (sp) for (const k of Object.keys(sp.members).map(Number)) if (k !== id) sim.whisper(k, sp.q.bad, MIND.setbackDoubt, 'learned of a setback');
  (g.objectives ||= []).push({ text: g.objective, status, t: sim.t, how });
  out.push({ who: id, why, objective: g.objective, status });
  const lost = g.objectives.filter(x => x.status === 'lost').length, limit = Math.round(patienceOf(sim, id) * (1 + standingOf(sim, id)));
  g.objective = null;
  if (status === 'lost' && lost >= limit) { endGoal(sim, id, `set back ${lost} times`, false, cat); return true; }
  return false;
}
// someone the aim names is gone for good (driven out, dead): asked plainly whether that is the aim come about. Inside the
// whole planner prompt the 7B model saw it 1 time in 4 (run w14: Hild driven out, "stop Hild's interference" planned on)
async function goneMeets(sim, id, opts) {
  // (L5: "gather more herbs (Leofrun Beorn's wife)" met by Beorn's death) the gone one named for themselves, not inside someone
  // else's name
  const g = mindOf(sim, id).goal, named = a => new RegExp(`\\b${first(a)}\\b`).test(sim.agents.filter(b => b !== a).map(b => b.name).sort((p, q) => q.length - p.length).reduce((t, n) => t.split(n).join(' '), g.aim));
  const x = sim.agents.find(a => a.gone && a.id !== id && a.goneAt > (g.t ?? 0) && !(g.goneAsked || []).includes(a.id) && named(a));
  if (!x) return null;
  (g.goneAsked ||= []).push(x.id);   // once each
  const r = await generate([{ role: 'user', content: `In a medieval village, ${sim.agents[id].name} wanted to ${g.aim}. Now ${x.name} is gone from the village for good (${x.gone}).\n\nanswer: is ${first(x)} being gone itself what ${first(sim.agents[id])} wanted (${first(x)} stopped, removed, or made to pay)? ` +
    `No if the aim was to find something out, to help or protect ${first(x)}, or for ${first(x)} to do or say something.` }],
    { format: JOIN, temperature: 0, seed: opts.seed });
  return r?.answer === 'yes' ? { met: true, news: `${x.name} was ${x.gone === 'dead' ? 'dead' : x.gone}, and with that ${first(sim.agents[id])} had what they wanted: to ${g.aim}` } : null;
}
// a step taken up: theirs to go and do (a talk: find them, village.js, for up to a day; a deed: the world carries it out below)
function takeStep(sim, id, st, deeds) {
  const m = mindOf(sim, id); m.goal.step = st;
  (m.moves ||= []).push(st.move); if (m.moves.length > 6) m.moves.shift();   // (34 of 38 steps were "confront" on run w2)
  if (TALK_MOVES.has(st.move) && st.person !== 'player') sim.agents[id].seek = { target: st.person, until: sim.t + 1440 };   // (to you: they come at a turn, curiosity.js)
  else if (st.deed) deeds.push([id, st]);   // (a food deed asks the other first: food.js)
  for (const k of st.with || []) sim.agents[k].seek = { target: id, until: sim.t + 1440, follow: true };   // (with them: after them, no talk of their own, village.js)
}
// a step with company is over: those who came remember it (what was said back, or what came of it) and plan on from there
function cameAlong(sim, id, st, what) {
  for (const k of st?.with || []) { const a = sim.agents[k]; if (!a || a.gone) continue;
    if (a.seek?.follow && a.seek.target === id) a.seek = null;
    remember(sim, k, `On ${when(sim.t)} you went with ${sim.agents[id].name} to ${st.text.replace(/^./, c => c.toLowerCase())}${what ? `: ${what}` : ''}.`);
    needPlan(sim, k, `went with ${first(sim.agents[id])}`); }
  planActs(sim, id, st);
}
// (Uri, 23 Oct: an acting stage, "if it fits the thesis") a plot is under way once its leader has done something with members
// beside them: no rule says when, only that they went (the planner named them, they were about and came). The village hears
// of it (news, a meme like any other: it can be taken up, stood against), and the members' plans see what the group has done.
// What comes of it is still the objectives' and the deeds'.
export function planActs(sim, id, st) {
  if (!MIND.acting) return;
  const g = mindOf(sim, id).goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot && p.status !== 'over');
  if (!plot || starterOf(plot) !== id) return;
  const came = (st?.with || []).filter(k => plot.members[k] && !sim.agents[k].gone);
  if (!came.length) return;
  plot.did = [...(plot.did || []), { t: sim.t, step: st.text, with: came }].slice(-4);
  if (plot.status === 'acting') return;
  plot.status = 'acting'; plot.acting = sim.t;
  const text = `${sim.agents[id].name}, with ${came.map(k => sim.agents[k].name).join(' and ')}, set about the plan to ${plot.aim}`;
  const e = record(sim, { kind: 'plan under way', level: 'goal', text, who: [id, ...came], goal: goalShot(sim, id, g), cause: causeOf(sim, id), after: g.last || null,
    known: Object.fromEntries([id, ...came].map(k => [k, 'did it'])) });
  spread(sim, sim.cat, e, id, `What are ${first(sim.agents[id])} and the others setting out to do?`, g.from);
}
// run the queued planner calls (at updateMinds: one model load for the batch); stale steps are planned again
export async function runPlans(sim, opts = {}) {
  for (const [id, m] of Object.entries(sim.mind || {})) {
    const st = m.goal?.step;
    if (st?.status === 'open' && sim.t - st.t >= MIND.staleDays * 1440) needPlan(sim, +id, 'stale');
  }
  if (MIND.viable) for (const [id, why] of [...(sim.planQueue || [])]) if (coasts(sim, id, why)) { sim.planQueue.delete(id); sim.coasted = (sim.coasted || 0) + 1; (sim.coastLog ||= []).push({ t: sim.t, who: id, why, aim: mindOf(sim, id).goal.aim }); }
  const out = [], later = [];
  // (20 Oct, p8: planning was half the look, one villager at a time) the objective checks only read, so they're asked for
  // everyone queued at once, the small model's and the big model's apart (the card holds one at a time), from the state at the
  // start of the look; each step is then planned in turn as before
  const pre = new Map(), queued = [...new Set([...(sim.planQueue || [])].map(([id]) => id))].filter(id => mindOf(sim, id).goal && !sim.agents[id].gone);
  // (Uri, 21 Oct, t2: 103 model loads in 30 min, the 7B and the 3B taking turns within each look) by model: the bigger model's
  // planners first, straight after the family settling (also the bigger model), each group's objectives then its steps; the
  // deeds, which ask other models (the one asked, the lord's price), after all the planning
  const isBig = new Map(queued.map(id => [id, bigPlanner(sim, id)])), prefetch = async big => { if (MIND.prefetch)
    await Promise.all(queued.filter(id => isBig.get(id) === big).map(async id => pre.set(id, { goal: mindOf(sim, id).goal, o: await planObjective(sim, id, opts) }))); };
  const order = [...(sim.planQueue || [])].sort((a, b) => (isBig.get(b[0]) ? 1 : 0) - (isBig.get(a[0]) ? 1 : 0)), deeds = [];
  let smallStarted = false;
  await prefetch(true);
  for (const [id, why] of order) {
    if (!isBig.get(id) && !smallStarted) { smallStarted = true; await prefetch(false); }
    const m = mindOf(sim, id);
    if (!m.goal || sim.agents[id].gone || sim.agents[id].leaving) continue;
    const p = pre.get(id); pre.delete(id);
    const t0 = Date.now(), g = m.goal, gm = await goneMeets(sim, id, opts);
    let o = gm || (p?.goal === g ? p.o : await planObjective(sim, id, opts));
    // (p13: Wilfrith "stood against" Beorn's plan, met at his first look on the news that Beorn confronted him) standing
    // against a plan is met only when that plan is over and came to nothing: the code knows
    const opp = g.vs?.plot && sim.plots?.find(x => x.id === g.vs.plot);
    if (!gm && o?.met && opp && !(opp.status === 'over' && !opp.ended?.met)) o = { ...o, met: false };
    // and when it has come to nothing, they have what they wanted
    else if (!gm && opp && opp.status === 'over' && !opp.ended?.met && !o?.met) o = { ...(o || {}), met: true, news: `${g.target ? `${g.target}'s plan` : 'The plan'} to ${opp.aim} came to nothing` };
    if (o?.met) {
      // a match needs the other's yes (the planner alone would wed anyone it judged willing)
      const w = await matchOf(sim, id, g, opts);
      if (w && !w.yes) { if (settle(sim, id, 'lost', `${sim.agents[w.partner].name} would not have the match`, opts.cat, out, why, 'refused')) continue; }
      else { out.push({ who: id, why, outcome: g.aim }); endGoal(sim, id, 'it came about', true, opts.cat, { news: o.news }); if (w?.yes) wed(sim, ...w.pair, opts.cat, w.defied); continue; }
    }
    if (o && (o.status === 'got' || o.status === 'lost') && settle(sim, id, o.status, o.news, opts.cat, out, why)) continue;
    // (v2: the planner rewords the objective at nearly every plan, so a new wording isn't progress; an objective got is)
    const fresh = o?.status === 'got' || o?.met;
    // (Uri, 21 Oct: goals must be actionable; t8's "Wilfrith Wanderer is aware of Hild's desire to speak with him" was met by
    // mentioning it) an objective that only someone knows of another's wish is not taken; the next look asks again
    if (o?.next && TRIVIAL_OBJ.test(o.next)) { out.push({ who: id, why, trivialObjective: o.next }); o.next = null; }
    if (o?.next && (!g.objective || o.status !== 'open')) { g.objective = o.next; out.push({ who: id, why, newObjective: o.next }); }
    g.flat = fresh || EVENT.test(why) ? 0 : (g.flat || 0) + 1;
    // an unusable answer is asked again once, then left for the next look (w3: three goals sat a day after one)
    const st = (await planStep(sim, id, opts)) || (await planStep(sim, id, { ...opts, seed: (opts.seed || 0) + 7 }));
    // (Uri, 19 Oct: an impossible aim, for which the planner can name no real step, look after look, drops fast; a stalled one,
    // with steps that haven't worked yet, goes on and is given up only past their patience, as before)
    if (!st) { if ((m.goal.noStep = (m.goal.noStep || 0) + 1) >= MIND.impossibleAfter) { endGoal(sim, id, 'there was no way to go about it', false, opts.cat); out.push({ who: id, why, objective: g.aim, status: 'lost' }); continue; }
      later.push(id); }
    else m.goal.noStep = 0;
    (sim.planLog ||= []).push({ t: sim.t, who: id, why, aim: g.aim, objective: g.objective, judged: o, step: st, ms: Date.now() - t0 });
    // the planner saying "done", or the same step again getting nowhere, is a setback: given up only past their patience
    if (st?.move === 'done' || st?.move === 'setback') {
      out.push({ who: id, why, step: st });
      // (settle clears the objective: checking it afterwards ended every goal at its first setback, run v25-patience-a)
      if (g.objective) { if (settle(sim, id, 'lost', '', opts.cat, out, why, st.text)) continue; }
      else { endGoal(sim, id, st.text, false, opts.cat); continue; }
      later.push(id); continue;   // planned again at the next look (the queue is cleared below)
    }
    if (st) { takeStep(sim, id, st, deeds); out.push({ who: id, why, step: st }); }
  }
  sim.planQueue?.clear();
  for (const [id, st] of deeds) if (mindOf(sim, id).goal?.step === st && !sim.agents[id].gone) await DEEDS[st.move].begin(sim, id, st);
  for (const id of later) needPlan(sim, id, 'setback');
  return out;
}
// (curiosity.js, PROPOSED) a step that was to go to you, done at a player turn or in the lab: remembered with what you said back,
// and planned on from there
// the plot of x's goal, begun now with x as its starter if they were alone in it
function plotOf(sim, x) {
  const m = mindOf(sim, x);
  if (m.goal.plot) return sim.plots.find(p => p.id === m.goal.plot);
  sim.plots ||= [];
  const plot = { id: `p${sim.plots.length + 1}`, aim: m.goal.aim, from: m.goal.from, topic: m.goal.topic, members: { [x]: { part: 'started it', t: sim.t } }, t: sim.t, status: 'forming' };
  sim.plots.push(plot); m.goal.plot = plot.id; m.goal.group = true;
  return plot;
}
// (Uri, 25 Oct: "player may join plots and factions") one who came to win you over: did you say yes, in what you said to them next
// (joinVerdict, as for a villager asked)? Yes: you're in their plot (plot.player; the members stay villagers), it counts in their
// following (standing.js), and its question is one you've engaged with. No: refused, as a villager's no. Neither: still asked, for
// MIND.youAskWait minutes
export async function youAnswer(sim, cat, id, words, opts = {}) {
  const ask = sim.playerAsked?.[id], g = sim.mind?.[id]?.goal;
  if (!ask || !words.trim()) return null;
  if (!g || g.aim !== ask.aim || sim.t - ask.t > MIND.youAskWait) { delete sim.playerAsked[id]; return null; }
  const X = sim.agents[id], r = await joinVerdict(`Stranger: ${words}`, first(X), 'Stranger', g.aim, opts);
  if (r === 'undecided') return null;
  delete sim.playerAsked[id];
  g.strength = Math.min(1, Math.max(0, g.strength + (r === 'agreed' ? MIND.convinceGain : -MIND.convinceLoss)));
  const plot = r === 'agreed' ? plotOf(sim, id) : g.plot && sim.plots.find(p => p.id === g.plot);
  if (r === 'agreed') { plot.player = { part: 'joined', t: sim.t }; if (cat && g.from) (await import('./memes.js')).noteAttention(sim, cat, [g.from]); }
  else if (plot) (plot.refused ||= {}).player = sim.t;
  remember(sim, id, `On ${when(sim.t)} you asked the stranger in the blue cloak to ${g.aim}, and they ${r === 'agreed' ? 'agreed to join you' : 'refused'}.`);
  return r;
}
export function stepWithYou(sim, id, words = '') {
  const st = sim.mind?.[id]?.goal?.step;
  if (st?.status !== 'open' || st.person !== 'player') return false;
  st.status = 'done'; st.done = sim.t; sim.agents[id].seek = null;
  if (st.move === 'convince') (sim.playerAsked ||= {})[id] = { t: sim.t, aim: sim.mind[id].goal.aim };   // (answered in what you say next: youAnswer)
  remember(sim, id, `On ${when(sim.t)} you ${st.text.replace(/^./, c => c.toLowerCase())}${words ? `: the stranger said: "${words.split(/\s+/).slice(0, 30).join(' ')}"` : ''}.`);
  needPlan(sim, id, 'step done');
  return true;
}
// should this meeting be voiced because one of them has a step naming the other?
export function stepMeeting(sim, e) {
  if (!MIND.on) return null;
  for (const [x, y] of [[e.speaker, e.listener], [e.listener, e.speaker]]) {
    const st = sim.mind?.[x]?.goal?.step;
    if (st?.status === 'open' && TALK_MOVES.has(st.move) && st.person === y) return { by: x, step: st };
  }
  return null;
}
// after a step's conversation: was it done, and did a "convince" work? (one small call, only for step talks)
// Did the one asked say yes? By their own words: the small model answered "yes" for 9 of 9 recruiting talks however they
// went (tests/minds "joins"), quote or no quote. So: phrases of yes and of no in the asked one's lines; the model is asked
// only when a line has both.
const YES = /\b(aye|yes|i'll help|i will help|happy to help|glad to help|count me in|i'm with you|i am with you|i'll join|i will join|i'll come|i'll stand|i'll do it|i'll do that|you can count on me|gladly|i'll go with you|i'll tell (them|everyone|anyone|the others)|i'll keep an eye|i'll watch)\b/i;
const NO = /\b(not me|i won't|i will not|i'll not|count me out|leave me out|i'd rather not|i'll have no part|find someone else|do your own|no part of|i can't help you|no interest|not my (business|concern|place)|nothing to do with (it|this|that)|leave it be|stay out of|keep out of)\b/i;
const JOIN = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
export async function joinVerdict(dialogue, asker, asked, aim, opts = {}) {
  const theirs = dialogue.split('\n').filter(l => l.toLowerCase().startsWith(asked.toLowerCase() + ':')).map(l => l.slice(l.indexOf(':') + 1));
  const yes = theirs.some(l => YES.test(l)), no = theirs.some(l => NO.test(l));
  if (yes !== no) return yes ? 'agreed' : 'refused';
  if (!yes) return 'undecided';
  const r = await generate([{ role: 'user', content: `${asker} asked ${asked} to join them: ${aim}. ${asked} answered:\n${theirs.join('\n')}\n\nanswer: in the end, is ${asked} saying yes or no?` }],
    { format: JOIN, temperature: 0, seed: opts.seed });
  return r?.answer === 'no' ? 'refused' : r?.answer === 'yes' ? 'agreed' : 'undecided';
}

// a deed is over (world/world.js calls this): the step is done, the doer remembers it, the village learns of it through
// the ledger and its news (born into those who did it, had it done to them, or saw it), and the doer plans again
export function deedDone(sim, id, { result = '', text, did = [id], to = [], saw = [], level = 'step', question }) {
  const m = mindOf(sim, id), g = m.goal, st = g?.step;
  if (st?.deed) { st.status = 'done'; st.done = sim.t; st.result = result; }
  noteYield(sim, g?.from ?? sim.plots?.find(p => p.id === g?.plot)?.from);   // (a deed done for a story, memes.js fatigue)
  remember(sim, id, `On ${when(sim.t)} ${text.replace(new RegExp(`^${sim.agents[id].name}\\b`), 'you')}.`);
  // the kin of whoever it was done to hear of a harm at once, as of a death (the user, 17 Oct: in w14 Hild's husband never
  // heard she had been driven out)
  const harm = !!DEEDS[st?.move]?.harms, kin = harm && MIND.kinHear ? sim.agents.filter(o => !o.gone && to.some(k => k !== o.id && sim.agents[k].family === o.family)).map(o => o.id) : [];
  const known = { ...Object.fromEntries(kin.map(k => [k, 'heard'])), ...Object.fromEntries(saw.map(k => [k, 'saw it'])), ...Object.fromEntries(to.map(k => [k, 'was there'])), ...Object.fromEntries(did.map(k => [k, 'did it'])) };
  const e = record(sim, { kind: st?.move || 'deed', level, harm, text, who: [...did, ...to], goal: g ? goalShot(sim, id, g) : null, cause: g ? causeOf(sim, id) : null, after: g?.last || null, known });
  if (g) g.last = e.id;
  spread(sim, sim.cat, e, id, question || `What happened when ${text.split(' ').slice(0, 6).join(' ')}?`, g?.from);
  for (const k of to) remember(sim, k, `On ${when(sim.t)} ${text}.`);
  if (st?.with) cameAlong(sim, id, st, text);
  if (g) needPlan(sim, id, `deed done${result ? ` (${result})` : ''}`);
  return e;
}
// a world module gives someone a goal (a kin's vengeance, a raider's purpose): the same rules as any goal
export const giveGoal = (sim, id, g) => setGoal(sim, id, { strength: 0.7, group: true, topic: null, from: null, ...g });
// a nudge from something that happened (a kinsman killed...): what someone in their place might want, in their prompt for a few
// days (MIND.nudgeDays); whether they take it up is theirs (the user, 19 Oct: goals are not handed out)
const STOP = new Set('a an the to of in on at for and or but is are was be it its this that with about from by as go get make do done some any find out see tell ask talk let us we i my me you your our their them they he she his her who what why how when where all more much village ashwick folk people everyone someone'.split(' '));   // (village etc.: in nearly every question, so they ground nothing)
const words = t => (t.toLowerCase().match(/[a-z']+/g) || []).map(w => w.replace(/'s$/, '').replace(/s$/, '')).filter(w => w.length > 2 && !STOP.has(w));
// (p4: "Hild returns to Ashwick" became a plot of 10) an aim that is only someone going somewhere isn't one
const MOVE_ONLY = /^(\w+\s+)?(returns?|goes|go|comes?|come back|walks?|heads?|travels?|leaves?|stays?|moves?)\b( (back|home|away))?( to| from| in| at)?\b/i;
// (PROJECT.md weak spot: "answer for X's disappearance" while X is alive) an aim that speaks of someone in the village as
// gone, dead or missing is built on a false rumour: the code knows who is here. Only words tied to their name count
// ("who killed Osgyth's brother" names Osgyth, alive, and is fine)
const GONE_OF = n => new RegExp(`\\b${n}(?:'s)? (?:disappearance|death|murder|killing|body|grave|whereabouts|vanishing)\\b|` +
  `\\b(?:disappearance|death|murder|killing|body|grave|whereabouts) of ${n}\\b|\\b${n} (?:is|was|has|had)(?: been)? (?:missing|dead|gone missing|vanished|disappeared|killed|murdered|drowned)\\b|` +
  `\\b(?:killed|murdered|drowned) ${n}\\b(?!'s)|\\bwhere ${n} (?:went|is|has gone|vanished)\\b`, 'i');
export const deadWrong = (sim, aim) => sim.agents.some(a => !a.gone && a.role !== 'child' && GONE_OF(a.name.split(' ')[0]).test(aim));
export function grounded(sim, aim, rec) {
  if (MOVE_ONLY.test(aim.trim()) && !/\b(ask|tell|find|confront|bring|drive|make|stop|clear|prove)\b/i.test(aim)) return false;
  if (deadWrong(sim, aim)) return false;
  if (namesIn(sim, aim).length) return true;
  // (or the belief it came from: "bandits stopped" from "Bandits hold up salt cart", "improve the harvest" from "The harvest was
  // poor" shared no word with their topic's question and were dropped, 22 Oct, runs/gates-s13)
  const q = new Set([...words(sim.topics.find(t => t.id === rec.topic)?.label || ''), ...words(rec.claim || '')]);
  return words(aim).some(w => q.has(w));
}
// a step toward taking an aim as one's own: adds gain (more for anger or grief) to their resolve toward it; a different aim
// takes over only once it has gathered more. Returns the goal to set once resolve reaches MIND.resolve, else null
function resolveToward(sim, id, n, gain) {
  const R = (sim.resolve ||= {}), mood = mindOf(sim, id).mood;
  const feel = !mood ? 0 : mood.kind === 'angry' || mood.kind === 'sad' ? mood.strength : mood.kind === 'afraid' ? mood.strength / 2 : 0;
  gain *= 1 + MIND.moodResolve * feel;
  const r = R[id];
  if (!r || r.aim === n.aim) R[id] = { ...n, sum: (r?.sum || 0) + gain, t: sim.t };
  else if (gain > r.sum) R[id] = { ...n, sum: gain, t: sim.t };
  else r.sum -= gain / 2;   // (a pull another way loosens the one they had)
  if (R[id].sum < MIND.resolve) return null;
  const { sum, t, ...g } = R[id]; delete R[id];
  return { aim: g.aim, group: !!g.group, topic: g.topic || null, from: g.from || null, target: g.target, strength: MIND.declared * 0.75, why: 'came to it', because: g.because || g.why || null };
}
// each look: everyone still nudged (and without a goal) gathers resolve by their drive; the rest lose some
async function resolveLook(sim, out) {
  const R = (sim.resolve ||= {});
  for (const a of sim.agents) {
    if (a.gone || a.role === 'child') continue;
    const m = mindOf(sim, a.id), n = nudgeOf(sim, a.id);
    // a side aim takes over when the goal has ended (side aims)
    const next = sideLook(sim, a.id);
    if (next && await setGoal(sim, a.id, { ...next, strength: Math.max(next.strength || 0, MIND.declared), why: next.why || 'meant to all along' })) { out.push({ who: a.id, aim: next.aim }); continue; }
    if (m.goal) {   // (with a goal: an event's nudge that gathers resolve becomes a side aim, not lost)
      if (n?.event && n.aim !== m.goal.aim) addSide(sim, a.id, { aim: n.aim, topic: n.topic, from: n.from, group: n.group, target: n.target, strength: 0.6, why: n.why });
      delete R[a.id]; continue; }
    if (!n) { if (R[a.id] && (R[a.id].sum *= MIND.resolveFade) < 0.1) delete R[a.id]; continue; }
    const drive = n.drive ?? driveOf(0.8, sim.dispositions[a.id], m.mood);   // (an event's nudge: as if sure of it)
    const g = resolveToward(sim, a.id, { aim: n.aim, topic: n.topic, from: n.from, group: n.group, target: n.target }, drive);
    if (g && await setGoal(sim, a.id, g)) {
      if (sim.nudges) delete sim.nudges[a.id];
      if (sim.eventNudges) delete sim.eventNudges[a.id];
      out.push({ who: a.id, aim: g.aim });
    }
  }
}
export function nudge(sim, id, n) { (sim.eventNudges ||= {})[id] = { ...n, t: sim.t }; }
// ── side aims (Uri, 20 Oct: "1 maybe 2"): what someone also means to do, beside their goal. Never planned (no model calls):
// in their prompt, so it can come up in talk; when the goal ends, the first takes over at the next look. An aim that would
// have been lost because they already had a goal (said in talk, a nudge's resolve, hunger) goes here
const sideCap = (sim, id) => { const S = MIND.sideAims; return (sim.dispositions[id]?.intelligence ?? 0.5) >= S.witAt || standingOf(sim, id) >= MIND.deliberate ? S.more : S.base; };
export function addSide(sim, id, g) {
  const m = mindOf(sim, id); if (!g?.aim || m.goal?.aim === g.aim) return false;
  const side = (m.side ||= []), had = side.find(x => x.aim === g.aim);
  if (had) { had.t = sim.t; return false; }
  side.unshift({ ...g, t: sim.t }); side.length = Math.min(side.length, sideCap(sim, id));
  return true;
}
function sideLook(sim, id) {
  const m = mindOf(sim, id); if (!m.side?.length) return null;
  m.side = m.side.filter(x => sim.t - x.t < MIND.sideDays * 1440 && grounded(sim, x.aim, { topic: x.topic }));
  return !m.goal && m.side.length ? m.side.shift() : null;
}
const nudgeOf = (sim, id) => { const e = sim.eventNudges?.[id]; return e && sim.t - e.t < MIND.nudgeDays * 1440 ? e : sim.nudges?.[id]; };
const MOVE_SEEN = { confront: 'confront', tell: 'go to', ask: 'questioning', convince: 'trying to win over', question: 'questioning', order: 'giving orders to' };
// a secret slips in the talk itself (the user, 19 Oct: giving it up is part of the dialogue): the keeper is voiced knowing it and
// strongly not wanting it known; if it slips anyway, it's theirs and the talk's doing. Whether they did is read off what they said by
// the extraction the talk goes through anyway (births.js): a claim of theirs found to be the secret's own news (the same claim)
// means it's out. No extra call (a yes/no on the line was blind with the 3B model, 0/3 clear slips, 19 Oct). The one they told
// knows it, and it's no longer kept from them.
export function slips(sim, rec) {
  const out = [];
  for (const cand of rec.candidates || []) {
    const y = cand.by, kept = Object.entries(sim.secrets?.[y] || {}), hit = kept.find(([, sec]) => sec.claim && sec.claim === cand.claim);
    if (!hit) continue;
    const [topic, sec] = hit, x = y === rec.a ? rec.b : rec.a, e = sim.ledger?.find(l => l.id === sec.entry);
    delete sim.secrets[y][topic];
    if (e && sim.agents[x]) { know(e, x, 'was told', sim.t, sim); sim.whisper(x, sec.claim, MIND.newsWitness, 'was told', y); }
    remember(sim, y, `On ${when(sim.t)} you let slip to ${sim.agents[x]?.name || 'the stranger'}: ${sec.text}.`);
    if (sim.agents[x]) remember(sim, x, `On ${when(sim.t)} ${sim.agents[y].name} let slip: ${sec.text}.`);
    out.push({ who: y, to: x, secret: sec.text });
  }
  return out;
}
async function stepOutcome(sim, rec, opts, cat) {
  for (const [x, y] of [[rec.a, rec.b], [rec.b, rec.a]]) {
    const m = mindOf(sim, x), st = m.goal?.step;
    if (st?.status !== 'open' || st.person !== y || !TALK_MOVES.has(st.move) || !sim.agents[y]) continue;   // (a step to you: stepWithYou, curiosity.js)
    const X = sim.agents[x], Y = sim.agents[y];
    st.status = 'done'; st.done = sim.t; X.seek = null;
    let result = '';
    // (talkevents.js) what came of it, read once for the news, the yes or no, and the one it was done to
    const out = talkEventsOn() ? await readOutcome({ by: first(X), to: first(Y), step: st.text, aim: m.goal.aim, move: st.move, dialogue: rec.dialogue }, opts) : null;
    if (out) { (rec.outcomes ||= []).push({ who: x, with: y, move: st.move, ...out }); sim.talkReads = (sim.talkReads || 0) + 1; }
    if (st.move === 'convince') {
      result = TALK.join && out?.answer ? out.answer : await joinVerdict(rec.dialogue, first(X), first(Y), m.goal.aim, opts);
      // (their standing is in the asked one's prompt, "has a following now": the answer is theirs, not tipped by a roll)
      (m.asked ||= {})[y] = sim.t;
      // each yes makes the goal stronger, each no weaker; enough refusals and they give it up
      m.goal.strength = Math.min(1, Math.max(0, m.goal.strength + (result === 'agreed' ? MIND.convinceGain : result === 'undecided' ? -MIND.convinceLoss / 3 : -MIND.convinceLoss)));
      // saying yes isn't enough if they hold the other answer to the goal's question with some conviction (all 5 asked said yes)
      if (result === 'agreed' && m.goal.topic) {
        const lens = lensOf(sim), vx = lens.inst.view(x, m.goal.topic), vy = lens.inst.view(y, m.goal.topic);
        if (vy.dominant && vy.dominant !== vx.dominant && vy.conviction > 0.5) result = 'said yes, but holds the other view';
      }
      // a yes joins the asker's plot: if the asker was alone in it, the plot starts now, with them as its starter
      if (result === 'agreed') plotOf(sim, x);
      if (result === 'agreed') await setGoal(sim, y, { aim: m.goal.aim, target: m.goal.target, group: true, topic: m.goal.topic, from: m.goal.from, strength: Math.max(0.6, m.goal.strength * 0.9), why: m.goal.why, because: m.goal.because, part: `persuaded by ${X.name}` });
      if (result !== 'agreed' && result !== 'undecided') { const plot = sim.plots?.find(p => p.id === m.goal.plot); if (plot) (plot.refused ||= {})[y] = sim.t; remember(sim, y, `On ${when(sim.t)} ${X.name} asked you to ${m.goal.aim}, and you refused.`); }
    }
    // what they said back, so the next plan knows what was learned
    const reply = rec.dialogue.split('\n').filter(l => l.toLowerCase().startsWith(first(Y).toLowerCase() + ':')).map(l => l.slice(l.indexOf(':') + 1).trim());
    const words = reply.length ? ` ${first(Y)} said: "${reply.join(' ').split(/\s+/).slice(0, 30).join(' ')}${reply.join(' ').split(/\s+/).length > 30 ? '...' : ''}"` : '';
    remember(sim, x, `On ${when(sim.t)} you ${st.text.replace(/^./, c => c.toLowerCase())}${result ? `: ${first(Y)} ${result}` : TALK.news === 'sentence' && out?.happened ? `: ${out.happened}` : ''}.${words}`);
    // (what they let slip, if anything, is read after extraction: slips; their words are in the memory below)
    if (st.move === 'order') {   // (what the leader said, as they said it: what the one told does with it is theirs, planned like any step)
      const said = rec.dialogue.split('\n').filter(l => l.toLowerCase().startsWith(first(X).toLowerCase() + ':')).map(l => l.slice(l.indexOf(':') + 1).trim()).join(' ').split(/\s+/).slice(0, 40).join(' ');
      remember(sim, y, `On ${when(sim.t)} ${X.name}, who leads you in this, came to tell you what to do${said ? `: "${said}"` : ''}.`);
      if (mindOf(sim, y).goal?.plot && mindOf(sim, y).goal.plot === m.goal.plot) needPlan(sim, y, `${first(X)} told them what to do`);
    } else if (st.move !== 'convince') remember(sim, y, `On ${when(sim.t)} ${X.name} came to you: ${st.move === 'confront' ? 'confronted you' : st.move === 'ask' ? 'asked what you knew' : st.move === 'question' ? 'questioned you hard' : 'told you'} about ${st.about || m.goal.aim}.${TALK.toTarget && out?.words ? ` You said: "${out.words}"` : ''}`);
    rec.minds.push({ who: x, step: st.text, move: st.move, with: y, result });
    cameAlong(sim, x, st, `${result ? `${first(Y)} ${result}.` : ''}${words}`.trim());
    if (cat) for (const w of (await news(sim, cat, rec, x, y, st, result, m.goal, opts, out)) || []) {
      const r = await react(sim, w, goalShot(sim, x, m.goal), w === y ? `${X.name} came to you to ${m.goal.aim}` : `saw ${X.name} ${MOVE_SEEN[st.move]} ${Y.name}`);
      if (r) rec.minds.push({ ...r, reacted: true });
    }
    if (!m.goal) continue;
    if (m.goal.strength < MIND.goalFloor) { endGoal(sim, x, 'too many turned you down'); continue; }
    needPlan(sim, x, `step done${result ? ` (${result})` : ''}`);
  }
}

// ── news: what happened at a step, as a belief the village can pass on. Born into the two who were there and whoever was
// near enough to see (MIND.witnessRadius in the open, the same building indoors); after that it spreads like any rumour.
// The wording is a fixed form per move: what happened, never why (the why is for the village to argue over).
export function witnesses(sim, x, y) {
  const a = sim.agents[x];
  return sim.agents.filter(o => o.id !== x && o.id !== y &&
    (a.inside ? o.inside === a.inside : !o.inside && Math.hypot(o.x - a.x, o.y - a.y) <= MIND.witnessRadius)).map(o => o.id);
}
async function news(sim, cat, rec, x, y, st, result, goal, opts = {}, out = null) {
  if (!MIND.news) return;
  // (f5: "asking Aldred about what he knows about what he knows": the planner's words said twice over, said once)
  const X = sim.agents[x].name, Y = sim.agents[y].name, about = (st.about || goal.aim).replace(/^(about|over|regarding|concerning)\s+/i, '').replace(/\b(\w+(?: \w+){2,})(?: about)? \1\b/gi, '$1');
  const [label, question] =
    st.move === 'question' ? [`${X} questioned ${Y} hard about ${about}${/^admitted/.test(result) ? `, and ${first(sim.agents[y])} ${result}` : ''}`, `What did ${first(sim.agents[x])} want out of ${first(sim.agents[y])}?`]
    : st.move === 'confront' ? [`${X} confronted ${Y} about ${about}`, `Why did ${first(sim.agents[x])} confront ${first(sim.agents[y])}?`]
    : st.move === 'tell' ? [`${X} went to ${Y} about ${about}`, `What did ${first(sim.agents[x])} tell ${first(sim.agents[y])}?`]
    // (L1: "asking Hereward about for grain", "asking Aelfwynn about to provide grain": the planner's for and to kept as said)
    : st.move === 'ask' ? [`${X} has been asking ${Y} ${/^(for|to) /i.test(about) ? about : `about ${about}`}`, `Why is ${first(sim.agents[x])} asking about ${about}?`]
    : result === 'agreed' ? [`${Y} has joined ${X} to ${goal.aim}`, `What are ${first(sim.agents[x])} and ${first(sim.agents[y])} planning?`]
    : result === 'refused' ? [`${Y} refused to join ${X} to ${goal.aim}`, `Why did ${first(sim.agents[y])} turn ${first(sim.agents[x])} down?`]
    : [`${X} tried to get ${Y} to ${goal.aim}`, `What is ${first(sim.agents[x])} after?`];
  // (talkevents.js, TALK.news) what came of it, after the move: the other one's words or the reader's sentence
  const tail = newsTail(out, first(sim.agents[y])), told = label + tail;
  // the same move between the same two again is the same news, told again: Tom confronting Beatrix three times made three
  // questions on run v22-news-a
  const key = `${st.move}|${result === 'agreed' || result === 'refused' ? result : ''}|${x}|${y}${tail ? `|${tail}` : ''}`;   // (a new outcome is new news)
  const known = (sim.newsKeys ||= {})[key], e = known && cat.entries.get(known) && !sim.baseClaims.get(known)?.gone ? cat.entries.get(known)
    : cat.birth({ label: told, topic: null, newTopic: question, value: 0.7, from: goal.from || null, origin: { kind: 'event', t: rec.t, by: x, with: y, move: st.move } });
  sim.newsKeys[key] = e.id;
  sim.whisper(x, e.id, MIND.newsSelf, 'was there'); sim.whisper(y, e.id, MIND.newsSelf, 'was there');
  const seen = witnesses(sim, x, y);
  for (const w of seen) sim.whisper(w, e.id, MIND.newsWitness, 'saw it');
  // the ledger: what happened, and who knows it so far (more will, by hearing, as the news claim spreads)
  const le = record(sim, { kind: st.move, level: 'step', text: told, outcome: out ? { words: out.words, happened: out.happened, goal: out.goal, threat: out.threat } : undefined, who: [x, y], claim: e.id, goal: goalShot(sim, x, goal), cause: causeOf(sim, x), after: goal.last || null,
    known: { [x]: 'did it', [y]: 'was there', ...Object.fromEntries(seen.map(w => [w, 'saw it'])) } });
  goal.last = le.id;
  // (TALK.toTarget) the one it was aimed at is asked, at the next look, what they mean to do about it (personalLook)
  if (TALK.toTarget && out) (sim.personalDue ||= {})[y] = { claim: e.id, t: sim.t, by: x };
  for (const k of [x, y, ...seen]) await keepSecret(sim, k, le, x, y, goal);
  (rec.news ||= []).push({ claim: e.id, label: e.label, again: !!known, witnesses: seen });
  return [y, ...seen];
}

// ── secrets: someone who did or saw a step may keep it to themselves (the user's rule, 16 Oct): by their character and the nature
// of what happened (the user, 19 Oct; emergence, not a model call per witness). Likelier the more it costs them or theirs to have
// it known: it was done to them, or by or to their kin; they're in on the scheme it served (plotters keep recruiting quiet); it was
// a stand against someone, or did harm. Scaled by how wary and how anxious they are. A bystander with nothing at stake rarely
// keeps quiet (56 secrets by day 4 of run w2, most of them onlookers', choked the news). A kept secret is never passed on (sim.js
// skips their side of talk on its question), and their prompt says they keep it to themselves. PLACEHOLDER weights
async function keepSecret(sim, k, e, x, y, goal) {
  const a = sim.agents[k], d = sim.dispositions[k], kin = o => sim.agents[o].family === a.family && o !== k;
  const plot = goal.plot && sim.plots?.find(p => p.id === goal.plot);
  const stake = k === x || k === y || kin(x) || kin(y) || !!plot?.members[k];
  let p = (stake ? MIND.secretBase : MIND.secretBase / 4) + (k === y ? 0.35 : 0) + (kin(x) || kin(y) ? 0.25 : 0) +
    ((k === x || plot?.members[k]) && e.kind === 'convince' ? 0.3 : 0) + (goal.vs ? 0.15 : 0) + (e.harm ? 0.2 : 0);
  p *= (0.5 + d.wariness) * (0.8 + 0.4 * d.neuroticism);
  if (!e.claim || !makeRng(hashSeed(sim.seed, `secret ${e.id} ${k}`)).chance(Math.min(0.9, p))) return false;
  const topic = sim.baseClaims.get(e.claim)?.topic;
  if (!topic) return false;
  ((sim.secrets ||= {})[k] ||= {})[topic] = { entry: e.id, claim: e.claim, text: e.text, t: sim.t };
  e.known[k].secret = true;
  remember(sim, k, `On ${when(sim.t)} you resolved to keep quiet that ${e.text.replace(/^./, c => c.toLowerCase())}.`);
  return true;
}
export const secretsText = (sim, id) => Object.values(sim.secrets?.[id] || {}).map(s => s.text).slice(-3).join('; ');
// ── reacting to someone else's goal. However you learn of it (you were there, you saw it, someone told you, or they
// said it to you), the same rule: if you share their view of its question (or are kin to them) and are driven enough,
// you take it up and join them; if you hold the other view, are kin to the one it's aimed at, or are that one, you set
// yourself against it. Standing against a goal is itself a goal (and a plotline others can join); hearing of a stand
// against, those on the first side join the first goal rather than standing against the stand.
// PLACEHOLDER words and thresholds (MIND.react*), the designer's call.
const goalShot = (sim, x, g) => ({ aim: g.aim, target: g.target || null, topic: g.topic || null, from: g.from || null, plot: g.plot || null,
  side: g.topic ? lensOf(sim).inst.view(x, g.topic).dominant : null, vs: g.vs || null, by: x });
// an aim about the villager themselves, other than defending themselves: Godwin took up "find out what Godwin wants",
// Wynflaed "find out the truth about Wynflaed Hale" (a smoke run, 16 Oct)
const aboutSelf = (a, aim) => new RegExp(`\\b${first(a)}\\b`, 'i').test(aim) && !/^(clear|defend|protect|prove|restore|save)\b/i.test(aim);
const named = (a, who) => !!who && new RegExp(`\\b${first(a)}\\b`, 'i').test(who);
// does a plan help or harm the one it names? (one question per plot, the planner's bigger model; null if it can't say)
const HELPS = { type: 'object', properties: { what_it_means_for_them: { type: 'string' }, for_them: { type: 'string', enum: ['good', 'bad'] } }, required: ['what_it_means_for_them', 'for_them'] };
const WANTS = { type: 'object', properties: { wants_it: { type: 'string', enum: ['yes', 'no'] } }, required: ['wants_it'] };
// asked two ways, kept only when both agree (tests/minds/helps.mjs: "good or bad for them" alone 9/12 with 3 wrong, among
// them "stop Wilfrith's suspicious activities" good for Wilfrith; "would they want it" alone 8/12, leaning no; both
// agreeing 7/12 right, 1 wrong, 4 left undecided, and undecided keeps the named one out of it, either side)
export async function helpsTarget(sim, plot) {
  const opts = { temperature: 0, model: MIND.planModel || undefined };
  const [a, b] = await Promise.all([
    generate([{ role: 'user', content: `Some villagers plan to: ${plot.aim}.\nwhat_it_means_for_them: one short sentence on what it would mean for ${plot.target} if it came about.\n` +
      `for_them: is that "good" or "bad" for ${plot.target}?` }], { ...opts, format: HELPS }),
    generate([{ role: 'user', content: `Some villagers plan to: ${plot.aim}.\nPut yourself in ${plot.target}'s place. Would ${plot.target} want this to happen? wants_it: "yes" or "no".` }], { ...opts, format: WANTS })]);
  const x = a?.for_them === 'good' ? true : a?.for_them === 'bad' ? false : null, y = b?.wants_it === 'yes' ? true : b?.wants_it === 'no' ? false : null;
  return x !== null && x === y ? x : null;
}
function ensurePlot(sim, x) {
  const m = mindOf(sim, x);
  if (m.goal.plot) return;
  sim.plots ||= [];
  // two who got the same goal from the same thread are one plotline (run v23-react-a had two "tell Wat about his whereabouts")
  const same = sim.plots.find(p => p.status !== 'over' && !p.vs === !m.goal.vs && p.aim === m.goal.aim);
  if (same) { same.members[x] = { part: 'had the same aim', t: sim.t }; m.goal.plot = same.id; m.goal.group = true; return; }
  const plot = { id: `p${sim.plots.length + 1}`, aim: m.goal.aim, from: m.goal.from, topic: m.goal.topic, members: { [x]: { part: 'started it', t: sim.t } }, t: sim.t, status: 'forming' };
  sim.plots.push(plot); m.goal.plot = plot.id; m.goal.group = true;
}
export async function react(sim, id, g, how) {
  if (!MIND.on || !MIND.react || id === g.by) return null;
  const a = sim.agents[id];
  if (!a || a.role === 'child') return null;
  const seen = ((sim.reacted ||= {})[id] ||= {}), key = `${g.by}|${g.aim}`;
  if (key in seen) return null;
  seen[key] = true;
  // (the user, 19 Oct: joining or standing against a plan works like coming to believe a belief) hearing of the plan is hearing
  // its question: those it's aimed at hear the case against it, anyone else the case for; what they come to hold, by the
  // belief rules and all else they hear, decides whether they join or stand against it (planLook)
  const h = sim.mind?.[g.by]?.goal;
  if (!h || h.aim !== g.aim || (!h.group && !h.plot)) return null;   // (a goal of one's own, not a plan others can join)
  if (!h.plot) ensurePlot(sim, g.by);
  const plot = sim.plots.find(p => p.id === sim.mind[g.by].goal.plot);
  if (!plot || !planQuestions(sim, plot)) return null;
  const aimed = named(a, plot.target ?? g.target);
  // the lord's plan (a decree, or heard of): their loyalty to those above them leans them for it or against it (lord.js)
  // (memetics: a plan pulls its hearers as hard as it is charged; a dull one barely recruits: memes.js)
  const ph = MIND.planHeard * (MEME.on ? pull(planCharge(sim, plot, h)) * progressPull(sim, plot) * moodPull(sim, g.by) : 1);   // (and the further it has got, and the teller's mood)
  if (isLord(sim.agents[g.by]) && !aimed) { const l = sim.dispositions[id]?.loyalty ?? 0.5;
    sim.whisper(id, plot.q.for, 2 * ph * l, how); sim.whisper(id, plot.q.against, 2 * ph * (1 - l), how); }
  else sim.whisper(id, aimed ? plot.q.against : plot.q.for, ph, how);
  return { who: id, heard: plot.id, how };
}
// ── a plan as a belief (the user, 19 Oct). Each plotline has two questions, born with it, spread by talk like any other:
//   join: "Should L's plan to X go ahead?" — for / against (and the built-in "nothing to it"). Members and anyone who hears of
//         it from one lean for; the one it's aimed at, against. Whoever comes to hold "for" firmly joins; "against", stands
//         against it; a member who no longer holds "for" leaves (planLook).
//   lead: "Is L going about it the right way?" — right / wrong. Members start on "right"; each setback they learn of is
//         evidence for "wrong", and doubts said in talk are sorted onto it like any claim. A member who comes to hold "wrong"
//         firmly breaks away and goes about it their own way; members who come to hold it after them follow them.
// PLACEHOLDER: the wordings, MIND.joinConviction, planHeard, setbackDoubt
export function planQuestions(sim, plot) {
  if (plot.q) return plot.q;
  const cat = sim.cat;
  if (!cat || plot.status === 'over' || !Object.keys(plot.members).length) return null;
  const L = sim.agents[starterOf(plot)], aim = plot.aim, o = move => ({ kind: 'plan', t: sim.t, by: L.id, with: L.id, move });
  const tgt = sim.agents.find(x => !x.gone && new RegExp(`\\b${first(x)}\\b`).test(aim) && x.id !== L.id);
  const f = cat.birth({ label: `${L.name} is right to ${aim}`, topic: null, newTopic: `Should ${first(L)}'s plan to ${aim} go ahead?`, value: 0.7, from: null, origin: o('plan') });
  // (20 Oct, p14: Beorn stood against Hereward's plan to clear Beorn's name) "must be stopped" was the named one's: its
  // appeal fit their temperament, so whoever a plan names leaned against it, helped or harmed. Both answers are the lead's;
  // where the named one comes down is up to talk
  const ag = cat.birth({ label: `${first(L)}'s plan to ${aim} must be stopped`, topic: f.topic, value: -0.7, from: null, origin: o('plan') });
  const good = cat.birth({ label: `${L.name} is going about it the right way`, topic: null, newTopic: `Is ${first(L)} going the right way about it (${aim})?`, value: 0.7, from: null, origin: o('lead') });
  const bad = cat.birth({ label: `${L.name} is going about it the wrong way`, topic: good.topic, value: -0.7, from: null, origin: o('lead') });
  for (const c of [f, ag, good, bad]) sim.baseClaims.get(c.id).plan = plot.id;   // (not a thread: no aims are drawn from these)
  plot.q = { join: f.topic, for: f.id, against: ag.id, lead: good.topic, good: good.id, bad: bad.id };
  plot.target = tgt?.name ?? plot.target ?? null;
  for (const k of Object.keys(plot.members).map(Number)) { sim.whisper(k, f.id, MIND.newsSelf, 'in on it'); sim.whisper(k, good.id, MIND.newsSelf, 'in on it'); }
  if (tgt) sim.whisper(tgt.id, ag.id, MIND.newsSelf, 'aimed at them');
  return plot.q;
}
// every look: what each villager holds of the open plans decides who joins, stands against, leaves or breaks away
export async function planLook(sim, opts = {}) {
  const lens = lensOf(sim), out = [];
  for (const plot of (sim.plots || []).filter(p => p.status !== 'over' && !p.vs)) {
    if (!planQuestions(sim, plot)) continue;
    const lead = starterOf(plot), L = sim.agents[lead], q = plot.q;
    // (p12 crashed here: a plot with no members left, not yet marked over: with no one on it, it's over and came to nothing)
    if (!Object.keys(plot.members).length) { plot.status = 'over'; plot.ended ??= { t: sim.t, how: 'came to nothing', met: false }; continue; }
    if (!L || !q) continue;
    const firm = (id, topic, claim) => { const v = lens.inst.view(id, topic); return v.dominant === claim && v.conviction >= MIND.joinConviction; };
    // members: still for it? still trust the lead?
    for (const k of Object.keys(plot.members).map(Number).filter(k => k !== lead)) {
      if (mindOf(sim, k).goal?.plot !== plot.id) continue;
      const v = lens.inst.view(k, q.join);
      if (v.dominant && v.dominant !== q.for && v.conviction >= MIND.joinConviction) { endGoal(sim, k, `no longer for ${first(L)}'s plan`, false, opts.cat); out.push({ who: k, left: plot.id }); continue; }
      if (firm(k, q.lead, q.bad)) out.push(...breakAway(sim, plot, k, opts));
    }
    // (p15: Wilfrith came to be against plans to clear Wilfrith's name, twice) the one a plan names could only ever oppose
    // it: kept from joining, never from standing against. Asked once per plot, of the bigger model: does it help or harm
    // them? They may then join one that helps them, and stand against one that harms them; until it's asked, neither
    if (plot.target && plot.helps === undefined) plot.helps = await helpsTarget(sim, plot);
    // everyone else: come to be for it, or against it
    for (const a of sim.agents.filter(a => !a.gone && a.role !== 'child' && !plot.members[a.id])) {
      const m = mindOf(sim, a.id), v = lens.inst.view(a.id, q.join);
      if (!v.dominant || v.conviction < MIND.joinConviction || m.goal?.plot === plot.id) continue;
      // (3 Nov, the 6-day run: Hereward left "resolve debts" for his own aim, was pulled back the same minute, and his own plot was
      // left empty) one who left it for a goal they took up after is not pulled back while that goal lives: the leaving was theirs
      if (m.goal && plot.left?.[a.id] && m.goal.t >= plot.left[a.id].t) continue;
      const isTarget = named(a, plot.target) || aboutSelf(a, plot.aim);
      if (v.dominant === q.for && (!isTarget || plot.helps === true) && plot.refused?.[a.id] == null) {
        if (await setGoal(sim, a.id, { joinPlot: plot.id, aim: plot.aim, target: plot.target, group: true, topic: plot.topic, from: plot.from, strength: v.conviction, why: 'came to be for it', part: `came to be for ${L.name}'s plan` })) {
          remember(sim, a.id, `On ${when(sim.t)} you came to be for ${L.name}'s plan to ${plot.aim}, and joined it.`); out.push({ who: a.id, joined: plot.id }); }
      } else if (v.dominant === q.against && !(m.goal?.vs?.plot === plot.id) && (!isTarget || plot.helps === false)) {
        const g = { aim: `stand against ${L.name}'s plan to ${plot.aim}`, target: L.name, group: true, topic: q.join, from: null, vs: { ...goalShot(sim, lead, mindOf(sim, lead).goal || { aim: plot.aim }), plot: plot.id }, strength: v.conviction, why: 'came to be against it' };
        if (await setGoal(sim, a.id, g)) { remember(sim, a.id, `On ${when(sim.t)} you came to be against ${L.name}'s plan to ${plot.aim}, and resolved to stand against it.`); out.push({ who: a.id, against: plot.id }); }
      }
    }
  }
  return out;
}
// a member who has come to think the lead goes about it the wrong way: follows one who broke away before them, or breaks away
function breakAway(sim, plot, i, opts) {
  const lead = starterOf(plot), L = sim.agents[lead].name, g = mindOf(sim, lead).goal || { aim: plot.aim }, X = sim.agents[i], m = mindOf(sim, i);
  const own = (sim.plots || []).find(p => p.splitFrom === plot.id && p.status !== 'over' && Object.keys(p.members).length);   // (an emptied one has no lead to follow: the p12 crash)
  if (own) {   // someone already went their own way: go with them
    delete plot.members[i]; delete plot.doubts?.[i]; own.members[i] = { part: `followed ${sim.agents[starterOf(own)].name}`, t: sim.t }; m.goal.plot = own.id;
    if (own.q) sim.whisper(i, own.q.for, MIND.newsSelf, 'in on it');
    remember(sim, i, `On ${when(sim.t)} you left ${L}'s plan and went with ${sim.agents[starterOf(own)].name}.`);
    if (Object.keys(own.members).length >= MIND.plotMin) own.status = 'gathering';
    return [{ who: i, follows: starterOf(own) }];
  }
  if (sim.t - (plot.lastSplit ?? -1e9) < MIND.fractureGap * 1440) { (plot.doubts ||= {})[i] ??= sim.t; return []; }   // (meanwhile they doubt aloud)
  delete plot.members[i]; delete plot.doubts?.[i];
  const p2 = { id: `p${sim.plots.length + 1}`, aim: plot.aim, from: plot.from, topic: plot.topic, members: { [i]: { part: 'started it', t: sim.t } }, t: sim.t, status: 'forming', splitFrom: plot.id };
  sim.plots.push(p2); plot.lastSplit = p2.lastSplit = sim.t;
  m.goal = { ...m.goal, plot: p2.id, step: null, objective: null, objectives: [], t: sim.t, group: true };
  remember(sim, i, `On ${when(sim.t)} you broke with ${L}: you mean to ${plot.aim} your own way.`);
  remember(sim, lead, `On ${when(sim.t)} ${X.name} broke with you and went their own way.`);
  const e = record(sim, { kind: 'split', level: 'goal', text: `${X.name} broke with ${L} over how to ${plot.aim}`, who: [i, lead],
    known: Object.fromEntries([...Object.keys(plot.members).map(Number), i].map(k => [k, k === i ? 'did it' : 'with them'])), cause: { by: lead, aim: plot.aim, plot: plot.id } });
  spread(sim, opts.cat, e, i, `Why did ${first(X)} break with ${first(sim.agents[lead])}?`, plot.from);
  needPlan(sim, i, 'broke away');
  return [{ who: i, split: plot.id, from: lead }];
}
// (the old name: tests and callers) the plan look for one plot's members
export const fractureCheck = (sim, lead, opts = {}) => planLook(sim, opts);
// everyone who has come to hold a step's news since the last look (most by hearing it told) now knows it, and reacts to it
async function reactToNews(sim) {
  const lens = lensOf(sim), out = [];
  for (const [id, e] of hearLedger(sim, (i, t) => lens.inst.view(i, t), MIND.heldShare)) {
    if (!e.goal) continue;
    const r = await react(sim, id, e.goal, `heard that ${e.text}`);
    if (r) out.push(r);
  }
  return out;
}

// an event told as news, as a step's is
export const spreadEvent = (sim, cat, e, by, question, from) => spread(sim, cat, e, by, question, from);
