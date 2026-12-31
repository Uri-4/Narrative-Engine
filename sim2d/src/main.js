import { towardYou, noteChat } from './familiar.js';
import { Sim, defaultParams } from './sim.js';
import { MIN_PER_DAY, householdWord, MOVE, oe } from './village.js';
import { SCENARIO, BLANK, EMPTY, EMPTY_RICH, LORE_RICH, LORE_SMALL } from './scenario.js';
const STARTS = { rich: EMPTY_RICH, empty: EMPTY, blank: BLANK, normal: SCENARIO, lore: LORE_RICH, loreSmall: LORE_SMALL };
import { MODELS } from './models/index.js';
import { TILE } from './map.js';
import { buildBackground, drawFrame, drawNames, drawBuildings, drawHousehold, pick, CLAIM_COLORS } from './render.js';
import { drawChart, hoverIndex } from './chart.js';
import { LLM, villagerReply } from './llm.js';
import { setVoice } from './prompts4b.js';
import { tellName } from './pcname.js';
import { chatSystem, toneNote, takeOffence, leftYou, GRUDGE, grudgeOf, walkOffAt, readForce, freshChat } from './chat.js';
import { Catalogue } from './catalogue.js';
import { BIRTH, voice, voiceOdds, capture, hearChat, settleFamilies } from './births.js';
import { BUDGET, makeBudget, offer, draw, due as drawDue, estimate } from './budget.js';
import { timed } from './calendar.js';
import { MIND, mindOf, goalPull, updateMinds, runPlans, standingOf, stepWithYou } from './minds.js';
import { appointmentLook, registerGatherDeed, spotOf, minuteOf, callGathering, WIDE } from './appointments.js';
import { setupGoods, registerGoodsDeeds, give as giveGoods, held, purseText } from './goods.js';
import { whoComes, comeNote, noteCame } from './curiosity.js';
import { isCommon } from './ledger.js';
import { WORLD, createWorld } from './world/world.js';
import { playerForce } from './authority.js';
import { FOOD, setupFood, registerFoodDeeds } from './food.js';
import { setupProperty, takeHouse, isEmpty, houseLabel } from './property.js';
import { snapshot, restore } from './snapshot.js';
import { registerAuthority } from './authority.js';
import { describeDisposition } from './dispositions.js';
import { makeRng, hashSeed } from './rng.js';
import { statusOf, statusColor } from './status.js';
import { MEME } from './memes.js';   // (small-sim tweaks from the address: ?meme= ?cap= ?fatigue=)
const tagOf = a => { const t = statusOf(sim, a); return t ? { text: t, color: statusColor(t) } : null; };   // (12 Nov: the tag over a head)

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const CSS = {
  muted: css('--muted'), grid: css('--grid'), text2: css('--text-2'), surface: css('--surface'), undecided: css('--undecided'),
};
// (24 Oct, the voicing budget: a 16-minute game day, the clock never waiting for the model: budget.js)
const SPEEDS = [
  { label: '1 day per 16 min', tps: 1.5 }, { label: '2 min per sec', tps: 2 }, { label: '10 min per sec', tps: 10 }, { label: '30 min per sec', tps: 30 }, { label: '2 hours per sec', tps: 120 },
  { label: '8 hours per sec', tps: 480 }, { label: '1 day per sec', tps: 1440 }, { label: '4 days per sec', tps: 5760 },
];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PLACES = { house: 'at home', tavern: 'in the alehouse', chapel: 'in the chapel', manor: 'at the hall', smithy: 'in the smithy' };
const DOING = { sleep: 'asleep', mass: 'going to church', tavern: 'going to the alehouse', evening: 'heading home',
  well: 'at the well', play: 'playing', work: 'working', steerraid: 'raiding the houses', steercamp: "at the raiders' camp by the road", steerfight: 'fighting', steerflee: 'running for home', steerleave: 'leaving Ashwick' };

// a test sim's window (?name=, 14 Dec) starts from the defaults every time, the same as the headless runs, and never reads or
// changes what this browser remembers of Uri's own lab (rule, start, village text, story switches): those made the first
// lab rounds a different village from the headless ones
const TEST_SIM = new URLSearchParams(location.search).has('name'), testStore = new Map();
const store = TEST_SIM ? { get: k => testStore.get(k) ?? null, set: (k, v) => testStore.set(k, String(v)) } : {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

const params = defaultParams();
// One rule at a time: the village runs only the chosen rule, and every panel shows it. Switching restarts.
let rule = MODELS.some(M => M.id === store.get('rule')) ? store.get('rule') : 'evidence';
const canvas = $('#map'), ctx = canvas.getContext('2d');
const buf = document.createElement('canvas'), bctx = buf.getContext('2d');   // native-resolution pixel frame
let sim, bg, displayScale = 1;
// play mode (Uri, 27 Oct: "get the graphics playable"): the village as a game. The map fills the window at a fixed zoom and the
// camera follows you; names only for those near you; what you can do here shown over the map. ?game opens in it (?play already starts the clock); the button keeps it
let playMode = new URLSearchParams(location.search).has('game') || store.get('playMode') === '1';
const PLAY = { tilesWide: 30, nameReach: 7 };   // PLACEHOLDER: how much of the village you see across, how near a villager is named
const cam = { x: 0, y: 0 };   // the view's top-left, in native pixels (0, 0 in the lab: the whole map)
const lens = { model: 0, topic: SCENARIO.topics[0].id, selected: -1, pinned: new Set(), focus: null };
let playing = false, speed = 0, acc = 0, hover = null, chartsDirty = true, showNames = true;
let buildingCycle = { building: null, index: -1 };
const chats = new Map();
let coming = null, lastComeLook = -1e9;   // (curiosity.js: the one walking over to you, and when it was last looked for)
// belief births: voiced conversations queue up here; the clock keeps running while the LLM works
let budget = null, clockScale = 1;   // (budget.js: the voicing budget; the clock's slowing when must-voice talks outrun it)
let cat, voiceRng, talkQueue = [], voicing = false, birthsOn = false, epoch = 0, topicCount = 0, catDirty = true;
let lastApptLook = -1e9, apptBusy = false;   // appointments: the last look, and one running
// the village as it stood at dawn (snapshot.js; Uri, 24 Oct: "if player dies make it restart the day"): kept each dawn and at the
// start, put back when you die. DAWN: the hour the day is kept at, PLACEHOLDER
const DAWN = 6 * 60;
let dawnSnap = null, dawnDay = null;
const dayOf = t => Math.floor((t - DAWN) / 1440);
function keepDawn() { dawnSnap = snapshot(sim, cat, chats, you, budget); dawnDay = dayOf(sim.t); }
// minds (minds.js): every MIND.every sim minutes goals are looked at and planned, in the same queue as voiced talks
// (Ollama runs one request at a time)
let mindsDue = false, nextMinds = 0, mindsBusy = false, mindsSig = '';
let tab = store.get('tab') || 'village', needsDraw = true, lastDraw = 0, feedHover = false;
// Dormant claims: still in the sim (latent, they can come back), only tucked away in the catalogue, bios and charts.
// Rule: a day old and held by at most one villager (main view or doubt) under the rule being viewed, so the
// drawer always agrees with the "Held by" counts shown. (It used to always use the memory keeper, which put
// claims "held by 20 under The averager" in the drawer.)
// c.curation = 'hidden' | 'shown' overrides the rule (the Hide / Keep visible buttons).
let dormant = new Set(), lastDormancy = 0;
const DORMANT_AFTER = MIN_PER_DAY, DORMANT_MAX_HOLDERS = 1;
const dormancyModel = () => lensModel().def.id;
function updateDormancy(force = false) {
  if (!force && performance.now() - lastDormancy < 1000) return false;
  lastDormancy = performance.now();
  const snap = sim.snapshot()[dormancyModel()], n = sim.agents.length, next = new Set();
  for (const c of cat.list()) {
    const r = snap[c.topic], held = Math.round(((r?.dom[c.id] || 0) + (r?.lat[c.id] || 0)) * n);
    const auto = sim.t - (c.bornAt ?? c.origin.t ?? 0) >= DORMANT_AFTER && held <= DORMANT_MAX_HOLDERS;
    if (c.curation === 'hidden' || (c.curation !== 'shown' && auto)) next.add(c.id);
  }
  const changed = next.size !== dormant.size || [...next].some(id => !dormant.has(id));
  dormant = next;
  if (changed) { buildTopics(); buildCompare(); chartsDirty = true; catDirty = true; }
  return changed;
}
const isDormant = id => dormant.has(id);

// ---------- setup ----------
SPEEDS.forEach((s, i) => $('#speed').add(new Option(s.label, i, i === speed, i === speed)));
MODELS.forEach(M => $('#rule').add(new Option(M.name, M.id, M.id === rule, M.id === rule)));
$('#rule').addEventListener('change', e => { rule = e.target.value; store.set('rule', rule); reset(); });
{ const v = setVoice(LLM, BIRTH, store.get('voice') || '3b'); $('#voice').value = v;   // (prompts4b.js: 3B or 4B, each on its own prompt)
  $('#voice').addEventListener('change', e => { store.set('voice', setVoice(LLM, BIRTH, e.target.value)); $('#turns').disabled = e.target.value === '4b'; $('#turns').value = BIRTH.turns = e.target.value === '4b' ? 'one-shot' : (store.get('turns') || BIRTH.turns); }); }
$('#llm-model').value = LLM.model;
$('#llm-model').addEventListener('change', e => { LLM.model = e.target.value.trim(); });
try { LLM.chat = localStorage.getItem('chat') === 'claude' ? 'claude' : 'ollama'; } catch {}
$('#llm-chat').value = LLM.chat;
$('#llm-chat').addEventListener('change', e => { LLM.chat = e.target.value; try { localStorage.setItem('chat', LLM.chat); } catch {} });
setInterval(() => { const u = LLM.usage; $('#llm-usage').textContent = u.calls ? `Claude this session: ${u.calls} replies, ${u.input} tokens in, ${u.output} out` : ''; }, 3000);
$('#show-names').addEventListener('change', e => { showNames = e.target.checked; });

// how many villagers (the user, 17 Oct): households × adults each, plus 1-2 children per house; applies on Restart
const popQ = new URLSearchParams(location.search);   // ?households=3&adults=2&kids=0 (14 Dec, small sims in the lab): for this page load, not remembered
const popChoice = () => ({ households: Math.max(1, Math.min(8, Number(popQ.get('households') ?? $('#pop-households').value) || 8)), adults: Math.max(1, Math.min(6, Number(popQ.get('adults') ?? $('#pop-adults').value) || 3)),
  ...(popQ.has('kids') ? { kids: Math.max(0, Math.min(4, Number(popQ.get('kids')) || 0)) } : {}) });
function popEstimate() { const p = popChoice(); $('#pop-estimate').textContent = `≈ ${p.households * (p.adults + 1)}–${p.households * (p.adults + 2)} villagers (+1, the stranger, with the world on)`; }
// (adults 3: as the long runs, --adults=3)
$('#pop-households').value = store.get('popHouseholds') || 8; $('#pop-adults').value = store.get('popAdults') || 3; popEstimate();
for (const [id, k] of [['#pop-households', 'popHouseholds'], ['#pop-adults', 'popAdults']]) $(id).addEventListener('change', () => { const p = popChoice(); $('#pop-households').value = p.households; $('#pop-adults').value = p.adults; store.set(k, $(id).value); popEstimate(); });
// starts at 06:30 by default: at midnight everyone is asleep indoors and the map looks dead
let foodDeeds = false;   // (food.js adds its deeds to the planner's list once)
function reset(days = 390 / 1440) {
  syncFrom = null;
  const scenario = STARTS[$('#start').value] || EMPTY_RICH;
  sim = new Sim({ seed: Number($('#seed').value) || 1, scenario, params, only: [rule], pop: popChoice() });
  lastApptLook = -1e9;   // (a new sim's clock starts again at 0)
  BIRTH.lens = rule;   // the LLM voices villagers from what they believe under this rule
  sim.lens = rule;     // and communal beliefs are judged under it
  window.storyOpts?.();
  // the charts follow a real question, not the empty "whatever is on their minds" start
  lens.topic = (sim.topics.find(t => !t.open) || sim.topics[0]).id;
  sim.exitDays = Math.max(0, Number($('#exit-days').value) || 0);
  lens.model = 0;
  placeYou();
  applySetting();
  cat = new Catalogue(sim);
  voiceRng = makeRng(hashSeed(sim.seed, 'births'));
  talkQueue = []; epoch++; catDirty = true;
  budget = makeBudget(sim, { perDay: Number($('#budget-day').value) || BUDGET.perDay }); clockScale = 1;
  mindsDue = false; nextMinds = Math.ceil((sim.t + 1) / MIND.every) * MIND.every; mindsSig = '';
  sim.extraPull = (a, t) => goalPull(sim, a, t);
  sim.cat = cat;   // (deeds and deaths are news)
  sim.hasPlayer = true; coming = null; lastComeLook = -1e9;   // (curiosity.js: villagers may come up to you)
  if (WORLD.on) { sim.world = createWorld(sim); sim.world.setPlayer(you); you.hp = you.maxHp; you.down = false; } updateHud();   // creatures, the stranger, bodies: placed at the start; you can fight them
  // (as births-headless: grain stores and the food-rent, then the steward's and lord's powers, with the world; same order)
  if (FOOD.on) { setupFood(sim); if (!foodDeeds) { registerFoodDeeds(); registerGoodsDeeds(); registerGatherDeed(); foodDeeds = true; } setupProperty(sim); setupGoods(sim); }   // (property needs the food stores: coin sits beside the grain)
  updateHud();
  if (WORLD.on) registerAuthority(sim);
  dawnSnap = null; dawnDay = null;   // (kept once the start is set up: the frame loop's first look)
  // with nothing to start from, nothing happens unless conversations can make beliefs
  if (!scenario.claims.length && !$('#births-on').checked) { $('#births-on').checked = true; $('#births-on').dispatchEvent(new Event('change')); }
  // (budget.js) every talk that might be voiced is offered with its odds; a step meeting or a talk within sight of you must be.
  // The draw every few game minutes picks what is voiced (frame); the rest go silent, their meeting having happened all the same
  const inSight = e => [e.speaker, e.listener].some(i => Math.hypot(sim.agents[i].x - you.x, sim.agents[i].y - you.y) <= BUDGET.sight);
  sim.onEncounter = e => { if (!birthsOn) return; const v = voiceOdds(sim, e); if (v.p > 0 || v.must) offer(budget, sim.t, capture(sim, e), { ...v, must: v.must || (v.p > 0 && inSight(e)) }); };
  for (let i = 0, n = days * 1440; i < n; i++) sim.step();
  bg = buildBackground(sim.map);
  buf.width = sim.map.W * TILE; buf.height = sim.map.H * TILE;
  lens.selected = -1; lens.pinned.clear(); lens.focus = null;
  $('#feed').innerHTML = ''; feedSeq = 0; $('#ticker-log').innerHTML = ''; $('#ticker-count').innerHTML = '<b>0 active</b>'; tickerKnown = new Set(); tickerDormant = new Set(); goneSeen = 0;
  $('#catalogue').innerHTML = ''; $('#dormant').innerHTML = ''; catRows.clear(); lastTalks = -1; dormant = new Set();
  buildingCycle = { building: null, index: -1 };
  acc = 0; hover = null;
  chats.clear();
  fitCanvas();
  topicCount = sim.topics.length;
  buildParams();
  buildTopics();
  buildCompare();
  buildPicker();
  renderCards();
}

function fitCanvas() {
  const stage = $('#stage');
  if (playMode) {   // the window, at a whole-number zoom showing about PLAY.tilesWide tiles across
    const dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
    const s = Math.max(2, Math.floor(Math.min(W / (PLAY.tilesWide * TILE), H / (PLAY.tilesWide * 0.6 * TILE))));
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    displayScale = s * dpr;
    return;
  }
  const full = document.fullscreenElement === stage || stage.classList.contains('full');
  const availW = stage.clientWidth - (full ? 8 : 32), availH = full ? window.innerHeight - 8 : window.innerHeight - 80 - ($('#ticker')?.offsetHeight || 0);
  let s = Math.min(availW / buf.width, availH / buf.height);
  if (s >= 2) s = Math.floor(s);            // whole-number zoom keeps pixels even
  s = Math.max(0.5, s);
  const cssW = Math.round(buf.width * s), cssH = Math.round(buf.height * s), dpr = window.devicePixelRatio || 1;
  canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  displayScale = s * dpr;
}
window.addEventListener('resize', () => { fitCanvas(); chartsDirty = true; });
// fullscreen: the map alone, with the in-game chat over it (the user, 17 Oct)
// (if the browser refuses real fullscreen, the map fills the window instead)
const isFull = () => document.fullscreenElement === $('#stage') || $('#stage').classList.contains('full');
function fullChanged() { $('#fullscreen').textContent = isFull() ? '✕ exit fullscreen' : '⛶ fullscreen'; fitCanvas(); needsDraw = true; }
$('#fullscreen').addEventListener('click', async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if ($('#stage').classList.contains('full')) { $('#stage').classList.remove('full'); return fullChanged(); }
  try { await $('#stage').requestFullscreen(); } catch { $('#stage').classList.add('full'); fullChanged(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#stage').classList.contains('full') && document.activeElement.id !== 'game-chat-input') { $('#stage').classList.remove('full'); fullChanged(); } });
document.addEventListener('fullscreenchange', fullChanged);
// the beliefs terminal can be dragged taller (its bottom-right corner); the map shrinks to fit, and the height is remembered
{ const log = $('#ticker-log'), h = Number(store.get('tickerH'));
  if (h >= 60) log.style.height = h + 'px';
  let last = log.offsetHeight;
  new ResizeObserver(() => { if (log.offsetHeight !== last) { last = log.offsetHeight; store.set('tickerH', last); fitCanvas(); needsDraw = true; } }).observe(log); }

// ---------- resizable lab ----------
const panel = $('#panel'), resizer = $('#resizer');
const savedWidth = Number(store.get('labWidth'));
if (savedWidth) panel.style.width = Math.min(savedWidth, window.innerWidth - 260) + 'px';
resizer.addEventListener('pointerdown', e => {
  resizer.setPointerCapture(e.pointerId);
  resizer.classList.add('dragging'); document.body.classList.add('resizing');
});
resizer.addEventListener('pointermove', e => {
  if (!resizer.hasPointerCapture(e.pointerId)) return;
  const w = Math.max(320, Math.min(window.innerWidth - 260, window.innerWidth - e.clientX));
  panel.style.width = w + 'px';
  fitCanvas(); chartsDirty = true;
});
resizer.addEventListener('pointerup', e => {
  resizer.releasePointerCapture(e.pointerId);
  resizer.classList.remove('dragging'); document.body.classList.remove('resizing');
  store.set('labWidth', parseInt(panel.style.width, 10));
});

const roots = (topic = lens.topic) => sim.baseClaims.roots(topic);
const liveRoots = (topic = lens.topic) => roots(topic).filter(c => !isDormant(c.id) || c.id === lens.focus);
const colorOf = (rootId, topic = lens.topic) => CLAIM_COLORS[roots(topic).findIndex(c => c.id === rootId)] || CSS.undecided;
const claimLabel = id => sim.baseClaims.get(id)?.label ?? id;
const lensModel = () => sim.models[lens.model];

// ---------- steady scrolling ----------
// Panels rebuild bits of themselves while you read (cards, catalogue rows, chart area). Before any update,
// note which keyed item sits at the top of the visible pane and where; afterwards scroll so it's back in
// the same spot. Content may change, your view doesn't move. (The log and the belief terminal scroll on
// their own and are left alone.)
// whole rows, cards and lines only: names inside rows also carry data-id (a villager's), which matched the wrong row
const ANCHORS = 'li[data-id], .vcard[data-id], [data-k], .card[data-i]';
function keepScroll(fn) {
  const pane = document.querySelector('#panel > section.active');
  if (!pane || pane.scrollTop === 0) return fn();   // at the top there's nothing to keep
  const top = pane.getBoundingClientRect().top, bottom = pane.getBoundingClientRect().bottom;
  const keyOf = el => { for (const a of ['data-k', 'data-id', 'data-i']) if (el.hasAttribute(a)) return `${el.tagName.toLowerCase()}${el.classList.contains('vcard') ? '.vcard' : el.classList.contains('card') ? '.card' : ''}[${a}="${window.CSS.escape(el.getAttribute(a))}"]`; };
  // the first few keyed items that START inside the view (innermost first, so a belief line beats its card),
  // each with the list it sits in: if one moves elsewhere (e.g. into the dormant drawer) the next one holds the view
  const inView = [...pane.querySelectorAll(ANCHORS)].filter(el => {
    if (el.closest('#feed')) return false;
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top >= top - 1 && r.top < bottom;
  });
  // an item's key with those of the keyed items around it, outermost first: a card's sections share keys
  // (every card has a "sec-mind"), so a bare key found the first card's and jumped the pane to the top (24 Oct)
  const pathOf = el => { const p = []; for (let e = el; e && e !== pane; e = e.parentElement) if (e.matches(ANCHORS)) p.unshift(keyOf(e)); return p; };
  const find = path => path.reduce((scope, key) => scope && [...scope.querySelectorAll(key)].find(e => !e.closest('#feed') && e.getBoundingClientRect().height > 0), pane);
  const anchors = inView.filter(el => !inView.some(o => o !== el && el.contains(o))).slice(0, 6)
    .map(el => ({ key: pathOf(el), offset: el.getBoundingClientRect().top - top, home: el.parentElement?.id || '' }));
  const before = pane.scrollTop;
  fn();
  for (const a of anchors) {
    const el = a.key.length && find(a.key);
    if (!el || (el.parentElement?.id || '') !== a.home) continue;
    pane.scrollTop += el.getBoundingClientRect().top - top - a.offset;
    return;
  }
  pane.scrollTop = before;
}

// ---------- tabs ----------
function showTab(t) {
  if (!document.querySelector(`[data-pane="${t}"]`)) t = 'village';
  tab = t; store.set('tab', t);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('active', p.dataset.pane === t));
  if (t === 'beliefs') $('#beliefs-dot').hidden = true;
  chartsDirty = true; catDirty = true;
  refreshPane();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });

// While paused the map only redraws after input (or twice a second), so an idle tab doesn't keep the GPU busy.
for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, () => { needsDraw = true; }, { capture: true });

// ---------- following a belief ----------
function focusClaim(id) {
  lens.focus = lens.focus === id || !id ? null : id;
  if (lens.focus) {
    const topic = sim.baseClaims.get(lens.focus).topic;
    if (topic !== lens.topic) { lens.topic = topic; buildTopics(); buildCompare(); }
  }
  needsDraw = true; catDirty = true;
  updateFocusBar();
  refreshPane();
}
function updateFocusBar() {
  const bar = $('#focus-bar');
  bar.hidden = !lens.focus;
  if (!lens.focus) return;
  let dom = 0, lat = 0;
  for (const a of sim.agents) {
    const v = lensModel().inst.view(a.id, lens.topic);
    if (v.dominant === lens.focus) dom++;
    else if (v.held.some(h => h.root === lens.focus && h.w >= 0.1)) lat++;
  }
  bar.innerHTML = `Showing who holds <b>“${esc(claimLabel(lens.focus))}”</b>: ${dom} believe it, ${lat} quietly doubt it ` +
    `<span class="muted">(${esc(lensModel().def.name)}) · click to clear</span>`;
}
$('#focus-bar').addEventListener('click', () => focusClaim(null));

// ---------- rules (charts) ----------
function buildTopics() {
  const live = t => (!t.open || sim.topics.length === 1) && (!t.born || sim.baseClaims.roots(t.id).some(c => !isDormant(c.id)) || t.id === lens.topic);
  // still on the empty start once real questions exist: move to the first of them
  if (sim.topics.find(t => t.id === lens.topic)?.open) { const q = sim.topics.find(t => !t.open); if (q) lens.topic = q.id; }
  $('#topics').innerHTML = sim.topics.filter(live).map(t =>
    `<button data-t="${t.id}" class="${t.id === lens.topic ? 'on' : ''}">${esc(t.label)}</button>`).join('');
  $('#topics').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    lens.topic = b.dataset.t; buildTopics(); buildCompare();
  }));
}

