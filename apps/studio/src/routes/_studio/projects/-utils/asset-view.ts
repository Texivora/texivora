import { z } from 'zod';
import type { ProjectAsset } from './assets';

/** Which images are listed, and in what order. */
export const assetView = z.object({
  /** Where they are used: on pages, nowhere, or in the collection with this ID. */
  used: z
    .union([z.enum(['pages', 'nowhere']), z.uuid()])
    .optional()
    .catch(undefined),
  /** The newest first, unless it says otherwise. */
  sort: z.enum(['oldest', 'name', 'size']).optional().catch(undefined),
});

export type AssetView = z.infer<typeof assetView>;

export type AssetUse = ProjectAsset['uses'][number];

/**
 * Whether an image is used. It is only unused when everything that can use it
 * was looked at, so that nobody deletes one that is still needed.
 */
export function assetStatus({
  uses,
  hasHiddenUses,
  isFullyChecked,
}: Pick<ProjectAsset, 'uses' | 'hasHiddenUses' | 'isFullyChecked'>) {
  if (uses.length > 0 || hasHiddenUses) {
    return 'used';
  }

  return isFullyChecked ? 'unused' : 'unknown';
}

/** Whether a use is one that the view asks for. */
function isShownUse(use: AssetUse, { used }: AssetView) {
  if (used === 'pages') {
    return use.kind === 'page' || use.kind === 'release';
  }

  return use.kind === 'item' && use.collectionId === used;
}

/** An image's uses, with those that the view asks for before the others. */
export function orderedUses({ uses }: ProjectAsset, view: AssetView) {
  return uses.toSorted(
    (first, second) =>
      Number(isShownUse(second, view)) - Number(isShownUse(first, view)),
  );
}

function compareAssets(
  first: ProjectAsset,
  second: ProjectAsset,
  sort: AssetView['sort'],
) {
  switch (sort) {
    case 'name':
      return first.name.localeCompare(second.name, undefined, {
        numeric: true,
      });
    case 'size':
      return second.size - first.size;
    case 'oldest':
      return first.createdAt.getTime() - second.createdAt.getTime();
    default:
      return second.createdAt.getTime() - first.createdAt.getTime();
  }
}

/** The images that match the filter, in the chosen order. */
export function viewAssets(assets: readonly ProjectAsset[], view: AssetView) {
  const { used, sort } = view;

  return assets
    .filter((asset) => {
      if (!used) {
        return true;
      }

      return used === 'nowhere'
        ? assetStatus(asset) === 'unused'
        : asset.uses.some((use) => isShownUse(use, view));
    })
    .sort((first, second) => compareAssets(first, second, sort));
}

/** The collections whose items use images, by name. */
export function assetCollections(assets: readonly ProjectAsset[]) {
  const names = new Map(
    assets.flatMap(({ uses }) =>
      uses.flatMap((use) =>
        use.kind === 'item'
          ? [[use.collectionId, use.collection] as const]
          : [],
      ),
    ),
  );

  return [...names]
    .map(([id, name]) => ({ id, name }))
    .sort((first, second) => first.name.localeCompare(second.name));
}

/** What a place that uses an image is called. */
export function placeName(use: AssetUse) {
  switch (use.kind) {
    case 'page':
      return use.page;
    case 'component':
      return use.component;
    case 'item':
      return `${use.collection} · ${use.item}`;
    case 'variable':
      return use.variable;
    case 'draft':
      return use.draft ? `Your draft of ${use.draft}` : 'A draft of yours';
    case 'site':
      return `${use.plugin} · ${use.app}`;
    case 'release':
      return `Live site of ${use.app}`;
    case 'plugin':
      return use.plugin;
  }
}

/** What else tells about a use, where it is not a usual one. */
export function placeNote(use: AssetUse) {
  if ('archived' in use && use.archived) {
    return 'Archived';
  }

  switch (use.kind) {
    case 'component':
      return 'Component';
    case 'variable':
      return 'Variable';
    case 'release':
      return 'Until you publish again';
    case 'item':
      return itemNote(use);
    default:
      return undefined;
  }
}

function itemNote({ heldBy, environment }: AssetUse & { kind: 'item' }) {
  switch (heldBy) {
    case 'removed-field':
      return 'Removed field';
    case 'published':
      return 'Until you publish it again';
    default:
      return environment === 'development' ? 'Development data' : undefined;
  }
}

/** Tells the uses of one image apart. */
export function placeKey(use: AssetUse) {
  switch (use.kind) {
    case 'page':
      return use.pageId;
    case 'component':
      return use.componentId;
    case 'item':
      return use.itemId;
    case 'variable':
      return use.variableId;
    case 'draft':
      return use.draftId;
    case 'plugin':
      return use.plugin;
    default:
      return `${use.kind} ${use.partId}`;
  }
}

/** What to say when no image matches the filter. */
export function noMatchText({ used }: AssetView) {
  switch (used) {
    case 'pages':
      return 'No page shows an image.';
    case 'nowhere':
      return 'No image is known to be unused.';
    default:
      return 'No item of this collection has an image.';
  }
}
