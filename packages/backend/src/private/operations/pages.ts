import {
  pageAddress,
  pageDescription,
  pageDocument,
  pageName,
  pageRole,
  pageSlug,
  pageTitle,
  projectRole,
  projectTheme,
  sizeClass,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { HiddenPages } from '../../services/hidden-pages';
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
  title: pageTitle.optional(),
  description: pageDescription.optional(),
  // Saved by Studio on its own rather than by hand; never publishes.
  autosave: z.boolean().optional(),
});
const hideInput = z.strictObject({
  projectId: z.uuid(),
  pageId: z.uuid(),
  /** The roles that can't see it: the usual ones, or IDs of the workspace's. */
  roles: z.array(projectRole.or(z.uuid())).max(100),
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

export const pages = {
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
  hidden: define
    .member('pages.hidden')
    .input(z.strictObject({ projectId: z.uuid() }))
    .run(({ projectId }) =>
      HiddenPages.use((service) => service.listHidden(projectId)),
    ),
  hide: define
    .member('page.hide')
    .input(hideInput)
    .run(({ projectId, pageId, roles }) =>
      HiddenPages.use((service) => service.hidePage(projectId, pageId, roles)),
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
