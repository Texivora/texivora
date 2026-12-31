import {
  type ActionContext,
  defineServer,
  type OpenedFile,
  type Row,
  type TableReader,
} from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import mime from 'mime';
import { files, maximumText, removedAtOnce, versionsAtOnce } from './index';
import { projectFiles, projectFileVersions } from './tables';

const tables = {
  files: fromDrizzle(projectFiles),
  versions: fromDrizzle(projectFileVersions),
};
type Context = ActionContext<typeof tables>;
type Stored = Row<typeof tables.files>;

const maximumFiles = 300;

/**
 * Programs, which a site of ours should not hand out. Everything else that a
 * browser could run is only ever downloaded.
 */
const programs =
  /\.(?:apk|app|bat|cmd|com|cpl|deb|dll|dmg|exe|hta|iso|jar|lnk|msi|pif|pkg|ps1|rpm|scr|sh|vbs|wsf)$/i;

/** Text that has another type than `text/*`. */
const textTypes = new Set([
  'application/json',
  'application/x-tex',
  'application/x-latex',
  'application/xml',
  'application/yaml',
  'image/svg+xml',
]);

function typeOf(name: string) {
  // Those without an ending are text, such as README and Makefile.
  return name.includes('.')
    ? (mime.getType(name) ?? 'application/octet-stream')
    : 'text/plain';
}

function isText(contentType: string) {
  return contentType.startsWith('text/') || textTypes.has(contentType);
}

function shown({
  applicationId: _,
  removedAt: __,
  ...file
}: Stored & { applicationId?: string }) {
  return file;
}

/** Those that are there. The ones that were removed can be many more. */
async function findAll(table: TableReader<typeof tables.files>) {
  return table.find({
    where: { removedAt: null },
    orderBy: 'name',
    limit: 1000,
  });
}

/** One of the project's files that was not removed. */
async function findFile(
  table: TableReader<typeof tables.files>,
  id: string,
): Promise<Stored | undefined> {
  const [file] = await table.find({
    where: { id, removedAt: null },
    limit: 1,
  });

  return file;
}

/** Whether a name is taken by another file that is there. */
function isTaken(all: readonly Stored[], name: string, id?: string) {
  return all.some(
    (file) => file.id !== id && file.name.toLowerCase() === name.toLowerCase(),
  );
}

type NewContent = { content: string; size: number };

/** Puts a new version in a file that is there. */
async function saveVersion(
  { commit }: Pick<Context, 'commit'>,
  id: string,
  next: NewContent,
) {
  const now = Date.now();
  const [[saved]] = await commit((tables) => [
    tables.files.update({ id, removedAt: null }, { ...next, changedAt: now }),
    tables.versions.insert({ fileId: id, ...next, savedAt: now }),
  ]);

  return saved!;
}

/** Adds a file with its first version. */
async function addFile(
  { commit }: Pick<Context, 'commit'>,
  name: string,
  next: NewContent,
) {
  const now = Date.now();
  const id = crypto.randomUUID();
  const [added] = await commit((tables) => [
    tables.files.insert({
      id,
      name,
      contentType: typeOf(name),
      ...next,
      isPublic: false,
      changedAt: now,
      removedAt: null,
    }),
    tables.versions.insert({ fileId: id, ...next, savedAt: now }),
  ]);

  return added;
}

const gone = 'This file is not there any more.';
const missingUpload = 'The file was not uploaded. Try again.';
const noRoom = `A project can have up to ${maximumFiles} files. Remove one first.`;

async function textOf(opened: OpenedFile | undefined) {
  // Characters take up to four bytes, and one that is cut off would be wrong.
  if (!opened || opened.size > maximumText * 4) {
    return undefined;
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(
      await opened.bytes(),
    );

    return text.length > maximumText ? undefined : text;
  } catch {
    // It is something else than text that anybody could write back.
    return undefined;
  }
}

