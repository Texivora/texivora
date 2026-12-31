import {
  contentChange,
  pageAddress,
  pageDocument,
  pageName,
  pageRole,
  pageSlug,
  projectTheme,
  sizeClass,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { PageContents } from '../../services/page-contents';
import { Pages } from '../../services/pages';
import { Screenshots } from '../../services/screenshots';
import { Sites } from '../../services/sites';
import { define } from './define';

// Pages belong to an app part of the project.
const partInput = z.object({ projectId: z.uuid(), partId: z.uuid() }).strict();
const pageInput = partInput.extend({ pageId: z.uuid() });
const createInput = partInput.extend({
  name: pageName,
  // Makes the app's own Not found or Error page.
  role: pageRole.optional(),
});
const saveInput = pageInput.extend({
  expectedRevision: z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER - 1),
  name: pageName,
  document: pageDocument,
  // Omitted details keep their current values; an empty slug clears it.
  slug: pageAddress.or(z.literal('')).optional(),
  // Of the page as it was read, so what is shown again since is not deleted.
  hiddenVersion: z.string().max(64).optional(),
  // Saved by Studio on its own rather than by hand; never publishes.
  autosave: z.boolean().optional(),
});
/** How to take pictures of a page, saved or in a draft. */
export const photographOptions = z.strictObject({
  sizes: z.array(sizeClass).min(1).max(3).optional(),
  scheme: z.enum(['light', 'dark']).optional(),
  from: z.number().int().min(0).max(1_000_000).optional(),
  item: pageSlug.optional(),
  theme: projectTheme.optional(),
});
const photographInput = pageInput.extend(photographOptions.shape);

const contentChanges = z
  .array(contentChange)
  .max(500)
  .refine(
    (changes) => new Set(changes.map(({ id }) => id)).size === changes.length,
  );

export const pages = {
  // For people who change what a page says and shows, and not its design.
  contents: define
    .member('page.read_contents')
    .input(pageInput)
    .run(({ projectId, partId, pageId }) =>
      PageContents.use((service) =>
        service.readContents(projectId, partId, pageId),
      ),
    ),
  previewContents: define
    .member('page.preview_contents')
    .input(pageInput.extend({ changes: contentChanges }))
    .run(({ projectId, partId, pageId, changes }) =>
      PageContents.use((service) =>
        service.previewContents(projectId, partId, pageId, changes),
      ),
    ),
  saveContents: define
    .member('page.save_contents')
    .input(
      pageInput.extend({
        expectedRevision: saveInput.shape.expectedRevision,
        changes: contentChanges.min(1),
      }),
    )
    .run(({ projectId, partId, pageId, expectedRevision, changes }) =>
      Effect.gen(function* () {
        const page = yield* PageContents.use((service) =>
          service.saveContents(
            projectId,
            partId,
            pageId,
            expectedRevision,
            changes,
          ),
        );
        // After the save commits, so a failed publish never loses the save.
        const autoPublish = yield* Sites.use((service) =>
          service.publishAfterSave(projectId, partId),
        );

        return { ...page, autoPublish };
      }),
    ),
  delete: define
    .member('page.delete')
    .input(pageInput.extend({ expectedRevision: z.number().int().positive() }))
    .run(({ projectId, partId, pageId, expectedRevision }) =>
      Pages.use((service) =>
        service.deletePage(projectId, partId, pageId, expectedRevision),
      ),
    ),
  list: define
    .member('pages.list')
    .input(partInput)
    .run(({ projectId, partId }) =>
      Pages.use((service) => service.listPages(projectId, partId)),
    ),
  // Pages a collection item may link to, for anyone who edits content.
  targets: define
    .member('pages.targets')
    .input(z.object({ projectId: z.uuid() }).strict())
    .run(({ projectId }) =>
      Pages.use((service) => service.listLinkTargets(projectId)),
    ),
  get: define
    .member('page.read')
    .input(pageInput)
    .run(({ projectId, partId, pageId }) =>
      Pages.use((service) => service.getPage(projectId, partId, pageId)),
    ),
  photograph: define
    .member('page.photograph')
    .input(photographInput)
    .run(({ projectId, partId, pageId, ...options }) =>
      Effect.gen(function* () {
        const page = yield* Pages.use((service) =>
          service.getPage(projectId, partId, pageId),
        );

        return yield* Screenshots.use((service) =>
          service.takeScreenshots(projectId, page, options),
        );
      }),
    ),
  create: define
    .member('page.create')
    .input(createInput)
    .run(({ projectId, partId, name, role }) =>
      Pages.use((service) => service.createPage(projectId, partId, name, role)),
    ),
  save: define
    .member('page.save')
    .input(saveInput)
    .run(({ projectId, partId, pageId, expectedRevision, ...input }) =>
      Effect.gen(function* () {
        const page = yield* Pages.use((service) =>
          service.savePage(projectId, partId, pageId, expectedRevision, input),
        );

        // Autosaves hold edits still being made, so only a person publishes.
        if (input.autosave) {
          return { ...page, autoPublish: null };
        }

        // After the save commits, so a failed publish never loses the save.
        const autoPublish = yield* Sites.use((service) =>
          service.publishAfterSave(projectId, partId),
        );

        return { ...page, autoPublish };
      }),
    ),
};
