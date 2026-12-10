// Renders the kit as VOICE.md (a human style guide that doubles as AI instructions)
// and as a compact prompt block for any LLM.

import { METRICS, TONE } from './fingerprint.js';
import { allTerms } from './kit.js';

const bar = (v) => {
  if (v === null || v === undefined) return '`··········` n/a';
  const n = Math.round(v / 10);
  return `\`${'█'.repeat(n)}${'░'.repeat(10 - n)}\` ${v}`;
};

function channelText(v) {
  if (typeof v === 'string') return v;
  if (!v || typeof v !== 'object') return '';
  const bits = [v.guide || ''];
  if (v.maxChars) bits.push(`Max ${v.maxChars} characters.`);
  if (v.maxWords) bits.push(`Max ${v.maxWords} words.`);
  const say = {
    emoji: { allow: 'Emoji are fine.', avoid: 'No emoji.' },
    exclamations: { allow: 'Exclamation marks are fine.', avoid: 'No exclamation marks.' },
    dashes: { allow: 'Dashes are fine.', avoid: 'No dashes.' },
    headingCase: { title: 'Title Case headings.', sentence: 'Sentence case headings.' },
    numerals: { digits: 'Numbers as digits.', words: 'Small numbers as words.' },
    spelling: { uk: 'British spelling.', us: 'American spelling.', 'uk-ize': 'British spelling with -ize.' },
    oxfordComma: { true: 'Oxford comma.', false: 'No Oxford comma.' },
  };
  for (const [k, val] of Object.entries(v.conventions || {})) bits.push(say[k]?.[String(val)] || `${k}: ${val}.`);
  return bits.filter(Boolean).join(' ').replace(/\|/g, '\\|');
}

const fmt = (x) => (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10);

function toneWord(dim, v) {
  if (v === null || v === undefined) return '';
  const t = TONE[dim];
  if (v <= 30) return `clearly ${t.left.toLowerCase()}`;
  if (v <= 45) return `leans ${t.left.toLowerCase()}`;
  if (v < 55) return 'balanced';
  if (v < 70) return `leans ${t.right.toLowerCase()}`;
  return `clearly ${t.right.toLowerCase()}`;
}

