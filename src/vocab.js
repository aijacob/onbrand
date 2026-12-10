// Brand vocabulary: exact-case brand terms, signature words and signature phrases.

import { COMMON, STOP } from './lexicon.js';
import { words, sentences } from './fingerprint.js';

const CALENDAR = new Set(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'mondays', 'tuesdays', 'wednesdays', 'thursdays', 'fridays', 'saturdays', 'sundays', 'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december']);
const strip = (w) => w.replace(/['’]s$/i, '').replace(/['’]$/, '');
const SURNAME = /^(Mc|Mac|O['’]|De|Di|Da|Du|La|Le|Van|Von|St)\p{Lu}/u;
const hasInnerCap = (w) => !SURNAME.test(w) && (/\p{Ll}\p{Lu}/u.test(w) || /^\p{Lu}{2,}\p{Ll}{2,}/u.test(w));
const NOT_ACRONYM = new Set(['OK', 'AM', 'PM', 'FAQ', 'FAQS', 'TV', 'ID', 'PS', 'PPS', 'ETA', 'ASAP', 'FYI', 'DIY', 'RSVP', 'TBC', 'TBD', 'NB', 'VS', 'AKA', 'ETC']);
const isAcronym = (w) => /^\p{Lu}{2,6}\d*$/u.test(w) && !NOT_ACRONYM.has(w);
const isCap = (w) => /^\p{Lu}\p{Ll}+$/u.test(w);

export function learnTerms(paragraphs, headings) {
  const casings = new Map(); // lower -> Map(raw -> count)
  const candidates = new Map(); // lower -> kind
  const add = (raw) => {
    const k = raw.toLowerCase();
    if (!casings.has(k)) casings.set(k, new Map());
    const m = casings.get(k);
    m.set(raw, (m.get(raw) || 0) + 1);
  };

  const all = [...paragraphs, ...headings];
  for (const block of all) for (const w0 of words(block)) add(strip(w0));

  // Single-token candidates.
  for (const block of all) {
    for (const w0 of words(block)) {
      const w = strip(w0);
      if (w.length < 2) continue;
      if (hasInnerCap(w)) candidates.set(w.toLowerCase(), 'term');
      else if (isAcronym(w) && !COMMON.has(w.toLowerCase()) && !STOP.has(w.toLowerCase())) candidates.set(w.toLowerCase(), 'acronym');
    }
  }
  // Proper nouns used mid-sentence (paragraphs only, headings are often Title Case).
  const multi = new Map();
  for (const p of paragraphs) {
    for (const s of sentences(p)) {
      const ws = words(s).map(strip);
      for (let i = 1; i < ws.length; i++) {
        const w = ws[i];
        if (isCap(w) && !COMMON.has(w.toLowerCase()) && !STOP.has(w.toLowerCase()) && w.length > 2) {
          if (!candidates.has(w.toLowerCase())) candidates.set(w.toLowerCase(), 'name');
        }
        // runs of 2-3 capitalised words: "Night Shift Blend"
        if (/^\p{Lu}/u.test(w)) {
          let j = i;
          while (j < ws.length && /^\p{Lu}/u.test(ws[j]) && j - i < 3) j++;
          if (j - i >= 2) {
            const run = ws.slice(i, j);
            const phrase = run.join(' ');
            const junk = run.every((x) => isAcronym(x)) || run.some((x) => x.length < 2) || new Set(run).size < run.length;
            if (!junk) multi.set(phrase, (multi.get(phrase) || 0) + 1);
            i = j - 1;
          }
        }
      }
    }
  }

  const terms = [];
  const notes = [];
  const multiCounts = [...multi.entries()].filter(([, n]) => n >= 2);
  const allText = all.join('\n');
  for (const [k, kind] of candidates) {
    const m = casings.get(k);
    if (!m) continue;
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    const min = kind === 'name' ? 3 : 2;
    if (total < min) continue;
    const [canon, top] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    if (canon === canon.toLowerCase()) continue;
    const lowerCount = m.get(k) || 0;
    if (kind === 'name' && lowerCount / total > 0.1) continue; // used as an ordinary word too
    if (kind === 'name' && CALENDAR.has(k)) continue;
    // "Mill" that only ever appears inside "Mill Lane" is part of that term, not its own.
    if (kind === 'name') {
      const inside = multiCounts
        .filter(([ph]) => ph.toLowerCase().split(' ').includes(k))
        .reduce((a, [ph]) => a + (allText.match(new RegExp(`\\b${ph}\\b`, 'g')) || []).length, 0);
      if (inside >= total * 0.6) continue;
    }
    if (kind === 'acronym' && /^[A-Z]+$/.test(canon) && COMMON.has(k) && top / total < 0.9) continue; // SHOUTING
    if (top / total < 0.75) {
      if (total < 3 || k.length < 3 || notes.length >= 5) continue;
      notes.push(`"${k}" is written ${[...m.entries()].map(([r, c]) => `${r} (${c})`).join(', ')} in the samples. Pick one and add it to lexicon.extraTerms; onbrand will then flag the other spellings.`);
      continue;
    }
    terms.push({ term: canon, count: total, rank: kind === 'name' ? 2 : kind === 'acronym' ? 1 : 0 });
  }
  for (const [phrase, count] of multi) {
    if (count < 2) continue;
    const parts = phrase.split(' ');
    if (parts.every((p) => COMMON.has(p.toLowerCase()))) continue;
    terms.push({ term: phrase, count, rank: 0 });
  }
  // Drop single words already covered by a multi-word term only when they never appear alone.
  terms.sort((a, b) => a.rank - b.rank || b.count - a.count || a.term.localeCompare(b.term));
  return { terms: dedupe(terms).slice(0, 40).map((t) => t.term), notes };
}

function dedupe(terms) {
  const seen = new Set();
  return terms.filter((t) => {
    const k = t.term.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function learnSignature(paragraphs, terms = []) {
  const termWords = new Set(terms.flatMap((t) => t.toLowerCase().split(' ')));
  const freq = new Map();
  const grams = new Map();
  let total = 0;
  for (const p of paragraphs) {
    for (const s of sentences(p)) {
      const ws = words(s).map((w) => strip(w).toLowerCase());
      total += ws.length;
      for (const w of ws) {
        if (w.length < 4 || COMMON.has(w) || STOP.has(w) || termWords.has(w) || CALENDAR.has(w) || /[\d'’]/.test(w)) continue;
        freq.set(w, (freq.get(w) || 0) + 1);
      }
      for (const n of [2, 3]) {
        for (let i = 0; i + n <= ws.length; i++) {
          const g = ws.slice(i, i + n);
          if (STOP.has(g[0]) || STOP.has(g[n - 1])) continue;
          if (g.some((x) => /\d/.test(x) || x.length < 2)) continue;
          if (g.every((x) => COMMON.has(x) || STOP.has(x))) continue;
          if (g.some((x) => CALENDAR.has(x) || termWords.has(x))) continue;
          if (n === 3 && ['and', 'or', 'but'].includes(g[1])) continue;
          const key = g.join(' ');
          grams.set(key, (grams.get(key) || 0) + 1);
        }
      }
    }
  }
  const minWord = total < 1500 ? 2 : 3;
  const minGram = total < 3000 ? 2 : 3;
  const sigWords = [...freq.entries()].filter(([, c]) => c >= minWord).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 25).map(([w]) => w);
  let phrases = [...grams.entries()].filter(([, c]) => c >= minGram).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  // Drop a bigram when a trigram containing it has the same count.
  phrases = phrases.filter(([g, c]) => !phrases.some(([h, d]) => h !== g && h.includes(g) && d === c));
  const termSet = new Set(terms.map((t) => t.toLowerCase()));
  phrases = phrases.filter(([g]) => !termSet.has(g));
  return { words: sigWords, phrases: phrases.slice(0, 15).map(([g]) => g) };
}
