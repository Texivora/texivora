import type { FontFace } from '@texivora/core-plugin';
import { z } from 'zod';
import { type CatalogFont, type Fallback, fontName } from './index';

const api = 'https://api.fontsource.org/v1';
const files = 'https://cdn.jsdelivr.net';

/** The licenses that let anyone serve a font with a site or put it in an app. */
const licenses: Readonly<Record<string, string>> = {
  'OFL-1.1': 'Open Font License',
  'Apache-2.0': 'Apache License 2.0',
  MIT: 'MIT License',
  'CC0-1.0': 'Public domain',
  Unlicense: 'Public domain',
};

/** Shown before anyone searches: well made, and different from each other. */
const suggested = [
  'inter',
  'dm-sans',
  'work-sans',
  'montserrat',
  'poppins',
  'space-grotesk',
  'lora',
  'merriweather',
  'playfair-display',
  'fraunces',
  'source-serif-4',
  'jetbrains-mono',
];
const maximumFound = 20;
/** Each file is two requests, and one action can only make so many. */
const maximumFiles = 18;
/** The catalog changes about once a day. */
const catalogLasts = 60 * 60 * 1000;

const listed = z.object({
  id: z.string(),
  family: z.string(),
  subsets: z.array(z.string()),
  weights: z.array(z.number()),
  styles: z.array(z.string()),
  defSubset: z.string(),
  variable: z.boolean(),
  category: z.string(),
  license: z.string(),
});
type Listed = z.infer<typeof listed>;

const details = listed.extend({
  npmVersion: z.string().regex(/^[\w.-]+$/),
  unicodeRange: z.record(z.string(), z.string()).default({}),
});

const axes = z.object({
  axes: z.object({ wght: z.object({ min: z.string(), max: z.string() }) }),
});

async function read(url: string) {
  const response = await fetch(url);

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${url} answered ${response.status}`);
  }

  return response;
}

function fallbackOf({ category }: Listed): Fallback {
  switch (category) {
    case 'serif':
      return 'serif';
    case 'monospace':
      return 'monospace';
    default:
      return 'sans-serif';
  }
}

/** Whether a site can use it, and its name can be used in text styles. */
function isUsable({ category, family, license }: Listed) {
  return (
    category !== 'icons' &&
    Object.hasOwn(licenses, license) &&
    fontName.safeParse(family).success
  );
}

/** Of the weights it has, the one that is closest to regular text. */
function regularWeight(weights: readonly number[]) {
  return weights.reduce((closest, weight) =>
    Math.abs(weight - 400) < Math.abs(closest - 400) ? weight : closest,
  );
}

function shown(font: Listed): CatalogFont {
  const { id, family, license, weights, styles, defSubset } = font;
  const style = styles.includes('normal') ? 'normal' : 'italic';

  return {
    id,
    name: family,
    fallback: fallbackOf(font),
    license: licenses[license] ?? license,
    preview: `${files}/fontsource/fonts/${id}@latest/${defSubset}-${regularWeight(weights)}-${style}.woff2`,
  };
}

let catalog: { fonts: Promise<Listed[]>; readAt: number } | undefined;

async function readCatalog() {
  const response = await read(`${api}/fonts`);
  const found = z.array(z.unknown()).parse(await response.json());

  // One that is described in another way must not hide all others.
  return found.flatMap((item) => {
    const { data } = listed.safeParse(item);

    return data && isUsable(data) && data.weights.length > 0 ? [data] : [];
  });
}

/** What everyone can add. It is the same for all, so it is kept for a while. */
async function openFonts() {
  if (!catalog || catalog.readAt < Date.now() - catalogLasts) {
    const fonts = readCatalog();
    catalog = { fonts, readAt: Date.now() };
    fonts.catch(() => {
      catalog = undefined;
    });
  }

  return catalog.fonts;
}

export async function findFonts(search: string): Promise<CatalogFont[]> {
  const fonts = await openFonts();
  const wanted = search.trim().toLowerCase();

  if (!wanted) {
    return suggested.flatMap((id) => {
      const font = fonts.find((item) => item.id === id);

      return font ? [shown(font)] : [];
    });
  }

  const found = fonts.filter(({ family }) =>
    family.toLowerCase().includes(wanted),
  );

  // What starts with the search comes first.
  return [
    ...found.filter(({ family }) => family.toLowerCase().startsWith(wanted)),
    ...found.filter(({ family }) => !family.toLowerCase().startsWith(wanted)),
  ]
    .slice(0, maximumFound)
    .map(shown);
}

type CatalogFile = Omit<FontFace, 'file'> & { url: string };

/** Of the languages it has, the ones to keep: its own first, then Latin. */
function keptSubsets({ defSubset, subsets, unicodeRange }: DetailedFont) {
  return [
    ...new Set([defSubset, 'latin', 'latin-ext', ...Object.keys(unicodeRange)]),
  ].filter((subset) => subsets.includes(subset));
}

type DetailedFont = z.infer<typeof details>;

/**
 * The files that a font is made of, the ones that most sites need first. A
 * browser only loads those with characters that a page shows.
 */
function filesOf(font: DetailedFont, weightRange: string | undefined) {
  const { id, npmVersion, styles, unicodeRange, weights } = font;
  const subsets = keptSubsets(font);
  const folder = `${files}/fontsource/fonts/${id}${weightRange ? ':vf' : ''}@${npmVersion}`;
  const regular = regularWeight(weights);
  const cuts = weightRange
    ? [weightRange]
    : [...weights]
        // Bold is the one after regular that text needs most.
        .sort(
          (one, other) =>
            Number(other === regular) - Number(one === regular) ||
            Number(other === 700) - Number(one === 700) ||
            one - other,
        )
        .map(String);

  function cut(weight: string, style: FontFace['style'], subset: string) {
    const characters = unicodeRange[subset];

    return {
      weight,
      style,
      ...(characters && { characters }),
      url: `${folder}/${subset}-${weightRange ? 'wght' : weight}-${style}.woff2`,
    } satisfies CatalogFile;
  }

  const [main = 'latin', ...others] = subsets;
  const kept = (['normal', 'italic'] as const).filter((style) =>
    styles.includes(style),
  );

  return [
    ...kept.flatMap((style) => cuts.map((weight) => cut(weight, style, main))),
    ...others.flatMap((subset) =>
      kept.flatMap((style) => cuts.map((weight) => cut(weight, style, subset))),
    ),
  ].slice(0, maximumFiles);
}

/** One font of the catalog, with its license and all of its files. */
export async function readFont(id: string) {
  const [font, range] = await Promise.all([
    read(`${api}/fonts/${id}`).then(async (response) =>
      details.parse(await response.json()),
    ),
    read(`${api}/variable/${id}`)
      .then(async (response) => axes.parse(await response.json()).axes.wght)
      // It has a file for each weight then.
      .catch(() => undefined),
  ]);

  if (font.id !== id || !isUsable(font) || font.weights.length === 0) {
    return undefined;
  }

  const weightRange =
    font.variable && range ? `${range.min} ${range.max}` : undefined;
  const license = await read(
    `${files}/npm/@fontsource${weightRange ? '-variable' : ''}/${id}@${font.npmVersion}/LICENSE`,
  );

  return {
    name: font.family,
    fallback: fallbackOf(font),
    license: licenses[font.license] ?? font.license,
    licenseText: await license.text(),
    files: await Promise.all(
      filesOf(font, weightRange).map(async ({ url, ...face }) => ({
        ...face,
        bytes: new Uint8Array(await (await read(url)).arrayBuffer()),
      })),
    ),
  };
}
