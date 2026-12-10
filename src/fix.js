// Safe, mechanical fixes only: brand term casing, spelling variant and preferred words.
// Anything that needs judgment (tone, rhythm, cliches) is left for a human or the skill.

import { respell, COMMON, STOP } from './lexicon.js';
import { allTerms } from './kit.js';
import { termRegex, matchCase } from './check.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function fixText(text, kit, changes) {
  let out = text;
  for (const term of [...allTerms(kit)].sort((a, b) => b.length - a.length)) {
    const plainWord = COMMON.has(term.toLowerCase()) || STOP.has(term.toLowerCase());
    out = out.replace(termRegex(term), (m) => {
      if (m === term || (plainWord && m === m.toLowerCase())) return m;
      changes.push(`${m} → ${term}`);
      return term;
    });
  }
  const conv = kit.conventions || {};
  if (['uk', 'us', 'uk-ize'].includes(conv.spelling)) {
    out = out.replace(/[\p{L}][\p{L}'’-]*/gu, (w, at, all) => {
      // Leave capitalised words mid-sentence alone: they are names ("Lincoln Center").
      const before = all.slice(Math.max(0, at - 3), at);
      const sentenceStart = at === 0 || /(^|[.!?:]\s+|\n\s*|^[#>*\-\s]+)$/.test(all.slice(Math.max(0, at - 6), at));
      if (/^\p{Lu}/u.test(w) && w !== w.toUpperCase() && !sentenceStart && before) return w;
      const to = respell(w, conv.spelling);
      if (!to) return w;
      const fixed = matchCase(w, to);
      changes.push(`${w} → ${fixed}`);
      return fixed;
    });
  }
  for (const [use, instead] of Object.entries(kit.lexicon.prefer || {})) {
    for (const w of [].concat(instead)) {
      out = out.replace(new RegExp(`\\b${escapeRe(w)}\\b`, 'gi'), (m) => {
        const fixed = matchCase(m, use);
        changes.push(`${m} → ${fixed}`);
        return fixed;
      });
    }
  }
  return out;
}

// For HTML, only touch text between tags, never attributes, scripts or styles.
// Regions wrapped in <!-- onbrand-off --> ... <!-- onbrand-on --> are left exactly as they are.
export function fix(content, kit, kind = '') {
  const changes = [];
  const regions = String(content).split(/(<!--\s*onbrand-(?:off|disable)\s*-->[\s\S]*?(?:<!--\s*onbrand-(?:on|enable)\s*-->|$))/);
  const isHtml = kind === 'html' || (kind !== 'md' && kind !== 'txt' && /<(p|div|h[1-6]|section|span)\b/i.test(content));
  const out = regions.map((r, j) => {
    if (j % 2 === 1) return r;
    if (isHtml) {
      const parts = r.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)/i);
      return parts.map((p, i) => (i % 2 === 1 ? p : fixText(p, kit, changes))).join('');
    }
    // Markdown and text: leave front matter, fenced code, inline code, comments and link targets alone.
    const parts = r.split(/(^---\n[\s\S]*?\n---\n|```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|<!--[\s\S]*?-->|<[^>\n]+>|\]\([^)]*\)|https?:\/\/\S+)/);
    return parts.map((p, i) => (i % 2 === 1 ? p : fixText(p, kit, changes))).join('');
  }).join('');
  return { content: out, changes };
}
