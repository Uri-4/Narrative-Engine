// Preloaded by tests/run.mjs for the offline tests (node --import): any network call throws, so a test that passes here used no
// model, no embedder and nothing else outside this folder. One exception: a stand-in server the test itself started on this
// machine, whose port it names in process.env.ASHWICK_STANDIN (tests/llm/restart.mjs).
const real = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => {
  const u = String(url?.url || url), port = process.env.ASHWICK_STANDIN;
  if (port && u.startsWith(`http://127.0.0.1:${port}/`)) return real(url, ...rest);
  throw new Error(`offline test tried the network: ${u.slice(0, 80)}`);
};
