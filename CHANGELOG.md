# Changelog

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