function buildCompare() {
  $('#legend').innerHTML =
    liveRoots().map(c => `<span><span class="sw" style="background:${colorOf(c.id)}"></span>“${esc(c.label)}”</span>`).join('') +
    (roots().length > liveRoots().length ? `<span class="muted">+${roots().length - liveRoots().length} dormant</span>` : '') +
    `<span class="key">Solid line: % of villagers who believe it <i>(dominant stance)</i>. ` +
    `Dashed: % who hold it as a quieter doubt <i>(latent: ≥10% of their belief mass, not dominant)</i>. ` +
    `Grey: % with no opinion yet <i>(undecided)</i>.</span>`;
  $('#compare').classList.toggle('single', sim.models.length === 1);
  $('#compare').innerHTML = sim.models.map((m, i) => `
    <div class="card${i === lens.model ? ' on' : ''}" data-i="${i}" title="Colour the map and cards by this rule">
      <div class="name">${esc(m.def.name)} <span class="tech">(${esc(m.def.tech)})</span></div>
      <div class="blurb">${esc(m.def.blurb)}</div>
      <div class="tech-blurb">${esc(m.def.techBlurb)}</div>
      <canvas></canvas>
      <div class="readout"></div>
    </div>`).join('');
  document.querySelectorAll('.card').forEach(card => {
    const cv = card.querySelector('canvas');
    card.addEventListener('click', () => {
      lens.model = Number(card.dataset.i);
      updateDormancy(true); tickerDormant = new Set(dormant);   // a different rule re-sorts the drawer; that isn't a death or revival
      buildCompare(); renderCards(); renderCatalogue();
    });
    cv.addEventListener('mousemove', e => { hover = hoverIndex(cv, sim.history, e.clientX); chartsDirty = true; });
    cv.addEventListener('mouseleave', () => { hover = null; chartsDirty = true; });
  });
  $('#lens-name').textContent = lensModel().def.name;
  chartsDirty = true;
}

