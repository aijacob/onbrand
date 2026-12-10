// Turns URLs, HTML, Markdown and plain text into clean prose: paragraphs and headings.
// Zero dependencies. Tuned for marketing pages: navigation, footers, cookie bars,
// scripts and repeated template blocks are dropped so they never count as "voice".

import { readFile, readdir, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 onbrand';
const TEXT_EXT = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm', '.docx', '.pptx']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'vendor', 'coverage']);

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  ndash: '–', mdash: '—', hellip: '…', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', times: '×',
  laquo: '«', raquo: '»', shy: '', zwj: '', zwnj: '',
};

export function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch { return ''; }
    }
    const v = ENTITIES[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

// Remove every <tag>...</tag> block for the given names, nesting-aware.
function dropBlocks(html, tags) {
  let out = html;
  for (const tag of tags) {
    const open = new RegExp(`<${tag}\\b[^>]*>`, 'i');
    let guard = 0;
    while (guard++ < 500) {
      const m = open.exec(out);
      if (!m) break;
      const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
      re.lastIndex = m.index + m[0].length;
      let depth = 1;
      let end = out.length;
      let t;
      while ((t = re.exec(out))) {
        depth += t[1] ? -1 : 1;
        if (depth === 0) { end = re.lastIndex; break; }
      }
      out = out.slice(0, m.index) + '\n\n' + out.slice(end);
    }
  }
  return out;
}

// Elements whose class or id marks them as chrome, not copy.
const CHROME = /\b(cookie|consent|gdpr|navbar|nav-menu|menu-item|breadcrumb|skip-link|screen-reader|sr-only|visually-hidden|popup|modal|newsletter-form|share-buttons|social-icons)\b/i;

function dropChrome(html) {
  // Remove whole elements (with everything nested inside) whose class or id marks them as chrome.
  let out = html;
  const open = /<(div|section|aside|ul|ol|span|p|dialog)\b([^>]*)>/gi;
  let guard = 0;
  let from = 0;
  while (guard++ < 2000) {
    open.lastIndex = from;
    const m = open.exec(out);
    if (!m) break;
    const attrs = m[2];
    let flagged = false;
    const cls = /(?:class|id)\s*=\s*["']([^"']*)["']/gi;
    let c;
    while ((c = cls.exec(attrs))) if (CHROME.test(c[1])) flagged = true;
    if (!flagged || /\/\s*$/.test(attrs)) { from = m.index + m[0].length; continue; }
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = m.index + m[0].length;
    let depth = 1;
    let end = out.length;
    let t;
    while ((t = re.exec(out))) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) { end = re.lastIndex; break; }
    }
    out = `${out.slice(0, m.index)}\n\n${out.slice(end)}`;
    from = m.index;
  }
  return out;
}

export function htmlToProse(html) {
  const strict = htmlPass(html, ['nav', 'footer', 'header', 'form', 'button']);
  const words = strict.paragraphs.join(' ').split(/\s+/).length;
  // Some themes put the whole hero inside <header>. If the strict pass leaves almost nothing, keep it.
  return words < 60 ? htmlPass(html, ['nav', 'footer', 'form', 'button']) : strict;
}

function htmlPass(html, drop) {
  let s = String(html).replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<(script|style|noscript|template|svg|iframe|canvas|select|textarea|code|pre)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  s = s.replace(/<head\b[\s\S]*?<\/head\s*>/i, ' ');
  s = dropBlocks(s, drop);
  s = dropChrome(s);
  const headings = [];
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (m, lvl, inner) => {
    const t = clean(inner.replace(/<[^>]+>/g, ' '));
    if (t) headings.push(t);
    return `\n\n${t}\n\n`;
  });
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/?(p|div|section|article|main|aside|li|ul|ol|blockquote|figure|figcaption|table|tr|td|th|dd|dt|dl|summary|details)\b[^>]*>/gi, '\n\n');
  s = s.replace(/<[^>]+>/g, ' ');
  const paragraphs = s.split(/\n\s*\n+/).map(clean).filter(Boolean);
  const set = new Set(headings);
  return finish(paragraphs.filter((p) => !set.has(p)), headings, { chrome: true });
}

