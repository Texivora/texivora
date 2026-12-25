import {
  pageDescription,
  pageEdits,
  pageName,
  pageSlug,
  pageTitle,
  partName,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { AppDrafts } from '../../services/app-drafts';
import { Screenshots } from '../../services/screenshots';
import { define } from './define';
import { photographOptions } from './pages';

const projectInput = z.strictObject({ projectId: z.uuid() });
const startInput = projectInput.extend({ name: partName });
const draftInput = projectInput.extend({ draftId: z.uuid() });
const pageInput = draftInput.extend({ pageId: z.uuid() });
const pageDetails = z.strictObject({
  slug: pageSlug.or(z.literal('')).optional(),
  title: pageTitle.optional(),
  description: pageDescription.optional(),
  edits: pageEdits.optional(),
});
const addPageInput = draftInput.extend({
  name: pageName,
  ...pageDetails.shape,
});
const changePageInput = pageInput.extend({
  name: pageName.optional(),
  ...pageDetails.shape,
});
const photographInput = pageInput.extend(photographOptions.shape);
const acceptInput = draftInput.extend({ version: z.string().max(4000) });

/** New apps an agent drafts, for the person it works for to accept. */
export const appDrafts = {
  list: define
    .member('app_drafts.list')
    .input(projectInput)
    .run(({ projectId }) =>
      AppDrafts.use((service) => service.listDrafts(projectId)),
    ),
  start: define
    .member('app_draft.start')
    .input(startInput)
    .run(({ projectId, name }) =>
      AppDrafts.use((service) => service.startDraft(projectId, name)),
    ),
  addPage: define
    .member('app_draft.add_page')
    .input(addPageInput)
    .run(({ projectId, draftId, ...page }) =>
      AppDrafts.use((service) => service.addPage(projectId, draftId, page)),
    ),
  changePage: define
    .member('app_draft.change_page')
    .input(changePageInput)
    .run(({ projectId, draftId, pageId, ...changes }) =>
      AppDrafts.use((service) =>
        service.changePage(projectId, draftId, pageId, changes),
      ),
    ),
  removePage: define
    .member('app_draft.remove_page')
    .input(pageInput)
    .run(({ projectId, draftId, pageId }) =>
      AppDrafts.use((service) =>
        service.removePage(projectId, draftId, pageId),
      ),
    ),
  readPage: define
    .member('app_draft.read_page')
    .input(pageInput)
    .run(({ projectId, draftId, pageId }) =>
      AppDrafts.use((service) => service.readPage(projectId, draftId, pageId)),
    ),
  photographPage: define
    .member('app_draft.photograph_page')
    .input(photographInput)
    .run(({ projectId, draftId, pageId, ...options }) =>
      Effect.gen(function* () {
        const page = yield* AppDrafts.use((service) =>
          service.readPage(projectId, draftId, pageId),
        );

        return yield* Screenshots.use((service) =>
          service.takeScreenshots(projectId, { ...page, kind: 'web' }, options),
        );
      }),
    ),
  preview: define
    .member('app_draft.preview')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppDrafts.use((service) => service.previewDraft(projectId, draftId)),
    ),
  accept: define
    .member('app_draft.accept')
    .input(acceptInput)
    .run(({ projectId, draftId, version }) =>
      AppDrafts.use((service) =>
        service.acceptDraft(projectId, draftId, version),
      ),
    ),
  discard: define
    .member('app_draft.discard')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppDrafts.use((service) => service.discardDraft(projectId, draftId)),
    ),
};