function fmtTime(t) {
  const d = Math.floor(t / 1440), m = t % 1440;
  return `day ${d}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function updateCompare() {
  const h = hover !== null && sim.history[hover] ? sim.history[hover] : { t: sim.t, snap: sim.snapshot() };
  document.querySelectorAll('.card').forEach((card, i) => {
    const m = sim.models[i], r = h.snap[m.def.id][lens.topic] || { dom: {}, lat: {}, undecided: 1 };
    card.querySelector('.readout').innerHTML =
      (hover !== null ? `<span class="muted">${fmtTime(h.t)}</span>` : '') +
      liveRoots().map(c => `<span><span class="sw" style="background:${colorOf(c.id)}"></span>${Math.round((r.dom[c.id] ?? 0) * 100)}% believe` +
        (r.lat[c.id] > 0 ? ` <span class="muted">(+${Math.round(r.lat[c.id] * 100)}% doubt)</span>` : '') + `</span>`).join('') +
      `<span class="muted">${Math.round(r.undecided * 100)}% no opinion</span>`;
    if (chartsDirty) drawChart(card.querySelector('canvas'), {
      history: sim.history, modelId: m.def.id, topic: lens.topic, roots: liveRoots().map(c => c.id),
      colors: liveRoots().map(c => colorOf(c.id)), marks: sim.marks.filter(k => sim.baseClaims.get(k.claim).topic === lens.topic),
      hover, css: CSS,
    });
  });
  chartsDirty = false;
}

// ---------- villager picker ----------
function buildPicker() {
  const sel = $('#who');
  const households = [...new Set(sim.agents.map(a => a.family))];
  sel.innerHTML = `<option value="-1">Choose a villager…</option>` + households.map(f =>
    `<optgroup label="${esc(f)} household">${sim.agents.filter(a => a.family === f)
      .map(a => `<option value="${a.id}">${esc(a.name)} (${esc(a.role)})</option>`).join('')}</optgroup>`).join('');
  sel.value = String(lens.selected);
}
$('#who').addEventListener('change', e => select(Number(e.target.value)));
function cycle(dir) {
  const n = sim.agents.length;
  select(lens.selected < 0 ? (dir > 0 ? 0 : n - 1) : (lens.selected + dir + n) % n);
}
$('#prev').addEventListener('click', () => cycle(-1));
$('#next').addEventListener('click', () => cycle(1));
$('#pin').addEventListener('click', () => togglePin(lens.selected));

function togglePin(id) {
  if (id < 0) return;
  if (lens.pinned.has(id)) lens.pinned.delete(id); else lens.pinned.add(id);
  renderCards();
}

function select(id) {
  lens.selected = id; needsDraw = true;
  if (id >= 0 && tab !== 'people') showTab('people');   // clicking someone shows them
  $('#who').value = String(id);
  renderCards();
}

// ---------- villager cards ----------
// Biography: what the sim knows about one villager, gathered in one place. Read-only; nothing here changes the rules.
function bioHtml(a) {
  const first = id => esc(sim.agents[id].name.split(' ')[0]);
  const claimLink = id => `<span class="who-claim" data-claim="${id}" title="Show who holds this">“${esc(claimLabel(id))}”</span>`;
  const kin = sim.agents.filter(b => b.family === a.family && b !== a).map(b => `${who(b.id)} <span class="muted">(${esc(b.role)})</span>`).join(', ');
  const d = sim.dispositions[a.id];
  const now = sim.topics.map(t => {
    const v = lensModel().inst.view(a.id, t.id);
    if (!v.dominant) return '';
    const doubt = v.held.find(h => h.root !== v.dominant && h.w >= 0.1);
    const zz = id => isDormant(id) ? ' <span class="muted">(dormant)</span>' : '';
    return `<li><span class="muted">${esc(t.label)}:</span> ${sureWord(v.conviction).toLowerCase()} ${claimLink(v.dominant)}${zz(v.dominant)}${doubt ? `, quietly doubts ${claimLink(doubt.root)}${zz(doubt.root)}` : ''}</li>`;
  }).join('');
  const mine = cat.list().filter(c => c.origin.by === a.id);
  const madeLine = c =>
    `<li>${claimLink(c.id)} <span class="muted">${fmtTime(c.origin.t)}, talking to</span> ${who(c.origin.with)}${c.reinventions ? ` <span class="muted">· reached by ${c.reinventions} others</span>` : ''}</li>`;
  const live = mine.filter(c => !isDormant(c.id)), asleep = mine.filter(c => isDormant(c.id));
  const left = (cat.goneEntries || []).filter(c => c.origin.by === a.id);
  const made = live.map(madeLine).join('') +
    (asleep.length ? `<li><details><summary class="muted">${asleep.length} dormant (nobody else took them up)</summary><ul>${asleep.map(madeLine).join('')}</ul></details></li>` : '') +
    (left.length ? `<li class="muted">${left.length} more left the sim: ${left.map(c => `“${esc(c.label)}”`).join(', ')}</li>` : '');
  const changes = sim.minds[a.id].filter(m => m.model === lensModel().def.id).slice(-10).reverse().map(m =>
    `<li${m.to && isDormant(m.to) ? ' class="muted"' : ''}><span class="t">${fmtTime(m.t)}</span> ${m.to ? `came to believe ${claimLink(m.to)}` : 'lost their opinion'}` +
    ` <span class="muted">on ${esc(cat.topicLabel(m.topic))}${m.from ? `, before: “${esc(claimLabel(m.from))}”` : ', before: no opinion'}</span></li>`).join('');
  const talks = cat.talks.filter(r => r.a === a.id || r.b === a.id).slice(-6).reverse().map(r => {
    const other = r.a === a.id ? r.b : r.a;
    return `<li><details><summary><span class="t">${fmtTime(r.t)}</span> with ${who(other)} on ${esc(cat.topicLabel(r.topic))}</summary>
      ${r.dialogue ? `<pre>${esc(r.dialogue)}</pre>${candidatesHtml(r, first)}` : '<p class="muted">listening…</p>'}</details></li>`;
  }).join('');
  return `
    <p><b>Temperament</b> <span class="muted">(placeholder traits)</span>: ${esc(describeDisposition(d))}</p>
    <p class="tech-line">${Object.entries(d).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ')}</p>
    <p><b>Household</b>: the ${esc(a.family)} family, ${esc(a.role)}${kin ? `. Kin: ${kin}` : ''}</p>
    ${MIND.on ? mindBio(a) : ''}
    <p><b>Believes now</b> <span class="muted">under ${esc(lensModel().def.name)}</span></p>
    ${now ? `<ul>${now}</ul>` : '<p class="muted">No opinions yet.</p>'}
    <p><b>Came up with</b></p>${made ? `<ul>${made}</ul>` : '<p class="muted">Nothing of their own yet.</p>'}
    <p><b>Changes of mind</b> <span class="muted">(checked once a sim day, newest first)</span></p>${changes ? `<ul>${changes}</ul>` : '<p class="muted">None recorded yet.</p>'}
    <p><b>Conversations overheard</b></p>${talks ? `<ul class="bio-talks">${talks}</ul>` : '<p class="muted">None voiced yet.</p>'}`;
}

function mindBio(a) {
  const m = mindOf(sim, a.id), g = m.goal, known = (sim.ledger || []).filter(e => e.known[a.id]);
  return `<details class="sec" data-k="sec-mind" open><summary><b>Mind</b>${m.mood ? ` <span class="muted">· ${esc(m.mood.kind)}</span>` : ''}${g ? ` <span class="muted">· ${esc(g.aim)}</span>` : ''}</summary>` +
    (m.goal ? `<div class="small" style="margin-left:1em">${goalHtml(a.id, m.goal)}</div>` : '<p class="muted small">No goal.</p>') +
    (m.memory.length ? `<details class="small"><summary class="muted">Remembers (${m.memory.length})</summary><ul>${m.memory.map(x => `<li>${esc(timed(x.text, sim.t))}</li>`).join('')}</ul></details>` : '') +
    (sim.mind?.[a.id]?.ambition ? `<p class="small"><b>Wants from life:</b> to ${esc(sim.mind[a.id].ambition.text)} <span class="muted">(dreamed ${sim.mind[a.id].ambition.nights}×, ${sim.mind[a.id].ambition.strength.toFixed(2)})</span></p>` : '') +   // (dreams.js)
    (Object.keys(sim.secrets?.[a.id] || {}).length ? `<p class="small"><b>Keeps secret:</b> ${Object.values(sim.secrets[a.id]).map(x => esc(x.text)).join('; ')}</p>` : '') +
    (known.length ? `<details class="small"><summary class="muted">Knows of ${known.length} thing${known.length > 1 ? 's' : ''} that happened</summary><ul>${known.slice(-8).reverse().map(e =>
      `<li><span class="t">${fmtTime(e.t)}</span> ${esc(e.text)} <span class="muted">(${esc(HOW[e.known[a.id].how] || e.known[a.id].how)})</span></li>`).join('')}</ul></details>` : '');
}
function whereText(a) {
  if (you.talking === a.id && a.busy > 0) return 'talking with you';
  if (a.inside) return PLACES[a.inside.kind] || `in the ${a.inside.kind}`;
  if (a.busy && a.talkingWith >= 0) return 'talking with ' + sim.agents[a.talkingWith].name.split(' ')[0];
  return DOING[a.goalKey] || a.goalKey;
}

function sureWord(c) {
  return c > 0.8 ? 'Certain that' : c > 0.55 ? 'Believes that' : c > 0.3 ? 'Leans toward' : 'Unsure, slightly favours';
}

function beliefHtml(a) {
  const m = lensModel();
  return sim.topics.map(t => {
    const v = m.inst.view(a.id, t.id);
    const bars = v.held.map(h => `<i style="width:${(h.w * 100).toFixed(1)}%;background:${colorOf(h.root, t.id)}"></i>`).join('');
    const doubt = v.held.find(h => h.root !== v.dominant && h.w >= 0.1);
    const text = v.dominant
      ? `<p data-claim="${v.dominant}" title="Show who holds this">${sureWord(v.conviction)} “${esc(claimLabel(v.dominant))}”</p>` +
        (doubt ? `<p class="doubt" data-claim="${doubt.root}" title="Show who holds this">Quietly doubts: “${esc(claimLabel(doubt.root))}”</p>` : '')
      : `<p class="muted">No opinion yet <i>(undecided)</i></p>`;
    const tech = `<p class="tech-line">conviction ${v.conviction.toFixed(2)} · lean ${v.lean.toFixed(2)} · ${esc(v.detail)}</p>`;
    return `<div class="belief" data-k="belief-${a.id}-${t.id}"><div class="topic">${esc(t.label)}</div><div class="bar-track">${bars}</div>${text}${tech}</div>`;
  }).join('');
}

function cardIds() {
  const ids = [...lens.pinned];
  if (lens.selected >= 0 && !lens.pinned.has(lens.selected)) ids.unshift(lens.selected);
  return ids;
}

function rumourOptions() {
  return sim.topics.map(t => `<optgroup label="${esc(t.label)}">${roots(t.id).map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</optgroup>`).join('');
}
function refreshRumourOptions() {
  const html = rumourOptions();
  document.querySelectorAll('#cards [data-rumour]').forEach(sel => { const v = sel.value; sel.innerHTML = html; if (v) sel.value = v; });
}

function renderCards() {
  $('#pin').textContent = lens.pinned.has(lens.selected) ? 'Unpin' : 'Pin';
  $('#pin').disabled = lens.selected < 0;
  $('#lens-name').textContent = lensModel().def.name;
  const ids = cardIds();
  const claimOpts = rumourOptions();
  $('#cards').innerHTML = ids.length ? ids.map(id => {
    const a = sim.agents[id];
    return `<div class="vcard${id === lens.selected ? ' selected' : ''}" data-id="${id}">
      <div class="vcard-head">
        <div><h3 title="Select">${esc(a.name)}</h3><div class="where">${esc(a.role)}${a.age != null ? `, ${a.age}` : ''} · <span data-where></span></div></div>
        <button class="x" data-pin title="${lens.pinned.has(id) ? 'Unpin' : 'Pin'}">${lens.pinned.has(id) ? '×' : 'Pin'}</button>
      </div>
      <div class="card-sec" data-mindnow></div>
      <div class="card-sec" data-live></div>
      <details><summary>Beliefs</summary><div data-beliefs></div></details>
      <details><summary>Tell them a rumour</summary>
        <div class="inline"><select data-rumour>${claimOpts}</select>
          <button data-whisper>Tell</button></div>
        <p class="note">They'll hear it as if from a trusted friend.</p>
      </details>
      <details data-bio><summary>Biography</summary><div class="bio"></div></details>
      <details><summary>Talk to them</summary>
        <div class="transcript"></div>
        <input type="text" data-chat placeholder="Say something… (needs Ollama)">
        <p class="note">They answer from what they believe under “${esc(lensModel().def.name)}”. What they say can become their belief, and what you tell them they may believe and pass on.</p>
      </details>
    </div>`;
  }).join('') : `<p class="muted small">Nobody selected. Click someone on the map, use ◀ ▶, or click a building.</p>`;

  $('#cards').querySelectorAll('.vcard').forEach(card => {
    const a = sim.agents[Number(card.dataset.id)];
    const bio = card.querySelector('[data-bio]');
    bio.addEventListener('toggle', () => { if (bio.open) bio.querySelector('.bio').innerHTML = bioHtml(a); });
    bio.querySelector('.bio').addEventListener('click', e => {
      const w = e.target.closest('.who'); if (w) { e.preventDefault(); select(Number(w.dataset.id)); return; }
      const c = e.target.closest('[data-claim]'); if (c) focusClaim(c.dataset.claim);
    });
    card.querySelector('[data-beliefs]').addEventListener('click', e => {
      const p = e.target.closest('[data-claim]');
      if (p) focusClaim(p.dataset.claim);
    });
    for (const sel of ['[data-live]', '[data-mindnow]']) card.querySelector(sel).addEventListener('click', e => {
      const w = e.target.closest('.who'); if (w) { e.preventDefault(); select(Number(w.dataset.id)); }
    });
    card.querySelector('h3').addEventListener('click', () => select(a.id));
    card.querySelector('[data-pin]').addEventListener('click', () => togglePin(a.id));
    card.querySelector('[data-whisper]').addEventListener('click', () => {
      sim.whisper(a.id, card.querySelector("[data-rumour]").value, 1);
      chartsDirty = true;
      updateCards();
    });
    const tr = card.querySelector('.transcript');
    const first = a.name.split(' ')[0];
    (chats.get(a.id) || []).forEach(m => tr.insertAdjacentHTML('beforeend',
      m.role === 'user' ? `<p class="you">You: ${esc(m.content)}</p>` : `<p>${esc(first)}: ${esc(m.content)}</p>`));
    card.querySelector('[data-chat]').addEventListener('keydown', async e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.target.blur(); return; }   // back to walking
      if (e.key === 'Enter' && you.talking === a.id) a.busy = Math.max(a.busy, 45);   // they keep standing with you
      if (e.key !== 'Enter' || !e.target.value.trim()) return;
      const text = e.target.value.trim(); e.target.value = '';
      let p = null;
      // (what was said goes through the extractor like any village talk: sayTo)
      await sayTo(a, text, (mine, theirs) => {
        if (mine) { tr.insertAdjacentHTML('beforeend', mine); if (!mine.includes('class="muted"')) { p = document.createElement('p'); p.textContent = `${first}: …`; tr.append(p); } }
        if (theirs) p.innerHTML = theirs;
        tr.scrollTop = tr.scrollHeight;
      });
      if (!$('#game-chat').hidden && $('#game-chat').dataset.id === String(a.id)) openGameChat(a);
    });
  });
  updateCards();
}

// card sections you folded stay folded, on every card, until you open them (the user, 17 Oct)
const closedSecs = new Set(JSON.parse(store.get('closedSecs') || '[]'));
document.addEventListener('toggle', e => { const d = e.target; if (!d.classList?.contains('sec')) return;
  if (d.open) closedSecs.delete(d.dataset.k); else closedSecs.add(d.dataset.k); store.set('closedSecs', JSON.stringify([...closedSecs])); }, true);
// what someone is saying right now, and their last voiced conversations (the user, 17 Oct: see an NPC's conversation
// in real time by clicking them). A talk shows its lines as the LLM writes them (rec.partial, turn by turn).
function liveTalkHtml(a) {
  const mine = cat.talks.filter(r => r.a === a.id || r.b === a.id);
  const lines = r => r.dialogue || (r.partial?.length ? r.partial.join('\n') + '\n…' : '');
  const head = r => `<span class="t">${fmtTime(r.t)}</span> with ${who(r.a === a.id ? r.b : r.a)} <span class="muted">on ${esc(cat.topicLabel(r.topic))}</span>`;
  const cur = mine.at(-1), live = cur && (!cur.dialogue || Date.now() - (cur.voicedAt || 0) < 60000);   // (voiced a while after it happened: live by the clock on the wall)
  const now = live
    ? `<div class="live-talk"><div>🗣 ${head(cur)}${cur.dialogue ? '' : ' <span class="muted">· being voiced…</span>'}</div>${lines(cur) ? `<pre>${esc(lines(cur))}</pre>` : ''}</div>`
    : a.busy && a.talkingWith >= 0 ? `<p class="muted small">Talking with ${who(a.talkingWith)} (not voiced: the sim moves their beliefs without words).</p>`
    : `<p class="muted small">Not talking right now.</p>`;
  const past = mine.filter(r => r.dialogue && r !== (live ? cur : null)).slice(-4).reverse().map(r =>
    `<details data-k="talk-${r.t}-${r.a}-${r.b}"><summary>${head(r)}</summary><pre>${esc(r.dialogue)}</pre></details>`).join('');
  return `<details class="sec" data-k="sec-conv" open><summary><b>Conversation</b></summary>${now}${past ? `<div class="small">${past}</div>` : ''}</details>`;
}
// goals, intents, plotline, mood and standing, always shown (the user, 17 Oct: under People)
function mindNowHtml(a) {
  if (!MIND.on) return '<p class="muted small">Minds are off (Settings → Storyline engine).</p>';
  if (a.gone) return `<p class="muted small">Gone from Ashwick (${esc(a.gone)}, ${fmtTime(a.goneAt)}).</p>`;
  const m = mindOf(sim, a.id), g = m.goal, plot = g?.plot && sim.plots?.find(p => p.id === g.plot);
  const mates = plot ? Object.entries(plot.members).filter(([i]) => +i !== a.id).map(([i, x]) => `${who(+i)} <span class="muted">(${esc(x.part)})</span>`).join(', ') : '';
  const doubt = plot && Object.keys(plot.doubts || {}).length ? Object.keys(plot.doubts).map(i => who(+i)).join(', ') : '';
  return `<details class="sec" data-k="sec-mind" open><summary><b>Mind</b>${m.mood ? ` <span class="muted">· ${esc(m.mood.kind)}</span>` : ''}${g ? ` <span class="muted">· ${esc(g.aim)}</span>` : ''}</summary>` +
    (g ? `<div class="small">${goalHtml(a.id, g)}</div>` : '<p class="muted small">No goal.</p>') +
    (grudgeOf(sim, a.id) > 0.05 ? `<div class="small" style="color:#ff8a7a">Angry with you: ${pct(grudgeOf(sim, a.id))} <span class="muted">(${sim.pcGrudge?.[a.id]?.left ? 'walked away from you before' : `very angry for them at ${pct(walkOffAt(sim.dispositions[a.id]))}`})</span></div>` : '') +
    (plot ? `<div class="small"><span class="muted">Plotline ${esc(plot.id)} (${esc(plot.status)}${plot.vs ? ', a stand against another' : ''}${plot.splitFrom ? `, split from ${esc(plot.splitFrom)}` : ''}):</span> ${mates || '<span class="muted">alone</span>'}${doubt ? `<div class="muted">Doubting the lead: ${doubt}</div>` : ''}</div>` : '') +
    (m.memory.length ? `<details class="small" data-k="mem"><summary class="muted">Remembers (${m.memory.length})</summary><ul>${m.memory.map(x => ({ ...x, text: timed(x.text, sim.t) })).slice(-8).reverse().map(x => `<li>${esc(x.text)}</li>`).join('')}</ul></details>` : '') +
    (sim.mind?.[a.id]?.ambition ? `<p class="small"><b>Wants from life:</b> to ${esc(sim.mind[a.id].ambition.text)} <span class="muted">(dreamed ${sim.mind[a.id].ambition.nights}×, ${sim.mind[a.id].ambition.strength.toFixed(2)})</span></p>` : '') +   // (dreams.js)
    (Object.keys(sim.secrets?.[a.id] || {}).length ? `<p class="small"><b>Keeps secret:</b> ${Object.values(sim.secrets[a.id]).map(x => esc(x.text)).join('; ')}</p>` : '') + '</details>';
}
function updateCards() {
  $('#cards').querySelectorAll('.vcard').forEach(card => {
    const a = sim.agents[Number(card.dataset.id)];
    card.querySelector('[data-where]').textContent = whereText(a);
    card.querySelector('[data-beliefs]').innerHTML = beliefHtml(a);
    for (const [sel, html] of [['[data-mindnow]', mindNowHtml(a)], ['[data-live]', liveTalkHtml(a)]]) {
      const el = card.querySelector(sel);
      if (el.dataset.html !== html) {
        const open = new Set([...el.querySelectorAll('details[open]')].map(d => d.dataset.k));
        el.dataset.html = html; el.innerHTML = html;
        el.querySelectorAll('details[data-k]').forEach(d => { if (open.has(d.dataset.k)) d.open = true; if (d.classList.contains('sec')) d.open = !closedSecs.has(d.dataset.k); });
      }
    }
  });
}

// ---------- map clicks ----------
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  const hit = pick(sim, cam.x + (e.clientX - r.left) * canvas.width / r.width / displayScale, cam.y + (e.clientY - r.top) * canvas.height / r.height / displayScale, Math.min(1, acc));
  if (hit?.agent) { buildingCycle = { building: null, index: -1 }; select(hit.agent.id); return; }
  lens.household = null;
  if (hit?.building?.kind === 'house') {   // a house: its household lit up on the map, and who is where (the user, 17 Oct)
    const fam = sim.agents.filter(a => a.home === hit.building && !a.gone);
    lens.household = hit.building; needsDraw = true;
    if (!fam.length) { flashNote('Nobody lives in this house now.'); return; }
    flashNote(`The household ${householdWord(fam[0])}: ${fam.map(a => `${a.name.split(' ')[0]} (${a.role === 'child' ? `child, ${a.age}` : a.role}, ${whereText(a)})`).join('; ')}. Click a name on the map, or the house again for whoever's inside.`);
    const inside = fam.filter(a => a.inside === hit.building);
    if (buildingCycle.building === hit.building && inside.length) { const i = (buildingCycle.index + 1) % inside.length; buildingCycle = { building: hit.building, index: i }; select(inside[i].id); }
    else buildingCycle = { building: hit.building, index: -1 };
    return;
  }
  if (hit?.building) {
    const inside = sim.agents.filter(a => a.inside === hit.building);
    const place = hit.building.kind === 'house' ? 'this house' : `the ${hit.building.kind}`;
    if (!inside.length) { flashNote(`Nobody is in ${place} right now.`); return; }
    const i = buildingCycle.building === hit.building ? (buildingCycle.index + 1) % inside.length : 0;
    buildingCycle = { building: hit.building, index: i };
    select(inside[i].id);
    flashNote(`${inside.length} ${inside.length === 1 ? 'person' : 'people'} in ${place}. Showing ${i + 1} of ${inside.length}; click again for the next.`);
    return;
  }
  select(-1);
});

