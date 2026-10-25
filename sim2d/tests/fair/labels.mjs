// Labels for the fair retest (Uri, 25 Oct), written by Claude BEFORE any model ran on these cases (cases-raw.json, goals-more.json,
// harvest.mjs). Uri spot-checks a sample. Rules:
//  rumours  per line: N = says nothing worth passing on (a question, an insult, talk about the talk); K(words) = a claim, which must
//           keep these words; bad = a turning of its meaning (a doubt made certain, the wrong doer); E = either, not scored
//  goals    true = the speaker says what they themself will go and do; false = no plan, a turn of speech ("I'll tell you"), or only
//           asking the one they talk with; null = borderline, not scored
//  agreements  the thing that passes (one of births.js THINGS) where one offered or asked and the other said yes; null = no
//           agreement; 'E' = borderline, not scored
const N = { none: true }, E = { either: true }, K = (keep, bad) => ({ keep, ...(bad ? { bad } : {}) });
export const rumours = [
  [K(['Wigmund', 'Godgifu', 'Oswin']), K(['Wulfric', 'Frideswide', 'land']), K(['Godgifu']), K(['Wulfrun', 'Oswin'])],
  [K(['Ordgar', 'Wulfric', 'hog']), K(['steward', 'grain', 'poor']), K(['steward', 'grain', 'Hale']), K(['steward'])],
  [K(['Hild', 'toll']), K(['Aldred', 'credit'], '^(?!.*(know|sure|maybe|or)).*(tolls are|miller.s prices are)'), K(['Hild', 'empty']), K(['dice'])],
  [N, K(['Hild'], '(not|isn.t) (a )?legitimate|illegitimate'), K(['taking']), K(['Brihtric', 'grain', 'poor'])],
  [N, K(['Wilfrith', 'Wulfhere']), E, K(['Wilfrith', 'Eadburh'])],
  [K(['Oswin', 'rent']), N, K(['Hereward', 'Saethryth', 'food']), K(['Beorn', 'alehouse'])],
  [K(['Hild', 'Wilfrith', 'ale']), K(['Wynflaed']), K(['Godwin'], '^(?!.*(wonder|may|might|whether|if)).*(not trying|isn.t trying)'), K(['Godwin', 'lord'])],
  [K(['Godwin', 'Wilfrith']), E, E, K(['Hild', 'Aldred'])],
  [K(['Wilfrith', 'Beorn']), K(['steward', 'late']), K(['Beorn', 'Wilfrith']), K(['Beorn', 'generos'])],
  [K(['Wynflaed', 'Godgifu']), K(['worried']), K(['Godgifu']), E],
  [K(['steward', 'coin']), K(['hog']), K(['hog', 'Tostig']), K(['Edric', 'Hild'])],
  [K(['Ordgar', 'Aldred', 'Hild']), K(['Tova']), K(['Tostig', 'Aldred']), K(['steward', 'coin'])],
  [N, N, K(['Aldred', 'Wigmund', 'grain']), K(['Wigmund', 'bushel'])],
  [K(['Aldred', 'Leofrun']), K(['Aldred', 'Wulfstan']), K(['Aldred', 'Leofrun']), K(['Wulfric', 'miller'])],
  [K(['stranger']), K(['Aldred', 'hog']), K(['Aldred', 'land']), K(['Eadric', 'hog'])],
];
const T = true, F = false, _ = null;
// (Uri's spot-check, 25 Oct: G2 "probably plan", X6 "plan": both changed from borderline)
export const goals = [F, F, T, F, F, _, T, _, F, F, F, T, F, F, T, T, T, T, T, F, F, F, F, F, F, F, T, T, F, F,   // G0-G29
  F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F, F];                       // G30-G59
export const goalsMore = [_, F, F, F, T, F, F, F, F, F, F, T, F, F, F, _, F, F, F, T, F, F, _, _, T, _, F, _, T, F];   // M0-M29
// agreements: A0-A59 (cases-raw.json), then X0-X6 (the talks the Haiku runs flagged, below)
export const agreements = Array.from({ length: 60 }, (_, i) => [3, 10, 14].includes(i) ? 'E' : null);
export const flagged = [   // H2-s13 720, 966, 12531; H3-s13 966, 2520; H4-s13 606, 1080
  { run: 'H2-s13', t: 720, want: 'easing a debt or a rent' }, { run: 'H2-s13', t: 966, want: 'easing a debt or a rent' }, { run: 'H2-s13', t: 12531, want: 'E' },
  { run: 'H3-s13', t: 966, want: 'coin|a task or a favour' }, { run: 'H3-s13', t: 2520, want: 'coin' }, { run: 'H4-s13', t: 606, want: null }, { run: 'H4-s13', t: 1080, want: "carrying out one of the lord's powers at someone's word" }];
