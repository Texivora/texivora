import {
  collectionName,
  collectionSlug,
  componentName,
  maximumRedirects,
  pageAddress,
  pageEdits,
  pageName,
  partName,
  variableName,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { AppDrafts, maximumPages } from '../../services/app-drafts';
import { AppEdits } from '../../services/app-edits';
import { DraftActions } from '../../services/draft-actions';
import {
  collectionFieldEdits,
  DraftCollections,
  newFields,
} from '../../services/draft-collections';
import { DraftData, writtenSource } from '../../services/draft-data';
import { DraftImages } from '../../services/draft-images';
import { DraftItems, namedValues, newItems } from '../../services/draft-items';
import { DraftName } from '../../services/draft-name';
import { DraftRedirects } from '../../services/draft-redirects';
import { DraftRemovals } from '../../services/draft-removals';
import { pageSettingChanges } from '../../services/page-settings';
import { Screenshots } from '../../services/screenshots';
import { define } from './define';
import { photographOptions } from './pages';

const projectInput = z.strictObject({ projectId: z.uuid() });
const startInput = projectInput.extend({ name: partName });
const editInput = projectInput.extend({ partId: z.uuid() });
const draftInput = projectInput.extend({ draftId: z.uuid() });
const pageInput = draftInput.extend({ pageId: z.uuid() });
const pageDetails = z.strictObject({
  slug: pageAddress.or(z.literal('')).optional(),
  settings: pageSettingChanges.optional(),
  itemsOf: z.uuid().or(z.literal('')).optional(),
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
const componentDetails = z.strictObject({
  // The whole component is checked at once, with what its design uses.
  props: z.array(z.unknown()).max(40).optional(),
  edits: pageEdits.optional(),
});
const addComponentInput = draftInput.extend({
  name: componentName,
  ...componentDetails.shape,
});
const componentInput = draftInput.extend({ componentId: z.uuid() });
const changeComponentInput = componentInput.extend({
  name: componentName.optional(),
  ...componentDetails.shape,
});
const addCollectionInput = draftInput.extend({
  name: collectionName,
  slug: collectionSlug.optional(),
  fields: newFields,
});
const collectionInput = draftInput.extend({ collectionId: z.uuid() });
const changeCollectionInput = collectionInput.extend({
  name: collectionName.optional(),
  slug: collectionSlug.optional(),
  ...collectionFieldEdits.shape,
});
const addItemsInput = collectionInput.extend({ items: newItems });
const itemInput = draftInput.extend({ itemId: z.uuid() });
const changeItemInput = itemInput.extend({
  values: namedValues.optional(),
  slug: collectionSlug.optional(),
  published: z.boolean().optional(),
});
const addVariableInput = draftInput.extend({
  name: variableName,
  source: writtenSource,
});
const variableInput = draftInput.extend({ variableId: z.uuid() });
const changeVariableInput = variableInput.extend({
  name: variableName.optional(),
  source: writtenSource.optional(),
});
const downloadImageInput = draftInput.extend({
  address: z.string().trim().min(1).max(2048),
  name: z.string().trim().min(1).max(120).optional(),
});
const imageInput = draftInput.extend({ assetId: z.uuid() });
const changeRedirectsInput = draftInput.extend({
  // The service reads the addresses, and says which one is wrong.
  redirects: z
    .array(z.strictObject({ source: z.string(), target: z.string() }))
    .max(maximumRedirects)
    .optional(),
  remove: z.array(z.string()).max(maximumRedirects).optional(),
});
const renameInput = draftInput.extend({ name: partName });
const pluginId = z.string().min(1).max(100);
const capabilityName = z.string().min(1).max(100);
const askPluginInput = projectInput.extend({
  pluginId,
  query: capabilityName,
  // The plugin says what it takes, and checks it.
  input: z.unknown().optional(),
});
const usePluginInput = draftInput.extend({
  pluginId,
  action: capabilityName,
  input: z.unknown().optional(),
});
const photographInput = pageInput.extend(photographOptions.shape);
const changeInput = draftInput.extend({ id: z.uuid() });
const acceptInput = draftInput.extend({ version: z.string().max(4000) });

const acceptAppInput = acceptInput.extend({
  /** The pages that stay in the draft. */
  left: z.array(z.uuid()).max(maximumPages).optional(),
});

const acceptEditsInput = acceptInput.extend({
  /** Everything to accept. */
  ids: z.array(z.uuid()).max(400),
});

/**
 * What an agent drafts for the person it works for to accept: new apps, and
 * changes to those that are there.
 */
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
  startEdits: define
    .member('app_draft.start_edits')
    .input(editInput)
    .run(({ projectId, partId }) =>
      AppEdits.use((service) => service.startEdits(projectId, partId)),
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
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'page', pageId),
      ),
    ),
  readPage: define
    .member('app_draft.read_page')
    .input(pageInput)
    .run(({ projectId, draftId, pageId }) =>
      AppDrafts.use((service) => service.readPage(projectId, draftId, pageId)),
    ),
  addComponent: define
    .member('app_draft.add_component')
    .input(addComponentInput)
    .run(({ projectId, draftId, ...item }) =>
      AppDrafts.use((service) =>
        service.addComponent(projectId, draftId, item),
      ),
    ),
  changeComponent: define
    .member('app_draft.change_component')
    .input(changeComponentInput)
    .run(({ projectId, draftId, componentId, ...changes }) =>
      AppDrafts.use((service) =>
        service.changeComponent(projectId, draftId, componentId, changes),
      ),
    ),
  removeComponent: define
    .member('app_draft.remove_component')
    .input(componentInput)
    .run(({ projectId, draftId, componentId }) =>
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'component', componentId),
      ),
    ),
  readContents: define
    .member('app_draft.read_contents')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppDrafts.use((service) => service.readContents(projectId, draftId)),
    ),
  addCollection: define
    .member('app_draft.add_collection')
    .input(addCollectionInput)
    .run(({ projectId, draftId, ...collection }) =>
      DraftCollections.use((service) =>
        service.addCollection(projectId, draftId, collection),
      ),
    ),
  changeCollection: define
    .member('app_draft.change_collection')
    .input(changeCollectionInput)
    .run(({ projectId, draftId, collectionId, ...changes }) =>
      DraftCollections.use((service) =>
        service.changeCollection(projectId, draftId, collectionId, changes),
      ),
    ),
  removeCollection: define
    .member('app_draft.remove_collection')
    .input(collectionInput)
    .run(({ projectId, draftId, collectionId }) =>
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'collection', collectionId),
      ),
    ),
  readCollection: define
    .member('app_draft.read_collection')
    .input(collectionInput)
    .run(({ projectId, draftId, collectionId }) =>
      DraftItems.use((service) =>
        service.readCollection(projectId, draftId, collectionId),
      ),
    ),
  addItems: define
    .member('app_draft.add_items')
    .input(addItemsInput)
    .run(({ projectId, draftId, collectionId, items }) =>
      DraftItems.use((service) =>
        service.addItems(projectId, draftId, collectionId, items),
      ),
    ),
  changeItem: define
    .member('app_draft.change_item')
    .input(changeItemInput)
    .run(({ projectId, draftId, itemId, ...changes }) =>
      DraftItems.use((service) =>
        service.changeItem(projectId, draftId, itemId, changes),
      ),
    ),
  removeItem: define
    .member('app_draft.remove_item')
    .input(itemInput)
    .run(({ projectId, draftId, itemId }) =>
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'item', itemId),
      ),
    ),
  addVariable: define
    .member('app_draft.add_variable')
    .input(addVariableInput)
    .run(({ projectId, draftId, ...item }) =>
      DraftData.use((service) => service.addVariable(projectId, draftId, item)),
    ),
  changeVariable: define
    .member('app_draft.change_variable')
    .input(changeVariableInput)
    .run(({ projectId, draftId, variableId, ...changes }) =>
      DraftData.use((service) =>
        service.changeVariable(projectId, draftId, variableId, changes),
      ),
    ),
  removeVariable: define
    .member('app_draft.remove_variable')
    .input(variableInput)
    .run(({ projectId, draftId, variableId }) =>
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'variable', variableId),
      ),
    ),
  downloadImage: define
    .member('app_draft.download_image')
    .input(downloadImageInput)
    .run(({ projectId, draftId, address, name }) =>
      DraftImages.use((service) =>
        service.downloadToDraft(projectId, draftId, address, name),
      ),
    ),
  prepareUpload: define
    .member('app_draft.prepare_upload')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      DraftImages.use((service) => service.prepareUpload(projectId, draftId)),
    ),
  listImages: define
    .member('app_draft.list_images')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      DraftImages.use((service) => service.listImages(projectId, draftId)),
    ),
  removeImage: define
    .member('app_draft.remove_image')
    .input(imageInput)
    .run(({ projectId, draftId, assetId }) =>
      DraftRemovals.use((service) =>
        service.remove(projectId, draftId, 'image', assetId),
      ),
    ),
  undoChange: define
    .member('app_draft.undo_change')
    .input(changeInput)
    .run(({ projectId, draftId, id }) =>
      DraftRemovals.use((service) =>
        service.undoChange(projectId, draftId, id),
      ),
    ),
  rename: define
    .member('app_draft.rename')
    .input(renameInput)
    .run(({ projectId, draftId, name }) =>
      DraftName.use((service) => service.rename(projectId, draftId, name)),
    ),
  changeRedirects: define
    .member('app_draft.change_redirects')
    .input(changeRedirectsInput)
    .run(({ projectId, draftId, ...changes }) =>
      DraftRedirects.use((service) =>
        service.changeRedirects(projectId, draftId, changes),
      ),
    ),
  listPluginActions: define
    .member('plugin.list_actions')
    .input(projectInput)
    .run(({ projectId }) =>
      DraftActions.use((service) => service.list(projectId)),
    ),
  askPlugin: define
    .member('plugin.ask')
    .input(askPluginInput)
    .run(({ projectId, ...question }) =>
      DraftActions.use((service) => service.ask(projectId, question)),
    ),
  usePlugin: define
    .member('app_draft.use_plugin')
    .input(usePluginInput)
    .run(({ projectId, draftId, ...action }) =>
      DraftActions.use((service) => service.add(projectId, draftId, action)),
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
    .input(acceptAppInput)
    .run(({ projectId, draftId, version, left }) =>
      AppDrafts.use((service) =>
        service.acceptDraft(projectId, draftId, version, left),
      ),
    ),
  reviewEdits: define
    .member('app_draft.review_edits')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppEdits.use((service) => service.reviewEdits(projectId, draftId)),
    ),
  previewSaved: define
    .member('app_draft.preview_saved')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppEdits.use((service) => service.previewSaved(projectId, draftId)),
    ),
  acceptEdits: define
    .member('app_draft.accept_edits')
    .input(acceptEditsInput)
    .run(({ projectId, draftId, version, ids }) =>
      AppEdits.use((service) =>
        service.acceptEdits(projectId, draftId, version, ids),
      ),
    ),
  discard: define
    .member('app_draft.discard')
    .input(draftInput)
    .run(({ projectId, draftId }) =>
      AppDrafts.use((service) => service.discardDraft(projectId, draftId)),
    ),
};
