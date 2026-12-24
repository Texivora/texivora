export type Style = Record<string, string | number | undefined>;

// React treats these as unitless; every other number is a pixel length.
const unitless = new Set([
  'opacity',
  'fontWeight',
  'lineHeight',
  'flexShrink',
  'flexGrow',
  'zIndex',
]);

/**
 * A style object as CSS declarations. `important` lets them win over an
 * element's `style` attribute, which Studio's canvas draws with.
 */
export function declarations(style: Style, options?: { important?: boolean }) {
  const suffix = options?.important ? ' !important' : '';

  return Object.entries(style)
    .filter(
      (entry): entry is [string, string | number] =>
        entry[1] !== undefined && !/[;{}<>]/.test(String(entry[1])),
    )
    .map(([property, value]) => {
      const name = property.replace(
        /[A-Z]/g,
        (letter) => `-${letter.toLowerCase()}`,
      );
      const text =
        typeof value === 'number' && !unitless.has(property)
          ? `${value}px`
          : String(value);

      return `${name}:${text}${suffix}`;
    })
    .join(';');
}
