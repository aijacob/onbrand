<p align="center">
  <img src="assets/banner.png" alt="onbrand: learn how your brand writes. Keep every draft on it." width="100%">
</p>

<p align="center">
  <a href="https://github.com/aijacob/onbrand/actions/workflows/ci.yml"><img src="https://github.com/aijacob/onbrand/actions/workflows/ci.yml/badge.svg" alt="ci"></a>
  <a href="https://github.com/marketplace/actions/onbrand-brand-voice-check"><img src="https://img.shields.io/badge/marketplace-onbrand-E4683A?logo=github" alt="GitHub Marketplace"></a>
  <a href="https://www.npmjs.com/package/onbrand"><img src="https://img.shields.io/npm/v/onbrand?color=E4683A" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-E4683A.svg" alt="license: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/dependencies-0-E4683A.svg" alt="dependencies: 0">
  <img src="https://img.shields.io/badge/node-%3E%3D18-1A1512.svg" alt="node >= 18">
</p>

# onbrand

onbrand is a brand voice kit you can run four ways: as a **Claude skill**, as a **CLI**, as a **GitHub Action**, and as an **MCP server** for Claude Desktop, Cursor and other AI tools. Point it at your best writing and it learns a measurable voice fingerprint: sentence rhythm, reading level, warmth, directness, house style, exact brand terms and the words you actually use. Then it scores every new draft against that fingerprint and tells you, line by line, where it drifts.

Most brand voice guides are a PDF of adjectives nobody opens. "Friendly but professional" can't fail a pull request. onbrand turns the voice into numbers you can check, and keeps the human parts (personality, audience, channels, examples) in the same file.

Built by a marketer who got tired of five writers and three AI tools sounding like five writers and three AI tools.

<p align="center">
  <img src="assets/demo.png" alt="onbrand terminal output: an off-brand launch post scores 26/100 with findings for wrong brand term casing, 27-word sentences, US spelling, emoji and stock phrases like unlock and elevate" width="100%">
</p>

Real output for [`test/fixtures/drafts/off-brand.md`](test/fixtures/drafts/off-brand.md) against a kit learned from [`test/fixtures/fernwood`](test/fixtures/fernwood), a fictional coffee roaster. The [on-brand draft](test/fixtures/drafts/on-brand.md) scores 100/100.

## How it works

```
your best writing ──► onbrand learn ──► onbrand.json + VOICE.md ──► onbrand check draft.md ──► score + fixes
 (site, posts,                          (the kit: numbers and       (any writer, any AI tool,
  emails, docs)                          the human parts)            any pull request)
```

**1. Learn.** `onbrand learn https://yourbrand.com --crawl 15` reads your site (skipping menus, footers, cookie bars and repeated blocks) or any folder of Markdown, HTML, text, Word and PowerPoint files. It measures 16 voice metrics on the whole sample and on ~180-word chunks, so it knows both your average and how much you naturally vary.

**2. Shape.** Add what numbers can't learn to `onbrand.json`: a one-line description, audience, "is / not" personality traits, words to avoid, preferred words, how the voice shifts by channel, and real do/don't examples. These survive re-learning.

**3. Check.** `onbrand check` scores drafts 0 to 100 against the kit. A metric passes when the draft lands within your natural range. Brand terms, spelling variant, Oxford comma, heading case, dashes, exclamation marks and emoji are checked against your house style. Stock phrases ("unlock", "elevate", "in today's fast-paced world") are flagged unless your brand genuinely uses them.

**4. Share.** `VOICE.md` is a readable style guide with tone sliders, rules, your words and a copy-paste block for ChatGPT, Claude, custom GPTs, `CLAUDE.md` and `AGENTS.md`.

## What it learns

| Layer | What | Example from the Fernwood kit |
|---|---|---|
| Tone | Formality, energy, warmth, directness, 0 to 100 | Casual 33 · Calm 29 · Warm 79 · Direct 80 |
| Rhythm | Sentence length and spread, paragraph length, reading grade, long words | ~9 words a sentence, grade 3 |
| Voice | Contractions, you/we/I, questions, direct calls, adverbs, hedging, passive voice, exclamations, emoji | 4.3 contractions per 100 words, almost no hedging |
| House style | UK/US spelling, Oxford comma, heading case, dashes, exclamation marks, emoji, numerals | UK spelling, no Oxford comma, sentence case, no dashes, digits |
| Brand terms | Exact casing and spacing, including multi-word names | `SlowDrip`, `Night Shift`, `Roastery Club` |
| Signature | The words and phrases you reach for | roast, grind, cafetière · "roast date", "single origin" |

