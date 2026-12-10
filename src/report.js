import { TONE, METRICS } from './fingerprint.js';
import { allTerms } from './kit.js';

const forced = process.env.FORCE_COLOR !== undefined && process.env.FORCE_COLOR !== '0' && process.env.FORCE_COLOR !== 'false';
const useColor = forced || (process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== 'dumb');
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
export const CAT = { rhythm: 'Rhythm', tone: 'Tone', style: 'House style', words: 'Words', scope: 'Scope' };
const fmt = (x) => (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10);

const slider = (v, w = 20) => {
  if (v === null || v === undefined) return c.dim('·'.repeat(w));
  const n = Math.round((v / 100) * w);
  return `${'█'.repeat(n)}${c.dim('░'.repeat(w - n))}`;
};

const toneShift = (r) => Object.entries(r.tone || {})
  .filter(([, t]) => Math.abs(t.delta) >= 15)
  .map(([k, t]) => `${(t.delta > 0 ? TONE[k].right : TONE[k].left).toLowerCase()} by ${Math.abs(t.delta)}`);

export function checkText(r) {
  const out = [''];
  out.push(`${c.bold('onbrand')} ${c.dim(r.target || 'draft')}${r.brand ? c.dim(`  ·  voice: ${r.brand}`) : ''}${r.channel ? c.dim(`  ·  channel: ${r.channel}`) : ''}`);
  out.push(`${gradeColor(r.grade)(c.bold(`${r.score}/100  ${r.verdict}`))}   ${c.red(`${r.summary.high} high`)}  ${c.yellow(`${r.summary.medium} medium`)}  ${c.blue(`${r.summary.low} low`)}  ${c.dim(`${r.summary.passed} passed`)}`);
  if (r.summary.metricsMeasured) out.push(c.dim(`${r.summary.metricsInRange}/${r.summary.metricsMeasured} voice metrics in range  ·  ${r.facts.words} words`));
  const shifts = toneShift(r);
  if (shifts.length) out.push(c.dim(`Tone: ${shifts.join(', ')} vs the brand`));
  out.push('');
  const shown = new Set();
  for (const f of r.findings) {
    const s = SEV[f.severity];
    out.push(`  ${s.color(s.label)} ${c.dim(f.id)}  ${c.bold(f.title)} ${c.dim(`· ${CAT[f.category]}${f.line ? ` · line ${f.line}` : ''}`)}`);
    out.push(`       ${f.detail}`);
    if (f.example && !shown.has(f.example)) {
      shown.add(f.example);
      out.push(c.dim(`       e.g. "${f.example.length > 96 ? `${f.example.slice(0, 96).trim()}…` : f.example}"`));
    }
  }
  if (!r.findings.length) out.push(c.green('  On brand. No drift found.'));
  if (r.hotspots?.length) {
    out.push('', `  ${c.bold('Rewrite these first')}`);
    for (const h of r.hotspots) {
      out.push(`  ${c.yellow('›')} ${c.dim(h.line ? `line ${h.line}  ` : '')}${h.reasons.join('; ')}`);
      out.push(c.dim(`    "${h.excerpt}"`));
    }
  }
  out.push('');
  return out.join('\n');
}

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function checkMarkdown(reports) {
  const list = Array.isArray(reports) ? reports : [reports];
  const out = ['# onbrand report', ''];
  if (list.length > 1) {
    out.push('| File | Score | Verdict | High | Medium | Low |', '|---|---|---|---|---|---|');
    for (const r of list) out.push(`| ${esc(r.target)} | ${r.score} | ${r.verdict} | ${r.summary.high} | ${r.summary.medium} | ${r.summary.low} |`);
    const common = commonIssues(list);
    if (common.length) out.push('', `**Most common issues:** ${common.map((x) => `${x.id} ${x.title} (${x.files})`).join(' · ')}`);
    out.push('');
  }
  for (const r of list) {
    out.push(`## ${r.target || 'draft'}`, '');
    out.push(`**${r.score}/100 · ${r.verdict}**${r.channel ? ` · channel: ${r.channel}` : ''} · ${r.summary.high} high · ${r.summary.medium} medium · ${r.summary.low} low · ${r.summary.passed} passed${r.summary.metricsMeasured ? ` · ${r.summary.metricsInRange}/${r.summary.metricsMeasured} voice metrics in range` : ''}`, '');
    const shifts = toneShift(r);
    if (shifts.length) out.push(`Tone: ${shifts.join(', ')} vs the brand.`, '');
    if (r.findings.length) {
      out.push('| Severity | Rule | Line | Issue | Detail |', '|---|---|---|---|---|');
      for (const f of r.findings) out.push(`| ${f.severity} | ${f.id} | ${f.line || ''} | ${f.title} | ${esc(f.detail)} |`);
    } else out.push('On brand. No drift found.');
    if (r.hotspots?.length) {
      out.push('', '**Rewrite these first**', '');
      for (const h of r.hotspots) out.push(`- ${h.line ? `Line ${h.line}: ` : ''}${h.reasons.join('; ')}. _"${esc(h.excerpt)}"_`);
    }
    out.push('');
  }
  return out.join('\n');
}