// A temporary note gets its own line: overwriting #who-note used to delete #lens-name inside it,
// and the next card render then crashed.
let noteTimer = 0;
function flashNote(text) {
  $('#flash-note').textContent = text;
  $('#flash-note').hidden = false; $('#who-note').hidden = true;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { $('#flash-note').hidden = true; $('#who-note').hidden = false; }, 4000);
}

// ---------- advanced settings ----------
function buildParams() {
$('#params').innerHTML = MODELS.filter(M => M.id === rule).map(M => `<div class="model"><h4>${esc(M.name)} <i class="tech-inline">${esc(M.tech)}</i></h4>` +
  Object.entries(params[M.id]).map(([k, p]) => `<label><span>${esc(p.label)} <i class="tech-inline">${esc(p.tech || k)}</i></span>
    <input type="range" data-m="${M.id}" data-k="${k}" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.value}">
    <output>${p.value}</output></label>`).join('') + `</div>`).join('');
}
$('#params').addEventListener('input', e => {
  const { m, k } = e.target.dataset;
  if (!m) return;
  params[m][k].value = Number(e.target.value);
  e.target.nextElementSibling.textContent = e.target.value;
});

// ---------- recent talk ----------
// Each line is one encounter: the event every rule receives (speaker, listener, topic).
const KIND = { street: 'in the street', family: 'at home', tavern: 'in the alehouse', manor: 'at the hall',
  smithy: 'in the smithy', sermon: 'sermon' };
// Encounters the LLM voiced are marked 💬 and open on click to show what was said and what came of it.
const talkKey = (t, a, b) => `${t}:${Math.min(a, b)}:${Math.max(a, b)}`;
function talkFor(e) {
  if (e.speaker !== undefined) return cat.talks.find(r => talkKey(r.t, r.a, r.b) === talkKey(e.t, e.speaker, e.listener));
  if (e.kind === 'born' || e.kind === 'reinvented') return cat.talks.findLast(r => r.t <= e.t && (r.a === e.listener || r.b === e.listener));
}

// The full log, oldest at the top and newest at the bottom like a terminal. Lines are only ever appended,
// so what you're reading never moves; it follows new lines only while you're scrolled to the bottom.
const FEED_MAX = 4000;
let feedSeq = 0;
const nearBottom = el => el.scrollHeight - el.scrollTop - el.clientHeight < 30;
function feedLine(e) {
  const name = id => id === 'player' ? 'you' : esc(sim.agents[id]?.name.split(' ')[0] ?? id);
  const topicLabel = id => esc(sim.topics.find(t => t.id === id)?.label ?? id);
  const li = document.createElement('li');
  li.dataset.seq = e.seq;
  let body;
  if (e.kind === 'belief') {
    li.className = 'belief-ev ' + e.ev;
    body = e.ev === 'communal' ? `★ <b>“${esc(claimLabel(e.claim))}”</b> is now what the village says <i class="tech-inline">nearly everyone held it for ${sim.communalDays} days; communal belief, very hard to shift</i>`
      : e.ev === 'uncommunal' ? `☆ <b>“${esc(claimLabel(e.claim))}”</b> is no longer what the village says <i class="tech-inline">fewer than half held it for ${sim.communalDays} days</i>`
      : e.ev === 'gone' ? (sim.baseClaims.get(e.claim)?.latent || sim.baseClaims.get(e.claim)?.returned
        ? `✝ <b>“${esc(claimLabel(e.claim))}”</b> fell silent <i class="tech-inline">no one passing it on; latent in those who held it, until its meme family lifts it</i>`
        : `✝ <b>“${esc(claimLabel(e.claim))}”</b> left the sim <i class="tech-inline">held by at most one villager for ${sim.exitDays} days; forgotten by everyone</i>`)
      : e.ev === 'returned' ? `⟲ <b>“${esc(claimLabel(e.claim))}”</b> came back <i class="tech-inline">latent, lifted by its meme family until someone held it as their main view again</i>`
      : e.ev === 'died' ? `† <b>“${esc(claimLabel(e.claim))}”</b> went dormant <i class="tech-inline">${e.byYou ? 'hidden by you' : `held by ${e.held} after a day`}</i>`
      : `↺ <b>“${esc(claimLabel(e.claim))}”</b> is back <i class="tech-inline">${e.byYou ? 'kept visible by you' : `held by ${e.held}`}</i>`;
  } else if (e.kind === 'told by you') {
    li.className = 'belief-ev born';
    body = `💬 <b>${name(e.listener)}</b> heard from you: “${esc(claimLabel(e.claim))}”`;
  } else if (e.kind === 'born') {
    li.className = 'belief-ev born';
    body = `✺ <b>${name(e.listener)}</b> came up with “${esc(claimLabel(e.claim))}” <i class="tech-inline">new belief</i>`;
  } else if (e.kind === 'reinvented') {
    li.className = 'belief-ev';
    body = `✺ <b>${name(e.listener)}</b> arrived at “${esc(claimLabel(e.claim))}” on their own <i class="tech-inline">reinvented</i>`;
  } else if (e.kind === 'ledger') {
    li.className = 'belief-ev born';
    body = `📜 ${esc(e.text)} <i class="tech-inline">happened</i>`;
  } else if (e.kind === 'mind') {
    li.className = 'belief-ev';
    body = e.ev === 'react' ? `✦ <b>${name(e.who)}</b> ${e.side === 'for' ? 'joins' : 'stands against'}: ${esc(e.aim)} <i class="tech-inline">${esc(e.how)}</i>`
      : `✦ <b>${name(e.who)}</b> resolves to ${esc(e.aim)}${e.plot ? ` <i class="tech-inline">plotline ${esc(e.plot)}</i>` : ''}`;
  } else if (e.speaker === undefined) {
    body = `✦ <b>${name(e.listener)}</b> was told “${esc(claimLabel(e.claim))}” <i class="tech-inline">${esc(e.kind)}</i>`;
  } else {
    body = `${name(e.speaker)} ${e.mutual ? '↔' : '→'} ${name(e.listener)} about ${topicLabel(e.topic)}, ${KIND[e.kind] || esc(e.kind)}`;
    if (e.voiced) { li.classList.add('voiced'); li.title = 'Show what was said'; body = '💬 ' + body; }
  }
  li.innerHTML = `<span class="t">${fmtTime(e.t)}</span>${body}`;
  return li;
}
function updateFeed() {
  const box = $('#feed'), stick = nearBottom(box) && !feedHover;
  const fresh = sim.log.filter(e => e.seq > feedSeq);
  if (!fresh.length) return;
  feedSeq = fresh.at(-1).seq;
  const frag = document.createDocumentFragment();
  for (const e of fresh.slice(-FEED_MAX)) frag.append(feedLine(e));
  box.append(frag);
  while (box.children.length > FEED_MAX) box.firstChild.remove();
  if (stick) box.scrollTop = box.scrollHeight;
}
$('#feed').addEventListener('mouseenter', () => { feedHover = true; });
$('#feed').addEventListener('mouseleave', () => { feedHover = false; });
$('#feed-voiced').addEventListener('change', e => {
  $('#feed').classList.toggle('only-voiced', e.target.checked);
  $('#feed').scrollTop = $('#feed').scrollHeight;
});
$('#feed').addEventListener('click', ev => {
  const li = ev.target.closest('li.voiced');
  if (!li || ev.target.closest('.talk-detail')) return;
  const open = li.querySelector('.talk-detail');
  if (open) { open.remove(); li.title = 'Show what was said'; return; }
  const e = sim.log.find(x => x.seq === Number(li.dataset.seq)), r = e && talkFor(e);
  li.insertAdjacentHTML('beforeend', r ? talkDetail(r) : '<div class="talk-detail muted">Waiting to be voiced…</div>');
  li.title = 'Hide';
});

// ---------- belief terminal: only births, deaths (gone dormant) and revivals ----------
let tickerKnown = new Set(), tickerDormant = new Set(), goneSeen = 0;
function beliefEvents() {
  const snap = sim.snapshot()[dormancyModel()], n = sim.agents.length;
  const held = c => { const r = snap[c.topic]; return Math.round(((r?.dom[c.id] || 0) + (r?.lat[c.id] || 0)) * n); };
  const out = [];
  for (const id of [...tickerKnown]) if (!cat.entries.has(id)) {
    tickerKnown.delete(id); tickerDormant.delete(id); dormant.delete(id);
    catRows.get(id)?.remove(); catRows.delete(id);
    if (lens.focus === id) focusClaim(null);
    out.push({ t: sim.t, ev: 'gone', claim: id });
  }
  for (const c of cat.list()) {
    if (!tickerKnown.has(c.id)) {
      tickerKnown.add(c.id);
      if (c.origin.kind !== 'scenario') out.push({ t: c.bornAt ?? sim.t, ev: 'born', claim: c.id, by: c.origin.by, with: c.origin.with });
    }
    const d = isDormant(c.id);
    if (d && !tickerDormant.has(c.id)) { tickerDormant.add(c.id); out.push({ t: sim.t, ev: 'died', claim: c.id, held: held(c), byYou: c.curation === 'hidden' }); }
    if (!d && tickerDormant.has(c.id)) { tickerDormant.delete(c.id); out.push({ t: sim.t, ev: 'revived', claim: c.id, held: held(c), byYou: c.curation === 'shown' }); }
  }
  for (const e of out) {
    if (e.ev === 'died' || e.ev === 'revived') sim.pushLog({ ...e, kind: 'belief' });   // births and exits are logged by the sim itself
    tickerLine(e);
  }
}
function tickerLine(e) {
  const box = $('#ticker-log'), stick = nearBottom(box);
  const name = id => id === 'player' ? 'you' : esc(sim.agents[id]?.name.split(' ')[0] ?? id);
  const li = document.createElement('li');
  li.className = e.ev;
  li.dataset.claim = e.claim;
  li.title = 'Show who holds it';
  const label = `“${esc(claimLabel(e.claim))}”`;
  li.innerHTML = `<span class="t">${fmtTime(e.t)}</span>` + (
    e.ev === 'born' ? `<b>+ born</b>    ${label} <span class="muted">${name(e.by)}, talking to ${name(e.with)}</span>`
    : e.ev === 'gone' ? `<b>✝ left sim</b> ${label} <span class="muted">forgotten by everyone</span>`
    : e.ev === 'died' ? `<b>† dormant</b> ${label} <span class="muted">${e.byYou ? 'hidden by you' : `held by ${e.held}`}</span>`
    : `<b>↺ revived</b> ${label} <span class="muted">${e.byYou ? 'kept visible by you' : `held by ${e.held}`}</span>`);
  box.append(li);
  while (box.children.length > 2000) box.firstChild.remove();
  if (stick) box.scrollTop = box.scrollHeight;
  const active = cat.list().filter(c => !isDormant(c.id)).length;
  $('#ticker-count').innerHTML = `<b>${active} active</b> of ${cat.list().length} · ${box.querySelectorAll('.born').length} born · ${box.querySelectorAll('.died').length} dormant · ${box.querySelectorAll('.revived').length} revived · ${box.querySelectorAll('.gone').length} left`;
}
$('#ticker-log').addEventListener('click', e => { const li = e.target.closest('li[data-claim]'); if (li) focusClaim(li.dataset.claim); });

// One line per extracted claim, with its own outcome (a talk can yield up to three).
function candidateLine(c, who) {
  const cl = esc(c.label);
  const say = c.outcome === 'born' ? `${who(c.by)} came up with <span class="who-claim" data-claim="${c.claim}">“${cl}”</span>`
    : c.outcome === 'restated' ? `${who(c.by)} repeated what they already believe: “${cl}”`
    : c.outcome === 'duplicate' ? `${who(c.by)} arrived at “${esc(claimLabel(c.claim))}” on their own`
    : c.outcome === 'vague' ? `${who(c.by)}: “${cl}” isn't a claim (${esc(c.why || '')})`
    : c.outcome === 'rejected' ? (c.judge ? `${who(c.by)}: “${cl}” doesn't fit who they are: ${esc(c.judge.reason || '')}` : `${who(c.by)}: “${cl}” was turned away: ${esc(c.why || '')}`)
    : `${who(c.by)}: “${cl}”`;
  const dull = c.outcome === 'born' && c.gossip === false ? ' <i class="tech-inline">no blame or secret in it: born weak, rarely spreads</i>' : '';
  const extra = (c.full ? ` <i class="tech-inline">said as: “${esc(c.full)}”</i>` : '') + (c.pursued ? ' <i class="tech-inline">you keep telling this: counts as gossip</i>' : '');
  return `<p class="cand"><span class="badge ${c.outcome}">${OUTCOME[c.outcome] || c.outcome}</span> ${say}${dull}${extra}</p>`;
}
function candidatesHtml(r, who) {
  const list = r.candidates || (r.candidate ? [{ ...r.candidate, outcome: r.outcome, claim: r.claim, judge: r.judge, why: r.why }] : []);
  return list.length ? list.map(c => candidateLine(c, who)).join('') : r.dialogue ? '<p class="muted">Nothing was asserted.</p>' : '';
}
function talkDetail(r) {
  const first = id => id === 'player' ? 'you' : esc(sim.agents[id].name.split(' ')[0]);
  return `<div class="talk-detail">${r.dialogue ? `<pre>${esc(r.dialogue)}</pre>` : `<p class="muted">${r.outcome === 'failed' ? 'The LLM did not answer.' : 'Listening…'}</p>`}
    ${r.dialogue ? candidatesHtml(r, first) : ''}</div>`;
}

// ---------- village catalogue (belief births) ----------
$('#births-on').addEventListener('change', e => { birthsOn = e.target.checked; if (!birthsOn) talkQueue = []; catDirty = true; birthsStatus(); });

// Talk in step with the map (14 Dec, Uri: "fix synchronicity"): a meeting picked to be put into words holds its two where they
// stand, talking (the bubble over them), until its words are written and shown, then they go on; at most HOLD_TALK sim minutes,
// then they part whether or not the words are in. Only a pair still together when picked (a meeting already over isn't
// called back). PLACEHOLDER 60
const HOLD_TALK = 60, SYNC_LAG = 20;
let syncFrom = null;
function holdTalkers(talks) {
  for (const e of talks) { const a = sim.agents[e.speaker], b = sim.agents[e.listener];
    if (a && b && !a.gone && !b.gone && a.talkingWith === b.id && b.talkingWith === a.id) { a.busy = Math.max(a.busy, HOLD_TALK); b.busy = Math.max(b.busy, HOLD_TALK); e.held = true; } }
}
function releaseTalkers(e) {
  if (!e?.held) return;
  for (const id of [e.speaker, e.listener]) { const x = sim.agents[id]; if (x && x.talkingWith === (id === e.speaker ? e.listener : e.speaker) && x.busy > 1) x.busy = 1; }
}
async function voiceQueue() {
  if (voicing) return;
  voicing = true;
  const mine = epoch;
  // paused means paused: nothing is voiced (and nothing born) until the clock runs again
  while ((talkQueue.length || mindsDue) && mine === epoch && playing) {
    if (mindsDue) {
      mindsDue = false; mindsBusy = true;
      try { await updateMinds(sim, { seed: sim.seed, cat }); if (mine === epoch) { await settleFamilies(sim, cat); await runPlans(sim, { seed: sim.seed, cat }); } }   // (meme families: births.js)
      catch (err) { console.error('minds', err); }
      mindsBusy = false;
      if (mine !== epoch) break;
      continue;
    }
    if (!talkQueue.length) break;   // (only what the budget chose waits here: none goes stale, budget.js)
    const e = talkQueue[0];
    catDirty = true; keepScroll(renderCatalogue);
    const r = await voice(sim, cat, e);
    if (mine !== epoch) break;
    if (r.outcome === 'born' && tab !== 'beliefs') $('#beliefs-dot').hidden = false;
    talkQueue.shift(); releaseTalkers(e);
    catDirty = true; chartsDirty = true;
  }
  voicing = false;
}

const OUTCOME = { born: 'new belief', duplicate: 'reinvented', restated: 'restated', vague: 'not a claim', rejected: 'out of character', unchecked: 'not checked', nothing: 'nothing new', failed: 'LLM failed' };
let lastTalks = -1;
const catRows = new Map();
const who = (id, text = sim.agents[id]?.name.split(' ')[0]) => id === 'player' ? '<b>you</b>' : !sim.agents[id] ? '<span class="muted">someone</span>'   // (an id from another village: a loaded record)
  : `<span class="who" data-id="${id}" title="Select ${esc(sim.agents[id].name)}">${esc(text)}</span>`;

