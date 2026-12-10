---
name: onbrand
description: Brand voice kit. Use when asked to define, capture or document a brand voice or tone of voice, build a style guide from existing copy, check whether a draft, post, email, ad, deck or page sounds on brand, rewrite copy in a brand's voice, write new marketing copy that must match an existing brand, compare a brand's voice with a competitor's, keep several writers or AI tools consistent, or add a brand voice check to CI. Learns a measurable voice fingerprint from real samples with a zero-dependency CLI, scores drafts against it, then does the judgment pass and rewrites.
---

# onbrand

Learn how a brand actually writes, then keep every draft on it. Two layers:

1. **The kit** (`bin/onbrand.js`, next to this file): a deterministic fingerprint learned from real samples. Rhythm, tone, house style, exact brand terms, signature vocabulary and cliches. Saved as `onbrand.json` plus a readable `VOICE.md`. Same draft, same kit, same score.
2. **Judgment** (you): the things numbers cannot hold. Personality traits, audience, what the brand would never say, how the voice shifts by channel, and the rewrite itself.

The numbers keep you honest. You keep the numbers human. Never skip either.

Node 18 or newer, no install step. Call it as `node <skill-dir>/bin/onbrand.js <command>`.

## Pick the job

| The person wants | Do |
|---|---|
| "Define our brand voice", "make a style guide", "how do we sound?" | Build a kit (below) |
| "Is this on brand?", "check this post", "review this copy" | Check (below) |
| "Rewrite this in our voice", "make it sound like us" | Check, then rewrite, then re-check |
| "Write a caption / email / ad for us" | Load the kit, write, check, fix until it passes |
| "Fix the brand names and spelling in this file" | `fix --write` |
| "How do we sound compared to <competitor>?" | Compare (below) |
| "Check all our blog posts", "give me a report for the team" | `check <folder> --html report.html` |
| "Stop off-brand copy getting merged" | GitHub Action (see README) |

If a kit already exists (`onbrand.json`, `.onbrand.json` or `brand-voice.json` in the project, or one the person points to), use it. Do not rebuild it unless asked.

## Build a kit

### 1. Get real samples

The fingerprint is only as good as the samples. Ask once, plainly, for the writing the brand is proudest of: the website, 5 to 20 posts, a few newsletters or emails, product pages. Aim for 1,500+ words; 5,000+ is better.

- A website: `learn https://brand.com --crawl 15` reads up to 15 pages on that site and skips nav, footers, cookie bars and repeated blocks.
- Files or folders: `learn content/ emails/ about.md brand-book.docx pitch.pptx`. Markdown, HTML, text, Word and PowerPoint all work.
- Skip parts of a site or folder with `--exclude "blog/tag|careers|legal"` (a regular expression).
- Pasted copy: save it to a `.md` file first, one piece per paragraph block.
- Social captions: put each caption in its own paragraph in one `.md` file.

Leave out copy the person says is off brand, legal pages, job ads and anything written by an agency they fired. If they only have a little, say the confidence is low and build anyway.

If there are no samples at all, start from a preset and say so: `init --preset friendly|professional|playful|bold|technical --brand "Name"`.

### 2. Learn

```bash
node <skill-dir>/bin/onbrand.js learn <samples...> --brand "Brand Name"
```

This writes `onbrand.json` and `VOICE.md` in the current folder (`--kit path.json` to put the kit elsewhere). Read the terminal summary: tone sliders, rhythm, conventions, brand terms, signature words, and any `!` notes about inconsistent spellings.

Sanity-check the learned terms. Put people's names, places and anything else that is not a brand term in `lexicon.notTerms` (they stay out on every re-learn); add missing ones to `lexicon.extraTerms`. Never invent a convention the samples do not show. If the samples are inconsistent (some UK, some US spelling), ask which is right and set it in `conventionsOverride`.

### 3. Add what numbers cannot see

Read the samples yourself and fill the hand-written fields in `onbrand.json`. Work through `references/voice-playbook.md`. At minimum:

- `description`: how the brand sounds, in one line, written in that voice.
- `audience`: who it writes for and what they already know.
- `traits`: 3 to 5 `{ "is": "...", "not": "..." }` pairs. The "not" is the guardrail ("Confident, not salesy").
- `lexicon.avoid`: words the brand would never use. `lexicon.prefer`: `{ "members": ["subscribers"] }`.
- `channels`: how the voice shifts for website, Instagram, LinkedIn, email, ads, WhatsApp, packaging. Only the channels they use. A string is guidance; an object can change the rules for `check --channel`, e.g. `"Instagram": { "guide": "One idea per post.", "conventions": { "emoji": "allow" }, "maxChars": 600 }`. Platform names get their hard character limit automatically.
- `examples.do`: 3 real lines from the samples that are unmistakably them. `examples.dont`: 2 lines that are plausible but wrong. Quote real lines for `do`; never make up "brand" lines and present them as theirs.