Conventions are only set when your samples are consistent. If they're not (some "EdTech", some "Edtech"), onbrand tells you to pick one instead of guessing.

See the whole kit: [`examples/fernwood/onbrand.json`](examples/fernwood/onbrand.json) and the guide it renders, [`examples/fernwood/VOICE.md`](examples/fernwood/VOICE.md).

## What else it does

| | |
|---|---|
| **Line numbers and PR annotations** | Every finding points at its line. In GitHub Actions the findings appear inline on the pull request diff |
| **Rewrite these first** | Long drafts get the 3 paragraphs that drift most, with the reasons, so editors know where to start |
| **Channel profiles** | `--channel instagram` applies that channel's rules from the kit (emoji allowed, shorter sentences) and its character limit. Platform names get their hard limit automatically: X 280, Instagram 2,200, LinkedIn 3,000, Google Ads headline 30 |
| **Competitor compare** | `measure` fingerprints any site; `diff` shows a similarity score, tone side by side, house-style differences and the words only one side uses |
| **Skip on purpose** | Wrap customer quotes and legal copy in `<!-- onbrand-off -->` ... `<!-- onbrand-on -->`, or skip a rule for one file with `<!-- onbrand-ignore OB-C05 -->` |
| **Word and PowerPoint** | Learn from and check `.docx` brand books and `.pptx` decks, no conversion needed |
| **Shareable report** | `--html report.html` writes a self-contained report with tone bars and findings, for people who don't live in a terminal |
| **Oxford spelling** | Knows British-with-ize (colour, organize) as its own house style, not a mix of errors |
| **MCP server** | `onbrand mcp` gives Claude Desktop, Cursor and any MCP client three tools: check copy, fix copy, and get the voice brief before writing |
| **Only what changed** | `--changed origin/main` (or `changed-only: true` in the Action) checks just the files a pull request touches |
| **Folders know their channel** | A `paths` map in the kit (`"content/social/**": "Instagram"`) applies the right channel profile to every file automatically |
| **SARIF** | `--format sarif` or `--sarif file` for GitHub code scanning and other review tools |
| **One kit for the whole team** | `--kit https://…/onbrand.json` loads a shared kit from a URL |
| **Big folders** | `--quiet` gives one line per file, the average, and the issues that come up most across all of them |
| **pre-commit** | A ready `.pre-commit-hooks.yaml`, so off-brand copy is caught before it is committed |

## Use it as a Claude skill

The repo is the skill. `SKILL.md` tells Claude to learn the fingerprint from your samples, fill in the human parts by actually reading your copy, and from then on to check and rewrite drafts against it. It keeps every fact, price and legal line in a rewrite, never invents proof, and re-checks its own copy before handing it over.

**Claude Code**

```bash
git clone https://github.com/aijacob/onbrand ~/.claude/skills/onbrand
```

Then ask: *"Build our brand voice from https://ourbrand.com and the posts in content/social"*, *"Is this LinkedIn post on brand?"* or *"Write the launch email in our voice."*

**Claude apps**: download this repo as a zip and add it in Claude's skills settings.

## Use it as a CLI

No install, no dependencies. Node 18 or newer.

```bash
# Learn
npx onbrand learn https://yourbrand.com --crawl 15 --brand "Your Brand"
npx onbrand learn content/blog newsletters/ --brand "Your Brand"
npx onbrand init --preset friendly --brand "New Brand"    # no samples yet

# Check
npx onbrand check drafts/launch-email.md
npx onbrand check "content/**/*.md" --min-score 80 --html report.html
npx onbrand check caption.txt --channel instagram
pbpaste | npx onbrand check -

# Compare with a competitor
npx onbrand measure https://competitor.com --crawl 10 --kit competitor.json
npx onbrand diff onbrand.json competitor.json

# Fix and share
npx onbrand fix drafts/launch-email.md --write
npx onbrand guide
npx onbrand prompt
```

