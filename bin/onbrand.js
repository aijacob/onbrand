#!/usr/bin/env node
import { appendFile, readFile, writeFile, readdir, stat, access } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { execFileSync } from 'node:child_process';
import { globToRegex, globBase } from '../src/glob.js';
import {
  learn, checkTarget, loadKit, findKit, presetKit, emptyKit, fix, guide, prompt, loadRaw, RULES, PRESETS, diff, diffMarkdown,
} from '../src/index.js';
import {
  checkText, checkMarkdown, checkHtml, checkSarif, githubAnnotations, learnText, diffText, rulesText, summaryText, c,
} from '../src/report.js';

const HELP = `onbrand: learn your brand voice, then keep every draft on it

Usage
  onbrand learn <url|file|folder>...   Build a voice kit from your best writing
  onbrand check <file|url|folder|->... Score drafts against the kit
  onbrand fix <file|->                 Apply safe fixes (brand terms, spelling, preferred words)
  onbrand measure <url|file|folder>... Fingerprint any copy without saving a kit
  onbrand diff <kit-a> <kit-b>         Compare two voices (you vs a competitor, then vs now)
  onbrand guide                        Rebuild VOICE.md from the kit
  onbrand prompt                       Print the voice as instructions for any AI writer
  onbrand init [--preset <name>]       Start a kit by hand (presets: ${Object.keys(PRESETS).join(', ')})
  onbrand rules                        List every check
  onbrand explain <rule>               What a rule measures and how to fix it (e.g. OB-L04)
  onbrand mcp                          Run as an MCP server for Claude, Cursor and other AI tools

Options
  --kit <file|url>          Kit to use or write (default: onbrand.json). A URL lets a team share one kit
  --brand "<name>"          Brand name (learn, measure, init)
  --crawl <n>               learn/measure: follow up to n same-site pages from a URL
  --exclude <regex>         learn/measure/check: skip URLs or files that match
  --guide <file|none>       learn/init: where to write the guide (default: VOICE.md)
  --channel <name>          check: apply a channel profile from the kit (e.g. instagram)
  --format <fmt>            check: text, json, md, github or sarif; diff: text, json or md
  --changed <git-ref>       check: only files changed since a git ref (e.g. origin/main)
  --quiet                   check: one line per file plus the summary
  --min-score <n>           check: exit 1 if any draft scores below n
  --fail-on <level>         check: exit 1 on any finding at high, medium or low or worse
  --tolerance <n>           check: how far a metric may drift, in spreads (default: kit or 1.5)
  --ignore <ids>            check: comma-separated rule ids to skip
  --out <file>              check: also write a markdown report; guide: output path
  --html <file>             check: also write a shareable HTML report
  --sarif <file>            check: also write SARIF for GitHub code scanning
  --write                   fix: change the file in place (default: print to stdout)
  -v, --version             Print version
  -h, --help                Show this help

In a draft, <!-- onbrand-off --> ... <!-- onbrand-on --> skips a quote or legal block,
and <!-- onbrand-ignore OB-C05 --> skips a rule for that file.

Examples
  onbrand learn https://fernwood.coffee --crawl 12 --brand "Fernwood"
  onbrand learn content/blog newsletters/ brand-book.docx --brand "Fernwood"
  onbrand check drafts/launch-email.md
  onbrand check "content/**/*.md" --min-score 80 --html report.html
  onbrand check caption.txt --channel instagram
  onbrand check content --changed origin/main --format sarif > onbrand.sarif
  onbrand measure https://competitor.com --crawl 10 --kit competitor.json && onbrand diff onbrand.json competitor.json
  pbpaste | onbrand check -
`;

const VALUE = new Set(['--kit', '--brand', '--crawl', '--exclude', '--guide', '--format', '-f', '--min-score', '--fail-on', '--tolerance', '--ignore', '--out', '--preset', '--channel', '--html', '--changed', '--sarif']);
const FLAGS = { '--json': ['format', 'json'], '--quiet': ['quiet', true], '-q': ['quiet', true], '--write': ['write', true], '-w': ['write', true], '-h': ['help', true], '--help': ['help', true], '-v': ['version', true], '--version': ['version', true] };