function birthsStatus() {
  const first = id => esc(sim.agents[id].name.split(' ')[0]);
  const e = talkQueue[0];
  const fails = cat.talks.slice(-3).filter(r => r.outcome === 'failed').length;
  $('#births-status').innerHTML = !birthsOn ? 'off'
    : mindsBusy ? 'minds: looking at goals and planning…'
    : e ? `listening to ${first(e.speaker)} and ${first(e.listener)}… (${talkQueue.length - 1} more waiting)`
    : fails >= 2 ? `the LLM isn't answering. Is Ollama running <b>${esc(LLM.model)}</b>?`
    : `on: ${cat.list().filter(c => c.origin.kind !== 'scenario').length} born so far`;
}

function catalogueRow(c) {
  const li = document.createElement('li');
  li.dataset.id = c.id;
  const o = c.origin;
  li.className = o.kind === 'scenario' ? '' : 'born';
  const origin = o.kind === 'scenario' ? 'given at the start (scenario)'
    : o.by === 'player' ? `you told ${who(o.with)}, ${fmtTime(o.t)}`
    : `${who(o.by)} came up with it talking to ${who(o.with)}, ${fmtTime(o.t)}` + (c.from ? `, out of “${esc(claimLabel(c.from))}”` : '');
  li.innerHTML = `<div class="claim"><span class="sw"></span>“${esc(c.label)}”<button class="cur" data-cur title="Override the dormant rule for this claim"></button></div>
    <div class="meta">${esc(cat.topicLabel(c.topic))} · ${origin}<span data-re></span></div>
    <div class="meta" data-held></div>
    ${o.kind === 'scenario' || o.by === 'player' ? '' : `<div class="meta tech-line">inventor: ${esc(describeDisposition(sim.dispositions[o.by]))}${o.why ? ` · judge: ${esc(o.why)}` : ''}</div>`}`;
  return li;
}

function renderCatalogue() {
  // rows are created once and only their numbers change, so clicks always land; a row only moves
  // (between the live list and the dormant drawer) when its status changes
  let fresh = false;
  for (const c of cat.list()) if (!catRows.has(c.id)) { catRows.set(c.id, catalogueRow(c)); fresh = true; }
  if (updateDormancy(fresh)) beliefEvents();
  const snap = sim.snapshot()[lensModel().def.id], n = sim.agents.length;
  const held = c => snap[c.topic]?.dom[c.id] || 0;
  const order = $('#cat-sort').value === 'held'
    ? cat.list().sort((a, b) => held(b) - held(a) || (b.origin.t ?? -1) - (a.origin.t ?? -1))
    : cat.list().sort((a, b) => (b.origin.t ?? -1) - (a.origin.t ?? -1));
  for (const [list, want] of [[$('#catalogue'), c => !isDormant(c.id)], [$('#dormant'), c => isDormant(c.id)]]) {
    const ids = order.filter(want).map(c => c.id);
    if (ids.join() !== [...list.children].map(li => li.dataset.id).join()) for (const id of ids) list.append(catRows.get(id));
  }
  $('#dormant-count').textContent = dormant.size;
  $('#dormant-box').hidden = !dormant.size;
  // C: the setting and what the whole village says, above the list
  const comm = sim.communal.length ? sim.communal.map(f => `<li>“${esc(f.label)}” <i class="tech-inline">since ${fmtTime(f.t)}</i></li>`).join('')
    : `<li class="muted">None yet. A belief becomes communal when ${Math.round(sim.communalShare * 100)}% of villagers hold it as their main view for ${sim.communalDays} days.</li>`;
  if ($('#communal-list').innerHTML !== comm) $('#communal-list').innerHTML = comm;
  for (const c of cat.list()) {
    const li = catRows.get(c.id), r = snap[c.topic];
    const dom = Math.round((r?.dom[c.id] || 0) * n), lat = Math.round((r?.lat[c.id] || 0) * n);
    li.classList.toggle('focus', lens.focus === c.id);
    li.querySelector('.sw').style.background = colorOf(c.id, c.topic);
    li.querySelector('[data-re]').textContent = c.reinventions ? ` · reached independently ×${c.reinventions}` : '';
    li.querySelector('[data-held]').innerHTML = `Held by <b>${dom}</b>${lat ? `, quietly doubted by ${lat}` : ''} <i class="tech-inline">under ${esc(lensModel().def.name)}</i>` +
      (c.curation ? ` <i class="tech-inline">· ${c.curation === 'hidden' ? 'hidden' : 'kept visible'} by you</i>` : '');
    li.querySelector('[data-cur]').textContent = c.curation ? 'Back to auto' : isDormant(c.id) ? 'Keep visible' : 'Hide';
  }

  // voiced conversations: rebuilt only when one finishes, keeping open ones open
  if (cat.talks.length === lastTalks && !catDirty) return;
  lastTalks = cat.talks.length; catDirty = false;
  const open = new Set([...document.querySelectorAll('#overheard details[open]')].map(d => d.dataset.k));
  $('#overheard').innerHTML = cat.talks.slice(-25).reverse().map(r => {
    const k = talkKey(r.t, r.a, r.b);
    return `<li><details data-k="${k}"${open.has(k) ? ' open' : ''}><summary><span class="t">${fmtTime(r.t)}</span>${who(r.a)} &amp; ${who(r.b)} on ${esc(cat.topicLabel(r.topic))}
        <span class="badge ${r.outcome}">${OUTCOME[r.outcome] || r.outcome}</span></summary>
      ${r.dialogue ? `<pre>${esc(r.dialogue)}</pre>` : '<p class="muted small">listening…</p>'}
      ${r.dialogue ? `<div class="small">${candidatesHtml(r, who)}</div>` : ''}</details></li>`;
  }).join('') || '<li class="muted small">No conversations voiced yet. Turn on “new beliefs from conversation” at the top.</li>';
}

function curate(e) {
  const b = e.target.closest('[data-cur]');
  if (!b) return false;
  const c = cat.entries.get(b.closest('li[data-id]').dataset.id);
  c.curation = c.curation ? undefined : isDormant(c.id) ? 'shown' : 'hidden';
  sim.baseClaims.get(c.id).keep = c.curation === 'shown';   // kept-visible beliefs never leave the sim
  updateDormancy(true); beliefEvents(); renderCatalogue();
  return true;
}
$('#dormant').addEventListener('click', e => {
  if (curate(e)) return;
  const w = e.target.closest('.who'); if (w) { select(Number(w.dataset.id)); return; }
  const li = e.target.closest('li[data-id]'); if (li) focusClaim(li.dataset.id);
});
$('#cat-sort').value = store.get('catSort') === 'held' ? 'held' : 'new';
$('#cat-sort').addEventListener('change', e => { store.set('catSort', e.target.value); renderCatalogue(); });
$('#catalogue').addEventListener('click', e => {
  if (curate(e)) return;
  const w = e.target.closest('.who');
  if (w) { select(Number(w.dataset.id)); return; }
  const li = e.target.closest('li[data-id]');
  if (li) focusClaim(li.dataset.id);
});
$('#overheard').addEventListener('click', e => {
  const w = e.target.closest('.who');
  if (w) { e.preventDefault(); select(Number(w.dataset.id)); return; }
  const c = e.target.closest('[data-claim]');
  if (c) focusClaim(c.dataset.claim);
});

// Only the visible tab is kept up to date.
function refreshPane() {
  if (tab === 'village') updateCompare();
  else if (tab === 'people') updateCards();
  else if (tab === 'log') updateFeed();
  else if (tab === 'beliefs') renderCatalogue();
  else if (tab === 'minds') renderMinds();
}

