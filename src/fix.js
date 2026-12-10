// Safe, mechanical fixes only: brand term casing, spelling variant and preferred words.
// Anything that needs judgment (tone, rhythm, cliches) is left for a human or the skill.

import { SPELLING_UK, SPELLING_US, COMMON, STOP } from './lexicon.js';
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
  if (conv.spelling === 'uk' || conv.spelling === 'us') {
    out = out.replace(/[\p{L}][\p{L}'’-]*/gu, (w) => {
      const lw = w.toLowerCase();
      let to = null;
      if (conv.spelling === 'uk' && SPELLING_US.has(lw)) to = SPELLING_US.get(lw).uk;
      if (conv.spelling === 'us' && SPELLING_UK.has(lw)) to = SPELLING_UK.get(lw).us;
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
export function fix(content, kit, kind = '') {
  const changes = [];
  if (kind === 'html' || /<(p|div|h[1-6]|section|span)\b/i.test(content)) {
    const parts = content.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]+>)/i);
    const out = parts.map((p, i) => (i % 2 === 1 ? p : fixText(p, kit, changes))).join('');
    return { content: out, changes };
  }
  // Markdown and text: leave fenced code, inline code and link targets alone.
  const parts = content.split(/(```[\s\S]*?```|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+)/);
  const out = parts.map((p, i) => (i % 2 === 1 ? p : fixText(p, kit, changes))).join('');
  return { content: out, changes };
}
