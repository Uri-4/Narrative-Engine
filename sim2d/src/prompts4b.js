// The 4B's own prompts (Uri, 26 Oct: "tune it for everything", tests/fair/PLAN.md): qwen3.5:4b is given each job's facts put its own
// way, tuned on seed-5 cases and held out on seed 21. A job with no prompt of its own here falls back to the 3B's. on: which model
// they are for (the model doing the 3B's work, LLM.model, or the planner's, MIND.planModel).
import { compose as talk4b, sampling as talk4bSampling } from './prompts4b-talk.js';
export const P4B = {
  model: /qwen3\.5/,
  on(m) { return P4B.use && P4B.model.test(m || ''); },
  use: true,         // false: the 4B on the 3B's prompts (the comparison's other arm)
  talk: talk4b,      // (facts) → messages, births.js dialogueFacts (prompts4b-talk.js: tuned, round 4)
  talkSampling: talk4bSampling,   // its sampling (its makers'), set for the voice model by births-headless --voice-model
  plan: null,        // (facts) → messages, minds.js planFreeFacts (the planner: MIND.planModel)
  extract: null,     // (dialogue) → messages, births.js extractQuote
  read: null,        // (name, lines) → messages, minds.js readPrompt
};

// the voice, 3B or 4B, each on its own tuned prompt (Uri, 30 Oct: easy to switch in the lab). '4b': the talk voiced by qwen3.5:4b on
// P4B.talk with its makers' sampling, the whole talk in one call (its prompt is written for that); '3b': the 3B on its own prompt.
// Extraction and the checks stay on LLM.model either way. Used by the lab (main.js) and births-headless (--voice-model).
export const VOICES = { '3b': 'llama3.2:3b, its own prompt', '4b': 'qwen3.5:4b, its own tuned prompt' };
export function setVoice(LLM, BIRTH, which) {
  const m = 'qwen3.5:4b', s = { ...(LLM.sampleFor || {}) }; delete s[m];
  if (which === '4b') { LLM.voiceModel = m; s[m] = P4B.talkSampling; if (BIRTH) BIRTH.turns = 'one-shot'; }
  else LLM.voiceModel = null;
  LLM.sampleFor = Object.keys(s).length ? s : null;
  return which === '4b' ? '4b' : '3b';
}
