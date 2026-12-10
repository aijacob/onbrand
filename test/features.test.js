import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  learn, checkText, fix, guide, prompt, proseFrom, measure, normalizeKit, diff, diffMarkdown, loadSources, checkTarget,
} from '../src/index.js';
import { headingCase, properNouns, learnConventions, misspelled } from '../src/conventions.js';
import { learnTerms } from '../src/vocab.js';
import { githubAnnotations, checkHtml, checkMarkdown } from '../src/report.js';
import { zip } from './zip.js';

const run = promisify(execFile);
const here = (p) => new URL(p, import.meta.url).pathname;
const bin = here('../bin/onbrand.js');
const kit = await learn(here('./fixtures/fernwood'), { brand: 'Fernwood' });
const tmp = () => mkdtemp(join(tmpdir(), 'onbrand-'));
const ids = (r) => r.findings.map((f) => f.id);

// ---------- bug fixes ----------

test('©, ® and ™ are not emoji; real emoji are', () => {
  const r = checkText('Fernwood™ coffee © 2026. Roasted ↔ brewed. Night Shift® is back.', kit);
  assert.ok(!ids(r).includes('OB-C06'));
  assert.ok(ids(checkText('Night Shift is back ☕ and so is the Roastery Club.', kit)).includes('OB-C06'));
  assert.ok(ids(checkText('We love it ❤️ a lot, honestly we do.', kit)).includes('OB-C06'));
});

test('sentence-case headings with brand names are not mistaken for title case', () => {
  const proper = properNouns([], ['Night Shift', 'Roastery Club']);
  assert.equal(headingCase('Start with Night Shift today', proper), 'sentence');
  assert.equal(headingCase('Join the Roastery Club this month', proper), 'sentence');
  assert.equal(headingCase('How To Brew Better Coffee', proper), 'title');
  const r = checkText('## Why join the Roastery Club now\n\nYou get every new coffee first, and 10% off anything else you add.', kit, { kind: 'md' });
  assert.ok(!ids(r).includes('OB-C03'));
});

test('"US" the country is not counted as "us"', () => {
  assert.equal(measure(['They ship to the US and the UK every day from here.']).values.weRate, 0);
});

test('Markdown: setext headings, MDX imports, prose starting with "export"', () => {
  const p = proseFrom('import Hero from "./Hero"\nexport const meta = {}\n\nBig title\n=========\n\nexport your data in one click and keep going.\n\nSmaller title\n-------------\n\nMore copy that matters here, really.', 'md');
  assert.deepEqual(p.headings, ['Big title', 'Smaller title']);
  assert.deepEqual(p.paragraphs, ['export your data in one click and keep going.', 'More copy that matters here, really.']);
});

test('HTML: nested cookie and menu blocks are removed whole', () => {
  const p = proseFrom('<div class="cookie-notice"><div><p>We use cookies on this site.</p></div><p>Accept them all please now.</p></div><main><p>The real copy lives right here in main.</p></main>', 'html');
  assert.deepEqual(p.paragraphs, ['The real copy lives right here in main.']);
});

test('re-learning keeps the brand as a term and honours notTerms', async () => {
  const k = await learn(here('./fixtures/fernwood'), { previous: { brand: 'Fernwood', lexicon: { notTerms: ['Mara', 'Priya'] } } });
  assert.equal(k.lexicon.terms[0], 'Fernwood');
  assert.ok(!k.lexicon.terms.includes('Mara'));
  assert.deepEqual(k.lexicon.notTerms, ['Mara', 'Priya']);
});

test('AM, PM and FAQ are not brand acronyms; real ones are', () => {
  const t = learnTerms(['Open from 9 AM to 9 PM. Read the FAQ first.', 'Our STEM classes run at 5 PM. STEM is the core.'], []).terms;
  assert.ok(!t.includes('PM') && !t.includes('AM') && !t.includes('FAQ'));
  assert.ok(t.includes('STEM'));
});

test('Oxford spelling: British with -ize', () => {
  const c = learnConventions(['We organize every colour and favour, and we realize you prioritize flavour above all.'], []).conventions;
  assert.equal(c.spelling, 'uk-ize');
  const wrong = misspelled('We organise the color, then analyze the flavour.', 'uk-ize').map((m) => m.to);
  assert.deepEqual(wrong, ['organize', 'colour', 'analyse']);
  const k = normalizeKit({ ...kit, conventions: { ...kit.conventions, spelling: 'uk-ize' } });
  assert.equal(fix('We organise the color.', k).content, 'We organize the colour.');
});

// ---------- features ----------

test('findings carry line numbers', async () => {
  const r = await checkTarget(here('./fixtures/drafts/off-brand.md'), kit);
  const l01 = r.findings.find((f) => f.id === 'OB-L01');
  assert.equal(l01.line, 5);
  assert.equal(r.findings.find((f) => f.id === 'OB-C03').line, 1);
  assert.ok(r.findings.filter((f) => f.line).length >= 8);
});

