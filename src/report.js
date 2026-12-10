import { TONE, METRICS } from './fingerprint.js';
import { allTerms } from './kit.js';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR || !!process.env.FORCE_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = {
  bold: paint('1'), dim: paint('2'), red: paint('31'), yellow: paint('33'), blue: paint('34'),
  green: paint('32'), magenta: paint('35'), cyan: paint('36'),
};
const SEV = {
  high: { label: 'HIGH', color: c.red },
  medium: { label: 'MED ', color: c.yellow },
  low: { label: 'LOW ', color: c.blue },
  info: { label: 'INFO', color: c.dim },
};
const gradeColor = (g) => ({ A: c.green, B: c.green, C: c.yellow, D: c.yellow, F: c.red }[g] || ((s) => s));
const CAT = { rhythm: 'Rhythm', tone: 'Tone', style: 'House style', words: 'Words', scope: 'Scope' };

const slider = (v, w = 20) => {
  if (v === null || v === undefined) return c.dim('·'.repeat(w));
  const n = Math.round((v / 100) * w);
  return `${'█'.repeat(n)}${c.dim('░'.repeat(w - n))}`;
};

export function checkText(r) {
  const out = [''];
  out.push(`${c.bold('onbrand')} ${c.dim(r.target)}${r.brand ? c.dim(`  ·  voice: ${r.brand}`) : ''}`);
  out.push(`${gradeColor(r.grade)(c.bold(`${r.score}/100  ${r.verdict}`))}   ${c.red(`${r.summary.high} high`)}  ${c.yellow(`${r.summary.medium} medium`)}  ${c.blue(`${r.summary.low} low`)}  ${c.dim(`${r.summary.passed} passed`)}`);
  if (r.summary.metricsMeasured) out.push(c.dim(`${r.summary.metricsInRange}/${r.summary.metricsMeasured} voice metrics in range  ·  ${r.facts.words} words`));
  const shifts = Object.entries(r.tone || {}).filter(([, t]) => Math.abs(t.delta) >= 15);
  if (shifts.length) {
    out.push(c.dim(`Tone: ${shifts.map(([k, t]) => `${t.delta > 0 ? TONE[k].right : TONE[k].left} by ${Math.abs(t.delta)}`).join(', ')} vs the brand`).replace(/^/, ''));
  }
  out.push('');
  const shown = new Set();
  for (const f of r.findings) {
    const s = SEV[f.severity];
    out.push(`  ${s.color(s.label)} ${c.dim(f.id)}  ${c.bold(f.title)} ${c.dim(`· ${CAT[f.category]}`)}`);
    out.push(`       ${f.detail}`);
    if (f.example && !shown.has(f.example)) {
      shown.add(f.example);
      out.push(c.dim(`       e.g. "${f.example.length > 96 ? `${f.example.slice(0, 96).trim()}…` : f.example}"`));
    }
  }
  if (!r.findings.length) out.push(c.green('  On brand. No drift found.'));
  out.push('');
  return out.join('\n');
}

export function checkMarkdown(reports) {
  const list = Array.isArray(reports) ? reports : [reports];
  const out = ['# onbrand report', ''];
  for (const r of list) {
    out.push(`## ${r.target}`, '');
    out.push(`**${r.score}/100 · ${r.verdict}** · ${r.summary.high} high · ${r.summary.medium} medium · ${r.summary.low} low · ${r.summary.passed} passed${r.summary.metricsMeasured ? ` · ${r.summary.metricsInRange}/${r.summary.metricsMeasured} voice metrics in range` : ''}`, '');
    if (r.findings.length) {
      out.push('| Severity | Rule | Issue | Detail |', '|---|---|---|---|');
      for (const f of r.findings) out.push(`| ${f.severity} | ${f.id} | ${f.title} | ${f.detail.replace(/\|/g, '\\|')} |`);
    } else out.push('On brand. No drift found.');
    out.push('');
  }
  return out.join('\n');
}

export function learnText(kit, files) {
  const lf = kit.learnedFrom;
  const out = [''];
  out.push(`${c.bold('onbrand')} learned ${c.bold(kit.brand || 'your brand')}${c.dim(`  ·  ${lf.words.toLocaleString('en-US')} words, ${lf.sources.length} source${lf.sources.length === 1 ? '' : 's'}, confidence ${lf.confidence}`)}`);
  out.push('');
  for (const [k, t] of Object.entries(TONE)) {
    const v = kit.tone[k];
    out.push(`  ${t.left.padStart(9)} ${slider(v)} ${t.right.padEnd(10)} ${c.dim(v ?? 'n/a')}`);
  }
  out.push('');
  const m = kit.metrics;
  const bits = [];
  if (m.sentenceLength) bits.push(`${m.sentenceLength.mean} words/sentence`);
  if (m.readingGrade) bits.push(`grade ${m.readingGrade.mean}`);
  if (m.contractions) bits.push(`${m.contractions.mean} contractions/100w`);
  if (m.youRate) bits.push(`"you" ${m.youRate.mean}/100w`);
  if (bits.length) out.push(`  ${c.dim('Rhythm')}      ${bits.join('  ·  ')}`);
  const cv = Object.entries(kit.conventions).map(([k, v]) => `${k}: ${v}`);
  if (cv.length) out.push(`  ${c.dim('Conventions')} ${cv.join('  ·  ')}`);
  const terms = allTerms(kit);
  if (terms.length) out.push(`  ${c.dim('Terms')}       ${terms.slice(0, 10).join(', ')}`);
  if (kit.lexicon.signatureWords.length) out.push(`  ${c.dim('Signature')}   ${kit.lexicon.signatureWords.slice(0, 10).join(', ')}`);
  if (kit.lexicon.signaturePhrases.length) out.push(`  ${c.dim('Phrases')}     ${kit.lexicon.signaturePhrases.slice(0, 6).map((p) => `"${p}"`).join(', ')}`);
  for (const n of kit.notes || []) out.push(c.yellow(`  ! ${n}`));
  if (lf.words < 1500) out.push(c.yellow(`  ! Only ${lf.words} words. Add more samples for a sharper fingerprint (1,500+ is good, 5,000+ is great).`));
  out.push('');
  out.push(`  ${c.green('wrote')} ${files.join(', ')}`);
  out.push(c.dim('  Next: add traits, audience and examples to the kit, run `onbrand guide`, then `onbrand check draft.md`.'));
  out.push('');
  return out.join('\n');
}

export function rulesText(rules) {
  return rules.map((r) => `${r.id.padEnd(7)} ${(r.sev || (r.key && METRICS[r.key].core ? 'up to high' : 'up to med')).padEnd(10)} ${CAT[r.cat].padEnd(12)} ${r.title}`).join('\n');
}
