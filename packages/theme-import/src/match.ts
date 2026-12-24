import type { ProjectTheme } from '@texivora/kernel';
import { shortName } from './names';
import type { ImportedTheme, ThemeMatches } from './types';

type Named = {
  key: string;
  name: string;
  id?: string | undefined;
  role?: string | undefined;
};
type Token = { id: string; name: string; role?: string | undefined };

/** Fonts replace the font of several text styles at once. */
export const fontTargets = {
  heading: 'font:heading',
  body: 'font:body',
} as const;

/** What other design systems call each role, most telling first. */
const aliases: Record<string, readonly string[]> = {
  background: ['background', 'bg', 'canvas', 'page', 'base-100', 'body-bg'],
  surface: ['surface', 'card', 'panel', 'base-200', 'muted', 'secondary'],
  text: ['text', 'foreground', 'fg', 'ink', 'base-content', 'body-color'],
  mutedText: [
    'muted-text',
    'muted-foreground',
    'text-muted',
    'text-secondary',
    'foreground-muted',
    'fg-muted',
  ],
  primary: ['primary', 'brand', 'accent'],
  onPrimary: [
    'on-primary',
    'primary-foreground',
    'primary-content',
    'primary-text',
    'text-on-primary',
  ],
  border: ['border', 'outline', 'line', 'divider'],
  small: ['small', 'sm'],
  medium: ['medium', 'md', 'default', 'base', 'radius'],
  large: ['large', 'lg'],
  heading1: ['heading-1', 'heading1', 'h1', 'title', 'display'],
  heading2: ['heading-2', 'heading2', 'h2'],
  heading3: ['heading-3', 'heading3', 'h3'],
  body: ['body', 'base', 'paragraph', 'default'],
  button: ['button', 'label'],
  [fontTargets.heading]: ['heading', 'headings', 'display', 'title'],
  [fontTargets.body]: ['body', 'sans', 'base', 'text', 'default', 'family'],
};

/** The imported value that fits a token best, if any does. */
function bestMatch(
  token: Token,
  values: readonly Named[],
  /** Whether every value that has a role says so. */
  complete = false,
) {
  const known = values.find(
    (value) =>
      (token.role !== undefined && value.role === token.role) ||
      (value.role === undefined && value.id === token.id),
  );

  // A theme from Texivora says what each value is for.
  if (known || (complete && token.role)) {
    return known;
  }

  const open = values.filter((value) => complete || !value.role);
  // Tokens added by an earlier import have IDs of their own but keep the name,
  // so importing the same theme again updates them.
  const same = open.find(
    (value) => value.name.toLowerCase() === token.name.toLowerCase(),
  );

  if (same) {
    return same;
  }

  const names = open
    .map((value) => ({ value, name: shortName(value.name) }))
    .filter(({ name }) => name);
  const wanted = [
    shortName(token.name),
    ...(aliases[token.role ?? token.id] ?? []),
  ];

  for (const word of wanted) {
    const exact = names.find(({ name }) => name === word);

    if (exact) {
      return exact.value;
    }
  }

  // Names from a design system often start with a group, such as `brand`.
  for (const word of token.role ? wanted : []) {
    const ending = names.find(({ name }) => name.endsWith(`-${word}`));

    if (ending) {
      return ending.value;
    }
  }

  return undefined;
}

/** Which imported value each token of a theme should take, to start from. */
export function suggestMatches(
  theme: ProjectTheme,
  imported: ImportedTheme,
): ThemeMatches {
  const matches: ThemeMatches = {};

  for (const kind of ['colors', 'spacing', 'radii', 'textStyles'] as const) {
    for (const token of theme[kind]) {
      const match = bestMatch(
        token,
        imported[kind],
        imported.colorScheme !== undefined,
      );

      if (match) {
        matches[token.id] = match.key;
      }
    }
  }

  const fonts = imported.fonts.filter((font) => font.family !== 'monospace');
  const body =
    bestMatch({ id: fontTargets.body, name: 'body' }, fonts) ??
    (fonts.length === 1 ? fonts[0] : undefined);
  // Without a font of their own, headings use the page's.
  const heading =
    bestMatch({ id: fontTargets.heading, name: 'heading' }, fonts) ?? body;

  if (body) {
    matches[fontTargets.body] = body.key;
  }

  if (heading) {
    matches[fontTargets.heading] = heading.key;
  }

  return matches;
}