export function markdownToProse(md) {
  let s = String(md).replace(/\r\n?/g, '\n');
  s = s.replace(/^---\n[\s\S]*?\n---\n/, '');
  s = s.replace(/```[\s\S]*?```/g, '\n\n').replace(/~~~[\s\S]*?~~~/g, '\n\n');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  if (/<(p|div|h[1-6]|section)\b/i.test(s)) {
    // MDX or Markdown with embedded HTML blocks: take the HTML route for those blocks.
    s = s.replace(/<(p|div|section|span|a|strong|em|b|i)\b[^>]*>/gi, '').replace(/<\/(p|div|section|span|a|strong|em|b|i)>/gi, '\n\n');
  }
  const headings = [];
  const paragraphs = [];
  let buf = [];
  const flush = () => {
    if (buf.length) paragraphs.push(clean(buf.join(' ')));
    buf = [];
  };
  for (let line of s.split('\n')) {
    // Setext headings: a single text line underlined with === or ---
    if (/^\s{0,3}(=+|-+)\s*$/.test(line) && buf.length === 1 && !/^\s*$/.test(buf[0])) {
      const t = clean(inline(buf[0]));
      buf = [];
      if (t) headings.push(t);
      continue;
    }
    if (/^\s*(\|.*\||[-*_](\s*[-*_]){2,}\s*$)/.test(line)) { flush(); continue; }
    if (/^\s*(import\s+[\w{*].*\sfrom\s|import\s+['"]|export\s+(default\s|const\s|let\s|function\s|\{))/.test(line)) { flush(); continue; }
    const h = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*(?:\{[#.][^}]*\})?\s*$/.exec(line);
    if (h) { flush(); const t = clean(inline(h[1])); if (t) headings.push(t); continue; }
    const li = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) { flush(); buf.push(inline(li[1])); flush(); continue; }
    line = line.replace(/^\s*>\s?/, '');
    if (!line.trim()) { flush(); continue; }
    buf.push(inline(line));
  }
  flush();
  return finish(paragraphs.filter(Boolean), headings);
}

function inline(s) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,!?:;]|$)/g, '$1$2')
    .replace(/<[^>]+>/g, ' ');
}

export function textToProse(text) {
  const paragraphs = String(text).replace(/\r\n?/g, '\n').split(/\n\s*\n+/).map(clean).filter(Boolean);
  return finish(paragraphs, []);
}

function clean(s) {
  return decode(s)
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, ' ') // markup that was escaped in the page source
    .replace(/[​-‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// JSON blobs, CSS and template code that some page builders leave in visible text.
const looksLikeCode = (p) => {
  const sym = (p.match(/[{}<>=;"\\[\]|]/g) || []).length;
  return sym / p.length > 0.06 || /\b(href|class|style|function|var|const)\s*[=:(]/.test(p) || /^\s*[[{]/.test(p);
};

// Drop template repeats everywhere; on web pages also drop UI fragments ("Learn more", "Menu", "© 2026").
// Markdown and text keep short lines: a three-word headline or CTA is copy worth checking.
function finish(paragraphs, headings, { chrome = false } = {}) {
  const seen = new Set();
  const out = [];
  for (const p of paragraphs) {
    const words = p.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (!words.length) continue;
    if (chrome) {
      const sentenceLike = /[.!?…:]["'”’)]?$/.test(p) || words.length >= 8;
      if (words.length < 4 && !sentenceLike) continue;
      if (/^(©|copyright|all rights reserved|privacy policy|terms)/i.test(p)) continue;
      if (looksLikeCode(p)) continue;
    }
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return { paragraphs: out, headings: [...new Set(headings)] };
}

export function proseFrom(content, kind) {
  if (kind === 'html') return htmlToProse(content);
  if (kind === 'md') return markdownToProse(content);
  if (kind === 'txt') return textToProse(content);
  // sniff
  if (/<(html|body|p|div|h1|section)\b/i.test(content)) return htmlToProse(content);
  if (/^\s{0,3}#{1,6}\s|\]\(|\*\*/m.test(content)) return markdownToProse(content);
  return textToProse(content);
}

function kindOf(path) {
  const e = extname(path).toLowerCase();
  if (e === '.docx' || e === '.pptx') return e.slice(1);
  if (e === '.html' || e === '.htm') return 'html';
  if (e === '.md' || e === '.mdx' || e === '.markdown') return 'md';
  if (e === '.txt') return 'txt';
  return '';
}

async function fetchText(url, timeout = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' }, redirect: 'follow', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    return { body: await res.text(), url: res.url || url, type };
  } finally {
    clearTimeout(t);
  }
}

function sameSiteLinks(html, base) {
  const out = new Set();
  const b = new URL(base);
  const re = /<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    try {
      const u = new URL(decode(m[1]), b);
      if (u.host.replace(/^www\./, '') !== b.host.replace(/^www\./, '') || !/^https?:$/.test(u.protocol)) continue;
      if (/\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|mp3|css|js|xml|json|ico)$/i.test(u.pathname)) continue;
      if (/(wp-admin|wp-login|cart|checkout|account|login|signin|signup|feed|tag\/|author\/|privacy|terms|cookie)/i.test(u.pathname)) continue;
      u.hash = '';
      u.search = '';
      out.add(u.href);
    } catch { /* bad href */ }
  }
  return [...out];
}

// og:site_name, or the brand half of "Page title | Brand".
export function siteName(html) {
  const og = /<meta[^>]+property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i.exec(html)
    || /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:site_name["']/i.exec(html);
  if (og) return decode(og[1]).split(/\s[|–—·-]\s|\s:\s/)[0].trim();
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!t) return '';
  const parts = decode(t[1]).split(/\s[|–—·-]\s|\s:\s/).map((x) => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

async function walk(dir, files = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.') continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await walk(p, files); }
    else if (TEXT_EXT.has(extname(entry.name).toLowerCase())) files.push(p);
    if (files.length >= 500) break;
  }
  return files;
}

// Load one or more sources. Returns [{ source, paragraphs, headings }].
// Refuse images, archives and other binaries instead of learning noise from them.
async function readText(f) {
  const buf = await readFile(f).catch((e) => { throw new Error(e.code === 'ENOENT' ? `${f} not found` : e.message); });
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    const le = Buffer.from(buf.subarray(2));
    for (let i = 0; i + 1 < le.length; i += 2) { const a = le[i]; le[i] = le[i + 1]; le[i + 1] = a; }
    return le.toString('utf16le');
  }
  if (buf.subarray(0, 8000).includes(0)) throw new Error(`${f} is not a text, Markdown, HTML, Word or PowerPoint file`);
  return buf.toString('utf8');
}

async function readProse(f) {
  const kind = kindOf(f);
  if (kind === 'docx' || kind === 'pptx') {
    const { docxToProse, pptxToProse } = await import('./office.js');
    const raw = (kind === 'docx' ? docxToProse : pptxToProse)(await readFile(f));
    return finish(raw.paragraphs, raw.headings);
  }
  return proseFrom(await readText(f), kind);
}

export async function loadSources(targets, { crawl = 0, onProgress, exclude } = {}) {
  const skip = exclude ? (exclude instanceof RegExp ? exclude : new RegExp(exclude, 'i')) : null;
  const docs = [];
  for (const target of targets) {
    if (/^https?:\/\//i.test(target)) {
      const queue = [target];
      const seen = new Set();
      const limit = Math.max(1, crawl || 1);
      let fetched = 0;
      while (queue.length && fetched < limit) {
        const url = queue.shift();
        if (seen.has(url) || (skip && url !== target && skip.test(url))) continue;
        seen.add(url);
        try {
          fetched++;
          const { body, url: final, type } = await fetchText(url);
          if (final !== url && seen.has(final)) continue;
          seen.add(final);
          const kind = /html/.test(type) ? 'html' : /markdown/.test(type) ? 'md' : '';
          const prose = proseFrom(body, kind);
          if (prose.paragraphs.length) docs.push({ source: final, siteName: kind === 'html' ? siteName(body) : '', ...prose });
          onProgress?.(final);
          if (crawl > 1 && kind === 'html') for (const l of sameSiteLinks(body, final)) if (!seen.has(l)) queue.push(l);
        } catch (e) {
          if (url === target) throw new Error(`could not fetch ${url}: ${e.message}`);
          onProgress?.(`skipped ${url} (${e.message})`);
        }
      }
    } else if (target === '-') {
      const chunks = [];
      for await (const ch of process.stdin) chunks.push(ch);
      docs.push({ source: 'stdin', ...proseFrom(Buffer.concat(chunks).toString('utf8')) });
    } else {
      const st = await stat(target).catch(() => { throw new Error(`${target} not found`); });
      const files = (st.isDirectory() ? await walk(target) : [target]).filter((f) => !skip || f === target || !skip.test(f));
      for (const f of files) {
        let prose;
        try {
          prose = await readProse(f);
        } catch (e) {
          if (!st.isDirectory()) throw e;
          onProgress?.(`skipped ${f} (${e.message})`);
          continue;
        }
        if (prose.paragraphs.length || prose.headings.length) docs.push({ source: f, ...prose });
      }
    }
  }
  return docs;
}

export async function loadRaw(target) {
  if (/^https?:\/\//i.test(target)) {
    const { body, type } = await fetchText(target);
    return { content: body, kind: /html/.test(type) ? 'html' : '' };
  }
  if (target === '-') {
    const chunks = [];
    for await (const ch of process.stdin) chunks.push(ch);
    return { content: Buffer.concat(chunks).toString('utf8'), kind: '' };
  }
  const kind = kindOf(target);
  if (kind === 'docx' || kind === 'pptx') {
    const { docxToProse, pptxToProse, officeToMarkdown } = await import('./office.js');
    const raw = (kind === 'docx' ? docxToProse : pptxToProse)(await readFile(target));
    return { content: officeToMarkdown(raw), kind: 'md', office: kind };
  }
  return { content: await readText(target), kind };
}