// Plain-language rules derived from the numbers.
export function rules(kit) {
  const m = kit.metrics || {};
  const c = kit.conventions || {};
  const out = [];
  if (m.sentenceLength) {
    const lo = Math.max(3, Math.round(m.sentenceLength.mean - m.sentenceLength.sd));
    const hi = Math.round(m.sentenceLength.mean + m.sentenceLength.sd);
    out.push(`Keep sentences around ${Math.round(m.sentenceLength.mean)} words (mostly ${lo} to ${hi}).`);
  }
  if (m.sentenceVariety && m.sentenceVariety.mean >= 6) out.push('Vary the rhythm: mix short punchy lines with longer ones.');
  if (m.readingGrade) out.push(`Write for a reading grade of about ${Math.max(1, Math.round(m.readingGrade.mean))}${m.readingGrade.mean <= 8 ? ': plain words, no jargon' : m.readingGrade.mean >= 12 ? ': precise, technical words are fine' : ''}.`);
  if (m.paragraphLength) out.push(`Paragraphs run about ${fmt(m.paragraphLength.mean)} sentence${m.paragraphLength.mean >= 1.5 ? 's' : ''}.`);
  if (m.contractions) out.push(m.contractions.mean >= 1.5 ? 'Use contractions (you\'re, we\'ll, it\'s). It should sound spoken.' : m.contractions.mean <= 0.5 ? 'Avoid contractions. Write words out in full.' : 'Use contractions sometimes, not everywhere.');
  if (m.youRate && m.weRate) {
    if (m.youRate.mean >= m.weRate.mean * 1.3 && m.youRate.mean >= 1.5) out.push('Talk to the reader as "you" more than about "we".');
    else if (m.weRate.mean > m.youRate.mean * 1.3 && m.weRate.mean >= 1.5) out.push('Speak as "we": the team, the people doing the work.');
  }
  if (m.iRate && m.iRate.mean >= 0.8) out.push('First person singular ("I") is part of the voice.');
  if (m.imperatives && m.imperatives.mean >= 12) out.push('Open lines with a verb when you want action ("Book", "Try", "Come by").');
  if (m.questions && m.questions.mean >= 8) out.push('Ask the reader the occasional question.');
  if (m.hedges && m.hedges.mean <= 0.4) out.push('Be sure. Skip "might", "perhaps" and "fairly".');
  if (m.passive && m.passive.mean <= 8) out.push('Active voice: say who does what.');
  if (m.adverbs && m.adverbs.mean <= 1) out.push('Few -ly adverbs. Use a stronger verb.');
  if (c.exclamations === 'avoid') out.push('No exclamation marks.');
  else if (m.exclamations && m.exclamations.mean >= 8) out.push(`Exclamation marks are fine, about ${Math.round(m.exclamations.mean / 10) || 1} in every 10 sentences.`);
  if (c.emoji === 'avoid') out.push('No emoji.');
  else if (c.emoji === 'allow' && m.emoji && m.emoji.mean > 0) out.push('Emoji are part of the voice. Use them lightly.');
  if (c.spelling) out.push(`${c.spelling === 'uk' ? 'British' : 'American'} spelling (${c.spelling === 'uk' ? 'colour, organise, centre' : 'color, organize, center'}).`);
  if (c.oxfordComma === true) out.push('Use the Oxford comma ("tea, coffee, and cake").');
  if (c.oxfordComma === false) out.push('No Oxford comma ("tea, coffee and cake").');
  if (c.headingCase) out.push(`${c.headingCase === 'title' ? 'Title Case For Headings' : 'Sentence case for headings'}.`);
  if (c.dashes === 'avoid') out.push('No dashes. Use a comma, colon or full stop.');
  if (c.numerals) out.push(c.numerals === 'digits' ? 'Small numbers as digits ("3 classes").' : 'Small numbers as words ("three classes").');
  const terms = allTerms(kit);
  if (terms.length) out.push(`Write brand terms exactly: ${terms.slice(0, 12).join(', ')}.`);
  if ((kit.lexicon.avoid || []).length) out.push(`Never use: ${kit.lexicon.avoid.slice(0, 15).join(', ')}.`);
  for (const [use, instead] of Object.entries(kit.lexicon.prefer || {})) out.push(`Say "${use}", not ${[].concat(instead).map((w) => `"${w}"`).join(' or ')}.`);
  if (kit.lexicon.cliches !== false) out.push('No stock marketing phrases (unlock, elevate, seamless, cutting-edge, game-changer). Say the specific thing.');
  return out;
}

export function prompt(kit) {
  const lines = [];
  lines.push(`Write in the ${kit.brand || 'brand'} voice.`);
  if (kit.description) lines.push(kit.description);
  if (kit.audience) lines.push(`Audience: ${kit.audience}`);
  const traits = (kit.traits || []).filter((t) => t.is);
  if (traits.length) lines.push(`Personality: ${traits.map((t) => (t.not ? `${t.is}, not ${t.not}` : t.is)).join('; ')}.`);
  const ch = Object.entries(kit.channels || {});
  if (ch.length) {
    lines.push('', 'By channel:');
    for (const [k, v] of ch) lines.push(`- ${k}: ${channelText(v)}`);
  }
  lines.push('', 'Rules:');
  for (const r of rules(kit)) lines.push(`- ${r}`);
  if ((kit.lexicon.signatureWords || []).length) lines.push('', `Words this brand reaches for: ${kit.lexicon.signatureWords.slice(0, 15).join(', ')}.`);
  const dos = (kit.examples?.do || []).filter(Boolean);
  const donts = (kit.examples?.dont || []).filter(Boolean);
  if (dos.length) lines.push('', 'Sounds like:', ...dos.slice(0, 4).map((d) => `> ${d}`));
  if (donts.length) lines.push('', 'Never sounds like:', ...donts.slice(0, 3).map((d) => `> ${d}`));
  return lines.join('\n');
}

