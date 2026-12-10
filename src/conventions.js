// House-style conventions: spelling variant, Oxford comma, heading case, dashes,
// exclamation marks, emoji and small numbers. Each detector returns evidence so
// a convention is only set when the corpus is consistent about it.

import { SPELLING, SPELLING_UK, SPELLING_US, SMALL_WORDS, LIST_OPENERS, NUMBER_WORDS } from './lexicon.js';
import { words, sentences } from './fingerprint.js';

const EMOJI = /\p{Extended_Pictographic}/gu;

export function spellingHits(text) {
  const uk = [];
  const us = [];
  for (const raw of words(text)) {
    const w = raw.toLowerCase();
    if (SPELLING_UK.has(w)) uk.push(raw);
    else if (SPELLING_US.has(w)) us.push(raw);
  }
  return { uk, us };
}

const LIST_RE = /(?:^|[\s(“"])([\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*)?), ([\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*)?)(,?) (and|or) [\p{L}][\p{L}'’-]*/gu;

export function oxfordHits(text) {
  const withComma = [];
  const without = [];
  for (const s of sentences(text)) {
    let m;
    LIST_RE.lastIndex = 0;
    while ((m = LIST_RE.exec(s))) {
      const first = m[1].split(' ')[0].toLowerCase();
      if (LIST_OPENERS.has(first)) continue;
      const snippet = m[0].trim();
      (m[3] ? withComma : without).push(snippet);
    }
  }
  return { withComma, without };
}

export function headingCase(h) {
  const ws = words(h).filter((w) => /^\p{L}/u.test(w));
  if (ws.length < 3) return null;
  const rest = ws.slice(1).filter((w) => !SMALL_WORDS.has(w.toLowerCase()));
  if (rest.length < 2) return null;
  const caps = rest.filter((w) => /^\p{Lu}/u.test(w)).length / rest.length;
  if (caps >= 0.7) return 'title';
  if (caps <= 0.34) return 'sentence';
  return null;
}

export function dashHits(text) {
  return (text.match(/—|\s–\s|\s--\s/g) || []).length;
}

export function emojiHits(text) {
  return (text.match(EMOJI) || []).length;
}

export function numeralHits(text) {
  const digits = (text.match(/(?<![\d$£€.,:/-])\b[2-9]\b(?![\d%:.,/-]|\s?(?:am|pm|%|k|m)\b)/gi) || []).length;
  const wordsRe = new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'gi');
  const spelled = (text.match(wordsRe) || []).length;
  return { digits, spelled };
}

// Decide conventions from a corpus. Returns { conventions, evidence }.
export function learnConventions(paragraphs, headings) {
  const text = paragraphs.join('\n\n');
  const nWords = words(text).length;
  const nSentences = paragraphs.reduce((a, p) => a + sentences(p).length, 0);
  const c = {};
  const ev = {};

  const sp = spellingHits(text);
  ev.spelling = { uk: sp.uk.length, us: sp.us.length };
  const spTotal = sp.uk.length + sp.us.length;
  if (spTotal >= 2) {
    if (sp.uk.length / spTotal >= 0.75) c.spelling = 'uk';
    else if (sp.us.length / spTotal >= 0.75) c.spelling = 'us';
  }

  const ox = oxfordHits(text);
  ev.oxfordComma = { with: ox.withComma.length, without: ox.without.length };
  const oxTotal = ox.withComma.length + ox.without.length;
  if (oxTotal >= 3) {
    if (ox.withComma.length / oxTotal >= 0.8) c.oxfordComma = true;
    else if (ox.without.length / oxTotal >= 0.8) c.oxfordComma = false;
  }

  const hc = headings.map(headingCase).filter(Boolean);
  ev.headingCase = { title: hc.filter((x) => x === 'title').length, sentence: hc.filter((x) => x === 'sentence').length };
  if (hc.length >= 3) {
    if (ev.headingCase.title / hc.length >= 0.75) c.headingCase = 'title';
    else if (ev.headingCase.sentence / hc.length >= 0.75) c.headingCase = 'sentence';
  }

  const dashes = dashHits(text);
  ev.dashes = { count: dashes, per1000: Math.round((dashes / (nWords || 1)) * 10000) / 10 };
  if (nWords >= 600) c.dashes = ev.dashes.per1000 < 0.5 ? 'avoid' : 'allow';

  const excl = (text.match(/!/g) || []).length;
  ev.exclamations = { count: excl };
  if (nSentences >= 30) c.exclamations = excl === 0 ? 'avoid' : 'allow';

  const em = emojiHits(text);
  ev.emoji = { count: em };
  if (nWords >= 400) c.emoji = em === 0 ? 'avoid' : 'allow';

  const nm = numeralHits(text);
  ev.numerals = nm;
  const nmTotal = nm.digits + nm.spelled;
  if (nmTotal >= 4) {
    if (nm.digits / nmTotal >= 0.75) c.numerals = 'digits';
    else if (nm.spelled / nmTotal >= 0.75) c.numerals = 'words';
  }

  return { conventions: c, evidence: ev };
}

export { SPELLING };
