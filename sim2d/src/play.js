// Headless player (19 Oct, Uri: "next run, interact as the player and see what happens"). births-headless.js --play=DIR
// pauses the clock at player turns (every --play-every sim minutes, by day) and writes DIR/turn-N.json: the hour, where
// everyone is, what the village is saying, the plots, and the last replies. It waits for DIR/move-N.json:
//   { "to": "Hild Cotter", "say": ["first line", "a second line, after her answer"] }   or   { "pass": true }   or   { "quit": true }
// Each line goes the way it does in the lab (main.js sayTo): how they take it, their reply in character, then the
// exchange through the extractor (births.js hearChat), so what you say can become what the village says.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { villagerReply, LLM } from './llm.js';
import { chatSystem, toneNote, takeOffence, leftYou, readForce, freshChat } from './chat.js';
import { tellName } from './pcname.js';
import { hearChat } from './births.js';
import { commonText } from './ledger.js';
import { remember, stepWithYou, when } from './minds.js';
import { whoComes, comeNote, noteCame } from './curiosity.js';
import { playerForce, AUTH, holderOf } from './authority.js';
import { sexOf } from './village.js';
import { takeHouse, isEmpty } from './property.js';
import { towardYou, noteChat, familiarity } from './familiar.js';
import { give as giveGoods, purseText, GOODS } from './goods.js';
import { spotOf, minuteOf, callGathering } from './appointments.js';

