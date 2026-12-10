// Reads text from .docx and .pptx files with no dependencies: a tiny ZIP reader
// (stored and deflated entries, via node:zlib) and a light XML walk.

import { inflateRawSync } from 'node:zlib';
import { decode } from './extract.js';

function readZip(buf) {
  // End of central directory record: scan back from the end (comment can be up to 64 KB).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a valid .docx/.pptx file (no ZIP directory found)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    entries.set(name, { method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    names: [...entries.keys()],
    read(name) {
      const e = entries.get(name);
      if (!e) return null;
      const lp = e.local;
      const start = lp + 30 + buf.readUInt16LE(lp + 26) + buf.readUInt16LE(lp + 28);
      const data = buf.subarray(start, start + e.size);
      if (e.method === 0) return data.toString('utf8');
      if (e.method === 8) return inflateRawSync(data).toString('utf8');
      throw new Error(`unsupported compression in ${name}`);
    },
  };
}

const text = (xml, tag) => {
  const out = [];
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>|<(?:w:tab|w:br|a:br)\\b[^>]*/>`, 'g');
  let m;
  while ((m = re.exec(xml))) out.push(m[1] === undefined ? ' ' : decode(m[1]));
  return out.join('').replace(/\s+/g, ' ').trim();
};

export function docxToProse(buf) {
  const zip = readZip(buf);
  const xml = zip.read('word/document.xml');
  if (!xml) throw new Error('no word/document.xml in this .docx');
  const paragraphs = [];
  const headings = [];
  for (const p of xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || []) {
    const t = text(p, 'w:t');
    if (!t) continue;
    const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] || '';
    if (/^(heading|title|subtitle)/i.test(style) || /^Heading\d/.test(style)) headings.push(t);
    else paragraphs.push(t);
  }
  return { paragraphs, headings };
}

export function pptxToProse(buf) {
  const zip = readZip(buf);
  const slides = zip.names
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  const paragraphs = [];
  const headings = [];
  for (const name of slides) {
    const xml = zip.read(name);
    // Titles first, then every other paragraph on the slide: text boxes, grouped shapes and tables.
    const titles = new Set();
    for (const sp of xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []) {
      if (!/<p:ph [^>]*type="(title|ctrTitle)"/.test(sp)) continue;
      const t = (sp.match(/<a:p>[\s\S]*?<\/a:p>/g) || []).map((p) => text(p, 'a:t')).filter(Boolean).join(' ');
      if (t) { headings.push(t); titles.add(t); }
    }
    for (const p of xml.match(/<a:p>[\s\S]*?<\/a:p>/g) || []) {
      const t = text(p, 'a:t');
      if (t && !titles.has(t) && ![...titles].some((x) => x.includes(t))) paragraphs.push(t);
    }
    const notes = zip.read(name.replace('slides/slide', 'notesSlides/notesSlide'));
    if (notes) for (const p of notes.match(/<a:p>[\s\S]*?<\/a:p>/g) || []) { const t = text(p, 'a:t'); if (t && !/^\d+$/.test(t)) paragraphs.push(t); }
  }
  return { paragraphs, headings };
}

// Office files as Markdown, so check() and line numbers work on them like any draft.
export function officeToMarkdown(prose) {
  return [...prose.headings.map((h) => `## ${h}`), ...prose.paragraphs].join('\n\n');
}
