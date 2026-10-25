// Preload: every call that names no model goes to $M (LLM.model), for running a test on another model:
//   M=gemma3:4b node --import ./tests/llm/as-model.mjs tests/minds/planread.mjs
import { LLM } from '../../src/llm.js';
if (process.env.M) LLM.model = process.env.M;
