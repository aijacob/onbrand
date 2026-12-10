import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  learn, checkText, fix, guide, prompt, presetKit, proseFrom, measure, normalizeKit,
} from '../src/index.js';

const run = promisify(execFile);
const here = (p) => new URL(p, import.meta.url).pathname;
const corpus = here('./fixtures/fernwood');
const draft = (name) => readFile(here(`./fixtures/drafts/${name}.md`), 'utf8');

const kit = await learn(corpus, { brand: 'Fernwood' });

test('learns a fingerprint from a folder of mixed Markdown and HTML', () => {
  assert.equal(kit.brand, 'Fernwood');
  assert.ok(kit.learnedFrom.words > 1200, `words: ${kit.learnedFrom.words}`);
  assert.equal(kit.learnedFrom.sources.length, 6);
  assert.ok(kit.metrics.sentenceLength.mean > 6 && kit.metrics.sentenceLength.mean < 14);
  assert.ok(kit.metrics.contractions.mean > 2, 'Fernwood uses contractions');
  assert.ok(kit.tone.warmth > 60, 'Fernwood reads warm');
  assert.ok(kit.tone.formality < 50, 'Fernwood reads casual');
});

test('learns house-style conventions', () => {
  assert.equal(kit.conventions.spelling, 'uk');
  assert.equal(kit.conventions.oxfordComma, false);
  assert.equal(kit.conventions.headingCase, 'sentence');
  assert.equal(kit.conventions.exclamations, 'avoid');
  assert.equal(kit.conventions.emoji, 'avoid');
  assert.equal(kit.conventions.dashes, 'avoid');
  assert.equal(kit.conventions.numerals, 'digits');
});

test('learns brand terms with exact casing and skips noise', () => {
  const t = kit.lexicon.terms;
  for (const want of ['Fernwood', 'SlowDrip', 'Night Shift', 'Roastery Club', 'Mill Lane']) assert.ok(t.includes(want), `missing ${want}`);
  for (const noise of ['Monday', 'Saturday', 'Club', 'Mill']) assert.ok(!t.includes(noise), `should not include ${noise}`);
});

test('learns signature words and phrases', () => {
  assert.ok(kit.lexicon.signatureWords.includes('roast'));
  assert.ok(kit.lexicon.signaturePhrases.some((p) => /single origin|roast date|whole beans/.test(p)));
});

test('an on-brand draft scores high', async () => {
  const r = checkText(await draft('on-brand'), kit, { kind: 'md' });
  assert.ok(r.score >= 90, `score ${r.score}: ${r.findings.map((f) => f.id).join(',')}`);
  assert.equal(r.summary.high, 0);
});

test('an off-brand draft scores low and names the problems', async () => {
  const r = checkText(await draft('off-brand'), kit, { kind: 'md' });
  assert.ok(r.score < 50, `score ${r.score}`);
  const ids = new Set(r.findings.map((f) => f.id));
  for (const id of ['OB-L01', 'OB-L04', 'OB-C01', 'OB-C05', 'OB-C06', 'OB-C03', 'OB-M01', 'OB-M06']) assert.ok(ids.has(id), `expected ${id}`);
  const terms = r.findings.find((f) => f.id === 'OB-L01').detail;
  assert.match(terms, /slowdrip → SlowDrip/);
  assert.match(terms, /roastery club → Roastery Club/);
  assert.doesNotMatch(terms, /club → Club\b(?!.*Roastery)/, 'no double report for words inside a multi-word term');
});

test('short copy only runs word and style rules', () => {
  const r = checkText('Unlock the power of fernwood coffee today!', kit);
  const ids = r.findings.map((f) => f.id);
  assert.ok(ids.includes('OB-X01'));
  assert.ok(ids.includes('OB-L04'));
  assert.ok(ids.includes('OB-L01'));
  assert.ok(!ids.some((id) => id.startsWith('OB-M')));
});

test('fix applies only safe changes and never touches tags or links', () => {
  const html = '<p class="slowdrip">Try the slowdrip with our favorite roastery club beans. <a href="https://x.com/fernwood">fernwood</a></p>';
  const { content, changes } = fix(html, kit, 'html');
  assert.match(content, /class="slowdrip"/);
  assert.match(content, /href="https:\/\/x\.com\/fernwood"/);
  assert.match(content, /the SlowDrip with our favourite Roastery Club beans/);
  assert.match(content, />Fernwood<\/a>/);
  assert.ok(changes.length >= 4);
  const md = fix('Use `slowdrip` in code, but the slowdrip in prose. [link](https://fernwood.example)', kit);
  assert.match(md.content, /`slowdrip`/);
  assert.match(md.content, /the SlowDrip in prose/);
  assert.match(md.content, /\(https:\/\/fernwood\.example\)/);
});

