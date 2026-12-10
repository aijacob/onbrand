// Minimal glob support shared by the CLI (quoted patterns work in every shell, Windows included)
// and by the kit's "paths" map that assigns channels to folders.

export function globToRegex(pattern) {
  const norm = String(pattern).replace(/\\/g, '/').replace(/^\.\//, '');
  const body = norm
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\*\*\//g, '\u0001')
    .replace(/\*\*/g, '\u0002')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0001/g, '(?:.*/)?')
    .replace(/\u0002/g, '.*');
  return new RegExp(`^(?:\\./)?${body}$`, 'i');
}

export function globMatch(pattern, path) {
  const p = String(path).replace(/\\/g, '/').replace(/^\.\//, '');
  return globToRegex(pattern).test(p);
}

// The fixed folder in front of the first wildcard, to know where to start walking.
export function globBase(pattern) {
  const fixed = [];
  for (const part of String(pattern).replace(/\\/g, '/').split('/')) {
    if (/[*?]/.test(part)) break;
    fixed.push(part);
  }
  return fixed.join('/') || '.';
}
