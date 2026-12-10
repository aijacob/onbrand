import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import {
  learn, checkText, fix, proseFrom, measure, normalizeKit, checkTarget, channelForPath, loadKit, loadSources,
} from '../src/index.js';
import { sentences } from '../src/fingerprint.js';
import { learnTerms } from '../src/vocab.js';
import { checkSarif, summaryText, commonIssues } from '../src/report.js';
import { RULES } from '../src/check.js';
import { globMatch } from '../src/glob.js';
import { zip } from './zip.js';

const run = promisify(execFile);
const here = (p) => new URL(p, import.meta.url).pathname;
const bin = here('../bin/onbrand.js');
const kit = await learn(here('./fixtures/fernwood'), { brand: 'Fernwood' });
const tmp = () => mkdtemp(join(tmpdir(), 'onbrand-'));
const ids = (r) => r.findings.map((f) => f.id);
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GITHUB_')));

// ---------- audit fixes ----------

test('"No." on its own is a sentence; "No. 5" is not split', () => {
  assert.deepEqual(sentences('Do we sell pods? No. We never will.'), ['Do we sell pods?', 'No.', 'We never will.']);
  assert.equal(sentences('Ask for No. 5 at the bar. It is great.').length, 2);
});

test('hyphenated compounds are not long words', () => {
  assert.ok(measure(['We use a state-of-the-art all-in-one set-up for it every day here.']).values.longWords < 15);
});

test('names are never treated as spelling mistakes', () => {
  assert.ok(!ids(checkText('We met at the Lincoln Center last week and loved it.', kit)).includes('OB-C01'));
  assert.equal(fix('Meet us at Lincoln Center for the color tasting.', kit).content, 'Meet us at Lincoln Center for the colour tasting.');
  assert.equal(fix('Color matters. Colors too.', kit).content, 'Colour matters. Colours too.');
});

test('multi-word terms skip leading "The" and T&Cs fragments', () => {
  assert.deepEqual(learnTerms(['We were in The New York Times last week.', 'Read it in The New York Times today.'], []).terms, ['New York Times']);
  const t = learnTerms(['Read the Double Payday T&Cs first.', 'See Double Payday T&Cs for more.', 'Double Payday T&Cs apply.'], []).terms;
  assert.ok(!t.some((x) => /T&Cs|Ts/.test(x) && x.includes(' ')));
});

test('short headlines and CTAs in text files are checked, not dropped', () => {
  assert.deepEqual(proseFrom('Shop Night Shift', 'txt').paragraphs, ['Shop Night Shift']);
  assert.ok(ids(checkText('Unlock night shift', kit)).includes('OB-L04'));
});

test('Markdown heading ids and escaped HTML are cleaned', () => {
  assert.deepEqual(proseFrom('## About us {#about}\n\nText here that is long enough to keep.', 'md').headings, ['About us']);
  assert.deepEqual(proseFrom('<p>Use &amp;lt;b&amp;gt; tags in your copy here please.</p>', 'html').paragraphs, ['Use &lt;b&gt; tags in your copy here please.']);
  const p = proseFrom('<p>We make fruit smoothies and nothing else, honestly, every day.</p><div>&lt;a href="/x" class="cmp-text"&gt;link&lt;/a&gt; {"a":1,"b":[2,3]}</div>', 'html');
  assert.deepEqual(p.paragraphs, ['We make fruit smoothies and nothing else, honestly, every day.']);
});