test('avoid and prefer lists are enforced', () => {
  const k = normalizeKit({ ...kit, lexicon: { ...kit.lexicon, avoid: ['cheap'], prefer: { members: ['subscribers'] } } });
  const r = checkText('Our subscribers love it. It is cheap and it tastes good. Come by on Saturday.', k);
  const ids = r.findings.map((f) => f.id);
  assert.ok(ids.includes('OB-L02'));
  assert.ok(ids.includes('OB-L03'));
  assert.match(fix('Subscribers get it first.', k).content, /^Members get it first/);
});

test('allow list and kit vocabulary override the cliche list', () => {
  const k = normalizeKit({ ...kit, lexicon: { ...kit.lexicon, allow: ['vibrant'] } });
  const r = checkText('A vibrant coffee with a bright finish.', k);
  assert.ok(!r.findings.some((f) => f.id === 'OB-L04'));
});

test('guide and prompt render the kit', () => {
  const g = guide(kit);
  assert.match(g, /^# Fernwood voice/);
  assert.match(g, /British spelling/);
  assert.match(g, /No Oxford comma/);
  assert.match(g, /`SlowDrip`/);
  assert.match(g, /## For AI writers/);
  const p = prompt(kit);
  assert.match(p, /Write in the Fernwood voice/);
  assert.ok(!/—/.test(g), 'guide uses no em dashes');
});

test('presets give a usable kit without samples', () => {
  const k = presetKit('professional', 'Halden');
  const r = checkText('Hey!! We’re SO excited 🎉🎉 You’re gonna love this, it’s awesome! Grab yours now! Seriously, don’t wait!', k);
  assert.ok(r.findings.some((f) => f.id === 'OB-C05'));
  assert.ok(r.findings.some((f) => f.id === 'OB-C06'));
  assert.throws(() => presetKit('nope'));
});

test('measure is stable and handles abbreviations', () => {
  const m = measure(['We met Dr. Shah at 9 a.m. on Mill Lane. It was cold. We drank coffee, e.g. the decaf.']);
  assert.equal(m.counts.sentences, 3);
});

test('HTML extraction drops navigation, cookie bars and footers', () => {
  const p = proseFrom('<nav><a>Shop</a><a>About</a></nav><div class="cookie-banner"><p>We use cookies to improve things.</p></div><main><h1>Hello there</h1><p>This is the real copy that matters here.</p></main><footer><p>© 2026 All rights reserved.</p></footer>', 'html');
  assert.deepEqual(p.paragraphs, ['This is the real copy that matters here.']);
  assert.deepEqual(p.headings, ['Hello there']);
});

test('re-learning keeps hand-written fields', async () => {
  const edited = { ...kit, description: 'Dry, warm, a bit cheeky.', traits: [{ is: 'warm', not: 'gushy' }], lexicon: { ...kit.lexicon, avoid: ['artisan'] } };
  const again = await learn(corpus, { previous: edited });
  assert.equal(again.description, 'Dry, warm, a bit cheeky.');
  assert.deepEqual(again.traits, [{ is: 'warm', not: 'gushy' }]);
  assert.deepEqual(again.lexicon.avoid, ['artisan']);
});

test('CLI: learn, check with --min-score, and exit codes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'onbrand-'));
  const bin = here('../bin/onbrand.js');
  await run('node', [bin, 'learn', corpus, '--brand', 'Fernwood'], { cwd: dir });
  const kitJson = JSON.parse(await readFile(join(dir, 'onbrand.json'), 'utf8'));
  assert.equal(kitJson.brand, 'Fernwood');
  assert.match(await readFile(join(dir, 'VOICE.md'), 'utf8'), /# Fernwood voice/);
  const good = await run('node', [bin, 'check', here('./fixtures/drafts/on-brand.md'), '--min-score', '85'], { cwd: dir });
  assert.match(good.stdout, /on brand/);
  await assert.rejects(run('node', [bin, 'check', here('./fixtures/drafts/off-brand.md'), '--min-score', '85'], { cwd: dir }), (e) => e.code === 1);
  const json = await run('node', [bin, 'check', here('./fixtures/drafts/off-brand.md'), '--json'], { cwd: dir });
  assert.ok(JSON.parse(json.stdout).findings.length > 5);
  await writeFile(join(dir, 'd.md'), 'Our slowdrip is great.');
  await run('node', [bin, 'fix', 'd.md', '--write'], { cwd: dir });
  assert.equal(await readFile(join(dir, 'd.md'), 'utf8'), 'Our SlowDrip is great.');
});

test('CLI: quoted globs expand without the shell', async () => {
  const bin = here('../bin/onbrand.js');
  const root = here('..');
  const { stdout } = await run('node', [bin, 'check', 'test/fixtures/drafts/*.md', '--kit', 'examples/fernwood/onbrand.json', '--json'], { cwd: root }).catch((e) => e);
  const reports = JSON.parse(stdout);
  assert.equal(reports.length, 2);
});
