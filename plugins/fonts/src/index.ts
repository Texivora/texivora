import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { core, font } from '@texivora/core-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import * as settingsUi from '@texivora/settings-ui-plugin';
import { theme } from '@texivora/theme-plugin';
import { z } from 'zod';

/** What draws text until a font is there, and what kind of font it is. */
export const fallback = z.enum(['sans-serif', 'serif', 'monospace']);
export type Fallback = z.infer<typeof fallback>;

export const fontName = z
  .string()
  .trim()
  .min(1, 'Give the font a name.')
  .max(60, 'Use up to 60 characters.')
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} _.+-]*$/u,
    'Use only letters, digits, spaces and dashes.',
  );

/** A font that can be added from the catalog. */
export const catalogFont = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  name: z.string(),
  fallback,
  /** What its license is called. */
  license: z.string(),
  /** A file with enough of it to show its name. */
  preview: z.url(),
});
export type CatalogFont = z.infer<typeof catalogFont>;

/** One of the fonts that a project added. */
export const addedFont = z.strictObject({
  id: z.string(),
  name: z.string(),
  /** What text that uses it stores. */
  family: z.string(),
  license: z.string(),
  /** Its ID in the catalog. One that was uploaded has none. */
  catalogId: z.string().nullable(),
});
export type AddedFont = z.infer<typeof addedFont>;

export const weights = [
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
] as const;

/** One file of a font that someone has. */
export const uploadedFile = z.strictObject({
  name: fontName,
  fallback,
  /** `100 900` is for a file that has every weight. */
  weight: z.enum([...weights, '100 900']),
  isItalic: z.boolean(),
  /** The WOFF2 file, in base64. */
  content: z.base64().max(2_800_000, 'A font file can have up to 2 MB.'),
});
export type UploadedFile = z.infer<typeof uploadedFile>;

/** Fonts for the text of a project, from an open catalog or its own files. */
export const fonts = definePlugin({
  type: 'feature',
  name: 'Fonts',
  author: 'Texivora',
  about: {
    description:
      'Adds fonts to a project, from a catalog of open ones or your own files.',
  },
  uses: { core, theme, ...actionRowUi, ...settingsUi },
  queries: {
    find: {
      label: 'Search the font catalog',
      input: z.strictObject({ search: z.string().max(100) }),
      output: z.array(catalogFont),
    },
    added: {
      label: 'See the fonts of a project',
      output: z.array(addedFont),
    },
    all: {
      label: 'List the fonts that text can use',
      output: z.array(font),
      internal: true,
    },
  },
  actions: {
    add: {
      label: 'Add fonts',
      input: catalogFont.pick({ id: true }),
    },
    upload: { label: 'Upload fonts', input: uploadedFile },
    remove: { label: 'Remove fonts', input: addedFont.pick({ id: true }) },
  },
  components: {
    section: { props: { projectId: z.string() } },
    loading: {},
  },
  contributes: ({ core, theme }, own) => [
    core.fonts.add({ key: 'project', lists: own.all }),
    theme.sections.add({
      key: 'fonts',
      title: 'Fonts',
      view: own.section,
      loading: own.loading(),
    }),
  ],
});