// ---------- minds: goals, plotlines, the ledger ----------
const pct = x => `${Math.round(x * 100)}%`;
const HOW = { 'did it': 'did it', 'was there': 'was there', 'saw it': 'saw it', 'with them': 'were with them', heard: 'heard it told' };
function goalHtml(id, g) {
  const st = g.step, plot = g.plot && sim.plots?.find(p => p.id === g.plot);
  const sd = standingOf(sim, id);
  return `<b>${esc(g.aim)}</b> <span class="muted">· ${pct(g.strength)} set on it${sd ? ` · standing ${pct(sd)}` : ''}${plot ? ` · in plotline ${esc(plot.id)}` : ''}${g.vs ? ' · a stand against' : ''}</span>` +
    (g.objective ? `<div><span class="muted">Working toward:</span> ${esc(g.objective)}</div>` : '') +
    (st ? `<div><span class="muted">${st.status === 'open' ? 'Next step' : 'Last step'}:</span> ${esc(st.text)}${st.person != null ? ` <span class="muted">(${esc(st.move)} ${who(st.person)})</span>` : ''}${st.status === 'done' ? ' <span class="muted">· done</span>' : ''}</div>` : '') +
    ((g.objectives || []).length ? `<div class="muted small">Before: ${g.objectives.map(o => `${o.status === 'got' ? '✓' : '✗'} ${esc(o.text)}`).join(' · ')}</div>` : '');
}
function ledgerHtml(e) {
  const adults = sim.agents.filter(a => a.role !== 'child').length;
  const by = {};
  for (const [i, k] of Object.entries(e.known)) (by[k.how] ||= []).push(+i);
  const n = Object.keys(e.known).length;
  return `<li data-k="${e.id}"${e.level === 'goal' ? ' class="goal-level"' : ''}><span class="t">${fmtTime(e.t)} ${e.id}</span> ${isCommon(sim, e) && e.level === 'goal' ? '★ ' : ''}${esc(e.text)} <span class="muted">· ${esc(e.kind)}</span>
    ${e.cause ? `<div class="muted small">for ${who(e.cause.by)}'s aim to ${esc(e.cause.aim)}${e.after ? ` · follows ${esc(e.after)}` : ''}</div>` : ''}
    <details><summary class="muted small">known by ${n} of ${adults}</summary><div class="small">${Object.entries(by).map(([k, ids]) =>
      `<div><span class="muted">${esc(HOW[k] || k)}:</span> ${ids.map(i => who(i)).join(', ')}</div>`).join('')}</div></details></li>`;
}
// the Minds tab says what's going on without opening it: "Minds · 3 goals · 1 plot"
function mindsTabLabel(g, p) {
  const n = (k, w) => k ? ` · ${k} ${w}${k === 1 ? '' : 's'}` : '';
  const t = MIND.on ? `Minds${n(g, 'goal')}${n(p, 'plot')}` : 'Minds';
  const b = document.querySelector('[data-tab="minds"]'); if (b && b.textContent !== t) b.textContent = t;
}
function renderMinds() {
  $('#minds-off').hidden = MIND.on;
  $('#world-line').textContent = WORLD.on && sim.population ? `${sim.agents.filter(a => !a.gone).length} people (${sim.population.born} born, ${sim.deaths || 0} died, ` +
    `${sim.agents.filter(a => a.gone === 'driven out').length} driven out) · ${Object.keys(WORLD.kinds).map(k => `${sim.creatures.filter(c => c.kind === k && !c.dead).length} ${WORLD.kinds[k].many}`).join(', ')}` +
    `${Object.keys(sim.population.sick).length ? ` · ${Object.keys(sim.population.sick).length} sick` : ''} · LLM load yesterday ${sim.population.load.at(-1) ?? '–'} calls (budget ${WORLD.population.budget})` : '';
  const goals = Object.entries(sim.mind || {}).filter(([, m]) => m.goal);
  mindsTabLabel(goals.length, (sim.plots || []).filter(p => p.status !== 'over').length);
  const sig = [sim.ledger?.length, sim.planLog?.length, sim.plots?.length, goals.map(([i, m]) => i + m.goal.aim + m.goal.objective + m.goal.step?.status + Math.round(m.goal.strength * 20)).join()].join('|');
  if (sig === mindsSig) return;
  mindsSig = sig;
  $('#minds-goals').innerHTML = goals.length ? goals.sort((a, b) => b[1].goal.strength - a[1].goal.strength).map(([i, m]) =>
    `<li data-k="g${i}">${who(+i, sim.agents[+i].name)}${m.mood ? ` <span class="muted">(${esc(m.mood.kind)})</span>` : ''}: ${goalHtml(+i, m.goal)}</li>`).join('')
    : '<li class="muted">No one has a goal yet. Goals come from strong beliefs (held by 30% of the village), from saying a plan out loud, or from reacting to someone else\'s.</li>';
  $('#minds-plots').innerHTML = (sim.plots || []).length ? [...sim.plots].reverse().map(p =>
    `<li data-k="${esc(p.id)}"><b>${esc(p.id)}</b> ${esc(p.aim)} <span class="muted">· ${esc(p.status)}${p.vs ? ' · a stand against' : ''}${p.ended ? ` · ${p.ended.met ? 'came about' : 'ended: ' + esc(p.ended.how)}` : ''}</span>
      <div class="small">${Object.entries(p.members).map(([i, x]) => `${who(+i)} <span class="muted">(${esc(x.part)})</span>`).join(', ')}` +
      `${Object.keys(p.doubts || {}).length ? ` <span class="muted">· doubting the leader:</span> ${Object.keys(p.doubts).map(i => who(+i)).join(', ')}` : ''}` +
      `${p.splitFrom ? ` <span class="muted">· broke away from ${esc(p.splitFrom)}</span>` : ''}` +
      `${Object.keys(p.refused || {}).length ? ` <span class="muted">· refused:</span> ${Object.keys(p.refused).map(i => who(+i)).join(', ')}` : ''}</div></li>`).join('')
    : '<li class="muted">None yet. A goal that needs others becomes a plotline once someone joins.</li>';
  $('#ledger').innerHTML = (sim.ledger || []).length ? [...sim.ledger].reverse().map(ledgerHtml).join('') : '<li class="muted">Nothing has happened yet.</li>';
}
document.querySelector('[data-pane="minds"]').addEventListener('click', e => { const w = e.target.closest('.who'); if (w) select(Number(w.dataset.id)); });

// ---------- the setting, editable ----------
// Your own text for each start (kept in this browser) replaces the scenario's setting. It takes effect for the next
// conversations at once, including your chats; beliefs already held don't change.
const DEFAULT_WORLD = 'Village: Ashwick. Lord: Lord Garen. Season: late autumn. The harvest was poor this year. Bandits have been raiding the eastern road.';
const settingKey = () => 'setting:' + $('#start').value;
function applySetting() {
  const original = STARTS[$('#start').value]?.world || oe(DEFAULT_WORLD);   // (the default goes through the rename too: "Lord Garen" in Uri's chats)
  const mine = store.get(settingKey());
  sim.scenario = { ...sim.scenario, world: mine || original };
  $('#setting-text').value = sim.scenario.world;
  $('#setting-note').textContent = mine ? 'your own setting' : 'the original setting';
}
// saved as you type (a moment after you stop): with only a button, edits were lost when you pressed Restart instead
function saveSetting() {
  const text = $('#setting-text').value.trim();
  if (!text) { $('#setting-note').textContent = 'The setting can\'t be empty.'; return; }
  if (text === sim.scenario.world) return;
  store.set(settingKey(), text);
  sim.scenario = { ...sim.scenario, world: text };
  $('#setting-note').textContent = 'Saved. The next conversations use it.';
}
let settingTimer = 0;
$('#setting-text').addEventListener('input', () => { clearTimeout(settingTimer); $('#setting-note').textContent = 'editing…'; settingTimer = setTimeout(saveSetting, 700); });
$('#setting-text').addEventListener('blur', () => { clearTimeout(settingTimer); saveSetting(); });
$('#setting-save').addEventListener('click', () => { clearTimeout(settingTimer); saveSetting(); });
$('#setting-default').addEventListener('click', () => {
  try { localStorage.removeItem(settingKey()); } catch {}
  applySetting();
  $('#setting-note').textContent = 'Back to the original setting.';
});

// ---------- you, on the map ----------
// A stranger you walk around with WASD. Next to a villager, E opens their chat box (they stop walking while you talk);
// Esc in the chat box hands the keys back to walking. You move in real time, whatever the sim speed.
const you = { x: 0, y: 0, keys: new Set(), step: 0, near: null, talking: -1, hp: 20, maxHp: 20 };   // (hp: creatures can fight you, world version)
const YOU_REACH = 1.8;   // how close a villager must be to talk
let youSpeed = Number(store.get('youSpeed')) || 4;   // tiles per second (the in-game dial)
function placeYou() {
  const m = sim.map, spots = m.near(m.well, 2).filter(i => m.passable(i));
  const at = spots[0] ?? m.well;
  you.x = at % m.W; you.y = (at / m.W) | 0; you.talking = -1;
}
function moveYou(dt) {
  const m = sim.map, dx = (you.keys.has('d') - you.keys.has('a')), dy = (you.keys.has('s') - you.keys.has('w'));
  if (!dx && !dy) return false;
  const len = Math.hypot(dx, dy), step = youSpeed * dt / len;
  const free = (x, y) => { const tx = Math.round(x), ty = Math.round(y);
    return tx >= 0 && ty >= 0 && tx < m.W && ty < m.H && m.passable(ty * m.W + tx); };
  if (free(you.x + dx * step, you.y)) you.x += dx * step;   // each axis on its own, so you slide along walls
  if (free(you.x, you.y + dy * step)) you.y += dy * step;
  you.step += dt * 8;
  return true;
}
// ── play mode: the camera, who is named, what you can do here
// the view follows you, kept inside the map (a map smaller than the window sits in its middle)
function placeCamera() {
  if (!playMode) { cam.x = 0; cam.y = 0; return; }
  const vw = canvas.width / displayScale, vh = canvas.height / displayScale;
  const fx = you.x * TILE + TILE / 2, fy = you.y * TILE + TILE / 2;
  const fit = (f, v, size) => size <= v ? (size - v) / 2 : Math.max(0, Math.min(size - v, f - v / 2));
  cam.x = Math.round(fit(fx, vw, buf.width)); cam.y = Math.round(fit(fy, vh, buf.height));
}
// named in play mode: whoever is within PLAY.nameReach tiles of you, the one you're talking to, the one selected
const nameable = a => a.id === you.talking || a.id === lens.selected || Math.hypot(a.x - you.x, a.y - you.y) <= PLAY.nameReach;
// what you can do right here, shown over the map instead of the lab's line of keys
function playPrompts() {
  const k = (key, what) => `<span><kbd>${key}</kbd>${esc(what)}</span>`, out = [];
  const { day, hour, minute, weekday } = sim.clock;
  $('#hud-clock').textContent = `Day ${day}, ${WEEKDAYS[weekday]} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  if (you.asleep) out.push(k('Esc', 'wake up'));
  else if (document.activeElement?.id === 'game-chat-input') out.push(k('Enter', 'speak'), k('Esc', 'stop typing'));
  else {
    if (!playing) out.push(k('Space', 'let time run'));
    if (you.near && you.talking !== you.near.id) out.push(k('E', `talk to ${you.near.name.split(' ')[0]}`));
    const hit = sim.world?.near(you) || sim.world?.nearPerson?.(you);
    if (hit) out.push(k('F', hit.name ? `strike ${hit.name.split(' ')[0]}` : 'strike it'));
    if (emptyDoor()) out.push(k('H', 'move into this house'));
    const bed = bedDoor();
    if (nearDoor(bed)) out.push(k('Z', sim.playerHome != null && bed.b.id === sim.playerHome ? 'sleep at home' : 'take a bed and sleep'));
    if (!out.length) out.push(k('WASD', 'walk'));
  }
  const html = out.join('');
  if ($('#prompts').innerHTML !== html) $('#prompts').innerHTML = html;
  $('#prompts').style.bottom = $('#game-chat').hidden ? '' : 'auto';
  $('#prompts').style.top = $('#game-chat').hidden ? '' : '44px';
}
function setPlayMode(on) {
  playMode = on; store.set('playMode', on ? '1' : '0');
  document.body.classList.toggle('play', on);
  document.title = on ? 'Ashwick' : 'Ashwick Belief Lab';
  $('#playmode').textContent = on ? 'lab' : 'play mode';
  $('#playmode').title = on ? 'Back to the lab: its panels, the whole map' : $('#playmode').title;
  fitCanvas(); needsDraw = true;
}
$('#playmode').addEventListener('click', () => { setPlayMode(!playMode); $('#playmode').blur(); });
function nearestToYou() {
  let best = null, bd = YOU_REACH;
  for (const a of sim.agents) if (!a.inside) { const d = Math.hypot(a.x - you.x, a.y - you.y); if (d < bd) { bd = d; best = a; } }
  return best;
}
function drawYou(g) {
  if (you.asleep) return;   // in a bed at the alehouse
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const cx = Math.round(you.x * TILE + TILE / 2), cy = Math.round(you.y * TILE + TILE / 2), stepUp = (you.step | 0) % 2;
  px(cx - 3, cy + 4, 'rgba(0,0,0,0.3)', 6, 1);
  px(cx - 2, cy + 1, '#2a2a34', 1, 3 - stepUp); px(cx + 1, cy + 1, '#2a2a34', 1, 2 + stepUp);
  const top = cy - 8;
  px(cx - 3, top + 4, '#2f5fb3', 6, 4);              // travelling cloak, wider than villagers' shirts
  px(cx - 2, top, '#e0b48c', 4, 4); px(cx - 3, top - 1, '#2f5fb3', 6, 2);   // face under a hood
  px(cx - 1, top + 2, '#222', 1, 1); px(cx + 1, top + 2, '#222', 1, 1);
  g.strokeStyle = '#ffe066'; g.lineWidth = 1; g.strokeRect(cx - 4.5, top - 2.5, 10, cy - top + 8);
  const hog = sim.world?.near(you) || sim.world?.nearPerson?.(you);
  if (hog) {   // "F" above the creature (else the villager) you can strike
    const hx = Math.round(hog.x * TILE + TILE / 2), hy = Math.round(hog.y * TILE + TILE / 2) - 10;
    px(hx - 3, hy - 4, '#e0503a', 7, 7);
    g.fillStyle = '#fff'; g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('F', hx + 0.5, hy);
  }
  { const d = emptyDoor(); if (d) {   // "H" over an empty house's door: no owner in the steward's book
    const hx = Math.round(d.x * TILE + TILE / 2), hy = Math.round(d.y * TILE) - 6;
    px(hx - 3, hy - 4, '#b8e07a', 7, 7); g.fillStyle = '#222'; g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', hx + 0.5, hy); } }
  { const d = bedDoor(); if (nearDoor(d)) {   // "Z" over the alehouse door: a bed for the night
    const zx = Math.round(d.x * TILE + TILE / 2), zy = Math.round(d.y * TILE) - 6;
    px(zx - 3, zy - 4, '#9db4ff', 7, 7); g.fillStyle = '#222'; g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Z', zx + 0.5, zy); } }
  if (you.hurtFlash > performance.now()) { g.fillStyle = 'rgba(220,40,30,0.45)'; g.fillRect(cx - 4, top - 2, 9, cy - top + 7); }
  if (you.near) {   // "E" above the villager you can talk to
    const a = you.near, ax = Math.round(a.x * TILE + TILE / 2), ay = Math.round(a.y * TILE + TILE / 2) - 16;
    px(ax - 3, ay - 4, '#ffe066', 7, 7);
    g.fillStyle = '#222'; g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('E', ax + 0.5, ay);
  }
}
// Z at the alehouse door: take a bed and sleep (Uri, 24 Oct: "let me enter the inn and sleep for 6 hours"). You're inside,
// out of sight and out of reach; the clock runs fast until you wake; you wake mended. Esc wakes you early.
// PLACEHOLDER: the hours, how fast they pass, mending fully
const SLEEP = { hours: 6, tps: 60, mend: true };
const doorOf = b => b && { b, x: b.door % sim.map.W, y: (b.door / sim.map.W) | 0 };
const innDoor = () => doorOf(sim.map.buildings.find(x => x.kind === 'tavern'));
const nearDoor = d => d && Math.hypot(you.x - d.x, you.y - d.y) <= 2.5;
// a bed: your own house, if you have one and are at its door, else the alehouse
const bedDoor = () => { const h = sim.playerHome != null && doorOf(sim.map.buildings.find(b => b.id === sim.playerHome)); return nearDoor(h) ? h : innDoor(); };
// H: move into the empty house whose door you're at (the user, 24 Oct: "empty means no owner"; property.js takeHouse)
const emptyDoor = () => sim.book && sim.map.buildings.filter(b => b.kind === 'house' && b.id !== sim.playerHome && isEmpty(sim, b)).map(doorOf).find(nearDoor);
function moveIn() {
  const d = emptyDoor();
  if (!d) return flashNote(sim.book ? 'To move into an empty house, walk to its door and press H.' : 'There is no property: switch on food (Settings) and Restart.');
  const r = takeHouse(sim, 'player', d.b);
  flashNote(`${r.text[0].toUpperCase()}${r.text.slice(1)}.${r.yes ? ' Z at its door to sleep there.' : ''}`);
  needsDraw = true; updateHud();
}
function sleepAtInn() {
  if (you.asleep) return;
  const d = bedDoor(), own = d?.b.id === sim.playerHome;
  if (!nearDoor(d)) return flashNote(`To sleep, walk to the alehouse door${sim.playerHome != null ? ' or your own' : ''} and press Z.`);
  if (you.talking >= 0) closeGameChat();
  you.asleep = { until: sim.t + SLEEP.hours * 60, wasPlaying: playing };
  you.inside = d.b; you.keys.clear();   // (inside: creatures leave you be, world.js)
  for (const c of sim.creatures || []) if (c.foe === you) { c.state = 'roam'; c.foe = null; }
  $('#stage').classList.add('asleep');
  if (!playing) setPlaying(true);
  flashNote(`${own ? 'You sleep in your own house' : 'You take a bed at the alehouse and sleep'}. (${SLEEP.hours} hours · Esc wakes you)`);
}
function wake(early) {
  const s = you.asleep; if (!s) return;
  you.asleep = null; you.inside = null; $('#stage').classList.remove('asleep');
  const d = innDoor(); if (d) { you.x = d.x; you.y = d.y + 1; }
  if (!early && SLEEP.mend) { you.hp = you.maxHp; updateHud(); }
  const { hour, minute } = sim.clock;
  flashNote(`${early ? 'You wake early' : 'You wake'}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}${!early && SLEEP.mend ? ', rested and mended' : ''}.`);
  needsDraw = true;
}
// F: strike the creature next to you (the user, 17 Oct); it fights back, and its kind may join in
let lastStrike = 0;
function strikeHog() {
  if (!sim.world) return flashNote('There are no creatures: switch on The world (Settings → Storyline engine) and Restart.');
  if (you.down) return;
  if (performance.now() - lastStrike < 600) return;   // a blow every 0.6 s
  lastStrike = performance.now();
  const c = sim.world.near(you);
  if (!c) return strikePerson();   // (a creature in reach comes first: a hog hunt never turns into a killing by mistake)
  const hp0 = c.hp; sim.world.playerStrike(you);
  const k = WORLD.kinds[c.kind];
  flashNote(c.dead ? `You killed the ${k.one}.` : c.hp < hp0 ? `You struck the ${k.one} (${c.hp}/${k.hp}).${c.state === 'flee' ? ' It runs.' : ''}` : `You missed. The ${k.one} turns on you.`);
  needsDraw = true; updateHud();
}
// ...no creature: the villager next to you (the user, 24 Oct); they fight back or run, by the world's rules
function strikePerson() {
  const r = sim.world.playerStrikesVillager(you);
  if (!r) return flashNote('No one within reach.');
  const first = r.who.name.split(' ')[0];
  flashNote(r.dead ? `You killed ${first}.` : !r.hit ? `You missed ${first}.` : r.who.fight === you ? `You struck ${first}. They fight back.` : r.who.steer?.key === 'flee' ? `You struck ${first}. They run.` : `You struck ${first}.`);
  needsDraw = true; updateHud();
}
// you died: the day begins again from its dawn (the village as it stood, put back in place: snapshot.js)
function dieAndRestart() {
  closeGameChat();
  if (!dawnSnap) { you.down = false; you.hp = you.maxHp; return; }
  restore(dawnSnap);
  epoch++; talkQueue = []; clockScale = 1;   // (model calls from the lost day are dropped when they come back)
  mindsDue = false; nextMinds = Math.ceil((sim.t + 1) / MIND.every) * MIND.every; mindsSig = '';
  lastApptLook = -1e9; coming = null; lastComeLook = -1e9; acc = 0;
  you.keys.clear(); you.down = false; you.talking = -1; you.hp = Math.max(1, you.hp);
  $('#stage').classList.toggle('asleep', !!you.asleep);
  catDirty = true; chartsDirty = true; needsDraw = true;
  updateCards(); updateHud();
  flashNote('You died. The day begins again.');
}
function updateHud() {
  const el = $('#hud-hp'); if (!el) return;
  el.hidden = !sim.world && !sim.playerInv;
  el.textContent = [sim.world && `♥ ${Math.max(0, you.hp)}/${you.maxHp}`, sim.playerInv && purseText(sim, 'player'), sim.playerHome != null && `home: ${houseLabel(sim, sim.map.buildings.find(b => b.id === sim.playerHome))}`].filter(Boolean).join(' · ');
  el.style.color = you.hp <= you.maxHp * 0.3 ? '#ff6b5b' : '';
}
function talkTo(a) {
  if (a.age != null && a.age < 3) return flashNote(`${a.name.split(' ')[0]} is ${a.age ? 'a toddler' : 'a baby'}: they only stare at you.`);
  if (you.talking >= 0 && you.talking !== a.id) leaveTalk();   // (the one before goes back to their day)
  you.talking = a.id;
  a.busy = Math.max(a.busy, 45); a.talkingWith = -1;   // they stop to talk with you
  select(a.id);
  openGameChat(a);   // the chat is in the game, over the map (the user, 17 Oct); the card's "Talk to them" shares it
}
// ---------- in-game chat ----------
function gameChatLines(a) {
  const first = a.name.split(' ')[0];
  return (chats.get(a.id) || []).filter(m => !(m.role === 'user' && /^\(You have (come up to|sought out) the stranger/.test(m.content))).slice(-8).map(m => m.role === 'user' ? `<p class="you">You: ${esc(m.content)}</p>` : `<p><b>${esc(first)}:</b> ${esc(m.content)}</p>`).join('');
}
function openGameChat(a) {
  const box = $('#game-chat');
  box.hidden = false; box.dataset.id = a.id;
  $('#game-chat-who').textContent = `${a.name}, ${a.role}`;
  $('#game-chat-log').innerHTML = gameChatLines(a) || `<p class="muted">${esc(a.name.split(' ')[0])} stops to hear you out.</p>`;
  $('#game-chat-log').scrollTop = 1e9;
  setTimeout(() => $('#game-chat-input').focus(), 30);
  giveButtons();
}
function closeGameChat() { $('#game-chat').hidden = true; leaveTalk(); }
// the window stays until you close it (the user, 17 Oct); walking off only ends the talk: they go back to their day
function leaveTalk() { const a = sim.agents[you.talking]; if (a) a.busy = Math.min(a.busy, 1); you.talking = -1; $('#game-chat-input').blur(); }   // (they go back to their day)
// ...and you can move it: drag the title bar (within the map)
{ const box = $('#game-chat'), head = box.querySelector('.gc-head'); let drag = null;
  head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(), w = $('#map-wrap').getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, w }; head.setPointerCapture(e.pointerId); e.preventDefault(); });
  head.addEventListener('pointermove', e => { if (!drag) return; const { w } = drag;
    const x = Math.max(0, Math.min(w.width - box.offsetWidth, e.clientX - w.left - drag.dx)), y = Math.max(0, Math.min(w.height - box.offsetHeight, e.clientY - w.top - drag.dy));
    Object.assign(box.style, { left: x + 'px', top: y + 'px', bottom: 'auto', transform: 'none' }); });
  head.addEventListener('pointerup', () => { drag = null; }); }
// ...and size it as a window (Uri, 24 Oct): drag any edge or corner, the cursor showing which; the size is remembered
{ const box = $('#game-chat'), EDGE = 6, MIN_W = 260, MIN_H = 110;
  let saved = null; try { saved = JSON.parse(store.get('chatSize') || 'null'); } catch {}
  if (saved?.w) { Object.assign(box.style, { width: saved.w + 'px', height: saved.h + 'px' }); box.classList.add('sized'); }
  const edgesAt = e => { const r = box.getBoundingClientRect();
    return { l: e.clientX - r.left < EDGE, r: r.right - e.clientX < EDGE, t: e.clientY - r.top < EDGE, b: r.bottom - e.clientY < EDGE }; };
  const cursorFor = ed => (ed.t && ed.l) || (ed.b && ed.r) ? 'nwse-resize' : (ed.t && ed.r) || (ed.b && ed.l) ? 'nesw-resize' : ed.l || ed.r ? 'ew-resize' : ed.t || ed.b ? 'ns-resize' : '';
  let rs = null;
  box.addEventListener('pointermove', e => { if (rs) return; box.style.cursor = cursorFor(edgesAt(e)); });
  box.addEventListener('pointerleave', () => { if (!rs) box.style.cursor = ''; });
  box.addEventListener('pointerdown', e => {
    const ed = edgesAt(e); if (!(ed.l || ed.r || ed.t || ed.b)) return;
    const r = box.getBoundingClientRect(), w = $('#map-wrap').getBoundingClientRect();
    // (pinned to left/top in pixels, so growing one edge leaves the other where it was)
    Object.assign(box.style, { left: r.left - w.left + 'px', top: r.top - w.top + 'px', bottom: 'auto', transform: 'none', width: r.width + 'px', height: r.height + 'px' });
    rs = { ed, x: e.clientX, y: e.clientY, L: r.left - w.left, T: r.top - w.top, W: r.width, H: r.height, w };
    box.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); }, true);   // (capture: before the title bar's move, at the top edge)
  box.addEventListener('pointermove', e => { if (!rs) return;
    const { ed, w } = rs, dx = e.clientX - rs.x, dy = e.clientY - rs.y;
    let L = rs.L, T = rs.T, W = rs.W, H = rs.H;
    if (ed.r) W = Math.max(MIN_W, Math.min(w.width - L, rs.W + dx));
    if (ed.b) H = Math.max(MIN_H, Math.min(w.height - T, rs.H + dy));
    if (ed.l) { W = Math.max(MIN_W, Math.min(rs.L + rs.W, rs.W - dx)); L = rs.L + rs.W - W; }
    if (ed.t) { H = Math.max(MIN_H, Math.min(rs.T + rs.H, rs.H - dy)); T = rs.T + rs.H - H; }
    Object.assign(box.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' }); box.classList.add('sized'); });
  box.addEventListener('pointerup', () => { if (!rs) return; rs = null; store.set('chatSize', JSON.stringify({ w: box.offsetWidth, h: box.offsetHeight })); }); }
// a talk more than an hour old becomes a memory of it (chat.js freshChat: Uri, 24 Oct, villagers remember past talks with you);
// the box starts afresh then
async function freshen(a, hist) {
  const had = hist.length;
  await freshChat(sim, a, hist, { seed: sim.seed });
  if (had && !hist.length && !$('#game-chat').hidden && $('#game-chat').dataset.id == a.id)
    $('#game-chat-log').innerHTML = `<p class="muted"><i>${esc(a.name.split(' ')[0])} remembers your last talk.</i></p>`;
}
// one message to a villager, from the game box or their card: their reply, then what was said goes through the extractor
async function sayTo(a, text, show) {
  const hist = chats.get(a.id) || []; chats.set(a.id, hist);
  const first = a.name.split(' ')[0];
  await freshen(a, hist);
  show(`<p class="you">You: ${esc(text)}</p>`, null);
  // how they take it first: if this is the line that ends it, their reply is a last word (the user, 17 Oct)
  // (Uri, 24 Oct) a threat or an order, read from what you said, is done first, as the headless player's (authority.js playerForce);
  // their answer is given what came of it
  const [off, force] = await Promise.all([takeOffence(sim, a, text, hist), readForce(sim, a, text).catch(() => null)]), tone = toneNote(text, towardYou(sim, a.id));
  if (force?.kind) {
    const r = await playerForce(sim, a.id, force.kind, force.demand);
    show(`<p class="muted"><i>${esc(r.text)}.</i></p>`, null);
    tone.note = `${tone.note || ''} (What just happened: ${r.text}. Answer as one who ${r.yes ? 'gave way' : 'did not give way'}.)`.trim();
  }
  if (off.note) { tone.note = `${tone.note || ''} (${off.note})`.trim(); tone.maxTokens = off.maxTokens; }   // (their mood sets the length)
  // a child talks like one: said on every message, where the small model heeds it (in the system text alone an 8-year-old
  // answered like the reeve, test 17 Oct)
  if (a.age != null && a.age < 13) { tone.note = `${tone.note || ''} (You are ${a.age}: answer as a child that age would, in a few plain words.)`.trim(); tone.maxTokens = Math.min(tone.maxTokens || 999, a.age < 8 ? 30 : 50); }
  const reply = await villagerReply(a, chatSystem(sim, cat, a, { where: whereText(a), turns: hist.length / 2 }), hist, text, tone);
  hist.at = sim.t;
  const left = LLM.left;   // (they chose to end it: [leaves])
  noteChat(sim, a.id, (off.feels && off.feels !== 'fine' && off.feels !== 'pleased') || left);   // they come to know you a little (familiar.js)
  show(null, reply === '...' && left ? `<i class="muted">${esc(first)} says nothing.</i>` : `<b>${esc(first)}:</b> ${esc(reply)}`);
  const nm = force?.name;   // you told them your name (read with the line: chat.js readForce)
  if (nm) { tellName(sim, cat, a, nm); show(`<p class="muted"><i>${esc(first)} will remember you as ${esc(nm)}.</i></p>`, null); }
  hearChat(sim, cat, a, [text, reply]).then(() => { chartsDirty = true; updateCards(); });
  if (left) {
    leftYou(sim, a);
    show(`<p class="muted"><i>${esc(first)} turns away from you.</i></p>`, null);
    if (you.talking === a.id) leaveTalk();
  }
  return reply;
}
$('#game-chat-input').addEventListener('keydown', async e => {
  e.stopPropagation();
  const a = sim.agents[Number($('#game-chat').dataset.id)];
  if (e.key === 'Escape') { e.target.blur(); return; }   // back to the keys; the talk goes on (closing the window or walking off ends it)
  if (e.key !== 'Enter' || !e.target.value.trim() || !a) return;
  if (you.talking !== a.id && Math.hypot(a.x - you.x, a.y - you.y) <= YOU_REACH + 1 && !a.gone) you.talking = a.id;   // back with them
  if (you.talking !== a.id) { $('#game-chat-log').insertAdjacentHTML('beforeend', `<p class="muted">${esc(a.name.split(' ')[0])} is too far away to hear you. Walk back to them (E).</p>`); $('#game-chat-log').scrollTop = 1e9; return; }
  a.busy = Math.max(a.busy, 45);   // they keep standing with you
  const text = e.target.value.trim(); e.target.value = '';
  const log = $('#game-chat-log'); let pending = null;
  await sayTo(a, text, (mine, theirs) => {
    if (mine) { log.insertAdjacentHTML('beforeend', mine); if (!mine.includes('class="muted"')) { pending = document.createElement('p'); pending.innerHTML = `<b>${esc(a.name.split(' ')[0])}:</b> …`; log.append(pending); } }
    if (theirs) pending.innerHTML = theirs;
    log.scrollTop = 1e9;
  });
  updateCards();
});
// (12 Nov, appointments.js) calling a gathering: a place and an hour picked from what the village has, and what it is about.
// Those within earshot hear the call; the rest hear of it as news passes
{ const el = document.createElement('div'); el.id = 'call-gather';
  const opt = xs => xs.map(x => `<option>${x}</option>`).join('');
  el.innerHTML = `<b>Call a gathering</b> at <select id="cg-place">${opt([...Object.keys(WIDE.KINDS), ...WIDE.SPOTS])}</select> <select id="cg-day">${opt(['none', ...Object.keys(WIDE.DAYS_FROM), ...WIDE.WEEK])}</select> <select id="cg-time">${opt([...Object.keys(WIDE.SOON), ...Object.keys(WIDE.HOURS)])}</select> about <input id="cg-about" size="14" placeholder="what"> <button id="cg-go">Call</button> <span id="cg-note" class="muted"></span>`;
  ($('#stage') || document.body).appendChild(el);
  $('#cg-day').options[0].textContent = 'the next'; $('#cg-day').options[0].value = 'none';
  $('#cg-go').addEventListener('click', () => {
    const p = spotOf(sim, $('#cg-place').value, 'none', 'at it', 'player', 'player'), at = p && minuteOf(sim, $('#cg-day').value, $('#cg-time').value);
    if (!p || at == null || !sim.world) { $('#cg-note').textContent = 'no such place or hour'; return; }
    const ap = callGathering(sim, ['player'], p, at, $('#cg-about').value.trim());
    $('#cg-note').textContent = `called: ${Object.keys(ap.news?.known || {}).length} heard you`; needsDraw = true;
  });
  for (const ev of ['keydown', 'keyup']) el.addEventListener(ev, e => e.stopPropagation());   // (typing here doesn't walk you)
}
// (12 Nov) what you have: key I, or the purse in the top bar. Your coin, grain and meat, the things you hold (a deed to a house),
// your home, and the meetings and gatherings you are part of or have heard called
{ const el = document.createElement('div'); el.id = 'inventory'; el.hidden = true; ($('#stage') || document.body).appendChild(el);
  const hhmm = t => `day ${Math.floor(t / 1440)}, ${String(Math.floor(t % 1440 / 60)).padStart(2, '0')}:00`;
  window.showInventory = on => {
    el.hidden = on === undefined ? !el.hidden : !on; if (el.hidden || !sim) return;
    const inv = sim.playerInv, row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    const aps = (sim.appointments || []).filter(ap => ap.status !== 'over' && (ap.who.includes('player') || ap.open));
    el.innerHTML = `<b>What you have</b> <span class="muted">(I closes)</span><table>` + (inv ? row('coin', Math.floor(inv.coin || 0)) + row('grain', `${Math.floor(inv.grain || 0)} bushels`) + row('boar meat', `${Math.floor(inv.meat || 0)} cuts`)
      + (inv.items || []).map(i => row(i.kind, i.kind === 'deed' ? `to ${houseLabel(sim, sim.map.buildings[i.house])}` : '')).join('') : row('', 'nothing: this village has no goods (turn on food in Settings)'))
      + row('home', sim.playerHome != null ? houseLabel(sim, sim.map.buildings[sim.playerHome]) : 'none') + `</table>`
      + `<b>Meetings and gatherings</b><table>${aps.map(ap => row(ap.open ? 'gathering' : `with ${sim.agents[ap.who.find(x => x !== 'player')]?.name.split(' ')[0]}`, `${esc(ap.place.label)}, ${hhmm(ap.at)}${ap.about ? `, about ${esc(ap.about)}` : ''}`)).join('') || row('', 'none')}</table>`;
  };
  document.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'i' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) window.showInventory(); });
  setInterval(() => { if (!el.hidden) window.showInventory(true); }, 1000);
}
// (12 Nov, goods.js) giving: a button for each thing you hold, while you talk with someone. One of it passes to them at a press
function giveButtons() {
  const el = $('#gc-give'), a = sim.agents[you.talking]; if (!el) return;
  el.innerHTML = a && sim.playerInv ? ['coin', 'grain', 'meat'].filter(k => held(sim, 'player', k) >= 1).map(k => `<button data-give="${k}">give 1 ${k}</button>`).join(' ') : '';
}
$('#gc-give').addEventListener('click', e => {
  const k = e.target.dataset?.give, a = sim.agents[you.talking]; if (!k || !a) return;
  const r = giveGoods(sim, 'player', a.id, k, 1);
  $('#game-chat-log').insertAdjacentHTML('beforeend', `<p class="muted"><i>${esc(r.text.replace(/^the stranger in the blue cloak/, 'You'))}.</i></p>`); $('#game-chat-log').scrollTop = 1e9;
  giveButtons(); updateHud();
});
$('#game-chat-close').addEventListener('click', closeGameChat);
addEventListener('keyup', e => you.keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => you.keys.clear());

// ---------- controls ----------
function setPlaying(v) { playing = v; $('#play').textContent = v ? 'Pause' : 'Play'; $('#hud-play').textContent = v ? '⏸' : '▶'; }
$('#play').addEventListener('click', () => setPlaying(!playing));
function setSpeed(i) { speed = i; $('#speed').value = String(i); $('#hud-sim').value = String(i); $('#hud-sim-val').textContent = SPEEDS[i].label; store.set('speed2', i); if ($('#hud-pace-val')) $('#hud-pace-val').textContent = paceLabel(); }
$('#speed').addEventListener('change', e => setSpeed(Number(e.target.value)));
// the in-game dials over the map (the user, 17 Oct): play/pause, sim speed, walking speed; there in fullscreen too
$('#hud-sim').max = String(SPEEDS.length - 1);
$('#hud-sim').addEventListener('input', e => setSpeed(Number(e.target.value)));
$('#hud-walk').value = String(youSpeed); $('#hud-walk-val').textContent = `${youSpeed} tiles/s`;
$('#hud-walk').addEventListener('input', e => { youSpeed = Number(e.target.value); $('#hud-walk-val').textContent = `${youSpeed} tiles/s`; store.set('youSpeed', youSpeed); });
// (Uri, 24 Oct) how fast villagers and creatures walk: village.js MOVE.pace (tiles a game minute × 0.5); their legs keep pace by
// themselves (render.js). It changes how far anyone gets in a game minute (meetings a day barely: tests/world/pace.mjs)
const paceLabel = () => `${(0.5 * MOVE.pace * SPEEDS[speed].tps).toFixed(1)} tiles/s`;
{ const saved = Number(store.get('pace')); if (saved >= 1 && saved <= 6) MOVE.pace = saved; }
$('#hud-pace').value = String(MOVE.pace); $('#hud-pace-val').textContent = paceLabel();
$('#hud-pace').addEventListener('input', e => { MOVE.pace = Number(e.target.value); $('#hud-pace-val').textContent = paceLabel(); store.set('pace', MOVE.pace); });
$('#hud-play').addEventListener('click', () => setPlaying(!playing));
for (const el of document.querySelectorAll('#hud input')) { el.addEventListener('keydown', e => e.stopPropagation()); el.addEventListener('change', () => el.blur()); }   // (arrows move the dial; let go and WASD walks again)
{ const saved = Number(store.get('speed2')); setSpeed(Number.isInteger(saved) && SPEEDS[saved] && store.get('speed2') !== null ? saved : speed); }   // (speed2: the speeds gained the 16-minute day at the front, 24 Oct)
$('#reset').addEventListener('click', () => reset());
document.addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (you.asleep) { if (k === 'escape') { e.preventDefault(); wake(true); } return; }
  if (k === 'z') { e.preventDefault(); sleepAtInn(); return; }
  if (k === 'h') { e.preventDefault(); moveIn(); return; }
  if ('wasd'.includes(k) && k.length === 1) { e.preventDefault(); you.keys.add(k); return; }
  if (k === 'f') { e.preventDefault(); strikeHog(); return; }
  if (k === 'e') { if (you.near) { e.preventDefault(); talkTo(you.near); } else flashNote('Walk up to a villager (WASD) to talk to them.'); return; }
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); cycle(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); cycle(-1); }
  else if (e.key === 'p' || e.key === 'P') togglePin(lens.selected);
});

