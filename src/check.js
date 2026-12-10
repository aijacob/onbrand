// Check a draft against a voice kit. Deterministic: same draft + same kit = same report.

import { measure, applicable, METRICS, tone, words, sentences, round } from './fingerprint.js';
import { spellingHits, oxfordHits, headingCase, dashHits, emojiHits, numeralHits } from './conventions.js';
import { CLICHES, SPELLING_UK, SPELLING_US, COMMON, STOP } from './lexicon.js';
import { allTerms } from './kit.js';

export const POINTS = { high: 8, medium: 4, low: 2, info: 0 };

export const RULES = [
  { id: 'OB-M01', key: 'sentenceLength', cat: 'rhythm', title: 'Sentence length drifts from the voice' },
  { id: 'OB-M02', key: 'sentenceVariety', cat: 'rhythm', title: 'Sentence rhythm drifts from the voice' },
  { id: 'OB-M03', key: 'paragraphLength', cat: 'rhythm', title: 'Paragraph length drifts from the voice' },
  { id: 'OB-M04', key: 'readingGrade', cat: 'rhythm', title: 'Reading level drifts from the voice' },
  { id: 'OB-M05', key: 'longWords', cat: 'rhythm', title: 'Word length drifts from the voice' },
  { id: 'OB-M06', key: 'contractions', cat: 'tone', title: 'Contractions drift from the voice' },
  { id: 'OB-M07', key: 'youRate', cat: 'tone', title: '"You" focus drifts from the voice' },
  { id: 'OB-M08', key: 'weRate', cat: 'tone', title: '"We" voice drifts from the voice' },
  { id: 'OB-M09', key: 'iRate', cat: 'tone', title: 'First person singular drifts from the voice' },
  { id: 'OB-M10', key: 'exclamations', cat: 'tone', title: 'Exclamation rate drifts from the voice' },
  { id: 'OB-M11', key: 'questions', cat: 'tone', title: 'Question rate drifts from the voice' },
  { id: 'OB-M12', key: 'imperatives', cat: 'tone', title: 'Direct calls drift from the voice' },
  { id: 'OB-M13', key: 'adverbs', cat: 'tone', title: 'Adverb use drifts from the voice' },
  { id: 'OB-M14', key: 'hedges', cat: 'tone', title: 'Hedging drifts from the voice' },
  { id: 'OB-M15', key: 'passive', cat: 'tone', title: 'Passive voice drifts from the voice' },
  { id: 'OB-M16', key: 'emoji', cat: 'tone', title: 'Emoji use drifts from the voice' },
  { id: 'OB-C01', cat: 'style', sev: 'medium', title: 'Wrong spelling variant' },
  { id: 'OB-C02', cat: 'style', sev: 'low', title: 'Oxford comma does not match house style' },
  { id: 'OB-C03', cat: 'style', sev: 'low', title: 'Heading case does not match house style' },
  { id: 'OB-C04', cat: 'style', sev: 'low', title: 'Dashes the brand does not use' },
  { id: 'OB-C05', cat: 'style', sev: 'medium', title: 'Exclamation marks the brand does not use' },
  { id: 'OB-C06', cat: 'style', sev: 'medium', title: 'Emoji the brand does not use' },
  { id: 'OB-C07', cat: 'style', sev: 'low', title: 'Number style does not match house style' },
  { id: 'OB-L01', cat: 'words', sev: 'high', title: 'Brand term written wrong' },
  { id: 'OB-L02', cat: 'words', sev: 'medium', title: 'Word on the brand avoid list' },
  { id: 'OB-L03', cat: 'words', sev: 'low', title: 'Brand has a preferred word for this' },
  { id: 'OB-L04', cat: 'words', sev: 'medium', title: 'Generic marketing cliche' },
  { id: 'OB-L05', cat: 'words', sev: 'info', title: 'None of the brand\'s signature words' },
  { id: 'OB-X01', cat: 'scope', sev: 'info', title: 'Draft too short for rhythm and tone checks' },
];
export const CATEGORIES = { rhythm: 'Rhythm', tone: 'Tone', style: 'House style', words: 'Words', scope: 'Scope' };
const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]));
const BY_KEY = Object.fromEntries(RULES.filter((r) => r.key).map((r) => [r.key, r]));