test('hotspots point at the worst paragraphs', async () => {
  const r = await checkTarget(here('./fixtures/drafts/off-brand.md'), kit);
  assert.equal(r.hotspots.length, 3);
  assert.ok(r.hotspots[0].reasons.length >= 1 && r.hotspots[0].reasons.length <= 3);
  assert.ok(r.hotspots.every((h) => h.line > 1));
  const good = await checkTarget(here('./fixtures/drafts/on-brand.md'), kit);
  assert.equal(good.hotspots.length, 0);
});

test('inline controls: onbrand-off regions and onbrand-ignore', () => {
  const draft = 'We roast on Monday and post the same day.\n\n<!-- onbrand-off -->\n> "Best coffee ever!!! Unlock your mornings!" A happy customer\n<!-- onbrand-on -->\n\nThe roast date is on the bag.';
  const r = checkText(draft, kit, { kind: 'md' });
  assert.ok(!ids(r).includes('OB-C05'));
  assert.ok(!ids(r).includes('OB-L04'));
  const r2 = checkText('<!-- onbrand-ignore OB-C05 -->\nIt is back! Come and taste it.', kit, { kind: 'md' });
  assert.ok(!ids(r2).includes('OB-C05'));
  const f = fix('the slowdrip\n<!-- onbrand-off -->\nthe slowdrip\n<!-- onbrand-on -->\nthe slowdrip', kit);
  assert.equal(f.content.match(/SlowDrip/g).length, 2);
});

test('channels: profiles, overrides and platform limits', () => {
  const k = normalizeKit({ ...kit, channels: { Instagram: { guide: 'One idea per post.', conventions: { emoji: 'allow' } }, Email: 'Chattier.' } });
  const caption = 'New from the roastery ☕ Night Shift is back on the shop.';
  assert.ok(ids(checkText(caption, k)).includes('OB-C06'));
  const r = checkText(caption, k, { channel: 'instagram' });
  assert.ok(!ids(r).includes('OB-C06'));
  const longCaption = `${'Night Shift is back on the shop and it tastes like chocolate and toasted hazelnut. '.repeat(5)}☕ ☕`;
  assert.ok(!ids(checkText(longCaption, k, { channel: 'instagram' })).includes('OB-M16'), 'allowed emoji are not then scored as drift');
  assert.equal(r.channel, 'Instagram');
  const long = 'We roast small batches. '.repeat(15);
  const x = checkText(long, k, { channel: 'twitter' });
  assert.ok(ids(x).includes('OB-X02'));
  assert.throws(() => checkText('Hi there.', k, { channel: 'fax' }), /no channel "fax"/);
  assert.match(guide(k), /\| Instagram \| One idea per post\. Emoji are fine\. \|/);
  assert.match(prompt(k), /By channel:\n- Instagram: One idea per post/);
});

test('diff compares two voices', async () => {
  const other = normalizeKit((await import('../src/kit.js')).presetKit('professional', 'Halden'));
  const d = diff(kit, other);
  assert.ok(d.similarity < 70);
  assert.ok(d.tone.formality.delta > 20);
  assert.ok(d.metrics[0].gap > 1);
  assert.match(diffMarkdown(d), /# Fernwood vs Halden/);
  assert.equal(diff(kit, kit).similarity, 100);
});

test('.docx and .pptx samples can be learned and checked', async () => {
  const dir = await tmp();
  const p = (style, t) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const doc = `<?xml version="1.0"?><w:document><w:body>${p('Heading1', 'About us')}${p('', 'We roast small batches by hand, 3 days a week.')}${p('', 'You&apos;ll taste the farm, not the fire.')}</w:body></w:document>`;
  await writeFile(join(dir, 'brand.docx'), zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': doc }));
  const sp = (title, t) => `<p:sp>${title ? '<p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>' : ''}<p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp>`;
  await writeFile(join(dir, 'deck.pptx'), zip({
    'ppt/slides/slide2.xml': `<p:sld>${sp(true, 'Second slide')}${sp(false, 'Come by on Saturday and taste 3 coffees.')}</p:sld>`,
    'ppt/slides/slide1.xml': `<p:sld>${sp(true, 'Fresh coffee, fast')}${sp(false, 'Roasted on Monday, in your kitchen by Wednesday.')}</p:sld>`,
  }));
  const docs = await loadSources([dir]);
  const d = docs.find((x) => x.source.endsWith('brand.docx'));
  assert.deepEqual(d.headings, ['About us']);
  assert.equal(d.paragraphs[1], "You'll taste the farm, not the fire.");
  const deck = docs.find((x) => x.source.endsWith('deck.pptx'));
  assert.deepEqual(deck.headings, ['Fresh coffee, fast', 'Second slide']);
  const r = await checkTarget(join(dir, 'deck.pptx'), kit);
  assert.ok(r.facts.words > 10);
});

test('binary files are refused; a bad file in a folder is skipped, not fatal', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'good.md'), 'We roast small batches by hand, 3 days a week, and post the beans the same day.');
  await writeFile(join(dir, 'broken.docx'), 'this is not a zip file at all');
  await assert.rejects(loadSources([join(dir, 'broken.docx')]), /not a valid \.docx/);
  const skipped = [];
  const docs = await loadSources([dir], { onProgress: (m) => skipped.push(m) });
  assert.equal(docs.length, 1);
  assert.ok(skipped.some((m) => /skipped .*broken\.docx/.test(m)));
  await assert.rejects(checkTarget(here('../assets/logo.png'), kit), /not a text, Markdown, HTML, Word or PowerPoint file/);
});