// ---------- loop ----------
function uiUpdate() {
  if (updateDormancy() || cat.list().length !== tickerKnown.size || sim.gone.length !== goneSeen) { goneSeen = sim.gone.length; beliefEvents(); }   // once a second at most; bios, charts and the terminal use it
  refreshPane();
  birthsStatus();
  if (lens.focus) updateFocusBar();
  // a new question: refresh the rumour lists in place. Rebuilding the cards (as before) wiped a chat you were typing and
  // threw the panel back to the top whenever a conversation, yours included, opened a question.
  if (sim.topics.length !== topicCount) { topicCount = sim.topics.length; buildTopics(); refreshRumourOptions(); }
}
// (curiosity.js, PROPOSED) a villager drawn to you: looked for every half sim hour by day while you talk with no one; they walk
// to you (a.steer, after you as you move), give up after two sim hours, and on reaching you open the talk with their own words
function comeLook() {
  if (coming) {
    const a = sim.agents[coming.id], quit = () => { if (a?.steer?.key === 'player') a.steer = null; coming = null; };
    if (!a || a.gone || (you.talking >= 0 && you.talking !== a.id) || sim.t - coming.t > 120) return quit();
    if (Math.hypot(a.x - you.x, a.y - you.y) <= YOU_REACH) { const c = coming; quit(); comesUp(a, c); return; }
    a.steer = { key: 'player', tile: Math.round(you.y) * sim.map.W + Math.round(you.x) };
    return;
  }
  const h = Math.floor(sim.t / 60) % 24;
  if (you.talking >= 0 || sim.t - lastComeLook < 30 || h < 7 || h >= 20) return;
  lastComeLook = sim.t;
  const c = whoComes(sim, cat, x => (x.busy > 0 && x.talkingWith >= 0) || !!x.steer || !!x.fight || !!x.leaving);
  if (c) { coming = { ...c, t: sim.t }; noteCame(sim, c.id); }
}
async function comesUp(a, c) {
  talkTo(a);
  const hist = chats.get(a.id) || [], first = a.name.split(' ')[0]; chats.set(a.id, hist);
  await freshen(a, hist);
  const says = await villagerReply(a, chatSystem(sim, cat, a, { where: whereText(a), turns: hist.length / 2 }), hist, comeNote(sim, c));
  hist.at = sim.t;
  if (!says || says === '...') return;
  if ($('#game-chat').dataset.id == a.id) { $('#game-chat-log').insertAdjacentHTML('beforeend', `<p class="muted"><i>${esc(first)} came up to you.</i></p><p><b>${esc(first)}:</b> ${esc(says)}</p>`); $('#game-chat-log').scrollTop = 1e9; }
  if (c.step) stepWithYou(sim, a.id);
  hearChat(sim, cat, a, ['', says]).then(() => { chartsDirty = true; updateCards(); });
}
let last = performance.now(), lastUi = 0, lastHistory = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) {
    acc += dt * (you.asleep ? SLEEP.tps : SPEEDS[speed].tps * clockScale);
    let n = 0;
    // (14 Dec, Uri: "fix synchronicity") the clock waits while the words of a meeting picked to be voiced are more than SYNC_LAG sim
    // minutes behind it (the model can't keep up at a fast clock: at 1 day per 16 min the talk shown was 12 hours old), so what is
    // said is said while it happens on the map. PLACEHOLDER 20
    syncFrom ??= sim.t;   // (talk from before the clock first ran, the night replayed at a reset, doesn't hold it)
    if (talkQueue.length && (talkQueue[0].t ?? sim.t) >= syncFrom && sim.t - talkQueue[0].t > SYNC_LAG) acc = 0;
    while (acc >= 1 && n < 3000) { sim.step(); acc -= 1; n++; }
    if (acc >= 1) acc = 0;   // fell behind: drop time rather than spiral
    if (dayOf(sim.t) !== dawnDay) keepDawn();   // (after the steps, never mid-step; a whole night slept through keeps the new day)
    // the draw (budget.js): what must be voiced, then the rest by lottery while the bucket has room. If what must be voiced alone
    // outruns it, the clock slows a little (never below half, never stopping) and comes back up as it catches up
    if (budget && birthsOn && drawDue(budget, sim.t)) { const r = draw(budget, sim.t, voiceRng); holdTalkers(r.talks); talkQueue.push(...r.talks); clockScale = r.valve ? Math.max(0.5, clockScale * 0.95) : Math.min(1, clockScale * 1.02); }
    if (MIND.on && sim.t >= nextMinds) { mindsDue = true; nextMinds = (Math.floor(sim.t / MIND.every) + 1) * MIND.every; }
    // appointments (appointments.js): every 10 sim minutes, those with a meeting coming up decide whether to go (a 3B call each);
    // the village sends those who go. Not awaited: one look at a time, the clock runs on
    if (MIND.on && sim.appointments?.length && sim.t - lastApptLook >= 10 && !apptBusy) {
      lastApptLook = sim.t; apptBusy = true;
      appointmentLook(sim, { seed: sim.seed }).catch(err => console.error('appointments', err)).finally(() => { apptBusy = false; });
    }
    if (talkQueue.length || mindsDue) voiceQueue();   // (also resumed here after a pause)
  }
  const alpha = playing ? Math.min(1, acc) : 1;
  { const c = `${sim.playerInv?.coin}|${sim.playerInv?.grain}|${sim.playerInv?.meat}|${sim.playerHome}`; if (c !== you.seenPurse) { you.seenPurse = c; updateHud(); } }   // (coin changes in talk: a sale, a bribe)
  if (sim.world && you.hurtAt !== you.seenHurt) { you.seenHurt = you.hurtAt; you.hurtFlash = performance.now() + 250; updateHud(); needsDraw = true; }
  if (you.down) dieAndRestart();
  if (sim.world && you.hp < you.maxHp && sim.t - (you.hurtAt ?? -1e9) > 120 && sim.t % 60 === 0 && you.healedAt !== sim.t) { you.healedAt = sim.t; you.hp++; updateHud(); }   // wounds mend, a point an hour
  if (moveYou(dt)) needsDraw = true;
  const near = nearestToYou();
  if (near !== you.near) { you.near = near; needsDraw = true; }
  // whoever you're talking to stays with you, whatever the sim speed (the user, 17 Oct): held every frame, not for a
  // number of sim minutes that ran out in a blink at speed
  if (you.talking >= 0) { const t = sim.agents[you.talking]; if (t && !t.gone) { t.busy = Math.max(t.busy, 1e6); t.talkingWith = -1; } }
  if (you.talking >= 0 && sim.agents[you.talking].busy > 0 && Math.hypot(sim.agents[you.talking].x - you.x, sim.agents[you.talking].y - you.y) > YOU_REACH + 1) leaveTalk();
  if (you.asleep && sim.t >= you.asleep.until) wake(false);
  if (playing && !you.asleep) comeLook();   // (curiosity.js) someone drawn to you walks over   // walked off (the window stays)
  if (playing || needsDraw || now - lastDraw > 500) {
    needsDraw = false; lastDraw = now;
    drawFrame(bctx, bg, sim, lens, alpha);
    drawYou(bctx);
    ctx.imageSmoothingEnabled = false;
    placeCamera();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (playMode) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.translate(-cam.x * displayScale, -cam.y * displayScale);
    ctx.drawImage(buf, 0, 0, buf.width * displayScale, buf.height * displayScale);
    drawBuildings(ctx, sim, displayScale);
    drawHousehold(ctx, sim, lens.household, alpha, displayScale);
    if (showNames) drawNames(ctx, sim, lens, alpha, displayScale, playMode ? nameable : null, tagOf);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (now - lastUi > 200) {
    lastUi = now;
    if (playMode) playPrompts();
    mindsTabLabel(Object.values(sim.mind || {}).filter(m => m.goal).length, (sim.plots || []).filter(p => p.status !== 'over').length);
    const { day, hour, minute, weekday } = sim.clock;
    $('#clock').textContent = `Day ${day}, ${WEEKDAYS[weekday]}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    $('#hud-clock').textContent = `Day ${day} · ${WEEKDAYS[weekday]} · ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;   // (14 Dec, Uri: a clock on the map, always)
    if (sim.history.length !== lastHistory) { lastHistory = sim.history.length; chartsDirty = true; }
    keepScroll(uiUpdate);
  }
  window.labStarted = true;
  schedule();
}
let framePending = false;   // (one animation frame queued at a time: the test-sim ticker below calls frame() too)
function schedule() { if (framePending) return; framePending = true; requestAnimationFrame(t => { framePending = false; frame(t); }); }

