// Compare two voice kits: your brand against a competitor, or this year's copy against last year's.

import { METRICS, TONE } from './fingerprint.js';
import { allTerms } from './kit.js';

const fmt = (x) => (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10);

export function diff(a, b) {
  const tone = {};
  for (const k of Object.keys(TONE)) {
    const x = a.tone?.[k];
    const y = b.tone?.[k];
    if (x === null || x === undefined || y === null || y === undefined) continue;
    tone[k] = { a: x, b: y, delta: y - x };
  }
  const metrics = [];
  for (const k of Object.keys(METRICS)) {
    const x = a.metrics?.[k];
    const y = b.metrics?.[k];
    if (!x || !y) continue;
    const spread = Math.max(x.sd, y.sd, METRICS[k].floor);
    metrics.push({ key: k, label: METRICS[k].label, unit: METRICS[k].unit, a: x.mean, b: y.mean, gap: Math.round((Math.abs(y.mean - x.mean) / spread) * 10) / 10 });
  }
  metrics.sort((p, q) => q.gap - p.gap);
  const conventions = [];
  for (const k of new Set([...Object.keys(a.conventions || {}), ...Object.keys(b.conventions || {})])) {
    const x = a.conventions?.[k];
    const y = b.conventions?.[k];
    if (x !== y) conventions.push({ key: k, a: x ?? 'not set', b: y ?? 'not set' });
  }
  const setOf = (k) => new Set((k.lexicon?.signatureWords || []).map((w) => w.toLowerCase()));
  const sa = setOf(a);
  const sb = setOf(b);
  const words = {
    shared: [...sa].filter((w) => sb.has(w)),
    onlyA: [...sa].filter((w) => !sb.has(w)),
    onlyB: [...sb].filter((w) => !sa.has(w)),
  };
  const overlap = sa.size && sb.size ? Math.round((words.shared.length / Math.min(sa.size, sb.size)) * 100) : null;
  // Similarity: 100 when every metric is within one spread and conventions match.
  const metricSim = metrics.length ? metrics.reduce((s, m) => s + Math.max(0, 1 - m.gap / 3), 0) / metrics.length : null;
  const convKeys = new Set([...Object.keys(a.conventions || {}), ...Object.keys(b.conventions || {})]);
  const convSim = convKeys.size ? 1 - conventions.length / convKeys.size : null;
  const parts = [metricSim, convSim].filter((x) => x !== null);
  const similarity = parts.length ? Math.round((parts.reduce((s, x) => s + x, 0) / parts.length) * 100) : null;
  return {
    a: { brand: a.brand || 'A', words: a.learnedFrom?.words || 0 },
    b: { brand: b.brand || 'B', words: b.learnedFrom?.words || 0 },
    similarity,
    tone,
    metrics,
    conventions,
    words,
    vocabularyOverlap: overlap,
    terms: { a: allTerms(a).slice(0, 12), b: allTerms(b).slice(0, 12) },
  };
}

export function diffMarkdown(d) {
  const A = d.a.brand;
  const B = d.b.brand;
  const o = [`# ${A} vs ${B}`, ''];
  if (d.similarity !== null) o.push(`**Voice similarity: ${d.similarity}/100.** ${d.similarity >= 80 ? 'These sound alike. Differentiation will have to come from what you say, not how.' : d.similarity >= 55 ? 'Related voices with clear differences.' : 'Distinct voices.'}`, '');
  if (Object.keys(d.tone).length) {
    o.push('## Tone', '', `| | ${A} | ${B} | |`, '|---|---|---|---|');
    for (const [k, t] of Object.entries(d.tone)) {
      const side = Math.abs(t.delta) < 5 ? 'about the same' : `${B} leans ${(t.delta > 0 ? TONE[k].right : TONE[k].left).toLowerCase()} by ${Math.abs(t.delta)}`;
      o.push(`| ${TONE[k].left} ↔ ${TONE[k].right} | ${t.a} | ${t.b} | ${side} |`);
    }
    o.push('');
  }
  if (d.metrics.length) {
    o.push('## Biggest differences', '', `| Metric | ${A} | ${B} | Gap |`, '|---|---|---|---|');
    for (const m of d.metrics.filter((x) => x.gap >= 1).slice(0, 8)) o.push(`| ${m.label} (${m.unit}) | ${fmt(m.a)} | ${fmt(m.b)} | ${m.gap} spread${m.gap === 1 ? '' : 's'} |`);
    if (!d.metrics.some((x) => x.gap >= 1)) o.push('| No metric differs by more than one spread | | | |');
    o.push('');
  }
  if (d.conventions.length) {
    o.push('## House style', '', `| Convention | ${A} | ${B} |`, '|---|---|---|');
    for (const c of d.conventions) o.push(`| ${c.key} | ${c.a} | ${c.b} |`);
    o.push('');
  }
  o.push('## Words', '');
  if (d.vocabularyOverlap !== null) o.push(`Signature vocabulary overlap: ${d.vocabularyOverlap}%.`, '');
  if (d.words.shared.length) o.push(`- **Both say:** ${d.words.shared.join(', ')}`);
  if (d.words.onlyA.length) o.push(`- **Only ${A}:** ${d.words.onlyA.join(', ')}`);
  if (d.words.onlyB.length) o.push(`- **Only ${B}:** ${d.words.onlyB.join(', ')}`);
  o.push('');
  return o.join('\n');
}