function parseArgs(argv) {
  const a = { _: [], ignore: [] };
  for (let i = 0; i < argv.length; i++) {
    let k = argv[i];
    let inline;
    if (/^--[a-z-]+=/.test(k)) { inline = k.slice(k.indexOf('=') + 1); k = k.slice(0, k.indexOf('=')); }
    if (VALUE.has(k)) {
      const v = inline ?? argv[++i];
      if (v === undefined || (inline === undefined && /^--[a-z]/.test(v))) fail(`${k} needs a value`);
      const key = k.replace(/^-+/, '').replace(/-([a-z])/g, (m, ch) => ch.toUpperCase());
      a[key === 'f' ? 'format' : key] = key === 'ignore' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v;
    } else if (FLAGS[k]) a[FLAGS[k][0]] = FLAGS[k][1];
    else if (k.startsWith('--') || (k.startsWith('-') && k !== '-')) fail(`unknown option ${k}. Run onbrand --help.`);
    else a._.push(k);
  }
  return a;
}

function fail(msg, code = 2) {
  console.error(`onbrand: ${msg}`);
  process.exit(code);
}

const exists = async (p) => { try { await access(p); return true; } catch { return false; } };
const num = (v, name, { min = -Infinity, max = Infinity } = {}) => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(`${name} must be a number${Number.isFinite(min) ? ` from ${min}` : ''}${Number.isFinite(max) ? ` to ${max}` : ''}`);
  return n;
};

const DRAFT_EXT = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm', '.docx', '.pptx']);
async function walk(dir, files = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, files);
    else if (DRAFT_EXT.has(extname(e.name).toLowerCase())) files.push(p);
  }
  return files;
}

async function glob(pattern) {
  const rx = globToRegex(pattern);
  const files = await walk(globBase(pattern)).catch(() => []);
  return files.map((f) => f.replace(/\\/g, '/')).filter((f) => rx.test(f));
}