// URL options for quick iteration: ?seed=4&days=12&select=7&pin=3,9&play&lab=900
const q = new URLSearchParams(location.search);
if (q.get('seed')) $('#seed').value = q.get('seed');
// small-sim tweaks (14 Dec, Uri: "just run it in the lab"), the same as the headless flags, for this page load only:
//   ?chance=0.3 (share of meetings voiced)  ?meme=novelty:4,heat:1 (numeric MEME settings)  ?cap=false  ?fatigue=false
if (q.get('chance')) BIRTH.chance = Number(q.get('chance'));
if (q.get('meme')) for (const kv of q.get('meme').split(',')) { const [k, v] = kv.split(':'), path = k.split('.'), last = path.pop(), o = path.reduce((x, p) => x?.[p], MEME); if (o && typeof o[last] === 'number') o[last] = Number(v); }
if (q.get('cap') === 'false') MEME.cap.on = false;
if (TEST_SIM) MEME.lineage.dissonance = q.has('dissonance') ? Number(q.get('dissonance')) : 0;   // (as the headless runs: --dissonance=0)
if (q.get('fatigue') === 'false') MEME.fatigue.on = false;
$('#budget-day').value = store.get('budgetDay') || BUDGET.perDay;
// ?model=qwen3.5:4b (12 Nov): every model job on the named model for this page load, not remembered. With the 4B it takes the 4B's
// voice prompt too. For a machine that has only the one model pulled: the page's own default is the 3B (llama3.2:3b).
if (q.get('model')) { LLM.model = q.get('model'); $('#llm-model').value = LLM.model;
  if (LLM.model === 'qwen3.5:4b') $('#voice').value = setVoice(LLM, BIRTH, '4b'); }
$('#turns').value = BIRTH.turns = store.get('turns') || BIRTH.turns;
if (LLM.voiceModel) { $('#turns').value = BIRTH.turns = 'one-shot'; $('#turns').disabled = true; }   // (the 4B's tuned prompt writes the talk in one go)
// storyline engine switches (remembered in this browser). Defaults = the overnight version (16 Oct): everything on.
// (24 Oct: minds, world and food on by default, as the long runs that tested the memetic loop: PROJECT.md §5)
const STORY_DEFAULTS = { salience: true, hearsay: true, thoughts: true, hearSaid: true, director: true, gossipCheck: false, gistStyle: 'plain', minds: true, world: true, food: true, pcWeight: 1, aggression: 1, burial: true };
{ const read = () => { if (TEST_SIM) return {}; try { return JSON.parse(localStorage.getItem('storyOpts') || '{}'); } catch { return {}; } };
  const apply = o => {
    o = { ...STORY_DEFAULTS, ...o };
    BIRTH.hearsay = !!o.hearsay; BIRTH.thoughts = !!o.thoughts; BIRTH.hearSaid = !!o.hearSaid; BIRTH.director = !!o.director;
    BIRTH.gossipCheck = o.gossipCheck ?? false;   // (off by default, 19 Oct: it found almost nothing dull; flagged for redesign)
    WORLD.people.burial = (o.burial ?? true) ? 9 : null;
    WORLD.aggression = Number(o.aggression ?? 1); $('#aggression-val').textContent = `×${WORLD.aggression}`;
    MIND.pcWeight = Number(o.pcWeight ?? 1); $('#pc-weight-val').textContent = `×${MIND.pcWeight}`;
    MIND.on = !!o.minds; mindsSig = '';
    WORLD.on = !!o.world;   // (takes hold on Restart: the world is set up at the start)
    FOOD.on = !!o.food;     // (on Restart too: grain stores are set up at the start)
    if (MIND.on && sim) nextMinds = Math.max(nextMinds, Math.ceil((sim.t + 1) / MIND.every) * MIND.every);
    BIRTH.gist = (o.gistStyle ?? 'plain') !== 'off'; BIRTH.gistStyle = o.gistStyle && o.gistStyle !== 'off' ? o.gistStyle : 'plain';
    LLM.judgeModel = o.judgeModel?.trim() || null;
    if (sim) sim.salience = o.salience ? 2 : 0;   // (tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 1)
  };
  const o = read();
  document.querySelectorAll('#story-opts [data-opt]').forEach(el => {
    const k = el.dataset.opt, v = o[k] ?? STORY_DEFAULTS[k] ?? (el.type === 'checkbox' ? false : '');
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    el.addEventListener('change', () => { const n = read(); n[k] = el.type === 'checkbox' ? el.checked : el.value; if (!TEST_SIM) try { localStorage.setItem('storyOpts', JSON.stringify(n)); } catch {} apply(n); });
  });
  apply(o);
  window.storyOpts = () => apply(read());   // re-applied on Restart (salience lives on the sim)
}
$('#turns').addEventListener('change', e => { BIRTH.turns = e.target.value; store.set('turns', BIRTH.turns); });
$('#exit-days').value = store.get('exitDays') ?? 7;
$('#exit-days').addEventListener('change', e => { const v = Math.max(0, Math.min(365, Number(e.target.value) || 0)); e.target.value = v; store.set('exitDays', v); sim.exitDays = v; });
$('#budget-day').addEventListener('change', e => { const v = Math.max(60, Math.min(5000, Number(e.target.value) || BUDGET.perDay)); e.target.value = v; store.set('budgetDay', v); if (budget) { budget.perDay = v; budget.cap = v / 1440 * 60 * budget.bucketHours; } });
$('#start').value = STARTS[store.get('start')] ? store.get('start') : 'lore';   // the character-lore start (overnight version)
if (q.has('blank')) $('#start').value = 'blank';
if (q.get('start') && STARTS[q.get('start')]) $('#start').value = q.get('start');
$('#start').addEventListener('change', e => store.set('start', e.target.value));
if (q.get('lab')) panel.style.width = q.get('lab') + 'px';
reset(q.has('days') ? Number(q.get('days')) : undefined);
showTab(q.get('tab') || tab);
// ?debug exposes the live objects in the console (window.lab) for poking at and scripted UI checks
if (q.has('debug')) window.lab = { you, get sim() { return sim; }, get cat() { return cat; }, lens, showTab, focusClaim, select, togglePin, reset, setPlaying,
  ui: () => { lastDormancy = 0; keepScroll(uiUpdate); } };   // ui(): one UI update, as the loop does, for scripted tests
if (q.get('pin')) { q.get('pin').split(',').map(Number).forEach(id => lens.pinned.add(id)); renderCards(); }
if (q.get('select')) select(Number(q.get('select')));
setPlaying(q.has('play'));   // starts paused (press Play or Space); ?play starts it running
if (playMode) setPlayMode(true);
schedule();

// Test sims in the lab (14 Dec, Uri: "a real fully live sim running that i can look at using all of the labs settings"; chose:
// the test sims run in the lab itself). ?name=<run> makes this window one test sim:
//  - it keeps running when the window is hidden or behind others (a worker's timer drives the loop; animation frames stop there)
//  - every minute it saves the run to runs/small/lab-<name>.json, the fields tests/small/score.mjs reads, so it is scored like the rest
//  - it tells the other lab windows it is running; their "Live sims" list shows it, and picking it brings this window forward
const testName = q.get('name')?.replace(/[^\w.-]/g, '_') || null;
const sims = new Map(), bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ashwick-sims') : null;
if (testName) {
  document.title = `${testName} · Ashwick`; window.name = testName; document.body.classList.add('watch');   // (watch: the map without the player's controls and key hints)
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100)'], { type: 'text/javascript' })));
  w.onmessage = () => { if (document.hidden) frame(performance.now()); };
  const t0 = Date.now(), args = Object.fromEntries(q);
  const save = () => {
    try {
      const body = JSON.stringify({ name: testName, run: { seed: sim.seed, args, secs: (Date.now() - t0) / 1000, lab: true, BIRTH: { chance: BIRTH.chance },
        agents: sim.agents.map(a => ({ id: a.id, name: a.name, role: a.role, gone: a.gone || null })), catalogue: cat.list(), talks: cat.talks, ledger: sim.ledger || [],
        plots: sim.plots || [], minds: sim.mind || null, talkFam: sim.talkFam || {}, t: sim.t } });
      fetch('/small/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
    } catch (e) { console.error('test-sim save', e); }
  };
  setInterval(save, 60000); addEventListener('pagehide', save);
  const beat = () => { const { day, hour, minute } = sim.clock; bc?.postMessage({ name: testName, day, hour, minute, url: location.href, at: Date.now() }); };
  setInterval(beat, 2000); beat();
  bc?.addEventListener('message', e => { if (e.data?.focus === testName) { window.focus(); const t = document.title; document.title = '▶▶ ' + t; setTimeout(() => document.title = t, 3000); } });
}
bc?.addEventListener('message', e => { if (e.data?.name) sims.set(e.data.name, e.data); });
{ const sel = $('#live-runs');
  const hh = r => `day ${r.day} ${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`;
  const fill = async () => {
    const lab = [...sims.values()].filter(r => Date.now() - r.at < 10000 && r.name !== testName);
    let bg = [];
    try { bg = (await (await fetch('/runs', { cache: 'no-store' })).json()).filter(r => r.going); } catch {}
    const keep = sel.value;
    sel.innerHTML = `<option value="">Live sims (${lab.length + bg.length + (testName ? 1 : 0)} running)…</option>` +
      (testName ? `<option value="" disabled>this window: ${testName}</option>` : '') +
      (lab.length ? `<optgroup label="In the lab (full view)">${lab.map(r => `<option value="lab:${r.name}">${r.name} · ${hh(r)}</option>`).join('')}</optgroup>` : '') +
      (bg.length ? `<optgroup label="In the background (map only)">${bg.map(r => `<option value="bg:${r.file}">${r.run} · ${hh(r)}</option>`).join('')}</optgroup>` : '');
    sel.value = keep;
  };
  sel.addEventListener('focus', fill); fill(); setInterval(fill, 3000);
  sel.addEventListener('change', () => {
    const v = sel.value; sel.value = '';
    if (v.startsWith('lab:')) { const r = sims.get(v.slice(4)); const win = window.open('', v.slice(4)); if (win && win.location.href === 'about:blank') { win.location = r.url; } bc?.postMessage({ focus: v.slice(4) }); }
    else if (v.startsWith('bg:')) window.open(`/live.html?run=${encodeURIComponent(v.slice(3))}`, '_blank', 'width=900,height=700');
  });
}
