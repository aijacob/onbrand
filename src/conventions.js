// House-style conventions: spelling variant, Oxford comma, heading case, dashes,
// exclamation marks, emoji and small numbers. Each detector returns evidence so
// a convention is only set when the corpus is consistent about it.

import { SPELLING, SPELLING_UK, SPELLING_US, SMALL_WORDS, LIST_OPENERS, NUMBER_WORDS, respell } from './lexicon.js';
import { words, sentences } from './fingerprint.js';

import { EMOJI } from './fingerprint.js';

export function spellingHits(text) {
  const uk = [];
  const us = [];
  const ise = [];
  const ize = [];
  for (const raw of words(text)) {
    const w = raw.toLowerCase();
    const a = SPELLING_UK.get(w);
    const b = SPELLING_US.get(w);
    if (a) (a.fam === 'ize' ? ise : uk).push(raw);
    else if (b) (b.fam === 'ize' ? ize : us).push(raw);
  }
  return { uk, us, ise, ize };
}

// Every word in the text that the variant spells differently: [{ word, to }].
export function misspelled(text, variant) {
  const out = [];
  if (!variant) return out;
  for (const s of sentences(String(text).replace(/\n+/g, '\n\n'))) {
    words(s).forEach((raw, i) => {
      if (i > 0 && /^\p{Lu}/u.test(raw) && raw !== raw.toUpperCase()) return; // a name, not a misspelling
      const to = respell(raw, variant);
      if (to) out.push({ word: raw, to });
    });
  }
  return out;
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

// Words that are capitalised mid-sentence and never lower case: names, places, brand terms.
export function properNouns(paragraphs, extra = []) {
  const caps = new Map();
  const lower = new Set();
  for (const p of paragraphs) {
    for (const s of sentences(p)) {
      const ws = words(s);
      ws.forEach((w, i) => {
        const k = w.replace(/['’]s$/i, '').toLowerCase();
        if (/^\p{Lu}/u.test(w)) { if (i > 0) caps.set(k, (caps.get(k) || 0) + 1); }
        else lower.add(k);
      });
    }
  }
  const out = new Set([...caps.keys()].filter((k) => !lower.has(k)));
  for (const t of extra) for (const w of String(t).split(/\s+/)) out.add(w.toLowerCase());
  return out;
}

// Classify a heading as title case or sentence case. Proper nouns and acronyms don't count.
export function headingCase(h, proper = new Set()) {
  const ws = words(h).filter((w) => /^\p{L}/u.test(w));
  if (ws.length < 3) return null;
  const rest = ws.slice(1).filter((w) => {
    const k = w.replace(/['’]s$/i, '').toLowerCase();
    return !SMALL_WORDS.has(k) && !proper.has(k) && !/^\p{Lu}{2,}$/u.test(w) && !/\p{Ll}\p{Lu}/u.test(w);
  });
  if (!rest.length) return null;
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
  // Bare digits 2 to 9 used as counts ("3 classes"), not times, prices, versions, steps or ranges.
  const digitList = (text.match(/(?<![\d$£€.,:/#-])\b[2-9]\b(?![\d%:.,/-]|\s?(?:am|pm|%|k|m|x)\b)/gi) || []);
  const wordsRe = new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'gi');
  const spelledList = (text.match(wordsRe) || []);
  return { digits: digitList.length, spelled: spelledList.length, digitList, spelledList };
}

// Decide conventions from a corpus. Returns { conventions, evidence }.
export function learnConventions(paragraphs, headings, terms = []) {
  const text = paragraphs.join('\n\n');
  const nWords = words(text).length;
  const nSentences = paragraphs.reduce((a, p) => a + sentences(p).length, 0);
  const c = {};
  const ev = {};

  const sp = spellingHits(text);
  ev.spelling = { uk: sp.uk.length, us: sp.us.length, ise: sp.ise.length, ize: sp.ize.length };
  const spTotal = sp.uk.length + sp.us.length;
  const zTotal = sp.ise.length + sp.ize.length;
  const izeShare = zTotal ? sp.ize.length / zTotal : 0;
  if (spTotal >= 2 && sp.uk.length / spTotal >= 0.75) {
    c.spelling = zTotal >= 2 && izeShare >= 0.75 ? 'uk-ize' : 'uk';
  } else if (spTotal >= 2 && sp.us.length / spTotal >= 0.75) {
    c.spelling = 'us';
  } else if (spTotal === 0 && zTotal >= 3) {
    // Only -ise/-ize evidence: -ise is British; -ize is most likely American.
    if (izeShare <= 0.25) c.spelling = 'uk';
    else if (izeShare >= 0.75) c.spelling = 'us';
  }

  const ox = oxfordHits(text);
  ev.oxfordComma = { with: ox.withComma.length, without: ox.without.length };
  const oxTotal = ox.withComma.length + ox.without.length;
  if (oxTotal >= 3) {
    if (ox.withComma.length / oxTotal >= 0.8) c.oxfordComma = true;
    else if (ox.without.length / oxTotal >= 0.8) c.oxfordComma = false;
  }

  const proper = properNouns(paragraphs, terms);
  const hc = headings.map((h) => headingCase(h, proper)).filter(Boolean);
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
