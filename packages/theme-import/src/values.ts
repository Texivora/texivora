import { calc } from '@csstools/css-calc';
import { clampChroma, formatHex, formatHex8, parse } from 'culori';
import type { ImportedFont } from './types';

const rootFontSize = 16;
/** Colors written as the channels of `hsl()`, as older shadcn themes do. */
const hslChannels =
  /^-?[\d.]+(?:deg)?\s+[\d.]+%\s+[\d.]+%(?:\s*\/\s*[\d.]+%?)?$/;
/** Colors written as the channels of `rgb()`. */
const rgbChannels = /^\d{1,3}(?:\s+|\s*,\s*)\d{1,3}(?:\s+|\s*,\s*)\d{1,3}$/;

/** A CSS color as the hex a theme stores, or undefined when it is not one. */
export function readColor(value: string) {
  const text = value.trim();

  if (text.toLowerCase() === 'transparent') {
    return 'transparent';
  }

  const css = hslChannels.test(text)
    ? `hsl(${text})`
    : rgbChannels.test(text)
      ? `rgb(${text})`
      : text;

  // Bare digits, such as a font weight, would read as a hex color.
  if (/^\d/.test(css)) {
    return undefined;
  }

  const color = parse(css);

  if (!color) {
    return undefined;
  }

  const shown = clampChroma(color, 'oklch');

  return (color.alpha ?? 1) < 1 ? formatHex8(shown) : formatHex(shown);
}

function calculated(value: string) {
  return calc(value, { precision: 4 }).trim();
}

/** A CSS length in pixels, or undefined for other units and values. */
export function readLength(value: string) {
  const pixels = value.replace(
    /(-?\d*\.?\d+)r?em\b/g,
    (_, amount: string) => `${Number(amount) * rootFontSize}px`,
  );
  const match = /^(-?\d*\.?\d+)(px)?$/.exec(calculated(pixels));
  const length = Number(match?.[1]);

  // Only zero needs no unit.
  return match && Number.isFinite(length) && (match[2] || length === 0)
    ? Math.round(length * 100) / 100
    : undefined;
}

/** A number without a unit. */
export function readNumber(value: string) {
  const text = calculated(value);

  return /^-?\d*\.?\d+$/.test(text) ? Number(text) : undefined;
}

const nearest: [RegExp, ImportedFont['family']][] = [
  [/mono|consolas|menlo|courier|code\b/, 'monospace'],
  [/trebuchet/, 'Trebuchet MS'],
  [/verdana|tahoma/, 'Verdana'],
  [/^(?:arial|helvetica)/, 'Arial'],
  [/^georgia/, 'Georgia'],
  [
    /(?<!sans[ -]?)serif|playfair|merriweather|garamond|lora|times|baskerville|didot|bodoni/,
    'serif',
  ],
];

const deviceFonts = [
  'sans-serif',
  'serif',
  'monospace',
  'Arial',
  'Georgia',
  'Verdana',
  'Trebuchet MS',
];

/** The closest font that every device has to a CSS font list. */
export function readFont(value: string) {
  const [first = '', ...others] = value
    .split(',')
    .map((family) => family.trim().replace(/^["']|["']$/g, ''))
    // Next.js gives the fonts it serves names such as `__Inter_f367f3`.
    .map((family) =>
      family.replace(/^__(.+)_[\da-f]{6}$/, '$1').replaceAll('_', ' '),
    )
    .filter(Boolean);
  const known = deviceFonts.find(
    (family) => family.toLowerCase() === first.toLowerCase(),
  );
  // The font itself says more than what it falls back to.
  const family =
    known ??
    nearest.find(([pattern]) => pattern.test(first.toLowerCase()))?.[1] ??
    (others.at(-1)?.toLowerCase() === 'monospace'
      ? 'monospace'
      : others.at(-1)?.toLowerCase() === 'serif'
        ? 'serif'
        : 'sans-serif');

  return { family, original: first };
}