| Command | What it does |
|---|---|
| `learn <url\|file\|folder>...` | Build or refresh `onbrand.json` and `VOICE.md` from samples. Keeps your hand-written fields |
| `check <file\|url\|folder\|->...` | Score drafts. Markdown, HTML, text, .docx and .pptx; folders and quoted globs work |
| `fix <file\|->` | Safe fixes only: brand term casing, spelling variant, preferred words. Never touches tags, code, links or `onbrand-off` regions |
| `measure <url\|file\|folder>...` | Fingerprint any copy without touching your kit. Add `--kit other.json` to save it |
| `diff <kit-a> <kit-b>` | Compare two voices: you vs a competitor, or last year vs now |
| `explain <rule>` | What a rule measures and how to fix it, e.g. `onbrand explain OB-L04` |
| `mcp` | Run as an MCP server (see below) |
| `guide` | Rebuild `VOICE.md` after you edit the kit |
| `prompt` | Print the voice as instructions for any AI writer |
| `init [--preset name]` | Start a kit by hand: `friendly`, `professional`, `playful`, `bold`, `technical` |
| `rules` | List every check |

| Option | What it does |
|---|---|
| `--kit <file\|url>` | Kit to use or write (default `onbrand.json`). A URL loads a shared team kit |
| `--brand "<name>"` | Brand name. Also added to brand terms |
| `--crawl <n>` | `learn`, `measure`: follow up to n same-site pages |
| `--exclude <regex>` | `learn`, `measure`, `check`: skip URLs or files that match |
| `--channel <name>` | `check`: apply a channel profile from the kit |
| `--guide <file\|none>` | `learn`: where to write the guide |
| `--format text\|json\|md\|github\|sarif` | `check` output (`github` prints PR annotations); `diff` takes text, json or md |
| `--changed <git-ref>` | `check`: only files changed since that ref, plus uncommitted work |
| `--quiet` | `check`: one line per file plus the summary |
| `--min-score <n>` | `check`: exit 1 below n |
| `--fail-on high\|medium\|low` | `check`: exit 1 on any finding at that severity or worse |
| `--tolerance <n>` | `check`: allowed drift in spreads (default 1.5) |
| `--ignore <ids>` | Skip rules, e.g. `--ignore OB-C07,OB-M03` |
| `--out <file>` | `check`: also write a markdown report |
| `--html <file>` | `check`: also write a shareable HTML report |
| `--sarif <file>` | `check`: also write SARIF |
| `--write` | `fix`: change the file in place |

## Use it as a GitHub Action

Commit your `onbrand.json`, then check content on every pull request:

```yaml
name: brand-voice
on: [pull_request]

jobs:
  onbrand:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0   # lets changed-only see where the branch started
      - uses: aijacob/onbrand@v1.1.1
        with:
          files: "content/**/*.md"
          min-score: 80
          changed-only: true
```

| Input | Default | |
|---|---|---|
| `files` | required | Space-separated files, folders or quoted globs |
| `kit` | `onbrand.json` | Path to the kit |
| `min-score` | `0` | Fail below this score |
| `fail-on` | | `high`, `medium` or `low` |
| `channel` | | Channel profile from the kit |
| `tolerance` | kit value | Allowed drift in spreads |
| `ignore` | | Comma-separated rule ids |
| `changed-only` | `false` | On pull requests, only check files changed against the base branch |
| `sarif` | | Also write SARIF to this path |
| `html` | | Also write an HTML report to this path |

Outputs `score` and `verdict`, annotates each finding on its line in the pull request, and writes a markdown report to the job summary.

Send findings to the Security tab as well:

```yaml
      - uses: aijacob/onbrand@v1.1.1
        with:
          files: content
          changed-only: true
          sarif: onbrand.sarif
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: onbrand.sarif
```

## Use it as an MCP server

Any MCP client can check, fix and write copy in your voice. Claude Desktop (`claude_desktop_config.json`), Cursor (`.cursor/mcp.json`) and VS Code use the same shape:

```json
{
  "mcpServers": {
    "onbrand": {
      "command": "npx",
      "args": ["-y", "onbrand", "mcp", "--kit", "/path/to/onbrand.json"]
    }
  }
}
```

| Tool | What it does |
|---|---|
| `onbrand_voice` | Returns the voice as a writing brief. Ask your assistant to read it before writing |
| `onbrand_check` | Scores text or a file against the kit, with findings, lines and hotspots |
| `onbrand_fix` | Applies the safe fixes and lists the changes |

The kit is re-read on every call, so edits to `onbrand.json` apply straight away.

