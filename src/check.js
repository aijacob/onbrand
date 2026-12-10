// Check a draft against a voice kit. Deterministic: same draft + same kit = same report.

import { measure, applicable, METRICS, tone, words, sentences, round, EMOJI } from './fingerprint.js';
import { misspelled, oxfordHits, headingCase, properNouns, dashHits, emojiHits, numeralHits } from './conventions.js';
import { CLICHES, COMMON, STOP } from './lexicon.js';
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
  { id: 'OB-X02', cat: 'scope', sev: 'medium', title: 'Too long for the channel' },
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

export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

// Known hard limits, used when a channel is named after a platform and sets no limit itself.
export const PLATFORM_LIMITS = [
  ['google ads headline', { maxChars: 30 }],
  ['google ads description', { maxChars: 90 }],
  ['twitter', { maxChars: 280 }],
  ['sms', { maxChars: 160 }],
  ['bluesky', { maxChars: 300 }],
  ['threads', { maxChars: 500 }],
  ['instagram', { maxChars: 2200 }],
  ['linkedin', { maxChars: 3000 }],
  ['tiktok', { maxChars: 4000 }],
];

// Apply a channel profile on top of the kit. Channels can be a plain string (guidance only)
// or an object: { guide, maxWords, maxChars, tolerance, conventions: {...}, metrics: {...} }.
export function resolveChannel(kit, name) {
  if (!name) return { kit, channel: null };
  const entries = Object.entries(kit.channels || {});
  const want = name.toLowerCase().trim();
  const hit = entries.find(([k]) => k.toLowerCase() === want) || entries.find(([k]) => k.toLowerCase().includes(want) || want.includes(k.toLowerCase()));
  const key = hit ? hit[0] : name;
  const raw = hit ? hit[1] : {};
  const spec = typeof raw === 'string' ? { guide: raw } : { ...(raw || {}) };
  const platform = PLATFORM_LIMITS.find(([p]) => key.toLowerCase().includes(p) || (p === 'twitter' && /^x\b|\bx\b/i.test(key)));
  if (platform) for (const [k, v] of Object.entries(platform[1])) if (spec[k] === undefined) spec[k] = v;
  if (!hit && !platform) {
    const known = entries.map(([k]) => k);
    throw new Error(`no channel "${name}" in the kit${known.length ? `. Channels: ${known.join(', ')}` : ''}`);
  }
  const merged = {
    ...kit,
    conventions: { ...(kit.conventions || {}), ...(spec.conventions || {}) },
    metrics: { ...(kit.metrics || {}) },
    tolerance: spec.tolerance || kit.tolerance,
  };
  // A channel that allows what the base voice never does (emoji on Instagram) shouldn't then
  // be scored against the base voice's zero rate for it.
  for (const [conv, metric] of [['emoji', 'emoji'], ['exclamations', 'exclamations']]) {
    if (spec.conventions?.[conv] === 'allow' && kit.conventions?.[conv] !== 'allow' && !spec.metrics?.[metric]) delete merged.metrics[metric];
  }
  for (const [k, v] of Object.entries(spec.metrics || {})) {
    if (!METRICS[k] || !Number.isFinite(v?.mean)) continue;
    merged.metrics[k] = { mean: v.mean, sd: Math.max(Number(v.sd) || 0, METRICS[k].floor) };
  }
  return { kit: merged, channel: { name: key, ...spec } };
}

// Inline controls in Markdown or HTML:
//   <!-- onbrand-off --> ... <!-- onbrand-on -->   skip everything between (quotes, legal copy)
//   <!-- onbrand-ignore OB-C05, OB-L04 -->        skip rules for the whole file
// Skipped regions keep their line breaks, so line numbers stay right.
export function applyInlineControls(content) {
  const ignore = [];
  let out = String(content).replace(/<!--\s*onbrand-ignore\s+([A-Za-z0-9,\s-]+?)\s*-->/g, (m, ids) => {
    ignore.push(...ids.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean));
    return m.replace(/[^\n]/g, ' ');
  });
  out = out.replace(/<!--\s*onbrand-(?:off|disable)\s*-->[\s\S]*?(?:<!--\s*onbrand-(?:on|enable)\s*-->|$)/g, (m) => m.replace(/[^\n]/g, ' '));
  return { content: out, ignore };
}

// 1-based line of the first place a snippet appears in the source, or undefined.
export function lineOf(source, needle) {
  if (!source || !needle) return undefined;
  let i = source.indexOf(needle);
  if (i < 0) i = source.toLowerCase().indexOf(needle.toLowerCase());
  if (i < 0) {
    const ws = words(needle).slice(0, 5);
    if (ws.length >= 2) {
      const re = new RegExp(ws.map(escapeRe).join('[^\\p{L}\\p{N}]+(?:<[^>]*>[^\\p{L}\\p{N}]*)*'), 'iu');
      const m = re.exec(source);
      if (m) i = m.index;
    }
  }
  if (i < 0) return undefined;
  let line = 1;
  for (let k = 0; k < i; k++) if (source.charCodeAt(k) === 10) line++;
  return line;
}