// What to tell the writer when a metric is too high or too low.
const ADVICE = {
  sentenceLength: ['Split long sentences. One idea each.', 'Join some short sentences so it reads less clipped.'],
  sentenceVariety: ['Lengths swing more than the brand\'s do. Even them out.', 'Every sentence is the same length. Mix short and long the way the brand does.'],
  paragraphLength: ['Break paragraphs up.', 'Paragraphs are shorter than usual. Group related lines.'],
  readingGrade: ['Use shorter words and sentences.', 'This reads simpler than the brand usually does. Add the detail and precision it normally carries.'],
  longWords: ['Swap long words for plain ones.', 'The brand normally uses more precise, technical words.'],
  contractions: ['Fewer contractions. The brand writes it out ("do not", "we are").', 'Use contractions ("you\'re", "we\'ll"). The brand sounds like a person talking.'],
  youRate: ['Less "you". The brand talks about the work more than the reader.', 'Talk to the reader. Use "you" and "your" more.'],
  weRate: ['Less "we" and "our". Put the reader first.', 'The brand speaks as "we". Use it.'],
  iRate: ['Less "I". The brand speaks as a team.', 'The brand speaks in first person singular ("I"). Use it.'],
  exclamations: ['Fewer exclamation marks.', 'The brand is more excitable than this. A well-placed "!" fits.'],
  questions: ['Fewer questions. Say it.', 'The brand asks the reader questions. Add one.'],
  imperatives: ['Fewer commands. The brand explains rather than directs.', 'Open more lines with a verb: "Book", "Try", "Join".'],
  adverbs: ['Cut -ly adverbs. Pick a stronger verb.', 'Fine to keep a few more adverbs here.'],
  hedges: ['Cut hedges ("might", "perhaps", "fairly"). The brand is sure.', 'The brand qualifies claims more carefully than this.'],
  passive: ['Make it active: who does what.', 'Fine. The brand uses passive voice more often than this.'],
  emoji: ['Fewer emoji.', 'The brand uses emoji. Add one where it helps.'],
};

const fmt = (x) => (Math.abs(x) >= 10 ? Math.round(x) : round(x, 1));