## Use it with pre-commit

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/aijacob/onbrand
    rev: v1.1.1
    hooks:
      - id: onbrand
```

By default the hook fails on high-severity findings only. Change it with `args: [--min-score, "80"]`.

## The kit file

`onbrand.json` is plain JSON with a [schema](schema.json) for editor autocomplete. The parts you write by hand:

```json
{
  "brand": "Fernwood",
  "description": "A small coffee roaster that talks like the person behind the counter: warm, plain, a little dry, and always specific.",
  "audience": "Home brewers in the UK who care about fresh beans but do not want a lecture.",
  "traits": [{ "is": "Warm", "not": "gushy" }, { "is": "Confident", "not": "salesy" }],
  "lexicon": {
    "avoid": ["artisan", "premium", "indulge"],
    "prefer": { "members": ["subscribers"] },
    "extraTerms": ["Night Shift"],
    "notTerms": ["Mara", "Priya"],
    "allow": []
  },
  "conventionsOverride": { "spelling": "uk" },
  "channels": {
    "Website": "The full voice. One clear next step per section.",
    "Instagram": { "guide": "One idea per post.", "conventions": { "emoji": "allow" }, "maxChars": 600 }
  },
  "paths": { "content/social/**": "Instagram" },
  "examples": {
    "do": ["Coffee is fresh food. The roast date is on the bag, so you can check our homework."],
    "dont": ["Indulge in our premium artisanal blends, expertly crafted to elevate your coffee experience!"]
  },
  "tolerance": 1.5
}
```

Everything else (`metrics`, `tone`, `conventions`, `terms`, signature words) is learned, and refreshed each time you run `learn`.

## Scoring

Start at 100. Each finding subtracts: high 8, medium 4, low 2, info 0. 30 rules in all. **90+** on brand, **75+** close, **55+** drifting, below that off brand. Every rule, with what it measures and how to fix it: [references/rules.md](references/rules.md).

The score measures *how* something is written, not whether it's good. A draft can match the voice and still say nothing. That's what the skill's judgment pass, and you, are for.

## Programmatic use

```bash
npm i onbrand
```

```js
import { learn, checkText, guide } from 'onbrand';

const kit = await learn(['https://example.com', 'content/'], { brand: 'Example', crawl: 10 });
const report = checkText('Unlock a seamless new way to brew!', kit, { channel: 'instagram' });
console.log(report.score, report.verdict, report.findings, report.hotspots);
```

## Limits

- English only for spelling, cliches and readability. Metrics like sentence length still work on other Latin-script languages; check results with care. Arabic and other scripts are read but not scored meaningfully yet.
- The fingerprint is only as good as the samples. Under 1,500 words, treat it as a sketch.
- It counts; it doesn't read. Quoted reviews, legal copy and product names can trip a rule for good reason. Use `--ignore` or `allow`.
- JavaScript-rendered sites return an empty shell to any fetch. Save the rendered HTML or point `learn` at your content files.

## More tools by the same author

- [pagelift](https://github.com/aijacob/pagelift): landing page CRO audit
- [citable](https://github.com/aijacob/citable): GEO audit, how citable your site is by AI answers
- [unbot](https://github.com/aijacob/unbot): find and remove the tells of AI-generated writing
- [golive](https://github.com/aijacob/golive): launch-readiness checks before you ship
- [preflight](https://github.com/aijacob/preflight): pre-launch security audit
- [unslop-kit](https://github.com/aijacob/unslop-kit): skills that turn AI-looking UI into designed UI

## Contributing

Metrics live in [`src/fingerprint.js`](src/fingerprint.js), house style in [`src/conventions.js`](src/conventions.js), word lists in [`src/lexicon.js`](src/lexicon.js) and checks in [`src/check.js`](src/check.js). New rules need a test in `test/` and a row in `references/rules.md`. Run `npm test` (Node 18, 20 and 22 in CI).

## License

Apache 2.0 © [Athul Iyju Jacob](https://athuliyjujacob.com)

**Using onbrand in your own project?** If you share it or something built on it, keep the [NOTICE](https://github.com/aijacob/onbrand/blob/main/NOTICE) file with it, as the license asks. A visible credit is optional and always welcome:

```md
[![Made with onbrand](https://img.shields.io/badge/made_with-onbrand-E4683A)](https://github.com/aijacob/onbrand)
```

<p align="center"><img src="assets/logo.svg" alt="onbrand logo" width="56"></p>
