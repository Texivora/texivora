/** A name in lower case with single dashes, such as `muted-foreground`. */
export function slug(name: string) {
  return name
    .replace(/([a-z\d])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** What a kind's names often start with, which says nothing within the kind. */
const prefixes =
  /^(?:(?:colors?|spacing|space|radius|radii|rounded|border-radius|font-size|font-family|font|typography|text-style)-)+(?=.)/;

/** A name without the words that only say what kind of value it is. */
export function shortName(name: string) {
  const short = slug(name);

  return short.replace(prefixes, '');
}

/** A name to show, such as `Muted foreground`. */
export function readableName(name: string) {
  const words = shortName(name).replaceAll('-', ' ').slice(0, 50).trim();

  return words ? `${words[0]!.toUpperCase()}${words.slice(1)}` : 'Imported';
}
