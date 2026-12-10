#!/usr/bin/env node
import { appendFile, readFile, writeFile, readdir, stat, access } from 'node:fs/promises';
import { join, extname } from 'node:path';
import {
  learn, checkTarget, loadKit, findKit, presetKit, emptyKit, fix, guide, prompt, loadRaw, RULES, PRESETS,
} from '../src/index.js';
import { checkText, checkMarkdown, learnText, rulesText, c } from '../src/report.js';

const HELP = `onbrand: learn your brand voice, then keep every draft on it

Usage
  onbrand learn <url|file|folder>...   Build a voice kit from your best writing
  onbrand check <file|url|folder|->... Score drafts against the kit
  onbrand fix <file|->                 Apply safe fixes (brand terms, spelling, preferred words)
  onbrand guide                        Rebuild VOICE.md from the kit
  onbrand prompt                       Print the voice as instructions for any AI writer
  onbrand init [--preset <name>]       Start a kit by hand (presets: ${Object.keys(PRESETS).join(', ')})
  onbrand rules                        List every check

Options
  --kit <file>              Kit to use or write (default: onbrand.json)
  --brand "<name>"          Brand name (learn, init)
  --crawl <n>               learn: follow up to n same-site pages from a URL
  --guide <file>            learn: where to write the guide (default: VOICE.md, "none" to skip)
  --format <text|json|md>   check: output format (default: text)
  --min-score <n>           check: exit 1 if any draft scores below n
  --fail-on <high|medium>   check: exit 1 on any finding at this severity or worse
  --tolerance <n>           check: how far a metric may drift, in spreads (default: kit or 1.5)
  --ignore <ids>            check: comma-separated rule ids to skip
  --out <file>              check: also write a markdown report; guide: output path
  --write                   fix: change the file in place (default: print to stdout)
  -v, --version             Print version
  -h, --help                Show this help

Examples
  onbrand learn https://fernwood.coffee --crawl 12 --brand "Fernwood"
  onbrand learn content/blog newsletters/ --brand "Fernwood"
  onbrand check drafts/launch-email.md
  onbrand check "content/**/*.md" --min-score 80
  pbpaste | onbrand check -
`;

const VALUE = new Set(['--kit', '--brand', '--crawl', '--guide', '--format', '-f', '--min-score', '--fail-on', '--tolerance', '--ignore', '--out', '--preset']);

function parseArgs(argv) {
  const a = { _: [], ignore: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (VALUE.has(k)) {
      const v = argv[++i];
      if (v === undefined) { console.error(`onbrand: ${k} needs a value`); process.exit(2); }
      const key = k.replace(/^-+/, '').replace(/-([a-z])/g, (m, ch) => ch.toUpperCase());
      a[key === 'f' ? 'format' : key] = key === 'ignore' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v;
    } else if (k === '--json') a.format = 'json';
    else if (k === '--write' || k === '-w') a.write = true;
    else if (k === '-h' || k === '--help') a.help = true;
    else if (k === '-v' || k === '--version') a.version = true;
    else if (k.startsWith('--')) { console.error(`onbrand: unknown option ${k}`); process.exit(2); }
    else a._.push(k);
  }
  return a;
}

const exists = async (p) => { try { await access(p); return true; } catch { return false; } };

async function expand(targets) {
  const out = [];
  for (const t of targets) {
    if (t === '-' || /^https?:\/\//i.test(t)) { out.push(t); continue; }
    if (/[*?]/.test(t)) { out.push(...await glob(t)); continue; }
    const st = await stat(t).catch(() => null);
    if (!st) { console.error(`onbrand: ${t} not found`); process.exitCode = 2; continue; }
    if (st.isDirectory()) out.push(...await walk(t));
    else out.push(t);
  }
  return out;
}

const DRAFT_EXT = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm']);
async function walk(dir, files = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, files);
    else if (DRAFT_EXT.has(extname(e.name).toLowerCase())) files.push(p);
  }
  return files;
}

