/** The first letters of a name's first two words, for when it has no icon. */
export function monogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);

  return (
    words.map((word) => Array.from(word)[0]?.toUpperCase()).join('') || '?'
  );
}