// GitHub Actions workflow commands: findings show up inline on the pull request diff.
export function githubAnnotations(reports) {
  const list = Array.isArray(reports) ? reports : [reports];
  const enc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const prop = (s) => enc(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
  const out = [];
  for (const r of list) {
    if (!r.target || /^https?:|^-$/.test(r.target)) continue;
    for (const f of r.findings) {
      if (f.severity === 'info') continue;
      const level = f.severity === 'high' ? 'error' : f.severity === 'medium' ? 'warning' : 'notice';
      out.push(`::${level} file=${prop(r.target)},line=${f.line || 1},title=${prop(`onbrand ${f.id}: ${f.title}`)}::${enc(f.detail)}`);
    }
  }
  return out.join('\n');
}

const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// A self-contained HTML report to share with people who don't use a terminal.
export function checkHtml(reports, { kit } = {}) {
  const list = Array.isArray(reports) ? reports : [reports];
  const brand = kit?.brand || list[0]?.brand || 'Brand';
  const sevColor = { high: '#D9483B', medium: '#C98A12', low: '#3B6FD9', info: '#8A8178' };
  const verdictColor = (s) => (s >= 90 ? '#2F9E5B' : s >= 75 ? '#7A9E2F' : s >= 55 ? '#C98A12' : '#D9483B');
  const toneRows = (r) => Object.entries(r.tone || {}).map(([k, t]) => `
      <div class="tone"><span class="tl">${TONE[k].left}</span>
        <div class="track"><i class="b" style="left:${t.brand}%"></i><i class="d" style="left:${t.draft}%"></i></div>
        <span class="tr">${TONE[k].right}</span></div>`).join('');
  const cards = list.map((r) => `
    <section class="card">
      <header><div><div class="file">${h(r.target || 'draft')}${r.channel ? ` · ${h(r.channel)}` : ''}</div>
        <div class="meta">${r.facts.words} words · ${r.summary.metricsMeasured ? `${r.summary.metricsInRange}/${r.summary.metricsMeasured} voice metrics in range` : 'word and style rules only'}</div></div>
        <div class="score" style="--v:${verdictColor(r.score)}"><b>${r.score}</b><span>/100</span><em>${h(r.verdict)}</em></div></header>
      ${Object.keys(r.tone || {}).length ? `<div class="tones"><div class="legend"><i class="b"></i> brand <i class="d"></i> this draft</div>${toneRows(r)}</div>` : ''}
      ${r.findings.length ? `<table><thead><tr><th>Severity</th><th>Rule</th><th>Line</th><th>Issue</th></tr></thead><tbody>${r.findings.map((f) => `
        <tr><td><span class="sev" style="--s:${sevColor[f.severity]}">${f.severity}</span></td><td class="id">${f.id}</td><td>${f.line || ''}</td>
        <td><strong>${h(f.title)}</strong><span class="mid"> · ${f.id}</span><br>${h(f.detail)}${f.example ? `<div class="ex">“${h(f.example)}”</div>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="ok">On brand. No drift found.</p>'}
      ${r.hotspots?.length ? `<h3>Rewrite these first</h3><ol class="hot">${r.hotspots.map((x) => `<li><div>${x.line ? `<b>Line ${x.line}</b> · ` : ''}${h(x.reasons.join('; '))}</div><q>${h(x.excerpt)}</q></li>`).join('')}</ol>` : ''}
    </section>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(brand)} voice report</title>
<style>
:root{--bg:#F6F2EC;--card:#FFFFFF;--ink:#1A1512;--muted:#6C6259;--line:#E7E0D6;--acc:#E4683A}
@media (prefers-color-scheme:dark){:root{--bg:#14110F;--card:#1D1916;--ink:#F3EEE6;--muted:#A79D92;--line:#2E2722}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:980px;margin:0 auto;padding:40px 16px 64px}
h1{font-size:28px;margin:0 0 4px;letter-spacing:-.4px}.sub{color:var(--muted);margin:0 0 28px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px 24px;margin:0 0 18px;overflow-x:auto}
header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
.file{font:600 16px ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}.meta{color:var(--muted);font-size:13px}
.score{text-align:right;white-space:nowrap}.score b{font-size:40px;letter-spacing:-1px;color:var(--v)}.score span{color:var(--muted)}
.score em{display:block;font-style:normal;font-size:12px;font-weight:600;color:var(--v);text-transform:uppercase;letter-spacing:.5px}
.tones{margin:16px 0 6px}.legend{font-size:12px;color:var(--muted);margin-bottom:6px}
.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin:0 4px 0 10px;vertical-align:-1px}
.tone{display:grid;grid-template-columns:88px 1fr 88px;gap:10px;align-items:center;font-size:13px;color:var(--muted);margin:4px 0}.tr{text-align:right}
.track{position:relative;height:6px;background:var(--line);border-radius:3px}
.track i{position:absolute;top:50%;width:12px;height:12px;border-radius:50%;transform:translate(-50%,-50%)}
i.b{background:var(--muted)}i.d{background:var(--acc)}
table{width:100%;border-collapse:collapse;margin-top:14px;font-size:14px}th{text-align:left;color:var(--muted);font-weight:600;font-size:12px;border-bottom:1px solid var(--line);padding:6px 8px}
td{border-bottom:1px solid var(--line);padding:10px 8px;vertical-align:top}.id{font-family:ui-monospace,Menlo,monospace;color:var(--muted);white-space:nowrap}
.sev{display:inline-block;font-size:11px;font-weight:700;text-transform:uppercase;color:#fff;background:var(--s);border-radius:6px;padding:2px 7px}
.ex{color:var(--muted);font-style:italic;margin-top:4px}.ok{color:#2F9E5B;font-weight:600}
h3{font-size:15px;margin:18px 0 6px}.hot{margin:0;padding-left:20px}.hot li{margin:8px 0}.hot q{display:block;color:var(--muted);font-style:italic}
footer{color:var(--muted);font-size:12px;text-align:center;margin-top:24px}footer a{color:inherit}
.mid{display:none;color:var(--muted);font-family:ui-monospace,Menlo,monospace;font-size:12px}
@media (max-width:600px){.card{padding:18px 16px}th:nth-child(2),td:nth-child(2){display:none}.mid{display:inline}.tone{grid-template-columns:72px 1fr 72px}.score b{font-size:32px}}
</style></head><body><main>
<h1>${h(brand)} voice report</h1>
<p class="sub">${list.length} draft${list.length === 1 ? '' : 's'} · average ${Math.round(list.reduce((s, r) => s + r.score, 0) / (list.length || 1))}/100 · ${new Date().toISOString().slice(0, 10)}</p>
${cards}
<footer>Made with <a href="https://github.com/aijacob/onbrand">onbrand</a></footer>
</main></body></html>
`;
}

export function learnText(kit, files = []) {
  const lf = kit.learnedFrom;
  const out = [''];
  out.push(`${c.bold('onbrand')} ${files.length ? 'learned' : 'measured'} ${c.bold(kit.brand || 'your brand')}${c.dim(`  ·  ${lf.words.toLocaleString('en-US')} words, ${lf.sources.length} source${lf.sources.length === 1 ? '' : 's'}, confidence ${lf.confidence}`)}`);
  out.push('');
  for (const [k, t] of Object.entries(TONE)) {
    const v = kit.tone[k];
    out.push(`  ${t.left.padStart(9)} ${slider(v)} ${t.right.padEnd(10)} ${c.dim(v ?? 'n/a')}`);
  }
  out.push('');
  const m = kit.metrics;
  const bits = [];
  if (m.sentenceLength) bits.push(`${fmt(m.sentenceLength.mean)} words/sentence`);
  if (m.readingGrade) bits.push(`grade ${fmt(m.readingGrade.mean)}`);
  if (m.contractions) bits.push(`${fmt(m.contractions.mean)} contractions/100w`);
  if (m.youRate) bits.push(`"you" ${fmt(m.youRate.mean)}/100w`);
  if (bits.length) out.push(`  ${c.dim('Rhythm')}      ${bits.join('  ·  ')}`);
  const cv = Object.entries(kit.conventions).map(([k, v]) => `${k}: ${v}`);
  if (cv.length) out.push(`  ${c.dim('Conventions')} ${cv.join('  ·  ')}`);
  const terms = allTerms(kit);
  if (terms.length) out.push(`  ${c.dim('Terms')}       ${terms.slice(0, 10).join(', ')}${terms.length > 10 ? c.dim(` +${terms.length - 10} more`) : ''}`);
  if (kit.lexicon.signatureWords.length) out.push(`  ${c.dim('Signature')}   ${kit.lexicon.signatureWords.slice(0, 10).join(', ')}`);
  if (kit.lexicon.signaturePhrases.length) out.push(`  ${c.dim('Phrases')}     ${kit.lexicon.signaturePhrases.slice(0, 6).map((p) => `"${p}"`).join(', ')}`);
  if (!kit.brand) out.push(c.yellow('  ! Could not tell the brand name from the samples. Pass --brand "Name" so it is checked as a brand term.'));
  for (const n of kit.notes || []) out.push(c.yellow(`  ! ${n}`));
  if (lf.words < 300) out.push(c.red(`  ! Only ${lf.words} words. That is too little to learn a voice from. Add more samples.`));
  else if (lf.words < 1500) out.push(c.yellow(`  ! Only ${lf.words} words. Add more samples for a sharper fingerprint (1,500+ is good, 5,000+ is great).`));
  out.push('');
  if (files.length) {
    out.push(`  ${c.green('wrote')} ${files.join(', ')}`);
    out.push(c.dim('  Next: add traits, audience and examples to the kit, run `onbrand guide`, then `onbrand check draft.md`.'));
    out.push('');
  }
  return out.join('\n');
}

export function diffText(d) {
  const A = d.a.brand;
  const B = d.b.brand;
  const out = [''];
  out.push(`${c.bold('onbrand')} ${c.bold(A)} vs ${c.bold(B)}${d.similarity !== null ? `   ${c.bold(`${d.similarity}/100`)} ${c.dim('voice similarity')}` : ''}`);
  out.push('');
  const w = Math.max(A.length, B.length, 4);
  for (const [k, t] of Object.entries(d.tone)) {
    out.push(`  ${c.dim(`${TONE[k].left} ↔ ${TONE[k].right}`)}`);
    out.push(`    ${A.padEnd(w)} ${slider(t.a)} ${t.a}`);
    out.push(`    ${B.padEnd(w)} ${slider(t.b)} ${t.b}`);
  }
  const big = d.metrics.filter((m) => m.gap >= 1).slice(0, 6);
  if (big.length) {
    out.push('', `  ${c.bold('Biggest differences')}`);
    for (const m of big) out.push(`    ${m.label.padEnd(22)} ${A} ${fmt(m.a)}  ·  ${B} ${fmt(m.b)}  ${c.dim(`(${m.unit})`)}`);
  }
  if (d.conventions.length) {
    out.push('', `  ${c.bold('House style')}`);
    for (const x of d.conventions) out.push(`    ${x.key.padEnd(22)} ${A} ${x.a}  ·  ${B} ${x.b}`);
  }
  out.push('', `  ${c.bold('Words')}${d.vocabularyOverlap !== null ? c.dim(`  ${d.vocabularyOverlap}% overlap`) : ''}`);
  if (d.words.shared.length) out.push(`    ${c.dim('Both')}   ${d.words.shared.slice(0, 12).join(', ')}`);
  if (d.words.onlyA.length) out.push(`    ${c.dim(A.padEnd(6))} ${d.words.onlyA.slice(0, 12).join(', ')}`);
  if (d.words.onlyB.length) out.push(`    ${c.dim(B.padEnd(6))} ${d.words.onlyB.slice(0, 12).join(', ')}`);
  out.push('');
  return out.join('\n');
}

export function rulesText(rules) {
  return rules.map((r) => `${r.id.padEnd(7)} ${(r.sev || (r.key && METRICS[r.key].core ? 'up to high' : 'up to med')).padEnd(10)} ${CAT[r.cat].padEnd(12)} ${r.title}`).join('\n');
}

// The rules that fire most across many files: where a style guide or training would help most.
export function commonIssues(reports, limit = 5) {
  const counts = new Map();
  for (const r of reports) for (const f of r.findings) {
    if (f.severity === 'info') continue;
    const k = f.id;
    const e = counts.get(k) || { id: k, title: f.title, files: 0 };
    e.files++;
    counts.set(k, e);
  }
  return [...counts.values()].sort((a, b) => b.files - a.files || a.id.localeCompare(b.id)).slice(0, limit);
}

export function summaryText(reports, { quiet = false } = {}) {
  const out = [];
  if (quiet) {
    const w = Math.min(60, Math.max(...reports.map((r) => (r.target || '').length), 10));
    for (const r of [...reports].sort((a, b) => a.score - b.score)) {
      const s = `${String(r.score).padStart(3)}/100`;
      out.push(`${gradeColor(r.grade)(s)}  ${(r.target || 'draft').slice(-w).padEnd(w)}  ${c.dim(`${r.summary.high}h ${r.summary.medium}m ${r.summary.low}l${r.channel ? `  ${r.channel}` : ''}`)}`);
    }
  }
  const avg = Math.round(reports.reduce((s, r) => s + r.score, 0) / reports.length);
  const onBrand = reports.filter((r) => r.score >= 90).length;
  out.push('', c.bold(`${reports.length} draft${reports.length === 1 ? '' : 's'} · average ${avg}/100 · lowest ${Math.min(...reports.map((r) => r.score))} · ${onBrand} on brand`));
  const common = commonIssues(reports);
  if (common.length) {
    out.push(c.dim('Most common issues:'));
    for (const x of common) out.push(`  ${c.dim(x.id)}  ${x.title} ${c.dim(`(${x.files} file${x.files === 1 ? '' : 's'})`)}`);
  }
  out.push('');
  return out.join('\n');
}

// SARIF 2.1.0 for GitHub code scanning and other review tools.
export function checkSarif(reports, { version = '' } = {}, rules = []) {
  const list = Array.isArray(reports) ? reports : [reports];
  const level = { high: 'error', medium: 'warning', low: 'note', info: 'note' };
  return JSON.stringify({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'onbrand',
          version,
          informationUri: 'https://github.com/aijacob/onbrand',
          rules: rules.map((r) => ({
            id: r.id,
            name: r.id.replace(/-/g, ''),
            shortDescription: { text: r.title },
            helpUri: 'https://github.com/aijacob/onbrand/blob/main/references/rules.md',
            properties: { category: CAT[r.cat] },
          })),
        },
      },
      results: list.flatMap((r) => r.findings.map((f) => ({
        ruleId: f.id,
        level: level[f.severity],
        message: { text: `${f.title}. ${f.detail}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: String(r.target || 'draft').replace(/\\/g, '/') }, region: { startLine: f.line || 1 } } }],
        properties: { severity: f.severity, score: r.score },
      }))),
    }],
  }, null, 2);
}