export function guide(kit) {
  const o = [];
  const lf = kit.learnedFrom || {};
  o.push(`# ${kit.brand || 'Brand'} voice`, '');
  const src = lf.words ? `Learned from ${lf.words.toLocaleString('en-US')} words across ${lf.sources?.length || 0} source${lf.sources?.length === 1 ? '' : 's'} (confidence: ${lf.confidence})` : `Started from ${lf.confidence || 'a blank kit'}`;
  o.push(`> ${src}${lf.date ? `, ${lf.date}` : ''}. Generated by [onbrand](https://github.com/aijacob/onbrand). Edit \`onbrand.json\`, then run \`onbrand guide\` to rebuild this file.`, '');

  o.push('## In one line', '', kit.description || '_Add a one-line description of how the brand sounds in `description`._', '');
  if (kit.audience) o.push('## Who we write for', '', kit.audience, '');

  const traits = (kit.traits || []).filter((t) => t.is);
  o.push('## Personality', '');
  if (traits.length) {
    o.push('| We are | But never |', '|---|---|');
    for (const t of traits) o.push(`| ${t.is} | ${t.not || ''} |`);
  } else {
    o.push('_Add 3 to 5 traits in `traits` as `{ "is": "warm", "not": "gushy" }`. The "not" is what stops a trait being overdone._');
  }
  o.push('');

  o.push('## Tone', '');
  o.push('| | | |', '|---|---|---|');
  for (const [k, t] of Object.entries(TONE)) {
    const v = kit.tone?.[k];
    o.push(`| ${t.left} ↔ ${t.right} | ${bar(v)} | ${toneWord(k, v)} |`);
  }
  o.push('');

  o.push('## How we write', '');
  for (const r of rules(kit)) o.push(`- ${r}`);
  o.push('');

  const sigW = kit.lexicon.signatureWords || [];
  const sigP = kit.lexicon.signaturePhrases || [];
  const terms = allTerms(kit);
  if (terms.length || sigW.length || sigP.length) {
    o.push('## Our words', '');
    if (terms.length) o.push(`**Brand terms, exactly as written:** ${terms.map((t) => `\`${t}\``).join(' ')}`, '');
    if (sigW.length) o.push(`**Words we reach for:** ${sigW.join(', ')}`, '');
    if (sigP.length) o.push(`**Phrases that sound like us:** ${sigP.map((p) => `"${p}"`).join(', ')}`, '');
    if ((kit.lexicon.avoid || []).length) o.push(`**Never:** ${kit.lexicon.avoid.join(', ')}`, '');
    const pref = Object.entries(kit.lexicon.prefer || {});
    if (pref.length) o.push('**Say this, not that:**', '', ...pref.map(([u, i]) => `- ${u}, not ${[].concat(i).join(' / ')}`), '');
  }

  const ch = Object.entries(kit.channels || {});
  if (ch.length) {
    o.push('## By channel', '');
    o.push('| Channel | How the voice shifts |', '|---|---|');
    for (const [k, v] of ch) o.push(`| ${k} | ${channelText(v)} |`);
    o.push('');
  }

  const dos = (kit.examples?.do || []).filter(Boolean);
  const donts = (kit.examples?.dont || []).filter(Boolean);
  if (dos.length || donts.length) {
    o.push('## Examples', '');
    if (dos.length) o.push('**Sounds like us**', '', ...dos.map((d) => `> ${d}\n`));
    if (donts.length) o.push('**Not us**', '', ...donts.map((d) => `> ~~${d}~~\n`));
  }

  if (Object.keys(kit.metrics || {}).length) {
    o.push('## The numbers', '');
    o.push('What onbrand measures when it checks a draft. A draft passes a metric when it lands within the range.', '');
    o.push('| Metric | Target | Range | Unit |', '|---|---|---|---|');
    const tol = kit.tolerance || 1.5;
    for (const [k, m] of Object.entries(kit.metrics)) {
      o.push(`| ${METRICS[k].label} | ${fmt(m.mean)} | ${fmt(Math.max(0, m.mean - tol * m.sd))} to ${fmt(m.mean + tol * m.sd)} | ${METRICS[k].unit} |`);
    }
    o.push('');
  }

  if ((kit.notes || []).length) {
    o.push('## To decide', '', ...kit.notes.map((n) => `- ${n}`), '');
  }

  o.push('## For AI writers', '', 'Paste this into a system prompt, `CLAUDE.md`, `AGENTS.md` or a custom GPT.', '', '```text', prompt(kit), '```', '');
  o.push('## Check a draft', '', '```bash', 'npx github:aijacob/onbrand check draft.md', '```', '');
  return o.join('\n');
}