const filesServer = defineServer(files, {
  tables,
  queries: {
    list: async ({ tables }) => (await findAll(tables.files)).map(shown),
    removed: async ({ tables }, { after }) => {
      // Those that are there have no such time, so they come last.
      const found = await tables.files.find({
        orderBy: { column: 'removedAt', descending: true },
        limit: removedAtOnce,
        ...(after && { after }),
      });

      return found.flatMap((file) =>
        file.removedAt === null
          ? []
          : [{ ...shown(file), removedAt: file.removedAt }],
      );
    },
    read: async ({ tables, files: kept }, { id }) => {
      const file = await findFile(tables.files, id);

      if (!file) {
        throw new files.errors.read(gone);
      }

      const text = isText(file.contentType)
        ? await textOf(await kept.open(file.content))
        : undefined;

      return { ...shown(file), ...(text !== undefined && { text }) };
    },
    versions: async ({ tables }, { id, version, after }) => {
      const found = await tables.versions.find({
        where: { fileId: id, ...(version && { id: version }) },
        orderBy: { column: 'savedAt', descending: true },
        limit: versionsAtOnce,
        ...(after && { after }),
      });

      return found.map(({ id, content, size, savedAt }) => ({
        id,
        content,
        size,
        savedAt,
      }));
    },
  },
  actions: {
    upload: async (context, { name, content }) => {
      const all = await findAll(context.tables.files);

      if (isTaken(all, name)) {
        throw new files.errors.upload(
          `There is already a file called ${name}. Open it to replace it.`,
        );
      }

      if (all.length >= maximumFiles) {
        throw new files.errors.upload(noRoom);
      }

      const opened = await context.files.open(content);

      if (!opened) {
        throw new files.errors.upload(missingUpload);
      }

      return shown(
        await addFile(context, name, { content, size: opened.size }),
      );
    },
    replace: async (context, { id, content }) => {
      if (!(await findFile(context.tables.files, id))) {
        throw new files.errors.replace(gone);
      }

      // Not before that, as it keeps the upload.
      const opened = await context.files.open(content);

      if (!opened) {
        throw new files.errors.replace(missingUpload);
      }

      await saveVersion(context, id, { content, size: opened.size });
    },
    write: async (context, { name, text }) => {
      const contentType = typeOf(name);

      if (!isText(contentType)) {
        throw new files.errors.write(
          'Only text can be written, such as .txt, .md or .tex.',
        );
      }

      const all = await findAll(context.tables.files);
      const before = all.find(
        (file) => file.name.toLowerCase() === name.toLowerCase(),
      );

      if (!before && all.length >= maximumFiles) {
        throw new files.errors.write(noRoom);
      }

      const bytes = new TextEncoder().encode(text);
      const next = {
        content: await context.files.save({ bytes, contentType }),
        size: bytes.byteLength,
      };

      return shown(
        before
          ? await saveVersion(context, before.id, next)
          : await addFile(context, name, next),
      );
    },
    rename: async ({ tables, commit }, { id, name }) => {
      const file = await findFile(tables.files, id);

      if (!file) {
        throw new files.errors.rename(gone);
      }

      if (isTaken(await findAll(tables.files), name, id)) {
        throw new files.errors.rename(
          `There is already a file called ${name}.`,
        );
      }

      if (file.isPublic && programs.test(name)) {
        throw new files.errors.rename('A site can’t offer programs.');
      }

      await commit((tables) => [
        tables.files.update(
          { id, removedAt: null },
          { name, contentType: typeOf(name) },
        ),
      ]);
    },
    setPublic: async ({ tables, commit }, { id, isPublic }) => {
      const file = await findFile(tables.files, id);

      if (!file) {
        throw new files.errors.setPublic(gone);
      }

      if (isPublic && programs.test(file.name)) {
        throw new files.errors.setPublic('A site can’t offer programs.');
      }

      await commit((tables) => [
        // With its name, as someone could rename it in the meantime.
        tables.files.update(
          { id, name: file.name, removedAt: null },
          { isPublic },
        ),
      ]);
    },
    restore: async (context, { id, version }) => {
      const [before] = await context.tables.versions.find({
        where: { id: version, fileId: id },
        limit: 1,
      });

      if (!before || !(await findFile(context.tables.files, id))) {
        throw new files.errors.restore('This version is not there any more.');
      }

      await saveVersion(context, id, {
        content: before.content,
        size: before.size,
      });
    },
    remove: async ({ commit }, { id }) => {
      await commit((tables) => [
        // It comes back private, as its address could be forgotten by then.
        tables.files.update(
          { id, removedAt: null },
          { removedAt: Date.now(), isPublic: false },
        ),
      ]);
    },
    recover: async ({ tables, commit }, { id }) => {
      const [all, [file]] = await Promise.all([
        findAll(tables.files),
        tables.files.find({ where: { id }, limit: 1 }),
      ]);

      if (!file) {
        throw new files.errors.recover(gone);
      }

      if (isTaken(all, file.name, id)) {
        throw new files.errors.recover(
          `There is another file called ${file.name} now. Rename that one first.`,
        );
      }

      if (all.length >= maximumFiles) {
        throw new files.errors.recover(noRoom);
      }

      await commit((tables) => [
        tables.files.update({ id }, { removedAt: null }),
      ]);
    },
  },
});

/** What the backend runs. Every project has it. */
export const server = {
  id: 'files',
  name: 'files',
  isBuiltIn: true,
  plugin: files,
  server: filesServer,
  tables: { files: projectFiles, versions: projectFileVersions },
  /** Whoever can do this can also get what is in its files. */
  filesNeed: 'read',
};
