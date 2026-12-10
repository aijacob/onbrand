import { loadSources, loadRaw, proseFrom } from './extract.js';
import { learnKit, presetKit, loadKit, normalizeKit, findKit, emptyKit, PRESETS } from './kit.js';
import { check, RULES, CATEGORIES, POINTS } from './check.js';
import { fix } from './fix.js';
import { guide, prompt, rules } from './guide.js';
import { measure, tone, METRICS, TONE } from './fingerprint.js';

export {
  loadSources, loadRaw, proseFrom, learnKit, presetKit, loadKit, normalizeKit, findKit, emptyKit, PRESETS,
  check, RULES, CATEGORIES, POINTS, fix, guide, prompt, rules, measure, tone, METRICS, TONE,
};

// Learn a kit straight from URLs, files or folders.
export async function learn(targets, opts = {}) {
  const docs = await loadSources([].concat(targets), opts);
  if (!docs.length) throw new Error('no readable prose found in the samples');
  return learnKit(docs, opts);
}

// Check a string of copy against a kit object.
export function checkText(content, kit, opts = {}) {
  return check(proseFrom(content, opts.kind), normalizeKit(kit), opts);
}

// Check a URL or file against a kit object.
export async function checkTarget(target, kit, opts = {}) {
  const { content, kind } = await loadRaw(target);
  return check(proseFrom(content, kind), normalizeKit(kit), { ...opts, target });
}
