// Extractor bench: one conversation through the belief pipeline, every step shown.
// Each run builds a fresh village (same world number, fast-forwarded to the chosen day), so runs don't affect each other.
import { Sim } from './sim.js';
import { SCENARIO, BLANK } from './scenario.js';
import { MODELS } from './models/index.js';
import { Catalogue } from './catalogue.js';
import { BIRTH, voice, person, PROMPTS, showPrompt, EXTRACT, SIDE, SAME, JUDGE, QUESTION } from './births.js';
import { MIN_PER_DAY } from './village.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

MODELS.forEach(M => $('#rule').add(new Option(M.name, M.id, false, M.id === (store.get('rule') || 'evidence'))));

function village() {
  const sim = new Sim({ seed: Number($('#seed').value) || 1, scenario: $('#scen').value === 'blank' ? BLANK : SCENARIO, only: [$('#rule').value] });
  const cat = new Catalogue(sim);
  const until = (Number($('#day').value) || 0) * MIN_PER_DAY;
  while (sim.t < until) sim.step();
  BIRTH.lens = $('#rule').value;
  return { sim, cat };
}

// fill the speaker and topic pickers from the village, keeping choices where possible
function refreshPickers() {
  const { sim } = village();
  const adults = sim.agents.filter(a => a.role !== 'child');
  for (const [sel, dflt] of [[$('#a'), 0], [$('#b'), 1]]) {
    const keep = sel.value;
    sel.innerHTML = adults.map(a => `<option value="${a.id}">${esc(a.name)} (${esc(a.role)})</option>`).join('');
    sel.value = adults.some(a => String(a.id) === keep) ? keep : String(adults[dflt].id);
  }
  const keepT = $('#topic').value;
  $('#topic').innerHTML = sim.topics.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('');
  if (sim.topics.some(t => t.id === keepT)) $('#topic').value = keepT;
  $('#pa').innerHTML = `<b>${esc(sim.agents[$('#a').value].name)}</b>: ${esc(person(sim, Number($('#a').value)))}`;
  $('#pb').innerHTML = `<b>${esc(sim.agents[$('#b').value].name)}</b>: ${esc(person(sim, Number($('#b').value)))}`;
}
for (const id of ['#seed', '#day', '#rule', '#scen', '#a', '#b']) $(id).addEventListener('change', refreshPickers);
$('#clear').addEventListener('click', () => { $('#dialogue').value = ''; });

// One LLM call: the exact text sent, the answer format it's held to (if any), and what came back.
function stepHtml(title, prompt, format, answer) {
  return `<details class="step" open><summary><h3 style="display:inline">${esc(title)}</h3></summary>
    <div class="muted small">Exact text sent to the LLM:</div><pre>${esc(prompt)}</pre>
    ${format ? `<details><summary class="muted small">Answer format it must follow (JSON schema)</summary><pre>${esc(JSON.stringify(format, null, 2))}</pre></details>` : '<div class="muted small">Answer format: free text.</div>'}
    ${answer === undefined ? '' : `<div class="muted small">It answered:</div><pre>${esc(answer)}</pre>`}
  </details>`;
}

// The prompts as they would be sent right now, without asking the LLM anything. The later steps depend on
// which claims come out, so they're shown with a placeholder claim.
$('#preview').addEventListener('click', () => {
  BIRTH.examples = $('#examples').checked;
  BIRTH.nudge = $('#nudge').checked;
  BIRTH.turns = $('#turns').value;
  BIRTH.judge = $('#judge').checked;
  const { sim, cat } = village();
  const A = sim.agents[Number($('#a').value)], B = sim.agents[Number($('#b').value)];
  const topic = sim.topics.find(t => t.id === $('#topic').value);
  const dialogue = $('#dialogue').value.trim() || '(the conversation the LLM writes goes here)';
  const who_ = i => person(sim, i);
  const claim = '‹an extracted claim›', known = '‹the closest known claim›';
  $('#result').innerHTML = `<div class="panel"><p class="small" style="margin-top:0"><b>The prompts, exactly as they'd be sent now</b>
      <span class="muted">— nothing was sent. Steps 4–6 run once per extracted claim; ‹…› marks what gets filled in then.</span></p>
    <div style="display:grid; gap:6px">
      ${$('#dialogue').value.trim() ? '<p class="muted small">1. Write the conversation: skipped, because you gave one.</p>'
        : BIRTH.turns === 'turn-by-turn'
          ? stepHtml(`1. write the conversation, turn by turn: first line, as ${A.name.split(' ')[0]} (6 lines alternate; each sees the conversation so far)`, showPrompt(PROMPTS.turn(sim, A, B, topic, 'street', who_, [])), null) +
            stepHtml(`   …a later line, as ${B.name.split(' ')[0]}`, showPrompt(PROMPTS.turn(sim, B, A, topic, 'street', who_, ['‹the lines so far›'])), null)
          : stepHtml('1. write the conversation, in one go', showPrompt(PROMPTS.dialogue(sim, A, B, topic, 'street', who_)), null)}
      ${stepHtml('2. extract claims', showPrompt(PROMPTS.extract(sim, cat, A, B, dialogue)), EXTRACT)}
      ${stepHtml('3. side stories', showPrompt(PROMPTS.side(cat, dialogue)), SIDE)}
      ${stepHtml('4. same claim? (only if 25–60% of its words match a known claim)', showPrompt(PROMPTS.same(claim, known)), SAME)}
      <p class="muted small">5. Which question is it answering? Worked out without the LLM: it joins the question of the closest known question or
        claim, if at least ${Math.round(BIRTH.topicMatch * 100)}% of its words are there. Only if none is close does the LLM write the new question it raises:</p>
      ${stepHtml('5b. new question (only for a claim that matches no question)', showPrompt(PROMPTS.question(claim)), QUESTION)}
      <p class="muted small">Clash check (no LLM call): the claim clashes with a belief they hold if the two sit clearly on opposite ends
        of the topic's scale (both at least ${BIRTH.clashLean} from the middle). A clash is only kept if they're anxious and easily torn
        (neuroticism above ${BIRTH.clashLimit}); then they hold both.</p>
      ${BIRTH.judge ? stepHtml('6. judge', showPrompt(PROMPTS.judge(person(sim, A.id), '‹their lines from the conversation›', claim)), JUDGE)
        : '<p class="muted small">6. Judge (“does this fit them?”): off. It said yes to almost everything, so it is skipped.</p>'}
    </div></div>`;
});

