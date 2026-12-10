// The voice fingerprint: measurable features of how a brand writes.
// Every metric is computed the same way for the corpus and for a draft, so they compare.

import {
  HEDGES, NOT_ADVERB, PRONOUN_CONTRACTIONS, IRREGULAR_PARTICIPLES, NOT_PASSIVE, IMPERATIVES,
} from './lexicon.js';

const ABBR = /\b(?:e\.g|i\.e|vs|mr|mrs|ms|dr|approx|jr|sr|u\.s|u\.k|a\.m|p\.m)\.|\b(?:no|nos|st)\.(?=\s*\d)/gi;
const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}'’-]|&(?=[\p{L}\p{N}]))*/gu;
export const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu;

export function words(text) {
  return (String(text).match(WORD) || []).map((w) => w.replace(/['’]$/, ''));
}

export function sentences(paragraph) {
  const protectedText = paragraph.replace(ABBR, (m) => m.replace(/\./g, '\u0000'));
  return protectedText
    .split(/(?<=[.!?…]["'”’)]?)\s+(?=["'“‘(]?[\p{Lu}\p{N}\p{Extended_Pictographic}])/u)
    .map((s) => s.replace(/\u0000/g, '.').trim())
    .filter((s) => words(s).length > 0);
}

export function syllables(word) {
  const parts = String(word).split(/[-‐]/).filter(Boolean);
  if (parts.length > 1) return parts.reduce((a, p) => a + syllables(p), 0);
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

const WE = new Set(['we', 'our', 'ours', 'us', 'ourselves', "we're", "we've", "we'll", "we'd", 'we’re', 'we’ve', 'we’ll', 'we’d']);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sd = (xs) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Metric catalogue. floor = smallest standard deviation we trust (stops a tiny,
// consistent corpus from flagging every draft). core = can raise a high-severity finding.
export const METRICS = {
  sentenceLength: { label: 'Sentence length', unit: 'words per sentence', floor: 3, core: true, needs: 'sentences' },
  sentenceVariety: { label: 'Sentence rhythm', unit: 'spread of sentence lengths', floor: 2.5, needs: 'sentences' },
  paragraphLength: { label: 'Paragraph length', unit: 'sentences per paragraph', floor: 1, needs: 'paragraphs' },
  readingGrade: { label: 'Reading grade', unit: 'US school grade', floor: 1.5, core: true, needs: 'sentences' },
  longWords: { label: 'Long words', unit: '% of words with 3+ syllables', floor: 3, needs: 'words' },
  contractions: { label: 'Contractions', unit: 'per 100 words', floor: 0.7, core: true, needs: 'words' },
  youRate: { label: '"You" focus', unit: 'you/your per 100 words', floor: 0.8, core: true, needs: 'words' },
  weRate: { label: '"We" voice', unit: 'we/our/us per 100 words', floor: 0.8, needs: 'words' },
  iRate: { label: 'First person singular', unit: 'I/me/my per 100 words', floor: 0.5, needs: 'words' },
  exclamations: { label: 'Exclamations', unit: 'per 100 sentences', floor: 4, core: true, needs: 'sentences' },
  questions: { label: 'Questions', unit: 'per 100 sentences', floor: 5, needs: 'sentences' },
  imperatives: { label: 'Direct calls', unit: '% of sentences that open with a verb', floor: 6, needs: 'sentences' },
  adverbs: { label: '-ly adverbs', unit: 'per 100 words', floor: 0.8, needs: 'words' },
  hedges: { label: 'Hedging', unit: 'hedge words per 100 words', floor: 0.5, needs: 'words' },
  passive: { label: 'Passive voice', unit: '% of sentences', floor: 6, needs: 'sentences' },
  emoji: { label: 'Emoji', unit: 'per 100 words', floor: 0.3, core: true, needs: 'words' },
};

// "state-of-the-art" is four short words joined, not one long one.
const isLong = (w) => String(w).split(/[-‐]/).some((p) => syllables(p) >= 3);

function isPassive(s) {
  const re = /\b(?:am|is|are|was|were|be|been|being|gets?|got)\s+(?:\w+ly\s+)?([a-z]+)\b/gi;
  let m;
  while ((m = re.exec(s))) {
    const w = m[1].toLowerCase();
    if (NOT_PASSIVE.has(w)) continue;
    if ((/ed$/.test(w) && w.length > 4) || IRREGULAR_PARTICIPLES.has(w)) return true;
  }
  return false;
}

function opensWithVerb(s) {
  const first = (words(s)[0] || '').toLowerCase();
  return IMPERATIVES.has(first) && !/\?\s*$/.test(s);
}

// Measure a block of prose. paragraphs: string[].
export function measure(paragraphs) {
  const sents = [];
  const paraSentCounts = [];
  for (const p of paragraphs) {
    const ss = sentences(p);
    sents.push(...ss);
    if (words(p).length >= 6) paraSentCounts.push(ss.length);
  }
  const text = paragraphs.join('\n\n');
  const ws = words(text);
  const n = ws.length || 1;
  const lower = ws.map((w) => w.toLowerCase());
  const lens = sents.map((s) => words(s).length);
  const syl = ws.reduce((a, w) => a + syllables(w), 0);
  const count = (set) => lower.filter((w) => set.has(w)).length;
  const per100 = (k) => round((k / n) * 100);
  const pctS = (k) => round((k / (sents.length || 1)) * 100, 1);

  const hedgePhrases = (text.toLowerCase().match(/\b(kind of|sort of)\b/g) || []).length;

  const values = {
    sentenceLength: round(mean(lens), 1),
    sentenceVariety: round(sd(lens), 1),
    paragraphLength: round(mean(paraSentCounts), 1),
    readingGrade: round(Math.max(0, 0.39 * (n / (sents.length || 1)) + 11.8 * (syl / n) - 15.59), 1),
    longWords: round((ws.filter(isLong).length / n) * 100, 1),
    contractions: per100((text.match(PRONOUN_CONTRACTIONS) || []).length),
    youRate: per100(count(new Set(['you', 'your', 'yours', 'yourself', 'yourselves', "you're", "you've", "you'll", "you'd", 'you’re', 'you’ve', 'you’ll', 'you’d']))),
    weRate: per100(ws.filter((w) => w !== 'US' && WE.has(w.toLowerCase())).length),
    iRate: per100(ws.filter((w) => /^(I|me|my|mine|myself|I['’](m|ve|ll|d))$/.test(w)).length),
    exclamations: pctS(sents.filter((s) => /!/.test(s)).length),
    questions: pctS(sents.filter((s) => /\?/.test(s)).length),
    imperatives: pctS(sents.filter(opensWithVerb).length),
    adverbs: per100(lower.filter((w) => w.length > 4 && /ly$/.test(w) && !NOT_ADVERB.has(w)).length),
    hedges: per100(count(HEDGES) + hedgePhrases),
    passive: pctS(sents.filter(isPassive).length),
    emoji: per100((text.match(EMOJI) || []).length),
  };

  return {
    values,
    counts: { words: ws.length, sentences: sents.length, paragraphs: paraSentCounts.length },
    sentences: sents,
  };
}

// Which metrics have enough material to be meaningful for this sample.
export function applicable(key, counts) {
  const need = METRICS[key].needs;
  if (need === 'sentences') return counts.sentences >= 4 && counts.words >= 40;
  if (need === 'paragraphs') return counts.paragraphs >= 3;
  return counts.words >= 60;
}

// Split a corpus into ~180-word chunks so we can see how much the voice naturally varies.
export function chunk(paragraphs, size = 180) {
  const chunks = [];
  let cur = [];
  let n = 0;
  for (const p of paragraphs) {
    cur.push(p);
    n += words(p).length;
    if (n >= size) { chunks.push(cur); cur = []; n = 0; }
  }
  if (cur.length) {
    if (chunks.length && n < size / 2) chunks[chunks.length - 1].push(...cur);
    else chunks.push(cur);
  }
  return chunks;
}

// Learn metric targets: corpus value as the centre, chunk spread (floored) as the tolerance unit.
export function learnMetrics(paragraphs) {
  const whole = measure(paragraphs);
  const parts = chunk(paragraphs).map(measure).filter((m) => m.counts.sentences >= 3);
  const metrics = {};
  for (const [key, def] of Object.entries(METRICS)) {
    if (!applicable(key, whole.counts)) continue;
    const xs = parts.filter((m) => applicable(key, m.counts)).map((m) => m.values[key]);
    const spread = xs.length >= 3 ? sd(xs) : def.floor * 1.5;
    metrics[key] = { mean: whole.values[key], sd: round(Math.max(spread, def.floor), 2) };
  }
  return { metrics, counts: whole.counts };
}

// Tone dimensions, 0 to 100, derived from metric values with fixed reference ranges.
const n01 = (x, lo, hi) => (x === undefined || Number.isNaN(x) ? null : Math.max(0, Math.min(1, (x - lo) / (hi - lo))));
const avg = (xs) => {
  const v = xs.filter((x) => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) : null;
};
const inv = (x) => (x === null ? null : 1 - x);

export const TONE = {
  formality: { left: 'Casual', right: 'Formal' },
  energy: { left: 'Calm', right: 'Energetic' },
  warmth: { left: 'Reserved', right: 'Warm' },
  directness: { left: 'Tentative', right: 'Direct' },
};

export function tone(v) {
  return {
    formality: avg([inv(n01(v.contractions, 0, 4)), n01(v.longWords, 8, 22), n01(v.readingGrade, 5, 14), inv(n01(v.youRate, 0, 4)), inv(n01(v.exclamations, 0, 15)), inv(n01(v.emoji, 0, 1))]),
    energy: avg([n01(v.exclamations, 0, 20), n01(v.imperatives, 0, 30), inv(n01(v.sentenceLength, 8, 24)), n01(v.emoji, 0, 1.5), n01(v.questions, 0, 15), n01(v.sentenceVariety, 3, 10)]),
    warmth: avg([n01(v.youRate, 0, 4), n01(v.weRate, 0, 4), n01(v.contractions, 0, 4), n01(v.questions, 0, 12)]),
    directness: avg([n01(v.imperatives, 0, 25), inv(n01(v.hedges, 0, 1.5)), inv(n01(v.passive, 0, 25)), inv(n01(v.sentenceLength, 8, 26)), inv(n01(v.adverbs, 0, 3))]),
  };
}

export function toneFromMetrics(metrics) {
  const v = {};
  for (const [k, m] of Object.entries(metrics || {})) v[k] = m.mean;
  return tone(v);
}

export { round, mean, sd };
