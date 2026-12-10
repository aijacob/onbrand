import { loadSources, loadRaw, proseFrom } from './extract.js';
import { learnKit, presetKit, loadKit, normalizeKit, findKit, emptyKit, PRESETS } from './kit.js';
import { check, RULES, CATEGORIES, POINTS, applyInlineControls, resolveChannel, PLATFORM_LIMITS } from './check.js';
import { diff, diffMarkdown } from './diff.js';
import { globMatch } from './glob.js';
import { fix } from './fix.js';
import { guide, prompt, rules } from './guide.js';
import { measure, tone, METRICS, TONE } from './fingerprint.js';

export {
  loadSources, loadRaw, proseFrom, learnKit, presetKit, loadKit, normalizeKit, findKit, emptyKit, PRESETS,
  check, RULES, CATEGORIES, POINTS, fix, guide, prompt, rules, measure, tone, METRICS, TONE,
  applyInlineControls, resolveChannel, PLATFORM_LIMITS, diff, diffMarkdown,
};

// Learn a kit straight from URLs, files or folders.
export async function learn(targets, opts = {}) {
  const docs = await loadSources([].concat(targets), opts);
  if (!docs.length) throw new Error('no readable prose found in the samples');
  return learnKit(docs, opts);
}

// Check a string of copy against a kit object. Honors <!-- onbrand-off/on --> and <!-- onbrand-ignore ... -->.
export function checkText(content, kit, opts = {}) {
  const ctl = applyInlineControls(content);
  return check(proseFrom(ctl.content, opts.kind), normalizeKit(kit), {
    ...opts, source: ctl.content, ignore: [...(opts.ignore || []), ...ctl.ignore],
  });
}

// The channel a file belongs to, from the kit's "paths" map ({ "content/social/**": "Instagram" }).
export function channelForPath(kit, target) {
  for (const [pattern, channel] of Object.entries(kit?.paths || {})) {
    if (typeof channel === 'string' && globMatch(pattern, target)) return channel;
  }
  return undefined;
}

// Check a URL or file against a kit object.
export async function checkTarget(target, kit, opts = {}) {
  const { content, kind } = await loadRaw(target);
  const channel = opts.channel || channelForPath(kit, target);
  return checkText(content, kit, { ...opts, channel, kind, target });
}

// Fingerprint any copy without saving a kit.
export async function measureSources(targets, opts = {}) {
  return learn(targets, opts);
}
