// The brand voice kit: one JSON file (onbrand.json) holding what was learned from
// the samples plus the parts a person writes by hand (traits, audience, channels, examples).

import { readFile, access } from 'node:fs/promises';
import { learnMetrics, toneFromMetrics, words, METRICS } from './fingerprint.js';
import { COMMON } from './lexicon.js';
import { learnConventions } from './conventions.js';
import { learnTerms, learnSignature } from './vocab.js';

export const KIT_FILES = ['onbrand.json', '.onbrand.json', 'brand-voice.json'];
export const SCHEMA_URL = 'https://raw.githubusercontent.com/aijacob/onbrand/main/schema.json';

// Hand-edited fields that survive a re-learn.
const EDITABLE = ['brand', 'description', 'audience', 'traits', 'channels', 'paths', 'examples', 'tolerance'];
const EDITABLE_LEXICON = ['avoid', 'prefer', 'allow', 'extraTerms', 'notTerms'];

export function emptyKit(brand = '') {
  return {
    $schema: SCHEMA_URL,
    version: 1,
    brand,
    description: '',
    audience: '',
    traits: [],
    tolerance: 1.5,
    tone: {},
    metrics: {},
    conventions: {},
    lexicon: { terms: [], extraTerms: [], notTerms: [], signatureWords: [], signaturePhrases: [], avoid: [], prefer: {}, allow: [] },
    channels: {},
    paths: {},
    examples: { do: [], dont: [] },
    learnedFrom: { sources: [], words: 0, sentences: 0, date: '', confidence: 'none' },
    notes: [],
  };
}

export function confidence(nWords) {
  if (nWords >= 5000) return 'high';
  if (nWords >= 1500) return 'medium';
  if (nWords >= 300) return 'low';
  return 'too little';
}

export function learnKit(docs, { brand = '', previous = null } = {}) {
  // Crawled pages repeat the same testimonials, footers and CTAs. Count each paragraph once.
  const seen = new Set();
  const paragraphs = docs.flatMap((d) => d.paragraphs).filter((p) => !seen.has(p) && seen.add(p));
  const headings = [...new Set(docs.flatMap((d) => d.headings))];
  const kit = emptyKit(brand);
  const { metrics, counts } = learnMetrics(paragraphs);
  const { terms, notes } = learnTerms(paragraphs, headings);
  const { conventions, evidence } = learnConventions(paragraphs, headings, [brand, ...terms].filter(Boolean));
  const sig = learnSignature(paragraphs, terms);

  kit.metrics = metrics;
  kit.tone = toneFromMetrics(metrics);
  kit.conventions = conventions;
  kit.evidence = evidence;
  kit.lexicon.terms = terms;
  kit.lexicon.signatureWords = sig.words;
  kit.lexicon.signaturePhrases = sig.phrases;
  kit.notes = notes;
  kit.learnedFrom = {
    sources: docs.map((d) => ({ source: d.source, words: words(d.paragraphs.join(' ')).length })),
    words: counts.words,
    sentences: counts.sentences,
    date: new Date().toISOString().slice(0, 10),
    confidence: confidence(counts.words),
  };
  if (previous) {
    for (const k of EDITABLE) if (hasContent(previous[k])) kit[k] = previous[k];
    for (const k of EDITABLE_LEXICON) if (hasContent(previous.lexicon?.[k])) kit.lexicon[k] = previous.lexicon[k];
    if (typeof previous.lexicon?.cliches === 'boolean') kit.lexicon.cliches = previous.lexicon.cliches;
    if (brand) kit.brand = brand;
    if (hasContent(previous.conventionsOverride)) {
      kit.conventionsOverride = previous.conventionsOverride;
      Object.assign(kit.conventions, previous.conventionsOverride);
    }
  }
  const dropped = new Set((kit.lexicon.notTerms || []).map((t) => t.toLowerCase()));
  if (dropped.size) kit.lexicon.terms = kit.lexicon.terms.filter((t) => !dropped.has(t.toLowerCase()));
  if (!kit.brand) kit.brand = brandFromDomain(docs, paragraphs, headings) || brandFromSite(docs) || guessBrand(terms, docs) || '';
  if (kit.brand && kit.brand.trim().length > 1 && !kit.lexicon.terms.some((t) => t.toLowerCase() === kit.brand.toLowerCase())) {
    kit.lexicon.terms = [kit.brand, ...kit.lexicon.terms];
  }
  return kit;
}

