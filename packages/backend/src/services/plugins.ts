import { auditEvents, pluginInstallations } from '@texivora/database/schema';
import { readIconPack } from '@texivora/icons';
import {
  AccessDeniedError,
  type PageDocument,
  PluginInUseError,
  pageIcons,
} from '@texivora/kernel';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { StorageError } from '../errors';
import { type CatalogEntry, catalog } from '../plugins/catalog';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { packKey } from './icons';
import { hasProjectPermission } from './ownership';
import { PluginFiles } from './plugin-files';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import { Storage } from './storage';

/** How many icons are stored together, so a few can be read without the rest. */
const iconsPerFile = 200;

async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

const makePlugins = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const files = yield* PluginFiles;
  const storage = yield* Storage;
  const { db } = database;

  // The catalog's plugins only; others, such as Notes, are not managed here.
  const installations = Effect.fnUntraced(function* (projectId: string) {
    return yield* database.query(() =>
      db
        .select({
          id: pluginInstallations.id,
          pluginId: pluginInstallations.pluginId,
          version: pluginInstallations.releaseVersion,
        })
        .from(pluginInstallations)
        .where(
          and(
            eq(pluginInstallations.applicationId, projectId),
            inArray(
              pluginInstallations.pluginId,
              catalog.map((entry) => entry.id),
            ),
          ),
        ),
    );
  });

  /**
   * Checks a pack's icons and keeps them and their license under the fingerprint of what was
   * checked, so an installed version stays the same whatever the catalog
   * offers later. Projects with the same version share the files.
   */
  const keepIcons = Effect.fnUntraced(function* (entry: CatalogEntry) {
    const [input, license] = yield* Effect.all(
      [files.read(entry.file), files.read(entry.licenseFile)],
      { concurrency: 2 },
    );
    const pack = yield* Effect.try({
      try: () => readIconPack(JSON.parse(input)),
      catch: (cause) => new StorageError(undefined, { cause }),
    });
    const encoder = new TextEncoder();
    const digest = yield* Effect.promise(() =>
      fingerprint(encoder.encode(JSON.stringify({ ...pack, license }))),
    );
    const icons = Object.entries(pack.icons);

    function put(name: string, content: unknown) {
      return storage.put(
        packKey(digest, name),
        encoder.encode(JSON.stringify(content)),
        'application/json',
      );
    }

    // The index is written last, so having it means having every icon.
    if (!(yield* storage.exists(packKey(digest, 'index')))) {
      yield* Effect.forEach(
        Array.from(
          { length: Math.ceil(icons.length / iconsPerFile) },
          (_, file) => file,
        ),
        (file) =>
          put(
            `icons-${file}`,
            Object.fromEntries(
              icons.slice(file * iconsPerFile, (file + 1) * iconsPerFile),
            ),
          ),
        { concurrency: 4 },
      );
      yield* put('index', {
        iconsPerFile,
        names: icons.map(([name]) => name),
        aliases: pack.aliases,
        license,
      });
    }

    return `sha256:${digest}`;
  });

  /** What can be installed, and what the project has. */
  const listPlugins = Effect.fnUntraced(function* (projectId: string) {
    yield* applications.requireApplication(projectId, 'read');
    const installed = yield* installations(projectId);

    return catalog.map((entry) => {
      const { id, version, description, plugin, samples } = entry;
      const installation = installed.find((item) => item.pluginId === id);

      return {
        id,
        name: plugin.name,
        description,
        version,
        iconPack: plugin.contributions?.iconPack && {
          license: {
            name: plugin.contributions.iconPack.license.name,
            url: entry.licenseFile,
          },
          brands: plugin.contributions.iconPack.brands ?? false,
          samples,
        },
        installation: installation && {
          id: installation.id,
          version: installation.version,
        },
      };
    });
  });

  /**
   * Installs the version the catalog has now, and pins it. Installing a
   * plugin the project already has changes nothing.
   */
  const installPlugin = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const entry = catalog.find((item) => item.id === pluginId);

    if (!entry) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const current = (yield* installations(projectId)).find(
      (item) => item.pluginId === pluginId,
    );

    if (current) {
      return { id: current.id, version: current.version };
    }

    const id = crypto.randomUUID();
    const artifactDigest = yield* keepIcons(entry);

    yield* database.commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND plugin_id = ${pluginId})`,
      [
        db.insert(pluginInstallations).values({
          id,
          applicationId: projectId,
          pluginId,
          releaseVersion: entry.version,
          artifactDigest,
        }),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'plugin.installed',
          executionId: execution.id,
        }),
      ],
    );

    return { id, version: entry.version };
  });

  /** The saved pages and components with icons of a pack in their own design. */
  const usesOf = Effect.fnUntraced(
    function* (projectId: string, pluginId: string) {
      function shows(document: PageDocument) {
        return pageIcons(document).some((icon) => icon.pack === pluginId);
      }

      const pages = yield* savedPages(projectId, mentions(pluginId));
      const saved = yield* savedComponents(projectId);

      return {
        pages: pageNames(pages.filter(({ document }) => shows(document))),
        components: saved.components.components
          .filter(({ design }) => shows(design))
          .map(({ name }) => name),
      };
    },
    Effect.provideService(Database, database),
  );

  /**
   * Removes a plugin from the project, unless its icons are still used. Its
   * stored icons stay for other projects.
   */
  const removePlugin = Effect.fnUntraced(function* (
    projectId: string,
    installationId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const installed = yield* installations(projectId);

    const installation = installed.find((item) => item.id === installationId);

    if (!installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const uses = yield* usesOf(projectId, installation.pluginId);

    if (uses.pages.length > 0 || uses.components.length > 0) {
      return yield* Effect.fail(new PluginInUseError(uses));
    }

    yield* database.commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND id = ${installationId})`,
      [
        db
          .delete(pluginInstallations)
          .where(
            and(
              eq(pluginInstallations.applicationId, projectId),
              eq(pluginInstallations.id, installationId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'plugin.removed',
          executionId: execution.id,
        }),
      ],
    );

    return { removed: true };
  });

  return { listPlugins, installPlugin, removePlugin };
});

export class Plugins extends Context.Service<Plugins>()(
  '@texivora/backend/Plugins',
  { make: makePlugins },
) {
  static layer = Layer.effect(Plugins, Plugins.make);
}