function clicheHits(text, kit) {
  if (kit.lexicon?.cliches === false) return [];
  const allow = new Set((kit.lexicon.allow || []).map((w) => w.toLowerCase()));
  const own = new Set([...(kit.lexicon.signatureWords || []), ...(kit.lexicon.signaturePhrases || [])].map((w) => w.toLowerCase()));
  const found = [];
  for (const c of new Set(CLICHES)) {
    if (allow.has(c) || own.has(c)) continue;
    const re = new RegExp(`(?<![\\p{L}-])${escapeRe(c).replace(/'/g, "['’]")}(?![\\p{L}-])`, 'giu');
    let hit;
    while ((hit = re.exec(text))) found.push({ text: hit[0], index: hit.index });
  }
  return found.sort((a, b) => a.index - b.index);
}

function listHits(text, list) {
  const out = [];
  for (const w of list || []) {
    if (!w) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(String(w))}(?![\\p{L}\\p{N}])`, 'giu');
    let a;
    while ((a = re.exec(text))) out.push({ text: a[0], index: a.index, word: w });
  }
  return out.sort((a, b) => a.index - b.index);
}

function termHits(text, kit) {
  const out = [];
  const spans = [];
  for (const term of [...allTerms(kit)].sort((a, b) => b.length - a.length)) {
    const plainWord = COMMON.has(term.toLowerCase()) || STOP.has(term.toLowerCase());
    const re = termRegex(term);
    let t;
    while ((t = re.exec(text))) {
      const start = t.index;
      const end = start + t[0].length;
      if (spans.some(([a, b]) => start < b && end > a)) continue;
      spans.push([start, end]);
      if (t[0] === term) continue;
      if (plainWord && t[0] === t[0].toLowerCase()) continue;
      out.push({ text: t[0], term, index: start });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

// The paragraphs that drift most: long-winded, hard to read or full of stock phrases.
function hotspots(paragraphs, kit, tol, source) {
  const keys = ['sentenceLength', 'readingGrade', 'longWords', 'passive', 'adverbs'];
  const out = [];
  for (const p of paragraphs) {
    const nw = words(p).length;
    if (nw < 25) continue;
    const mp = measure([p]);
    const reasons = [];
    let score = 0;
    for (const k of keys) {
      const t = kit.metrics?.[k];
      if (!t) continue;
      if (k === 'passive' && mp.counts.sentences < 2) continue;
      const x = mp.values[k];
      const z = Math.abs(x - t.mean) / t.sd;
      if (z <= tol + 0.5) continue;
      score += z - tol;
      const label = {
        sentenceLength: `sentences average ${fmt(x)} words (brand ${fmt(t.mean)})`,
        readingGrade: `reading grade ${fmt(x)} (brand ${fmt(t.mean)})`,
        longWords: `${fmt(x)}% long words (brand ${fmt(t.mean)}%)`,
        passive: `${fmt(x)}% passive sentences (brand ${fmt(t.mean)}%)`,
        adverbs: `${fmt(x)} -ly adverbs per 100 words (brand ${fmt(t.mean)})`,
      }[k];
      reasons.push({ z, label, dir: x > t.mean ? 'high' : 'low' });
    }
    const cl = clicheHits(p, kit);
    const av = listHits(p, kit.lexicon.avoid);
    if (cl.length) { score += cl.length * 1.5; reasons.push({ z: 99, label: `stock phrases: ${[...new Set(cl.map((c) => c.text.toLowerCase()))].slice(0, 4).join(', ')}` }); }
    if (av.length) { score += av.length * 1.5; reasons.push({ z: 98, label: `avoid words: ${[...new Set(av.map((c) => c.text.toLowerCase()))].slice(0, 4).join(', ')}` }); }
    if (score >= 1) {
      out.push({
        line: lineOf(source, p.slice(0, 60)),
        excerpt: p.length > 110 ? `${p.slice(0, 110).trim()}…` : p,
        score: round(score, 1),
        reasons: reasons.sort((a, b) => b.z - a.z).slice(0, 3).map((r) => r.label),
      });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function check(prose, kitIn, opts = {}) {
  const { kit, channel } = resolveChannel(kitIn, opts.channel);
  const ignore = new Set((opts.ignore || []).map((x) => String(x).toUpperCase()));
  const source = opts.source || '';
  const paragraphs = prose.paragraphs;
  const headings = prose.headings || [];
  const text = paragraphs.join('\n\n');
  const fullText = [...headings, ...paragraphs].join('\n\n');
  const m = measure(paragraphs);
  const findings = [];
  const passed = [];
  const tol = Number(opts.tolerance) || kit.tolerance || 1.5;
  const conv = kit.conventions || {};
  const push = (id, detail, extra = {}) => {
    if (ignore.has(id)) return;
    const r = RULE[id];
    const severity = extra.severity || r.sev;
    const { needle, ...rest } = extra;
    const line = rest.line ?? lineOf(source, needle);
    findings.push({ id, category: r.cat, severity, points: POINTS[severity], title: r.title, detail, ...rest, severity, ...(line ? { line } : {}) });
  };
  const pass = (id) => { if (!ignore.has(id)) passed.push(id); };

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
    const sd = Math.max(target.sd || 0, METRICS[key].floor);
    const z = Math.abs(x - target.mean) / sd;
    const dir = x > target.mean ? 'high' : 'low';
    measured++;
    metricResults[key] = { value: x, target: target.mean, sd, z: round(z, 2), dir, inRange: z <= tol };
    if (z <= tol) { inRange++; pass(rule.id); continue; }
    let severity = z > tol * 2.4 ? 'high' : z > tol * 1.5 ? 'medium' : 'low';
    if (severity === 'high' && !METRICS[key].core) severity = 'medium';
    const lo = Math.max(0, target.mean - tol * sd);
    const hi = target.mean + tol * sd;
    const advice = ADVICE[key][dir === 'high' ? 0 : 1];
    const ex = dir === 'high' ? metricExample(key, m.sentences) : null;
    push(rule.id, `${fmt(x)} ${METRICS[key].unit}. Brand range ${fmt(lo)} to ${fmt(hi)}. ${advice}`, {
      severity, metric: key, value: x, target: target.mean, direction: dir, example: ex ? ex.slice(0, 220) : undefined, needle: ex,
    });
  }
  if (Object.keys(kit.metrics || {}).length && measured === 0 && m.counts.words > 0) {
    push('OB-X01', `${m.counts.words} words, ${m.counts.sentences} sentence${m.counts.sentences === 1 ? '' : 's'}. Only word, spelling and style rules ran. Rhythm and tone need about 60 words.`);
  }

  // Channel length
  if (channel && (channel.maxWords || channel.maxChars)) {
    const chars = [...fullText.replace(/\n\n/g, '\n')].length;
    const over = [];
    if (channel.maxChars && chars > channel.maxChars) over.push(`${chars} characters, limit ${channel.maxChars}`);
    if (channel.maxWords && m.counts.words > channel.maxWords) over.push(`${m.counts.words} words, limit ${channel.maxWords}`);
    if (over.length) push('OB-X02', `${channel.name}: ${over.join('; ')}. Cut to the one point that matters.`, { severity: channel.maxChars && chars > channel.maxChars * 1.25 ? 'high' : 'medium' });
    else pass('OB-X02');
  }

  // Conventions
  if (['uk', 'us', 'uk-ize'].includes(conv.spelling)) {
    const hits = misspelled(fullText, conv.spelling);
    const list = hits.map((h) => `${h.word} → ${matchCase(h.word, h.to)}`);
    const name = { uk: 'British English', us: 'American English', 'uk-ize': 'British English with -ize (Oxford spelling)' }[conv.spelling];
    if (list.length) push('OB-C01', `Brand spells ${name}: ${uniq(list).slice(0, 8).join(', ')}.`, { occurrences: list.length, fixable: true, needle: hits[0].word });
    else pass('OB-C01');
  }
  if (typeof conv.oxfordComma === 'boolean') {
    const ox = oxfordHits(text);
    const bad = conv.oxfordComma ? ox.without : ox.withComma;
    if (bad.length) push('OB-C02', `${conv.oxfordComma ? 'Add' : 'Drop'} the comma before "and"/"or" in lists: "${bad[0]}".`, { occurrences: bad.length, needle: bad[0] });
    else pass('OB-C02');
  }
  if (conv.headingCase === 'title' || conv.headingCase === 'sentence') {
    const proper = properNouns(paragraphs, allTerms(kit));
    const bad = headings.filter((h) => { const c = headingCase(h, proper); return c && c !== conv.headingCase; });
    if (bad.length) push('OB-C03', `Brand uses ${conv.headingCase} case for headings: "${bad[0]}"${bad.length > 1 ? ` and ${bad.length - 1} more` : ''}.`, { occurrences: bad.length, needle: bad[0] });
    else if (headings.length) pass('OB-C03');
  }
  if (conv.dashes === 'avoid') {
    const re = /—|\s–\s|\s--\s/;
    const n = dashHits(fullText);
    if (n) {
      const i = fullText.search(re);
      const ctx = context(fullText, i, 1, 28);
      push('OB-C04', `${n} dash${n > 1 ? 'es' : ''}. The brand uses commas, colons or full stops instead: "${ctx}"`, { occurrences: n, needle: ctx.replace(/^…|…$/g, '').split(/—|–|--/)[0].trim() });
    } else pass('OB-C04');
  }
  if (conv.exclamations === 'avoid') {
    const n = (fullText.match(/!/g) || []).length;
    const first = m.sentences.find((s) => s.includes('!')) || headings.find((h) => h.includes('!'));
    if (n) push('OB-C05', `${n} exclamation mark${n > 1 ? 's' : ''}. The brand never uses them. Let the words carry it.`, { occurrences: n, needle: first });
    else pass('OB-C05');
  }
  if (conv.emoji === 'avoid') {
    const all = fullText.match(EMOJI) || [];
    if (all.length) push('OB-C06', `${all.length} emoji (${uniq(all).slice(0, 6).join(' ')}). The brand does not use them.`, { occurrences: all.length, needle: all[0] });
    else pass('OB-C06');
  }
  if (conv.numerals === 'digits' || conv.numerals === 'words') {
    const nm = numeralHits(text);
    const bad = conv.numerals === 'digits' ? nm.spelled : nm.digits;
    if (bad) push('OB-C07', `Brand writes small numbers as ${conv.numerals === 'digits' ? 'digits ("3 classes")' : 'words ("three classes")'}. Found ${bad} the other way.`, { occurrences: bad, needle: (conv.numerals === 'digits' ? nm.spelledList : nm.digitList)?.[0] });
    else pass('OB-C07');
  }

  // Lexicon
  const tHits = termHits(fullText, kit);
  if (tHits.length) push('OB-L01', `Write brand terms exactly: ${uniq(tHits.map((t) => `${t.text} → ${t.term}`)).slice(0, 8).join(', ')}.`, { occurrences: tHits.length, fixable: true, needle: tHits[0].text });
  else if (allTerms(kit).length) pass('OB-L01');

  const avoidHits = listHits(fullText, kit.lexicon.avoid);
  if (avoidHits.length) push('OB-L02', `${avoidHits.length} use${avoidHits.length > 1 ? 's' : ''} of words the brand avoids: ${avoidHits.slice(0, 4).map((a) => `"${context(fullText, a.index, a.text.length, 24)}"`).join(' · ')}`, { occurrences: avoidHits.length, needle: avoidHits[0].text });
  else if ((kit.lexicon.avoid || []).length) pass('OB-L02');

  const preferHits = [];
  for (const [use, instead] of Object.entries(kit.lexicon.prefer || {})) {
    for (const h of listHits(fullText, [].concat(instead))) preferHits.push({ ...h, use });
  }
  preferHits.sort((a, b) => a.index - b.index);
  if (preferHits.length) push('OB-L03', `Use the brand's words: ${uniq(preferHits.map((p) => `${p.text} → ${matchCase(p.text, p.use)}`)).slice(0, 8).join(', ')}.`, { occurrences: preferHits.length, fixable: true, needle: preferHits[0].text });
  else if (Object.keys(kit.lexicon.prefer || {}).length) pass('OB-L03');

  if (kit.lexicon.cliches !== false) {
    const found = clicheHits(fullText, kit);
    if (found.length) push('OB-L04', `Reads like every other brand: ${uniq(found.map((f) => f.text.toLowerCase())).slice(0, 8).map((w) => `"${w}"`).join(', ')}. Say the specific thing instead.`, { occurrences: found.length, needle: found[0].text });
    else pass('OB-L04');
  }

  const sig = kit.lexicon.signatureWords || [];
  if (sig.length >= 5 && m.counts.words >= 150) {
    const lower = new Set(words(fullText).map((w) => w.toLowerCase()));
    if (!sig.some((w) => lower.has(w))) push('OB-L05', `None of the brand's own words appear. It often says: ${sig.slice(0, 8).join(', ')}.`);
    else pass('OB-L05');
  }

  const order = { high: 0, medium: 1, low: 2, info: 3 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id));
  const score = Math.max(0, 100 - findings.reduce((s, f) => s + f.points, 0));
  const draftTone = tone(m.values);
  const toneDelta = {};
  if (measured > 0) {
    for (const [k, v] of Object.entries(draftTone)) {
      const b = kit.tone?.[k];
      if (v !== null && b !== null && b !== undefined) toneDelta[k] = { draft: v, brand: b, delta: v - b };
    }
  }

  return {
    target: opts.target || '',
    brand: kit.brand || '',
    channel: channel ? channel.name : undefined,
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
    facts: { words: m.counts.words, sentences: m.counts.sentences, paragraphs: m.counts.paragraphs, headings: headings.length, characters: [...fullText].length },
    tone: toneDelta,
    metrics: metricResults,
    hotspots: m.counts.words >= 120 ? hotspots(paragraphs, kit, tol, source) : [],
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