function hasContent(v) {
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

// basecamp.com -> "Basecamp", as the samples actually write it.
function brandFromDomain(docs, paragraphs, headings) {
  const url = docs.map((d) => d.source).find((x) => /^https?:/.test(x));
  if (!url) return '';
  const host = new URL(url).hostname.replace(/^www\./, '');
  const label = host.split('.').slice(-2)[0];
  if (!label || label.length < 3) return '';
  const counts = new Map();
  const all = words([...headings, ...paragraphs].join(' '));
  for (const w of all) {
    if (w.toLowerCase() === label.toLowerCase()) counts.set(w, (counts.get(w) || 0) + 1);
  }
  // innocentdrinks.co.uk -> "innocent": the longest word the domain starts with, used often enough.
  if (!counts.size) {
    const prefix = new Map();
    for (const w of all) {
      const k = w.toLowerCase();
      if (k.length >= 4 && k.length < label.length && label.toLowerCase().startsWith(k) && !COMMON.has(k)) prefix.set(w, (prefix.get(w) || 0) + 1);
    }
    const long = [...prefix.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[0].length - a[0].length || b[1] - a[1]);
    if (long.length) for (const [w, n] of prefix) if (w.toLowerCase() === long[0][0].toLowerCase()) counts.set(w, n);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const capital = ranked.find(([w]) => /\p{Lu}/u.test(w));
  // Some brands always write their name in lower case ("innocent"). Respect that when it is consistent.
  const total = ranked.reduce((s, [, n]) => s + n, 0);
  if (ranked[0] && ranked[0][0] === ranked[0][0].toLowerCase() && ranked[0][1] >= 3 && ranked[0][1] / total >= 0.8) return ranked[0][0];
  return capital ? capital[0] : '';
}

function brandFromSite(docs) {
  const counts = new Map();
  for (const d of docs) if (d.siteName && d.siteName.split(/\s+/).length <= 4) counts.set(d.siteName, (counts.get(d.siteName) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

function guessBrand(terms, docs) {
  // The most frequent multi-word or single term that also appears in a page title-ish heading.
  const heads = docs.flatMap((d) => d.headings).join(' ');
  return terms.find((t) => heads.includes(t) && !/^\p{Lu}{2,6}$/u.test(t)) || '';
}

// Starting points for brands with no samples yet. Values are typical, not rules.
export const PRESETS = {
  friendly: { desc: 'Warm, plain and helpful. Talks to one person.', m: { sentenceLength: 13, sentenceVariety: 6, paragraphLength: 2.5, readingGrade: 7, longWords: 10, contractions: 2.5, youRate: 3, weRate: 2, iRate: 0.2, exclamations: 5, questions: 6, imperatives: 12, adverbs: 1.2, hedges: 0.4, passive: 5, emoji: 0 }, c: { exclamations: 'allow', emoji: 'avoid', dashes: 'allow' } },
  professional: { desc: 'Clear, measured and credible. Confident without hype.', m: { sentenceLength: 19, sentenceVariety: 7, paragraphLength: 3.5, readingGrade: 11, longWords: 17, contractions: 0.4, youRate: 1.5, weRate: 2, iRate: 0, exclamations: 0, questions: 2, imperatives: 5, adverbs: 1.5, hedges: 0.6, passive: 12, emoji: 0 }, c: { exclamations: 'avoid', emoji: 'avoid' } },
  playful: { desc: 'Light, quick and a little cheeky. Short lines, big energy.', m: { sentenceLength: 10, sentenceVariety: 6, paragraphLength: 2, readingGrade: 5.5, longWords: 8, contractions: 3, youRate: 3.5, weRate: 1.5, iRate: 0.5, exclamations: 15, questions: 10, imperatives: 18, adverbs: 1.5, hedges: 0.3, passive: 3, emoji: 0.5 }, c: { exclamations: 'allow', emoji: 'allow' } },
  bold: { desc: 'Short, certain and punchy. Says the thing and stops.', m: { sentenceLength: 9, sentenceVariety: 5, paragraphLength: 1.8, readingGrade: 6, longWords: 10, contractions: 2, youRate: 2.5, weRate: 1.5, iRate: 0, exclamations: 8, questions: 5, imperatives: 25, adverbs: 0.6, hedges: 0.1, passive: 3, emoji: 0 }, c: { emoji: 'avoid', dashes: 'allow' } },
  technical: { desc: 'Precise and thorough. Explains how, not just what.', m: { sentenceLength: 18, sentenceVariety: 7, paragraphLength: 4, readingGrade: 12, longWords: 20, contractions: 0.5, youRate: 2, weRate: 1, iRate: 0, exclamations: 0, questions: 3, imperatives: 10, adverbs: 0.8, hedges: 0.5, passive: 18, emoji: 0 }, c: { exclamations: 'avoid', emoji: 'avoid' } },
};

export function presetKit(name, brand = '') {
  const p = PRESETS[name];
  if (!p) throw new Error(`Unknown preset "${name}". Use one of: ${Object.keys(PRESETS).join(', ')}`);
  const kit = emptyKit(brand);
  kit.description = p.desc;
  for (const [k, v] of Object.entries(p.m)) kit.metrics[k] = { mean: v, sd: Math.round(METRICS[k].floor * 1.5 * 100) / 100 };
  kit.tone = toneFromMetrics(kit.metrics);
  kit.conventions = { ...p.c };
  kit.learnedFrom = { sources: [], words: 0, sentences: 0, date: new Date().toISOString().slice(0, 10), confidence: `preset: ${name}` };
  kit.traits = [{ is: '', not: '' }];
  kit.examples = { do: [], dont: [] };
  return kit;
}

export async function findKit(explicit) {
  if (explicit) return explicit;
  for (const f of KIT_FILES) {
    try { await access(f); return f; } catch { /* next */ }
  }
  return null;
}

// A kit can be a local file or a URL, so a whole team can share one kit.
export async function loadKit(path) {
  if (/^https?:\/\//i.test(path)) {
    const res = await fetch(path, { headers: { accept: 'application/json' }, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return normalizeKit(JSON.parse(await res.text()));
  }
  const raw = JSON.parse(await readFile(path, 'utf8'));
  return normalizeKit(raw);
}

const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]).filter((x) => typeof x === 'string' ? x.trim() : x);

export function normalizeKit(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('a kit must be a JSON object');
  const raw = JSON.parse(JSON.stringify(input));
  const kit = { ...emptyKit(), ...raw };
  kit.lexicon = { ...emptyKit().lexicon, ...(raw.lexicon && typeof raw.lexicon === 'object' ? raw.lexicon : {}) };
  for (const k of ['terms', 'extraTerms', 'notTerms', 'signatureWords', 'signaturePhrases', 'avoid', 'allow']) kit.lexicon[k] = list(kit.lexicon[k]).map(String);
  if (!kit.lexicon.prefer || typeof kit.lexicon.prefer !== 'object' || Array.isArray(kit.lexicon.prefer)) kit.lexicon.prefer = {};
  kit.examples = { do: list(raw.examples?.do).map(String), dont: list(raw.examples?.dont).map(String) };
  kit.traits = list(raw.traits).map((t) => (typeof t === 'string' ? { is: t, not: '' } : t)).filter((t) => t && typeof t === 'object');
  if (!kit.channels || typeof kit.channels !== 'object' || Array.isArray(kit.channels)) kit.channels = {};
  if (!kit.paths || typeof kit.paths !== 'object' || Array.isArray(kit.paths)) kit.paths = {};
  if (!kit.metrics || typeof kit.metrics !== 'object') kit.metrics = {};
  for (const k of ['brand', 'description', 'audience']) kit[k] = typeof kit[k] === 'string' ? kit[k] : '';
  kit.conventions = { ...(raw.conventions || {}), ...(raw.conventionsOverride || {}) };
  if (!Number.isFinite(kit.tolerance) || kit.tolerance <= 0) kit.tolerance = 1.5;
  for (const [k, m] of Object.entries(kit.metrics || {})) {
    if (!METRICS[k] || !Number.isFinite(m?.mean)) { delete kit.metrics[k]; continue; }
    if (!Number.isFinite(m.sd) || m.sd < METRICS[k].floor) m.sd = METRICS[k].floor;
  }
  if (!raw.tone || !Object.keys(raw.tone).length) kit.tone = toneFromMetrics(kit.metrics);
  return kit;
}

export function allTerms(kit) {
  const dropped = new Set((kit.lexicon.notTerms || []).map((t) => String(t).toLowerCase()));
  return [...new Set([...(kit.lexicon.terms || []), ...(kit.lexicon.extraTerms || [])])]
    .filter((t) => typeof t === 'string' && t.trim() && !dropped.has(t.toLowerCase()));
}