// Minimal glob for quoted patterns ("content/**/*.md") so Windows shells work too.
async function glob(pattern) {
  const norm = pattern.replace(/\\/g, '/');
  const base = norm.split('/').filter((p, i, all) => !/[*?]/.test(all.slice(0, i + 1).join('/'))).join('/') || '.';
  const body = norm
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\*\*\//g, '\u0001')
    .replace(/\*\*/g, '\u0002')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0001/g, '(?:.*/)?')
    .replace(/\u0002/g, '.*');
  const rx = new RegExp(`^(?:\\./)?${body.replace(/^\\\.\//, '')}$`);
  const files = await walk(base).catch(() => []);
  return files.map((f) => f.replace(/\\/g, '/')).filter((f) => rx.test(f) || rx.test(`./${f}`));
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

  if (cmd === 'rules') { console.log(rulesText(RULES)); return; }

  if (cmd === 'init') {
    const path = args.kit || 'onbrand.json';
    if (await exists(path)) { console.error(`onbrand: ${path} already exists. Use "onbrand learn" to refresh it.`); process.exitCode = 2; return; }
    const kit = args.preset ? presetKit(args.preset, args.brand || '') : emptyKit(args.brand || '');
    if (!args.preset) { kit.traits = [{ is: '', not: '' }]; kit.learnedFrom.confidence = 'blank kit'; }
    await writeFile(path, `${JSON.stringify(kit, null, 2)}\n`);
    const g = args.guide || 'VOICE.md';
    if (g !== 'none') await writeFile(g, guide(kit));
    console.log(`${c.green('wrote')} ${path}${g !== 'none' ? `, ${g}` : ''}`);
    console.log(c.dim('Fill in brand, description, audience, traits and examples, then run `onbrand guide`.'));
    return;
  }

  if (cmd === 'learn') {
    if (!args._.length) { console.error('onbrand: learn needs at least one URL, file or folder'); process.exitCode = 2; return; }
    const path = args.kit || 'onbrand.json';
    const previous = await exists(path) ? JSON.parse(await readFile(path, 'utf8')) : null;
    const kit = await learn(args._, {
      brand: args.brand, crawl: Number(args.crawl) || 0, previous,
      onProgress: (u) => process.stderr.write(c.dim(`  read ${u}\n`)),
    });
    const files = [path];
    await writeFile(path, `${JSON.stringify(kit, null, 2)}\n`);
    const g = args.guide || 'VOICE.md';
    if (g !== 'none') { await writeFile(g, guide(kit)); files.push(g); }
    if (args.format === 'json') console.log(JSON.stringify(kit, null, 2));
    else console.log(learnText(kit, files));
    if (previous) console.log(c.dim('  Kept your traits, audience, channels, examples and word lists from the existing kit.\n'));
    return;
  }

  const kitPath = await findKit(args.kit);
  if (!kitPath) { console.error('onbrand: no kit found. Run "onbrand learn <your best writing>" or "onbrand init" first, or pass --kit.'); process.exitCode = 2; return; }
  const kit = await loadKit(kitPath);

  if (cmd === 'guide') {
    const out = args.out || 'VOICE.md';
    await writeFile(out, guide(kit));
    console.log(`${c.green('wrote')} ${out}`);
    return;
  }

  if (cmd === 'prompt') { console.log(prompt(kit)); return; }

  if (cmd === 'fix') {
    const target = args._[0];
    if (!target) { console.error('onbrand: fix needs a file or -'); process.exitCode = 2; return; }
    const { content, kind } = await loadRaw(target);
    const res = fix(content, kit, kind);
    if (args.write && target !== '-' && !/^https?:/i.test(target)) {
      await writeFile(target, res.content);
      console.error(`${c.green('fixed')} ${target}: ${res.changes.length} change${res.changes.length === 1 ? '' : 's'}`);
    } else {
      process.stdout.write(res.content);
    }
    for (const ch of [...new Set(res.changes)]) console.error(c.dim(`  ${ch}`));
    return;
  }

  if (cmd === 'check') {
    const targets = await expand(args._);
    if (!targets.length) { console.error('onbrand: check needs a file, folder, URL or -'); process.exitCode = 2; return; }
    const reports = [];
    let failed = false;
    for (const t of targets) {
      try {
        const r = await checkTarget(t, kit, { ignore: args.ignore, tolerance: Number(args.tolerance) || undefined });
        reports.push(r);
        if (args.minScore !== undefined && r.score < Number(args.minScore)) failed = true;
        if (args.failOn === 'high' && r.summary.high > 0) failed = true;
        if (args.failOn === 'medium' && r.summary.high + r.summary.medium > 0) failed = true;
      } catch (e) {
        console.error(`onbrand: could not check ${t}: ${e.message}`);
        process.exitCode = 2;
      }
    }
    if (args.format === 'json') console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
    else if (args.format === 'md') console.log(checkMarkdown(reports));
    else {
      for (const r of reports) console.log(checkText(r));
      if (reports.length > 1) {
        const avg = Math.round(reports.reduce((s, r) => s + r.score, 0) / reports.length);
        console.log(c.bold(`${reports.length} drafts · average ${avg}/100 · lowest ${Math.min(...reports.map((r) => r.score))}`));
      }
    }
    if (args.out) await appendFile(args.out, `${checkMarkdown(reports)}\n`);
    if (process.env.GITHUB_STEP_SUMMARY && args.format !== 'md') await appendFile(process.env.GITHUB_STEP_SUMMARY, `${checkMarkdown(reports)}\n`).catch(() => {});
    if (process.env.GITHUB_OUTPUT && reports.length) {
      const min = Math.min(...reports.map((r) => r.score));
      await appendFile(process.env.GITHUB_OUTPUT, `score=${min}\nverdict=${reports.find((r) => r.score === min).verdict}\n`).catch(() => {});
    }
    if (failed) process.exitCode = 1;
    return;
  }

  console.error(`onbrand: unknown command "${cmd}". Run onbrand --help.`);
  process.exitCode = 2;
}

main().catch((e) => { console.error(`onbrand: ${e.message}`); process.exitCode = 2; });
