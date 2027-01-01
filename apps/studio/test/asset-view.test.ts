import { expect, it } from 'vite-plus/test';
import {
  type AssetUse,
  assetCollections,
  viewAssets,
} from '../src/routes/_studio/projects/-utils/asset-view';
import type { ProjectAsset } from '../src/routes/_studio/projects/-utils/assets';

const posts = crypto.randomUUID();
const page: AssetUse = {
  kind: 'page',
  pageId: crypto.randomUUID(),
  page: 'Home',
  app: 'Site',
  partId: crypto.randomUUID(),
  archived: false,
};
const item: AssetUse = {
  kind: 'item',
  itemId: crypto.randomUUID(),
  item: 'First',
  collectionId: posts,
  collection: 'Posts',
  environment: 'live',
  heldBy: 'values',
  archived: false,
};

/** An image that is `number` days and bytes old and large. */
function image(
  name: string,
  number: number,
  uses: AssetUse[],
  more: Partial<ProjectAsset> = {},
): ProjectAsset {
  return {
    id: crypto.randomUUID(),
    name,
    contentType: 'image/png',
    size: number,
    width: 1,
    height: 1,
    createdAt: new Date(2026, 0, number),
    uses,
    hasHiddenUses: false,
    isFullyChecked: true,
    ...more,
  };
}

const images = [
  image('Photo 10', 3, [page]),
  image('Photo 9', 1, [item, page]),
  image('Hidden', 4, [], { hasHiddenUses: true }),
  image('Unknown', 5, [], { isFullyChecked: false }),
  image('Unused', 2, []),
];

function names(view: Parameters<typeof viewAssets>[1]) {
  return viewAssets(images, view).map(({ name }) => name);
}

it('lists as unused only what is known to be used nowhere', () => {
  expect(names({ used: 'nowhere' })).toEqual(['Unused']);
  expect(names({ used: 'pages' })).toEqual(['Photo 10', 'Photo 9']);
  expect(names({ used: posts })).toEqual(['Photo 9']);
  expect(assetCollections(images)).toEqual([{ id: posts, name: 'Posts' }]);
});

it('sorts the newest first unless asked otherwise', () => {
  expect(names({ used: 'pages', sort: 'oldest' })).toEqual([
    'Photo 9',
    'Photo 10',
  ]);
  expect(names({ sort: 'name' }).slice(1, 3)).toEqual(['Photo 9', 'Photo 10']);
  expect(names({ sort: 'size' })).toEqual(names({}));
});