test('learn --exclude skips matching files', async () => {
  const docs = await loadSources([here('./fixtures/fernwood')], { exclude: 'faq|brew' });
  assert.ok(!docs.some((d) => /faq|brew/.test(d.source)));
  assert.equal(docs.length, 4);
});

test('reports: GitHub annotations, HTML and Markdown', async () => {
  const r = await checkTarget('test/fixtures/drafts/off-brand.md', kit);
  const a = githubAnnotations([r]);
  assert.match(a, /^::error file=test\/fixtures\/drafts\/off-brand\.md,line=5,title=onbrand OB-L01%3A Brand term written wrong::/m);
  assert.match(a, /^::warning /m);
  const html = checkHtml([r], { kit });
  assert.match(html, /<title>Fernwood voice report<\/title>/);
  assert.ok(!/<script/i.test(html));
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(checkMarkdown([r]), /\| Severity \| Rule \| Line \|/);
});

test('empty and odd input never crashes', () => {
  for (const s of ['', '   ', '!!!', '😀😀😀', '<html></html>', '# Only a heading', '1 2 3 4 5', 'a'.repeat(5000), 'مرحبا بكم في المتجر', '\u0000\u0001binary']) {
    const r = checkText(s, kit);
    assert.ok(Number.isFinite(r.score));
  }
  assert.doesNotThrow(() => measure([]));
});

test('CLI: measure, diff, channel, html, github format and exit codes', async () => {
  const dir = await tmp();
  const opt = { cwd: dir };
  await run('node', [bin, 'learn', here('./fixtures/fernwood'), '--brand', 'Fernwood'], opt);
  const m = await run('node', [bin, 'measure', here('./fixtures/drafts/off-brand.md')], opt);
  assert.match(m.stdout, /measured/);
  await run('node', [bin, 'measure', here('./fixtures/drafts/off-brand.md'), '--kit', 'other.json', '--brand', 'Other'], opt);
  const d = await run('node', [bin, 'diff', 'onbrand.json', 'other.json', '--format', 'md'], opt);
  assert.match(d.stdout, /# Fernwood vs Other/);
  await run('node', [bin, 'check', here('./fixtures/drafts/on-brand.md'), '--html', 'r.html'], opt);
  assert.match(await readFile(join(dir, 'r.html'), 'utf8'), /voice report/);
  const g = await run('node', [bin, 'check', here('./fixtures/drafts/off-brand.md'), '--format', 'github'], opt);
  assert.match(g.stdout, /^::error file=/m);
  await assert.rejects(run('node', [bin, 'check', 'missing.md'], opt), (e) => e.code === 2);
  await assert.rejects(run('node', [bin, 'check', here('./fixtures/drafts/on-brand.md'), '--min-score', 'abc'], opt), (e) => e.code === 2 && /must be a number/.test(e.stderr));
  await assert.rejects(run('node', [bin, 'check', here('./fixtures/drafts/on-brand.md'), '--channel', 'fax'], opt), (e) => e.code === 2);
  await assert.rejects(run('node', [bin, 'nonsense'], opt), (e) => e.code === 2);
  await assert.rejects(run('node', [bin, 'check', here('./fixtures/drafts/off-brand.md'), '--fail-on', 'high'], opt), (e) => e.code === 1);
});

test('CLI: a hand-written VOICE.md is never overwritten', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'VOICE.md'), '# Our own guide\n');
  const r = await run('node', [bin, 'learn', here('./fixtures/fernwood')], { cwd: dir });
  assert.equal(await readFile(join(dir, 'VOICE.md'), 'utf8'), '# Our own guide\n');
  assert.match(await readFile(join(dir, 'VOICE.onbrand.md'), 'utf8'), /Generated by \[onbrand\]/);
  assert.match(r.stderr, /was not written by onbrand/);
});

test('CLI: a broken kit gives a clear error', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'onbrand.json'), '{ not json');
  await assert.rejects(run('node', [bin, 'check', here('./fixtures/drafts/on-brand.md')], { cwd: dir }), (e) => /could not read kit onbrand\.json/.test(e.stderr));
  await assert.rejects(run('node', [bin, 'learn', here('./fixtures/fernwood')], { cwd: dir }), (e) => /not valid JSON/.test(e.stderr));
});