async function expand(targets) {
  const out = [];
  for (const t of targets) {
    if (t === '-' || /^https?:\/\//i.test(t)) { out.push(t); continue; }
    if (/[*?]/.test(t)) {
      const hits = await glob(t);
      if (!hits.length) { console.error(`onbrand: no files match ${t}`); process.exitCode = 2; }
      out.push(...hits);
      continue;
    }
    const st = await stat(t).catch(() => null);
    if (!st) { console.error(`onbrand: ${t} not found`); process.exitCode = 2; continue; }
    if (st.isDirectory()) out.push(...await walk(t));
    else out.push(t);
  }
  return [...new Set(out)];
}

// Never overwrite a hand-written VOICE.md: only replace files onbrand generated.
async function writeGuide(path, kit) {
  if (await exists(path)) {
    const current = await readFile(path, 'utf8');
    if (!current.includes('Generated by [onbrand]')) {
      const alt = path.replace(/(\.md)?$/i, '.onbrand.md');
      await writeFile(alt, guide(kit));
      console.error(c.yellow(`onbrand: ${path} was not written by onbrand, so the guide went to ${alt} instead.`));
      return alt;
    }
  }
  await writeFile(path, guide(kit));
  return path;
}

async function readKit(path) {
  try {
    return await loadKit(path);
  } catch (e) {
    if (e.code === 'ENOENT') fail(`kit ${path} not found`);
    fail(`could not read kit ${path}: ${e.message}`);
  }
}

function keptAnything(prev) {
  if (!prev) return false;
  const filled = (v) => v && (Array.isArray(v) ? v.some((x) => (typeof x === 'object' ? x?.is : x)) : typeof v === 'object' ? Object.keys(v).length : String(v).trim());
  return ['description', 'audience', 'traits', 'channels', 'paths', 'conventionsOverride'].some((k) => filled(prev[k]))
    || ['avoid', 'prefer', 'allow', 'extraTerms', 'notTerms'].some((k) => filled(prev.lexicon?.[k]))
    || filled(prev.examples?.do) || filled(prev.examples?.dont);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.version) {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    return;
  }
  const cmd = args._.shift();
  if (args.help || !cmd) { console.log(HELP); process.exitCode = args.help ? 0 : 2; return; }
  if (args.format && !['text', 'json', 'md', 'github', 'sarif'].includes(args.format)) fail('--format must be text, json, md, github or sarif');
  if (args.failOn && !['high', 'medium', 'low'].includes(args.failOn)) fail('--fail-on must be high, medium or low');
  const crawl = num(args.crawl, '--crawl', { min: 0, max: 500 });
  const minScore = num(args.minScore, '--min-score', { min: 0, max: 100 });
  const tolerance = num(args.tolerance, '--tolerance', { min: 0.1, max: 10 });
  if (args.exclude) { try { new RegExp(args.exclude); } catch { fail('--exclude is not a valid regular expression'); } }

  if (cmd === 'rules') { console.log(rulesText(RULES)); return; }

  if (cmd === 'explain') {
    const id = (args._[0] || '').toUpperCase();
    const rule = RULES.find((r) => r.id === id);
    if (!rule) fail(`unknown rule "${args._[0] || ''}". Run onbrand rules for the list.`);
    const doc = await readFile(new URL('../references/rules.md', import.meta.url), 'utf8');
    const row = doc.split('\n').find((l) => l.startsWith(`| ${id} |`));
    const cells = row ? row.split(/(?<!\\)\|/).map((x) => x.trim()).filter(Boolean).slice(1) : [];
    console.log(`\n${c.bold(`${id}  ${rule.title}`)}${c.dim(`  ·  ${({ rhythm: 'Rhythm', tone: 'Tone', style: 'House style', words: 'Words', scope: 'Scope' })[rule.cat]}`)}`);
    if (cells.length) for (const x of cells) console.log(`  ${x.replace(/`/g, '')}`);
    console.log(c.dim(`\n  Skip it for one file with <!-- onbrand-ignore ${id} -->, or everywhere with --ignore ${id}.\n`));
    return;
  }

  if (cmd === 'mcp') {
    const { serve } = await import('../src/mcp.js');
    await serve({ kitPath: args.kit });
    return;
  }

  if (cmd === 'init') {
    const path = args.kit || 'onbrand.json';
    if (args.preset && !PRESETS[args.preset]) fail(`unknown preset "${args.preset}". Use one of: ${Object.keys(PRESETS).join(', ')}`);
    if (await exists(path)) fail(`${path} already exists. Use "onbrand learn" to refresh it.`);
    const kit = args.preset ? presetKit(args.preset, args.brand || '') : emptyKit(args.brand || '');
    if (!args.preset) { kit.traits = [{ is: '', not: '' }]; kit.learnedFrom.confidence = 'blank kit'; }
    await writeFile(path, `${JSON.stringify(kit, null, 2)}\n`);
    const g = args.guide || 'VOICE.md';
    const written = g !== 'none' ? await writeGuide(g, kit) : null;
    console.log(`${c.green('wrote')} ${path}${written ? `, ${written}` : ''}`);
    console.log(c.dim('Fill in brand, description, audience, traits and examples, then run `onbrand guide`.'));
    return;
  }

  if (cmd === 'learn' || cmd === 'measure') {
    if (!args._.length) fail(`${cmd} needs at least one URL, file or folder`);
    const write = cmd === 'learn' || !!args.kit;
    const path = args.kit || 'onbrand.json';
    if (write && /^https?:/i.test(path)) fail('--kit must be a local file when learning. Download the shared kit first.');
    let previous = null;
    if (write && await exists(path)) {
      try { previous = JSON.parse(await readFile(path, 'utf8')); } catch (e) { fail(`${path} is not valid JSON (${e.message}). Fix or delete it, then learn again.`); }
    }
    const kit = await learn(args._, {
      brand: args.brand, crawl: crawl || 0, exclude: args.exclude, previous,
      onProgress: (u) => process.stderr.write(c.dim(`  read ${u}\n`)),
    });
    const files = [];
    if (write) {
      await writeFile(path, `${JSON.stringify(kit, null, 2)}\n`);
      files.push(path);
      const g = args.guide || (cmd === 'learn' ? 'VOICE.md' : 'none');
      if (g !== 'none') files.push(await writeGuide(g, kit));
    }
    if (args.format === 'json') console.log(JSON.stringify(kit, null, 2));
    else {
      console.log(learnText(kit, files));
      if (keptAnything(previous)) console.log(c.dim('  Kept your hand-written fields (description, traits, word lists, channels, examples) from the existing kit.\n'));
    }
    return;
  }

  if (cmd === 'diff') {
    const [a, b] = args._;
    if (!a || !b) fail('diff needs two kits: onbrand diff onbrand.json competitor.json');
    const d = diff(await readKit(a), await readKit(b));
    if (args.format === 'json') console.log(JSON.stringify(d, null, 2));
    else if (args.format === 'md') console.log(diffMarkdown(d));
    else console.log(diffText(d));
    return;
  }

  const kitPath = await findKit(args.kit);
  if (!kitPath) fail('no kit found. Run "onbrand learn <your best writing>" or "onbrand init" first, or pass --kit.');
  const kit = await readKit(kitPath);

  if (cmd === 'guide') {
    const out = await writeGuide(args.out || 'VOICE.md', kit);
    console.log(`${c.green('wrote')} ${out}`);
    return;
  }

  if (cmd === 'prompt') { console.log(prompt(kit)); return; }

  if (cmd === 'fix') {
    const target = args._[0];
    if (!target) fail('fix needs a file or -');
    if (/\.(docx|pptx)$/i.test(target)) fail('fix works on Markdown, HTML and text. Check the .docx/.pptx and edit it in Word or PowerPoint.');
    const { content, kind } = await loadRaw(target).catch((e) => fail(e.message));
    const res = fix(content, kit, kind);
    const changes = [...new Set(res.changes)];
    if (args.write && target !== '-' && !/^https?:/i.test(target)) {
      if (res.content !== content) await writeFile(target, res.content);
      console.error(`${c.green('fixed')} ${target}: ${res.changes.length} change${res.changes.length === 1 ? '' : 's'}`);
    } else {
      process.stdout.write(res.content);
    }
    for (const ch of changes) console.error(c.dim(`  ${ch}`));
    return;
  }

  if (cmd === 'check') {
    let targets = await expand(args._);
    if (args.exclude) {
      const rx = new RegExp(args.exclude, 'i');
      targets = targets.filter((t) => !rx.test(t.replace(/\\/g, '/')));
    }
    if (args.changed) {
      let changed;
      try {
        const git = (a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n').filter(Boolean);
        // Files this branch changed since it left the ref, plus uncommitted and untracked work.
        let branch;
        try { branch = git(['diff', '--name-only', '--relative', '--diff-filter=ACMR', `${args.changed}...HEAD`]); } catch { branch = git(['diff', '--name-only', '--relative', '--diff-filter=ACMR', args.changed]); }
        changed = new Set([
          ...branch,
          ...git(['diff', '--name-only', '--relative', '--diff-filter=ACMR', 'HEAD']),
          ...git(['ls-files', '--others', '--exclude-standard']),
        ].map((f) => normalize(f)));
      } catch (e) {
        fail(`--changed needs a git repository and a valid ref (${String(e.stderr || e.message).trim().split('\n')[0]})`);
      }
      targets = targets.filter((t) => t === '-' || /^https?:/i.test(t) || changed.has(normalize(t)));
      if (!targets.length) { console.log(c.dim(`onbrand: no matching files changed since ${args.changed}.`)); return; }
    }
    if (!targets.length) fail('check needs a file, folder, URL or -', process.exitCode || 2);
    const reports = [];
    let failed = false;
    let broken = false;
    const failOn = { high: ['high'], medium: ['high', 'medium'], low: ['high', 'medium', 'low'] }[args.failOn] || [];
    for (const t of targets) {
      try {
        const r = await checkTarget(t, kit, { ignore: args.ignore, tolerance, channel: args.channel });
        reports.push(r);
        if (minScore !== undefined && r.score < minScore) failed = true;
        if (failOn.some((s) => r.summary[s] > 0)) failed = true;
      } catch (e) {
        console.error(`onbrand: could not check ${t}: ${e.message}`);
        broken = true;
        if (/no channel/.test(e.message)) break;
      }
    }
    const inActions = process.env.GITHUB_ACTIONS === 'true';
    if (args.format === 'json') console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
    else if (args.format === 'md') console.log(checkMarkdown(reports));
    else if (args.format === 'github') console.log(githubAnnotations(reports));
    else if (args.format === 'sarif') {
      const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
      console.log(checkSarif(reports, { version: pkg.version }, RULES));
    } else {
      if (!args.quiet) for (const r of reports) console.log(checkText(r));
      if (reports.length > 1 || args.quiet) console.log(summaryText(reports, { quiet: args.quiet }));
      if (inActions) { const a = githubAnnotations(reports); if (a) console.log(a); }
    }
    if (args.out) await writeFile(args.out, `${checkMarkdown(reports)}\n`);
    if (args.html) await writeFile(args.html, checkHtml(reports, { kit }));
    if (args.sarif) {
      const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
      await writeFile(args.sarif, checkSarif(reports, { version: pkg.version }, RULES));
    }
    if (process.env.GITHUB_STEP_SUMMARY && args.format !== 'md' && reports.length) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${checkMarkdown(reports)}\n`).catch(() => {});
    if (process.env.GITHUB_OUTPUT && reports.length) {
      const min = Math.min(...reports.map((r) => r.score));
      await appendFile(process.env.GITHUB_OUTPUT, `score=${min}\nverdict=${reports.find((r) => r.score === min).verdict}\n`).catch(() => {});
    }
    if (broken || process.exitCode === 2) process.exitCode = 2;
    else if (failed) process.exitCode = 1;
    return;
  }

  fail(`unknown command "${cmd}". Run onbrand --help.`);
}

main().catch((e) => { console.error(`onbrand: ${e.message}`); process.exitCode = 2; });
