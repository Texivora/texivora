/** The section anchor a layer name answers to, as used by `#section` links. */
export function sectionId(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
