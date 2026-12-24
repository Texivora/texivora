/** Characters with a meaning of their own in SVG. */
const escapes: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '"': '&quot;',
};

function escapeSvg(text: string) {
  return text.replace(/[&<"]/g, (character) => escapes[character] ?? character);
}

/**
 * Puts a ribbon with a short word across the top right corner of a square
 * icon, to tell apart places that share it, such as a local copy and
 * production. Takes the icon as a data URL, because an icon can't load other
 * files, and returns a data URL of an SVG.
 */
export function labelIcon(icon: string, label: string) {
  // The ribbon has room for five letters; longer words are squeezed.
  const width = Math.min(64, label.length * 13);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="${escapeSvg(icon)}" width="100" height="100"/><g transform="translate(69 31) rotate(45)"><rect x="-75" y="-14" width="150" height="28" fill="#fbbf24"/><text y="8" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs" font-family="Arial, sans-serif" font-weight="700" font-size="23" fill="#081b2d">${escapeSvg(label)}</text></g></svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