If the brand keeps copy for one channel in its own folder, add `paths`, e.g. `{ "content/social/**": "Instagram" }`. Then rebuild the guide: `node <skill-dir>/bin/onbrand.js guide`. These fields survive future `learn` runs.

### 4. Hand it over

Give the person `VOICE.md` and `onbrand.json`. Tell them the "For AI writers" block at the bottom of `VOICE.md` can go straight into a system prompt, `CLAUDE.md`, `AGENTS.md` or a custom GPT, that `check` keeps future drafts honest, and that `onbrand mcp` puts the kit inside Claude Desktop or Cursor (setup in the README). If they want a polished, shareable brand voice document, make it from `VOICE.md` in whatever document format the session offers.

## Check and rewrite

```bash
node <skill-dir>/bin/onbrand.js check <file|url|folder|-> --format json
```

Add `--channel <name>` when the draft is for a specific channel in the kit (files under a folder listed in the kit's `paths` get their channel automatically). Read `score`, `verdict`, `findings` (each with a `line` where it can be placed), `hotspots` (the paragraphs to rewrite first), `metrics` (value, target, direction) and `tone` (draft vs brand on each axis). Rule ids are explained in `references/rules.md`, or run `node <skill-dir>/bin/onbrand.js explain OB-L04`.

If a draft quotes a customer, a partner or legal copy, wrap that part in `<!-- onbrand-off -->` ... `<!-- onbrand-on -->` rather than letting it drag the score down. For many files at once, `check <folder> --quiet --html report.html` gives one line per file, the issues that come up most, and a shareable report. In a git repo, `--changed origin/main` limits it to what the branch touched.

Sanity-check before reporting. The detector counts, it does not read. Drop a finding the context plainly contradicts (a quoted customer review with an exclamation mark, a legal line that must stay passive, a product name that legitimately contains a cliche word) and say you dropped it.

Then report in this shape:

```
onbrand: <draft>  ·  <score>/100 (<verdict>)  ·  <one-line read in plain words>

What is off (most important first, 3 to 6 items)
- <problem> | <where, quoted> | <fix>

Tone: <draft vs brand on any axis 15+ apart, in words: "more formal and less warm than the brand">

Rewrite
<the full draft rewritten in the brand voice, same facts, same length unless asked>

After: <new score>/100
```

For the rewrite:

- Keep every fact, offer, price, date, legal line and name exactly. Change how it is said, not what is said.
- Never invent proof, numbers, quotes or claims to make it sound more like the brand. Use `[placeholders]`.
- Use the brand's own signature words and phrases where they fit naturally. Do not stuff them in.
- Match the channel: check `channels` in the kit.
- Re-run `check` on your rewrite. Aim for 90+. If a rule still fires and the copy is right anyway, say why instead of mangling it.

## Write new copy in the voice

1. Run `node <skill-dir>/bin/onbrand.js prompt` and treat the output as your brief, along with `traits`, `channels` and `examples` from the kit.
2. Write the piece.
3. Save it to a temp file and `check` it. Fix what is real, re-check, deliver at 90+.
4. Deliver the copy, not the process. Mention the score in one line.

## Compare with a competitor

```bash
node <skill-dir>/bin/onbrand.js measure https://competitor.com --crawl 10 --kit competitor.json --brand "Competitor"
node <skill-dir>/bin/onbrand.js diff onbrand.json competitor.json --format md
```

`measure` fingerprints any copy; with `--kit` it saves the result without touching the brand's own kit or guide. `diff` gives a similarity score, tone side by side, the biggest metric gaps, house-style differences and the vocabulary only one side uses. Turn that into positioning advice: where the voices overlap, the brand has to win on what it says; where they differ, name the difference and keep it.

## Fix mode

`fix <file> --write` applies only mechanical changes: exact brand term casing, the brand's spelling variant and `prefer` swaps. It never touches HTML tags, attributes, code, link targets or `onbrand-off` regions, and it does not edit .docx or .pptx files. Everything else (rhythm, tone, cliches) needs a rewrite, which is your job.

## Rules

- The kit reflects the samples, not your taste. If the brand uses exclamation marks, so do you.
- Short copy (headlines, CTAs, captions under about 60 words) only gets word and style checks. Say so; do not pretend the rhythm was measured.
- Keep the person's language. A kit learned from Arabic or bilingual copy works on the same language only; the cliche list and spelling rules are English.
- Do not put customers' personal data into the kit or the examples.
