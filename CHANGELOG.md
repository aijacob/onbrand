# Changelog

## Unreleased

- The license is now Apache 2.0 instead of MIT, with a NOTICE file that credits Athul Iyju Jacob. Versions already released stay under MIT.

## 1.1.1 (2026-12-12)

**Distribution**
- On npm: `npx onbrand` and `npm i onbrand` replace the `github:aijacob/onbrand` install.
- Listed on the official MCP registry as `io.github.aijacob/onbrand`.
- Releases publish automatically through npm trusted publishing (GitHub OIDC) with provenance. No npm token is stored.

## 1.1.0 (2026-12-10)

**New**
- MCP server (`onbrand mcp`): check, fix and voice-brief tools for Claude Desktop, Cursor, VS Code and any MCP client.
- `--changed <git-ref>` and the Action's `changed-only` input: check only what a branch or pull request touched.
- `paths` in the kit map folders to channels, so every file gets the right profile automatically.
- SARIF output (`--format sarif`, `--sarif <file>`, Action input `sarif`) for GitHub code scanning.
- `--kit` accepts a URL, so a whole team can share one kit.
- `explain <rule>`, `--quiet`, `--exclude` for checks, and a "most common issues" summary across files.
- Action input `html` for the shareable report. `.pre-commit-hooks.yaml` for pre-commit.

**Fixed**
- "No." on its own no longer merges two sentences.
- Hyphenated compounds ("state-of-the-art") no longer count as long words.
- Names like "Lincoln Center" are no longer flagged or "fixed" as spelling mistakes.
- Multi-word terms no longer start with "The"; fragments like "Ts Cs" from "T&Cs" are gone, and "T&Cs", "R&D" and "AT&T" read as one word.
- Short headlines and CTAs in text and Markdown files are checked instead of dropped.
- Escaped markup and code-like blocks on web pages no longer count as brand copy.
- Brands that write their name in lower case ("innocent") and brands named only by a domain prefix are recognised.
- Markdown heading ids (`{#about}`) are stripped; HTML entities are decoded once, not twice.
- UTF-16 text files (Windows "Unicode") are read.
- Kits with wrong types (a string where a list belongs) are repaired instead of misbehaving; loading a kit no longer changes the object passed in.
- PowerPoint tables and grouped shapes are read.

## 1.0.0 (2026-12-10)

First release.

**Learn**
- Voice fingerprint from URLs (`--crawl`, `--exclude`), folders, Markdown, HTML, text, Word (.docx) and PowerPoint (.pptx).
- 16 metrics, 4 tone axes, 7 house-style conventions (including Oxford spelling), exact brand terms, signature words and phrases.
- Re-learning keeps every hand-written field, including `notTerms` for names that are not brand terms.

**Check**
- 30 rules, 0 to 100 score, line numbers on findings, "rewrite these first" hotspots.
- Channel profiles (`--channel`) with per-channel rules and platform character limits.
- Inline `<!-- onbrand-off -->` regions and `<!-- onbrand-ignore ... -->` per file.
- Text, JSON, Markdown, GitHub annotations and a shareable HTML report. `--min-score` and `--fail-on` for CI.

**Everything else**
- `fix`: safe fixes for brand term casing, spelling variant and preferred words.
- `measure` and `diff`: fingerprint a competitor and compare voices.
- `guide` and `prompt`: VOICE.md style guide and an instruction block for AI writers.
- `init` with 5 presets for brands with no samples yet.
- GitHub Action with PR annotations, Claude skill, JSON schema.