test('UTF-16 text files from Windows are read', async () => {
  const dir = await tmp();
  const text = 'We roast small batches by hand, 3 days a week, and post the same day.';
  await writeFile(join(dir, 'le.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
  const docs = await loadSources([join(dir, 'le.txt')]);
  assert.equal(docs[0].paragraphs[0], text);
});

test('kits with wrong types are repaired, and normalizing never mutates the input', () => {
  const raw = { traits: 'warm', lexicon: { avoid: 'cheap', prefer: [] }, examples: { do: 'x' }, metrics: { sentenceLength: { mean: 9, sd: 0 } }, channels: 'no' };
  const k = normalizeKit(raw);
  assert.deepEqual(k.lexicon.avoid, ['cheap']);
  assert.deepEqual(k.traits, [{ is: 'warm', not: '' }]);
  assert.deepEqual(k.lexicon.prefer, {});
  assert.deepEqual(k.channels, {});
  assert.equal(raw.metrics.sentenceLength.sd, 0);
  assert.deepEqual(ids(checkText('A cheap one, and a good one too.', k)).filter((x) => x === 'OB-L02'), ['OB-L02']);
  assert.throws(() => normalizeKit([]), /JSON object/);
});

test('pptx tables and grouped shapes are read', async () => {
  const dir = await tmp();
  const sp = (title, t) => `<p:sp>${title ? '<p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>' : ''}<p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const table = '<p:graphicFrame><a:tbl><a:tr><a:tc><a:txBody><a:p><a:r><a:t>Roasted on Monday, posted the same day.</a:t></a:r></a:p></a:txBody></a:tc></a:tr></a:tbl></p:graphicFrame>';
  await writeFile(join(dir, 'd.pptx'), zip({ 'ppt/slides/slide1.xml': `<p:sld>${sp(true, 'Fresh coffee')}<p:grpSp>${sp(false, 'Grouped copy that we wrote.')}</p:grpSp>${table}</p:sld>` }));
  const [d] = await loadSources([join(dir, 'd.pptx')]);
  assert.deepEqual(d.headings, ['Fresh coffee']);
  assert.deepEqual(d.paragraphs, ['Grouped copy that we wrote.', 'Roasted on Monday, posted the same day.']);
});

// ---------- features ----------

test('paths map files to channels', async () => {
  const k = normalizeKit({ ...kit, channels: { Instagram: { conventions: { emoji: 'allow' } } }, paths: { 'social/**': 'Instagram' } });
  assert.equal(channelForPath(k, 'social/2026/dec.md'), 'Instagram');
  assert.equal(channelForPath(k, 'blog/post.md'), undefined);
  assert.ok(globMatch('content/**/*.md', 'content/a/b/c.md') && globMatch('content/**/*.md', 'content/c.md') && !globMatch('content/*.md', 'content/a/c.md'));
  const dir = await tmp();
  await mkdir(join(dir, 'social'));
  await writeFile(join(dir, 'social', 'post.md'), 'Night Shift is back ☕ and it tastes like chocolate.');
  const r = await checkTarget(join(dir, 'social', 'post.md'), normalizeKit({ ...k, paths: { '**/social/**': 'Instagram' } }));
  assert.equal(r.channel, 'Instagram');
  assert.ok(!ids(r).includes('OB-C06'));
});

test('a kit can be loaded from a URL', async () => {
  const server = createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(kit)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    const k = await loadKit(`http://127.0.0.1:${server.address().port}/onbrand.json`);
    assert.equal(k.brand, 'Fernwood');
  } finally { server.close(); }
});

test('SARIF output is valid 2.1.0 with rules and locations', async () => {
  const r = await checkTarget('test/fixtures/drafts/off-brand.md', kit);
  const s = JSON.parse(checkSarif([r], { version: '1.1.0' }, RULES));
  assert.equal(s.version, '2.1.0');
  assert.equal(s.runs[0].tool.driver.rules.length, RULES.length);
  const res = s.runs[0].results.find((x) => x.ruleId === 'OB-L01');
  assert.equal(res.level, 'error');
  assert.equal(res.locations[0].physicalLocation.region.startLine, 5);
  assert.equal(res.locations[0].physicalLocation.artifactLocation.uri, 'test/fixtures/drafts/off-brand.md');
});

test('summary lists the most common issues across files', async () => {
  const a = await checkTarget('test/fixtures/drafts/off-brand.md', kit);
  const b = checkText('Unlock our seamless decaf! It is game-changing.', kit, { target: 'b.md' });
  const common = commonIssues([a, b]);
  assert.equal(common[0].files, 2);
  assert.match(summaryText([a, b], { quiet: true }), /Most common issues/);
});

test('CLI: explain, quiet, sarif file, exclude', async () => {
  const dir = await tmp();
  const opt = { cwd: dir, env };
  await run('node', [bin, 'learn', here('./fixtures/fernwood'), '--brand', 'Fernwood'], opt);
  const e = await run('node', [bin, 'explain', 'ob-l04'], opt);
  assert.match(e.stdout, /OB-L04\s+Generic marketing cliche/);
  assert.match(e.stdout, /onbrand-ignore OB-L04/);
  await assert.rejects(run('node', [bin, 'explain', 'OB-Z99'], opt), (x) => x.code === 2);
  const q = await run('node', [bin, 'check', here('./fixtures/drafts'), '--quiet', '--sarif', 's.sarif'], opt);
  assert.match(q.stdout, /2 drafts · average/);
  assert.ok(!/Brand term written wrong/.test(q.stdout.split('Most common')[0]));
  assert.equal(JSON.parse(await readFile(join(dir, 's.sarif'), 'utf8')).version, '2.1.0');
  const x = await run('node', [bin, 'check', here('./fixtures/drafts'), '--exclude', 'off-brand', '--json'], opt);
  assert.equal(JSON.parse(x.stdout).target.endsWith('on-brand.md'), true);
});

test('CLI: --changed only checks files changed since a git ref', async () => {
  const dir = await tmp();
  const opt = { cwd: dir, env: { ...env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } };
  await run('node', [bin, 'learn', here('./fixtures/fernwood'), '--brand', 'Fernwood'], opt);
  await run('git', ['init', '-q', '-b', 'main'], opt);
  await writeFile(join(dir, 'old.md'), 'Our slowdrip is back! Unlock it.');
  await run('git', ['add', '.'], opt);
  await run('git', ['commit', '-qm', 'base'], opt);
  await run('git', ['checkout', '-qb', 'feature'], opt);
  await writeFile(join(dir, 'new.md'), 'We roast on Monday and post the same day.');
  await run('git', ['add', 'new.md'], opt);
  await run('git', ['commit', '-qm', 'feature'], opt);
  await writeFile(join(dir, 'draft.md'), 'The roast date is on the bag.');
  const r = await run('node', [bin, 'check', '.', '--changed', 'main', '--json'], opt);
  const targets = [].concat(JSON.parse(r.stdout)).map((x) => x.target).sort();
  assert.deepEqual(targets, ['draft.md', 'new.md']);
  await assert.rejects(run('node', [bin, 'check', '.', '--changed', 'nope-ref'], opt), (x) => x.code === 2 && /valid ref/.test(x.stderr));
});

test('MCP server: initialize, list tools, check, fix and voice', async () => {
  const child = spawn('node', [bin, 'mcp', '--kit', here('../examples/fernwood/onbrand.json')], { stdio: ['pipe', 'pipe', 'inherit'] });
  const replies = [];
  let buf = '';
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { replies.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  const wait = async (id) => { for (let i = 0; i < 100; i++) { const r = replies.find((x) => x.id === id); if (r) return r; await new Promise((ok) => setTimeout(ok, 30)); } throw new Error(`no reply ${id}`); };
  send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  assert.equal((await wait(1)).result.serverInfo.name, 'onbrand');
  send({ method: 'notifications/initialized' });
  send({ id: 2, method: 'tools/list' });
  assert.deepEqual((await wait(2)).result.tools.map((t) => t.name), ['onbrand_check', 'onbrand_fix', 'onbrand_voice']);
  send({ id: 3, method: 'tools/call', params: { name: 'onbrand_check', arguments: { text: 'Unlock our seamless new slowdrip blend! Order today.' } } });
  assert.match((await wait(3)).result.content[0].text, /OB-L01/);
  send({ id: 4, method: 'tools/call', params: { name: 'onbrand_fix', arguments: { text: 'Our slowdrip in every color.' } } });
  assert.match((await wait(4)).result.content[0].text, /^Our SlowDrip in every colour\./);
  send({ id: 5, method: 'tools/call', params: { name: 'onbrand_voice', arguments: {} } });
  assert.match((await wait(5)).result.content[0].text, /Write in the Fernwood voice/);
  send({ id: 6, method: 'tools/call', params: { name: 'onbrand_check', arguments: {} } });
  assert.equal((await wait(6)).result.isError, true);
  send({ id: 7, method: 'nope' });
  assert.equal((await wait(7)).error.code, -32601);
  child.stdin.end();
  child.kill();
});