const OUT = { born: 'new belief', duplicate: 'reinvented', restated: 'restated', vague: 'not a claim', rejected: 'rejected', unchecked: 'not checked', failed: 'LLM failed' };

function render(trace, sim, rec) {
  const name = id => esc(sim.agents[id]?.name.split(' ')[0] ?? id);
  const claims = trace.filter(t => t.kind === 'claim').map(t => t.cand);
  const rows = claims.map(c => {
    const checks = [
      c.raw !== c.label ? `tidied from “${esc(c.raw)}”` : '',
      c.outcome === 'vague' ? `<b>${esc(c.why)}</b>` : '',
      c.near ? `closest known claim: “${esc(c.near.label)}” (${Math.round(c.near.score * 100)}% of this claim's words are in it)` : 'no known claim close to it',
      c.outcome !== 'vague' && c.outcome !== 'duplicate' && c.outcome !== 'restated' && c.outcome !== 'unchecked' ? `topic: ${esc(c.topic ? sim.topics.find(t => t.id === c.topic)?.label : 'new topic')}, lean ${(+c.value).toFixed(1)}` : '',
      c.outcome === 'duplicate' || c.outcome === 'restated' ? `matched it: ${esc(c.why)}` : '',
      c.clashWith ? `clashes with their belief “${esc(sim.baseClaims.get(c.clashWith)?.label)}”` : (c.near && c.outcome !== 'vague' && c.outcome !== 'duplicate' && c.outcome !== 'restated' ? 'no clash with what they already believe' : ''),
      c.heldBoth ? 'they are anxious and easily torn, so they now hold both' : '',
      c.judge ? `judge: ${c.judge.fits_person ? 'fits them' : "doesn't fit them"}. “${esc(c.judge.reason)}”` : '',
      c.outcome === 'rejected' && c.why ? `<b>${esc(c.why)}</b>` : '',
    ].filter(Boolean).map(x => `<div>${x}</div>`).join('');
    return `<tr><td><span class="badge ${c.outcome}">${OUT[c.outcome] || c.outcome}</span></td>
      <td>“${esc(c.label)}”<div class="muted">topic: ${esc(c.newTopic ? 'new topic' : sim.topics.find(t => t.id === c.topic)?.label || c.topic)}</div></td>
      <td>${name(c.by)}<div class="muted">${c.line ? `said in line ${c.line}` : `side story; words shared: ${Object.entries(c.scores || {}).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}`}</div></td>
      <td>${checks}</td></tr>`;
  }).join('');
  const llm = trace.filter(t => t.kind === 'llm').map((t, i) => stepHtml(`${i + 1}. ${t.step}`, t.prompt, t.format,
    typeof t.output === 'string' ? t.output : JSON.stringify(t.output, null, 2))).join('');
  $('#result').innerHTML = `
    <div class="panel"><p class="small" style="margin-top:0"><b>Claims found</b> <span class="muted">(${claims.length}; result: ${OUT[rec.outcome] || rec.outcome})</span></p>
      ${claims.length ? `<table class="claims"><tr><th>Result</th><th>Claim</th><th>Credited to</th><th>What each check decided</th></tr>${rows}</table>` : '<p class="muted">Nothing was extracted.</p>'}
    </div>
    <div class="panel"><p class="small" style="margin-top:0"><b>Every LLM call, in order</b> <span class="muted">— open one to see the exact prompt and answer</span></p>
      <div style="display:grid; gap:6px">${llm}</div></div>`;
}

$('#run').addEventListener('click', async () => {
  if ($('#a').value === $('#b').value) { $('#status').textContent = 'Pick two different speakers.'; return; }
  BIRTH.examples = $('#examples').checked;
  BIRTH.nudge = $('#nudge').checked;
  BIRTH.turns = $('#turns').value;
  BIRTH.judge = $('#judge').checked;
  const { sim, cat } = village();
  const trace = [];
  const dialogue = $('#dialogue').value.trim();
  $('#run').disabled = true;
  $('#status').textContent = 'Asking the LLM… (each step is one request; a run takes 10–40 seconds)';
  const t0 = performance.now();
  try {
    const rec = await voice(sim, cat, { t: sim.t, speaker: Number($('#a').value), listener: Number($('#b').value),
      topic: $('#topic').value, kind: 'street', dialogue: dialogue || undefined, trace });
    if (!dialogue && rec.dialogue) $('#dialogue').value = rec.dialogue;
    render(trace, sim, rec);
    $('#status').textContent = `Done in ${((performance.now() - t0) / 1000).toFixed(0)} s.` +
      (dialogue && !rec.dialogue ? ' None of the lines started with the two speakers\' first names, so nothing was read.' : '');
  } catch (e) {
    $('#status').textContent = 'Failed: ' + e.message;
  }
  $('#run').disabled = false;
});

refreshPickers();