const PLACES = { tavern: 'in the alehouse', chapel: 'in the chapel', manor: 'at the hall', smithy: 'at the smithy', house: 'at home' };
const whereOf = a => a.inside ? PLACES[a.inside.kind] || `in the ${a.inside.kind}` : a.busy && a.talkingWith >= 0 ? 'talking with someone' : a.goalKey || 'about';
// what you'd catch around the village since your last turn: villagers passing on memes of the meme families you've
// engaged with (19 Oct: the best moment is hearing your own rumour come back from someone you never told)
function overheard(sim, cat) {
  const since = sim.playSeen ?? -1, att = sim.attention || {}, fam = id => cat.entries.get(id)?.family ?? id;
  sim.playSeen = sim.t;
  return cat.talks.filter(r => r.t > since && r.a !== 'player' && r.b !== 'player').flatMap(r => (r.candidates || [])
    .filter(c => c.claim && att[fam(c.claim)] && c.by !== 'player' && sim.agents[c.by])
    .map(c => `${sim.agents[c.by].name} to ${sim.agents[c.by === r.a ? r.b : r.a]?.name}: "${c.label}"`)).slice(-5);
}
// what became of the stories you touched: each meme family you engaged with, how many hold it, who it nudges, the goals and
// plots grown from it (19 Oct, Uri: "I want to see more player interaction outcomes")
export function yourStories(sim, cat) {
  const lens = sim.models.find(m => m.def.id === sim.lens) || sim.models[0], fam = id => cat.entries.get(id)?.family ?? id;
  return Object.entries(sim.attention || {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([f, n]) => {
    const root = cat.entries.get(f); if (!root) return null;
    const members = cat.list().filter(e => fam(e.id) === f).map(e => e.id);
    const hold = sim.agents.filter(a => !a.gone && a.role !== 'child' && members.includes(lens.inst.view(a.id, root.topic).dominant)).map(a => a.name.split(' ')[0]);
    const nudged = Object.entries(sim.nudges || {}).filter(([, x]) => members.includes(x.from)).map(([i]) => sim.agents[i].name.split(' ')[0]);
    const goals = Object.entries(sim.mind || {}).filter(([, m]) => m.goal && members.includes(m.goal.from)).map(([i, m]) => `${sim.agents[i].name.split(' ')[0]}: ${m.goal.aim}`);
    return { story: root.label, versions: members.length, engaged: n, held_by: hold, nudged, goals };
  }).filter(Boolean);
}
export function playState(sim, cat, n, last) {
  const live = (sim.plots || []).filter(p => p.status !== 'over');
  const top = cat.list().map(e => [e, Object.values(sim.history.at(-1)?.snap?.[sim.lens]?.[e.topic]?.dom || {}).length ? (sim.history.at(-1).snap[sim.lens][e.topic].dom[e.id] || 0) : 0])
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e, sh]) => `${e.label} (${Math.round(sh * 100)}% hold it)`);
  return { turn: n, time: `day ${Math.floor(sim.t / 1440)} ${String(Math.floor(sim.t / 60) % 24).padStart(2, '0')}:${String(sim.t % 60).padStart(2, '0')}`,
    people: sim.agents.filter(a => !a.gone && a.role !== 'child').map(a => `${a.name} (${a.role}), ${whereOf(a)}`),
    setting: commonText(sim), saying: top, plots: live.map(p => `${p.aim} (${Object.keys(p.members).length})`),
    attention: sim.attention || {},
    overheard: overheard(sim, cat), yours: yourStories(sim, cat), last,
    // (Uri, 24 Oct: the Haiku run, lord of Ashwick and sons) your household and who holds the lord's powers, as anyone would know it
    you: { wife: sim.playerSpouse != null ? sim.agents[sim.playerSpouse]?.name : null, children: sim.agents.filter(a => a.parents?.includes('player') && !a.gone).map(a => `${a.name} (${sexOf(a) === 'm' ? 'son' : 'daughter'})`),
      expecting: sim.playerSpouse != null && !!sim.agents[sim.playerSpouse]?.pregnant },
    powers: Object.fromEntries(Object.keys(AUTH.powers).map(k => [AUTH.powers[k].text, (h => h === 'player' ? 'player' : h == null ? 'no one' : sim.agents[h]?.name)(holderOf(sim, k))])) };
}
// opts.hold (Uri, 22 Oct: the sim doesn't pause for the player): the villager stays where they are, in no other talk, until the chat ends
export async function playTurn(sim, cat, dir, n, chats, last, waitS = 180, opts = {}) {
  mkdirSync(dir, { recursive: true });
  const T = { start: Date.now() }, lap = k => { T[k] = (T[k] || 0) + Date.now() - (T.at || T.start); T.at = Date.now(); };   // (the speed audit: where a turn's seconds go)
  // (curiosity.js, PROPOSED) someone drawn to you comes up and speaks first: in the turn as "came" ({ by, says, why }). Answer
  // them with a move to them (or with "say" and no "to"); a pass, or a move to someone else, leaves them unanswered
  let came = null;
  const c = whoComes(sim, cat, x => x.busy > 0 && x.talkingWith >= 0 || !!x.steer || !!x.fight || !!x.leaving);
  if (c) {
    const a = sim.agents[c.id], hist = chats.get(a.id) || []; chats.set(a.id, hist); await freshChat(sim, a, hist);
    if (opts.hold) { a.busy = 1e9; a.talkingWith = 'player'; }
    const says = await villagerReply(a, chatSystem(sim, cat, a, { where: whereOf(a), turns: hist.length / 2 }), hist, comeNote(sim, c)); lap('came');
    noteCame(sim, a.id);
    if (says && says !== '...') came = { id: a.id, by: a.name, says, why: c.why, step: !!c.step };
    else if (opts.hold) { a.busy = 0; a.talkingWith = -1; }
  }
  const state = playState(sim, cat, n, last);
  // (12 Nov) the meetings you have agreed (appointments.js), and how each stands: yours to keep with the move { "go": true }
  const hh = t => `day ${Math.floor(t / 1440)} at ${String(Math.floor(t % 1440 / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  state.gatherings = (sim.appointments || []).filter(ap => ap.open && (ap.who.includes('player') || ap.news?.known)).map(ap => `at ${ap.place.label}, ${hh(ap.at)}${ap.about ? `, about ${ap.about}` : ''}: ` +
    (ap.status === 'over' ? `over; ${Object.keys(ap.came || {}).length} came` : `${Object.values(ap.going).filter(Boolean).length} mean to come, ${Object.keys(ap.came || {}).length} there now`));
  state.meetings = (sim.appointments || []).filter(ap => !ap.open && ap.who.includes('player')).map(ap => { const o = ap.who.find(x => x !== 'player'), nm = sim.agents[o]?.name;
    return `with ${nm} at ${ap.place.label}, ${hh(ap.at)}: ` + (ap.status === 'agreed' ? 'agreed' : ap.status === 'on' ? `the hour is near; ${nm.split(' ')[0]} ${ap.going[o] ? 'means to come' : 'will not come'}${ap.came?.[o] ? ' and is there' : ''}${ap.came?.player ? '; you are there' : ''}`
      : `over; ${ap.came?.[o] ? 'they came' : 'they did not come'}, ${ap.came?.player ? 'you came' : 'you did not come'}`); });
  if (GOODS.on && sim.playerInv) state.purse = purseText(sim, 'player');
  if (came) state.came = { by: came.by, says: came.says, why: came.why };
  writeFileSync(`${dir}/turn-${n}.json`, JSON.stringify(state, null, 1));
  const file = `${dir}/move-${n}.json`;
  // (never stuck: no move within waitS seconds is a pass, and the run goes on)
  for (let s = 0; !existsSync(file); s++) { if (s >= waitS * 10) return { said: [], timedOut: true }; await new Promise(r => setTimeout(r, 100)); }   // (checked every 0.1 s: it was every 1 s, up to 2.5 s idle a turn)
  await new Promise(r => setTimeout(r, 50));   // (the file written whole)
  const mv = JSON.parse(readFileSync(file, 'utf8')); lap('waitMove');
  if (came && !mv.to && mv.say) mv.to = came.by;   // (said with no one named: to the one who came up)
  const a0 = !mv.quit && !mv.pass && mv.to && sim.agents.find(x => !x.gone && (x.name === mv.to || x.name.split(' ')[0] === mv.to || x.role === mv.to));   // (or by role: the same move on any seed)
  if (came && a0?.id !== came.id) {   // you left them unanswered
    const x = sim.agents[came.id]; if (opts.hold && x.talkingWith === 'player') { x.busy = 0; x.talkingWith = -1; }
    remember(sim, came.id, `On ${when(sim.t)} you went up to the stranger in the blue cloak, who ${a0 ? `turned to ${a0.name} instead` : 'gave you no answer'}.`);
  }
  const cameSaid = came && a0?.id === came.id ? [{ you: '', them: came.says, left: false, claims: [], came: true }] : [];
  if (mv.quit) return { quit: true };
  if (mv.take) {
    const h = sim.book && sim.map.buildings.find(x => x.kind === 'house' && isEmpty(sim, x));
    const r = h ? takeHouse(sim, 'player', h) : { yes: false, text: sim.book ? 'no house stands empty' : 'no book of houses (--food)' };
    return { did: 'take house', result: r.yes ? 'yes' : 'no', text: r.text, said: [] };
  }
  // (12 Nov, appointments.js) you call a gathering: { "gather": { "place": "the hall", "side": "at it", "day": "none", "time": "at dusk", "about": "the rent" } }
  if (mv.gather) {
    const g = mv.gather, p = spotOf(sim, g.place, g.whose || 'none', g.side || 'at it', 'player', 'player'), at = p && minuteOf(sim, g.day || 'none', g.time);
    if (!p || at == null) return { did: 'gather', result: 'no', text: 'no such place or hour', said: [] };
    callGathering(sim, ['player'], p, at, g.about || '');
    return { did: 'gather', result: 'yes', text: `You called all who will come to gather at ${p.label}; those near heard it`, said: [] };
  }
  // (12 Nov, goods.js) you give them something of yours: { "to": "Hild", "give": { "kind": "coin", "n": 2 } }
  if (mv.give && mv.to) {
    const g = sim.agents.find(x => !x.gone && (x.name === mv.to || x.name.split(' ')[0] === mv.to));
    if (!g) return { said: [], error: `no one called ${mv.to}` };
    if (sim.world) { const you = sim.playBody ||= { x: 0, y: 0, hp: 20, maxHp: 20, name: 'the stranger in the blue cloak' }; you.x = g.x + 0.5; you.y = g.y; sim.world.setPlayer(you); }
    const r = giveGoods(sim, 'player', g.id, mv.give.kind, Number(mv.give.n) || 1);
    return { to: g.name, did: 'give', result: r.got ? 'yes' : 'no', text: r.text.replace(/^the stranger in the blue cloak/, 'You'), said: [] };
  }
  // (12 Nov) you go to the place of the next meeting you agreed, and wait there (in the lab you walk there yourself)
  if (mv.go) {
    const ap = (sim.appointments || []).filter(x => x.who.includes('player') && x.status !== 'over').sort((p, q) => p.at - q.at)[0];
    if (!ap || !sim.world) return { did: 'go', result: 'no', text: ap ? 'no world: nowhere to stand' : 'you have agreed no meeting that is still to come', said: [] };
    const d = ap.place.building ? ap.place.building.door : ap.place.tile, you = sim.playBody ||= { x: 0, y: 0, hp: 20, maxHp: 20, name: 'the stranger in the blue cloak' };
    you.x = d % sim.map.W; you.y = (d / sim.map.W) | 0; sim.world.setPlayer(you);
    return { did: 'go', result: 'yes', text: `You went to ${ap.place.label} and waited there`, said: [] };
  }
  if (mv.pass || !mv.to) return { said: [], came };
  const a = a0;
  if (!a) return { said: [], error: `no one called ${mv.to}` };
  // (Uri, 26 Oct: a player who acts) a blow, as in the lab (world.js playerStrikesVillager): you go up to them and strike; or you
  // move into a house that stands empty (property.js takeHouse). Both are deeds the village sees and hears of, as the lab's
  if (mv.strike) {
    if (!sim.world) return { to: a.name, did: 'strike', result: 'no', text: 'no world: no bodies to strike' };
    const you = sim.playBody ||= { x: 0, y: 0, hp: 20, maxHp: 20, name: 'the stranger in the blue cloak' };
    you.x = a.x + 0.5; you.y = a.y; you.down = false; you.hp = Math.max(you.hp, 5); sim.world.setPlayer(you);
    const r = sim.world.playerStrikesVillager(you);
    return { to: a.name, did: 'strike', result: r ? (r.dead ? 'killed' : r.hit ? 'hit' : 'missed') : 'no one within reach', text: r ? `You struck at ${a.name}: ${r.dead ? 'they are dead' : r.hit ? 'a blow landed' : 'you missed'}` : 'no one within reach' };
  }
  // (authority.js, Uri 22 Oct) the player at bladepoint, or giving an order: the same as a villager's deed
  if (mv.threaten || mv.command) {
    const r = await playerForce(sim, a.id, mv.threaten ? 'threaten' : 'command', mv.threaten || mv.command);
    return { to: a.name, did: mv.threaten ? 'threaten' : 'command', result: r.yes ? 'yes' : 'no', text: r.text };
  }
  if (sim.playBody) { sim.playBody.x = a.x + 0.5; sim.playBody.y = a.y; }   // (you have left where you waited: you are with them now)
  const hist = chats.get(a.id) || []; chats.set(a.id, hist); await freshChat(sim, a, hist);   // (a talk long over: kept as their memory of it)
  const said = [...cameSaid];
  if (opts.hold) { a.busy = 1e9; a.talkingWith = 'player'; }
  try {
  for (const text of [].concat(mv.say || [])) {
    T.at = Date.now(); const [off, force] = await Promise.all([takeOffence(sim, a, text, hist), readForce(sim, a, text).catch(() => null)]), tone = toneNote(text, towardYou(sim, a.id)); lap('offence');
    // (a threat or an order read from what was said, as in the lab: main.js sayTo)
    const forced = force?.kind ? await playerForce(sim, a.id, force.kind, force.demand) : null;
    if (force?.name) tellName(sim, cat, a, force.name);   // (a name you gave for yourself: chat.js readForce, as the lab)
    if (forced) tone.note = `${tone.note || ''} (What just happened: ${forced.text}. Answer as one who ${forced.yes ? 'gave way' : 'did not give way'}.)`.trim();
    if (off.note) { tone.note = `${tone.note || ''} (${off.note})`.trim(); tone.maxTokens = off.maxTokens; }
    const reply = await villagerReply(a, chatSystem(sim, cat, a, { where: whereOf(a), turns: hist.length / 2 }), hist, text, tone); lap('reply');
    const left = LLM.left;
    noteChat(sim, a.id, (off.feels && off.feels !== 'fine' && off.feels !== 'pleased') || left);   // (familiar.js)
    hist.at = sim.t;   // (the talk's last line: freshChat)
    said.push({ you: text, them: reply, left: !!left, claims: [], ...(forced ? { forced: forced.text } : {}) });
    if (left) { leftYou(sim, a); break; }
  }
  // what was said, all exchanges read in one go (walking off, they still heard it); each claim told under the exchange it came from
  T.at = Date.now();
  const rec = said.length ? await hearChat(sim, cat, a, said.map(x => [x.you, x.them])) : null; lap('hear');
  const ends = (rec?.pairLines || []).reduce((acc, n) => [...acc, (acc.at(-1) || 0) + n], []);
  for (const c of rec?.candidates || []) { const k = Math.max(0, ends.findIndex(e => (c.line || 1) <= e));
    said[Math.min(k, said.length - 1)]?.claims.push(`${c.outcome}: ${c.label}${c.outcome === 'unsaid' ? ` [${c.why}]` : c.quote ? `  ← "${c.quote}"` : ''}`); }
  if (cameSaid.length && came.step) stepWithYou(sim, a.id, said.filter(x => x.you).map(x => x.you).join(' '));   // (their step was to come to you)
  } finally { if (opts.hold && a.talkingWith === 'player') { a.busy = 0; a.talkingWith = -1; } }
  return { to: a.name, said, ...(cameSaid.length ? { came: true } : {}), familiarity: +familiarity(sim, a.id).toFixed(2), timing: Object.fromEntries(['came', 'waitMove', 'offence', 'reply', 'hear'].map(k => [k, +((T[k] || 0) / 1000).toFixed(1)])) };
}
