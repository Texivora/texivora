import type { Font, FontFace } from '@texivora/core-plugin';
import { defineServer, type TableReader } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { findFonts, readFont } from './catalog';
import { type Fallback, fonts } from './index';
import { projectFonts } from './tables';

const stored = fromDrizzle(projectFonts);
/** How many fonts a project has, also those that it removed. */
const maximumFonts = 50;
/** One for each weight, upright and italic. */
const maximumUploads = 18;
const contentType = 'font/woff2';

/** What every device has, so these have no files. */
const deviceFonts = [
  'sans-serif',
  'serif',
  'monospace',
  'Arial',
  'Georgia',
  'Verdana',
  'Trebuchet MS',
].map(
  (name): Font => ({
    family: name,
    name,
    license: '',
    faces: [],
    isOffered: true,
  }),
);

/** What text stores: the font, and what draws the text without it. */
function familyOf({ name, fallback }: { name: string; fallback: Fallback }) {
  return `${name}, ${fallback}`;
}

function isNamed(name: string) {
  return (font: { name: string }) =>
    font.name.toLowerCase() === name.toLowerCase();
}

async function findAll(table: TableReader<typeof stored>) {
  return table.find({ orderBy: 'name', limit: maximumFonts });
}

const fontsServer = defineServer(fonts, {
  tables: { fonts: stored },
  queries: {
    find: (_, { search }) =>
      findFonts(search).catch((cause) => {
        throw new fonts.errors.find(
          'The catalog can’t be reached right now. Try again.',
          { cause },
        );
      }),
    added: async ({ tables }) =>
      (await findAll(tables.fonts))
        .filter(({ isOffered }) => isOffered)
        .map(({ id, name, fallback, license, catalogId }) => ({
          id,
          name,
          family: familyOf({ name, fallback }),
          license,
          catalogId,
        })),
    all: async ({ tables }) => [
      ...(await findAll(tables.fonts)).map(
        ({ name, fallback, licenseText, faces, isOffered }) => ({
          family: familyOf({ name, fallback }),
          name,
          license: licenseText,
          faces,
          isOffered,
        }),
      ),
      ...deviceFonts,
    ],
  },
  actions: {
    add: async ({ tables, files, commit }, { id: catalogId }) => {
      const own = await findAll(tables.fonts);
      const before = own.find((font) => font.catalogId === catalogId);

      if (before) {
        await commit((tables) => [
          tables.fonts.update({ id: before.id }, { isOffered: true }),
        ]);

        return;
      }

      if (own.length >= maximumFonts) {
        throw new fonts.errors.add(
          `A project can have up to ${maximumFonts} fonts.`,
        );
      }

      const font = await readFont(catalogId).catch((cause) => {
        throw new fonts.errors.add(
          'The font could not be read from the catalog. Try again.',
          { cause },
        );
      });

      if (!font) {
        throw new fonts.errors.add('This font can’t be used on a site.');
      }

      if (own.some(isNamed(font.name))) {
        throw new fonts.errors.add(
          'The project already has a font with this name.',
        );
      }

      const { files: faces, ...values } = font;
      const saved: FontFace[] = await Promise.all(
        faces.map(async ({ bytes, ...face }) => ({
          ...face,
          file: await files.save({ bytes, contentType }),
        })),
      );

      await commit((tables) => [
        tables.fonts.insert({
          ...values,
          catalogId,
          faces: saved,
          isOffered: true,
        }),
      ]);
    },
    upload: async (
      { tables, files, commit },
      { name, fallback, weight, isItalic, content },
    ) => {
      const bytes = Uint8Array.from(atob(content), (character) =>
        character.charCodeAt(0),
      );

      if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'wOF2') {
        throw new fonts.errors.upload(
          'This is not a WOFF2 file. Convert the font to WOFF2 first.',
        );
      }

      const own = await findAll(tables.fonts);
      const before = own.find(isNamed(name));

      if (before?.catalogId || deviceFonts.some(isNamed(name))) {
        throw new fonts.errors.upload(
          'There is already a font with this name. Choose another one.',
        );
      }

      const style = isItalic ? 'italic' : 'normal';
      const others = (before?.faces ?? []).filter(
        (face) => face.weight !== weight || face.style !== style,
      );

      if (!before && own.length >= maximumFonts) {
        throw new fonts.errors.upload(
          `A project can have up to ${maximumFonts} fonts.`,
        );
      }

      if (others.length >= maximumUploads) {
        throw new fonts.errors.upload(
          `A font can have up to ${maximumUploads} files.`,
        );
      }

      const file = await files.save({ bytes, contentType });
      const faces: FontFace[] = [...others, { file, weight, style }];

      await commit((tables) => [
        before
          ? // The name stays as it is, because text already uses it.
            tables.fonts.update({ id: before.id }, { faces, isOffered: true })
          : tables.fonts.insert({
              name,
              fallback,
              license: 'Your own',
              licenseText: '',
              catalogId: null,
              faces,
              isOffered: true,
            }),
      ]);
    },
    remove: async ({ commit }, { id }) => {
      await commit((tables) => [
        tables.fonts.update({ id }, { isOffered: false }),
      ]);
    },
  },
});

/** What the backend runs. Every project has it, as all text has a font. */
export const server = {
  id: 'fonts',
  name: 'fonts',
  isBuiltIn: true,
  plugin: fonts,
  server: fontsServer,
  tables: { fonts: projectFonts },
};