function context(text, index, len, pad = 32) {
  const a = Math.max(0, index - pad);
  const b = Math.min(text.length, index + len + pad);
  return `${a > 0 ? '…' : ''}${text.slice(a, b).replace(/\s+/g, ' ').trim()}${b < text.length ? '…' : ''}`;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "EdTech" also catches "Edtech", "edtech", "Ed Tech" and "Ed-Tech".
export function termRegex(term) {
  const body = escapeRe(term).replace(/(\p{Ll})(\p{Lu})/gu, '$1[\\s-]?$2').replace(/ /g, '[\\s-]?');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
}

function metricExample(key, sents) {
  const byLen = [...sents].sort((a, b) => words(b).length - words(a).length);
  if (key === 'sentenceLength' || key === 'readingGrade') return byLen[0];
  if (key === 'passive') return sents.find((s) => /\b(?:is|are|was|were|be|been|being)\s+\w+ed\b/i.test(s));
  if (key === 'hedges') return sents.find((s) => /\b(might|perhaps|possibly|probably|somewhat|fairly|arguably|generally)\b/i.test(s));
  if (key === 'exclamations') return sents.find((s) => s.includes('!'));
  if (key === 'adverbs') return sents.find((s) => /\b\w{4,}ly\b/i.test(s));
  return null;
}

export function check(prose, kit, opts = {}) {
  const ignore = new Set(opts.ignore || []);
  const paragraphs = prose.paragraphs;
  const headings = prose.headings || [];
  const text = paragraphs.join('\n\n');
  const fullText = [...headings, ...paragraphs].join('\n\n');
  const m = measure(paragraphs);
  const findings = [];
  const passed = [];
  const tol = opts.tolerance || kit.tolerance || 1.5;
  const conv = kit.conventions || {};
  const push = (id, detail, extra = {}) => {
    if (ignore.has(id)) return;
    const r = RULE[id];
    const severity = extra.severity || r.sev;
    findings.push({ id, category: r.cat, severity, points: POINTS[severity], title: r.title, detail, ...extra, severity });
  };

  // Metric drift
  const metricResults = {};
  let inRange = 0;
  let measured = 0;
  for (const [key, target] of Object.entries(kit.metrics || {})) {
    const rule = BY_KEY[key];
    if (!rule || ignore.has(rule.id)) continue;
    if (!applicable(key, m.counts)) continue;
    if (key === 'exclamations' && conv.exclamations === 'avoid') continue;
    if (key === 'emoji' && conv.emoji === 'avoid') continue;
    const x = m.values[key];
    const z = Math.abs(x - target.mean) / target.sd;
    const dir = x > target.mean ? 'high' : 'low';
    measured++;
    metricResults[key] = { value: x, target: target.mean, sd: target.sd, z: round(z, 2), dir };
    if (z <= tol) { inRange++; passed.push(rule.id); continue; }
    let severity = z > tol * 2.4 ? 'high' : z > tol * 1.5 ? 'medium' : 'low';
    if (severity === 'high' && !METRICS[key].core) severity = 'medium';
    const lo = Math.max(0, target.mean - tol * target.sd);
    const hi = target.mean + tol * target.sd;
    const advice = ADVICE[key][dir === 'high' ? 0 : 1];
    const ex = dir === 'high' ? metricExample(key, m.sentences) : null;
    push(rule.id, `${fmt(x)} ${METRICS[key].unit}. Brand range ${fmt(lo)} to ${fmt(hi)}. ${advice}`, {
      severity, metric: key, value: x, target: target.mean, direction: dir, example: ex ? ex.slice(0, 220) : undefined,
    });
  }
  const metricKeys = Object.keys(kit.metrics || {});
  if (metricKeys.length && measured === 0) {
    push('OB-X01', `${m.counts.words} words, ${m.counts.sentences} sentences. Only word, spelling and style rules ran. Rhythm and tone need about 60 words.`);
  }

  // Conventions
  if (conv.spelling === 'uk' || conv.spelling === 'us') {
    const hits = spellingHits(fullText);
    const wrong = conv.spelling === 'uk' ? hits.us : hits.uk.filter((w) => SPELLING_UK.get(w.toLowerCase()));
    const list = conv.spelling === 'uk'
      ? wrong.map((w) => `${w} → ${matchCase(w, SPELLING_US.get(w.toLowerCase()).uk)}`)
      : wrong.map((w) => `${w} → ${matchCase(w, SPELLING_UK.get(w.toLowerCase()).us)}`);
    if (list.length) push('OB-C01', `Brand spells ${conv.spelling === 'uk' ? 'British' : 'American'} English: ${uniq(list).slice(0, 8).join(', ')}.`, { occurrences: list.length, fixable: true });
    else passed.push('OB-C01');
  }
  if (typeof conv.oxfordComma === 'boolean') {
    const ox = oxfordHits(text);
    const bad = conv.oxfordComma ? ox.without : ox.withComma;
    if (bad.length) push('OB-C02', `${conv.oxfordComma ? 'Add' : 'Drop'} the comma before "and"/"or" in lists: "${bad[0]}".`, { occurrences: bad.length });
    else passed.push('OB-C02');
  }
  if (conv.headingCase) {
    const bad = headings.filter((h) => { const c = headingCase(h); return c && c !== conv.headingCase; });
    if (bad.length) push('OB-C03', `Brand uses ${conv.headingCase} case for headings: "${bad[0]}".`, { occurrences: bad.length });
    else passed.push('OB-C03');
  }
  if (conv.dashes === 'avoid') {
    const n = dashHits(fullText);
    if (n) {
      const i = fullText.search(/—|\s–\s|\s--\s/);
      push('OB-C04', `${n} dash${n > 1 ? 'es' : ''}. The brand uses commas, colons or full stops instead: "${context(fullText, i, 1, 28)}"`, { occurrences: n });
    } else passed.push('OB-C04');
  }
  if (conv.exclamations === 'avoid') {
    const n = (fullText.match(/!/g) || []).length;
    if (n) push('OB-C05', `${n} exclamation mark${n > 1 ? 's' : ''}. The brand never uses them. Let the words carry it.`, { occurrences: n });
    else passed.push('OB-C05');
  }
  if (conv.emoji === 'avoid') {
    const n = emojiHits(fullText);
    if (n) push('OB-C06', `${n} emoji. The brand does not use them.`, { occurrences: n });
    else passed.push('OB-C06');
  }
  if (conv.numerals === 'digits' || conv.numerals === 'words') {
    const nm = numeralHits(text);
    const bad = conv.numerals === 'digits' ? nm.spelled : nm.digits;
    if (bad) push('OB-C07', `Brand writes small numbers as ${conv.numerals === 'digits' ? 'digits ("3 classes")' : 'words ("three classes")'}. Found ${bad} the other way.`, { occurrences: bad });
    else passed.push('OB-C07');
  }

  // Lexicon
  const terms = allTerms(kit);
  const termIssues = [];
  const spans = [];
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    const re = termRegex(term);
    const plainWord = COMMON.has(term.toLowerCase()) || STOP.has(term.toLowerCase());
    let t;
    while ((t = re.exec(fullText))) {
      const start = t.index;
      const end = start + t[0].length;
      if (spans.some(([a, b]) => start >= a && end <= b)) continue;
      spans.push([start, end]);
      if (t[0] === term) continue;
      if (plainWord && t[0] === t[0].toLowerCase()) continue;
      termIssues.push(`${t[0]} → ${term}`);
    }
  }
  if (termIssues.length) push('OB-L01', `Write brand terms exactly: ${uniq(termIssues).slice(0, 8).join(', ')}.`, { occurrences: termIssues.length, fixable: true });
  else if (terms.length) passed.push('OB-L01');

  const allow = new Set((kit.lexicon.allow || []).map((w) => w.toLowerCase()));
  const own = new Set([...(kit.lexicon.signatureWords || []), ...(kit.lexicon.signaturePhrases || [])].map((w) => w.toLowerCase()));
  const avoidHits = [];
  for (const w of kit.lexicon.avoid || []) {
    const re = new RegExp(`\\b${escapeRe(w)}\\b`, 'gi');
    let a;
    while ((a = re.exec(fullText))) avoidHits.push(`"${context(fullText, a.index, a[0].length, 24)}"`);
  }
  if (avoidHits.length) push('OB-L02', `${avoidHits.length} use${avoidHits.length > 1 ? 's' : ''} of words the brand avoids: ${avoidHits.slice(0, 4).join(' · ')}`, { occurrences: avoidHits.length });
  else if ((kit.lexicon.avoid || []).length) passed.push('OB-L02');

  const preferHits = [];
  for (const [use, instead] of Object.entries(kit.lexicon.prefer || {})) {
    for (const w of [].concat(instead)) {
      const re = new RegExp(`\\b${escapeRe(w)}\\b`, 'gi');
      let p;
      while ((p = re.exec(fullText))) preferHits.push(`${p[0]} → ${matchCase(p[0], use)}`);
    }
  }
  if (preferHits.length) push('OB-L03', `Use the brand's words: ${uniq(preferHits).slice(0, 8).join(', ')}.`, { occurrences: preferHits.length, fixable: true });
  else if (Object.keys(kit.lexicon.prefer || {}).length) passed.push('OB-L03');

  if (kit.lexicon.cliches !== false) {
    const found = [];
    for (const c of CLICHES) {
      if (allow.has(c) || own.has(c)) continue;
      const re = new RegExp(`(?<![\\p{L}-])${escapeRe(c).replace(/'/g, "['’]")}(?![\\p{L}-])`, 'giu');
      const hit = re.exec(fullText);
      if (hit) found.push(hit[0].toLowerCase());
    }
    if (found.length) push('OB-L04', `Reads like every other brand: ${uniq(found).slice(0, 8).map((w) => `"${w}"`).join(', ')}. Say the specific thing instead.`, { occurrences: found.length });
    else passed.push('OB-L04');
  }

  const sig = kit.lexicon.signatureWords || [];
  if (sig.length >= 5 && m.counts.words >= 150) {
    const lower = new Set(words(fullText).map((w) => w.toLowerCase()));
    const used = sig.filter((w) => lower.has(w));
    if (!used.length) push('OB-L05', `None of the brand's own words appear. It often says: ${sig.slice(0, 8).join(', ')}.`);
    else passed.push('OB-L05');
  }

  const order = { high: 0, medium: 1, low: 2, info: 3 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id));
  const score = Math.max(0, 100 - findings.reduce((s, f) => s + f.points, 0));
  const draftTone = tone(m.values);
  const toneDelta = {};
  for (const [k, v] of Object.entries(draftTone)) {
    const b = kit.tone?.[k];
    if (v !== null && b !== null && b !== undefined && measured > 0) toneDelta[k] = { draft: v, brand: b, delta: v - b };
  }

  return {
    target: opts.target || '',
    brand: kit.brand || '',
    score,
    grade: grade(score),
    verdict: verdict(score),
    summary: {
      high: findings.filter((f) => f.severity === 'high').length,
      medium: findings.filter((f) => f.severity === 'medium').length,
      low: findings.filter((f) => f.severity === 'low').length,
      info: findings.filter((f) => f.severity === 'info').length,
      passed: passed.length,
      metricsInRange: inRange,
      metricsMeasured: measured,
    },
    facts: { words: m.counts.words, sentences: m.counts.sentences, paragraphs: m.counts.paragraphs, headings: headings.length },
    tone: toneDelta,
    metrics: metricResults,
    findings,
    passed,
  };
}

export function grade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 55) return 'D';
  return 'F';
}

export function verdict(score) {
  if (score >= 90) return 'on brand';
  if (score >= 75) return 'close, a few fixes';
  if (score >= 55) return 'drifting';
  return 'off brand';
}

export function matchCase(sample, word) {
  if (sample === sample.toUpperCase() && sample.length > 1) return word.toUpperCase();
  if (/^\p{Lu}/u.test(sample)) return word[0].toUpperCase() + word.slice(1);
  return word;
}

const uniq = (xs) => [...new Set(xs)];
export { sentences };
