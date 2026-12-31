import type { PageElement } from '@texivora/editor-plugin/elements';
import {
  type Component,
  createVariable,
  type IconRef,
  maximumPageNodes,
  type PageDocument,
  type VariableSource,
} from '@texivora/kernel';
import { parseQuery, type QueryCollection } from '@texivora/queries';
import { useEffect, useRef } from 'react';
import { notify } from '../../../../-utils/notify';
import { useCollections } from '../../../-hooks/collections';
import { useComponents } from '../../../-hooks/components';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { usePageElements } from '../../../-hooks/page-elements';
import { useProjectPermission } from '../../../-hooks/project-access';
import { useSaveVariables } from '../../../-hooks/variables';
import type { DraggedAsset } from '../../../-utils/asset-files';
import {
  addCollectionList,
  addCopy,
  addElement,
  addIcon,
  addImage,
  addPluginElement,
  type DrawnType,
} from '../../../-utils/layers';
import { allItemsSql, variableNameFrom } from '../../../-utils/variables';
import { useAssetUpload } from '../../assets/library';
import {
  type CanvasDrop,
  type DroppedImages,
  dropContainer,
} from '../canvas/content-drop';
import type { Edits } from './edits';
import { pageFrameNode } from './nodes';
import type { PageSelection } from './selection';
import { dropVariable } from './variable-drop';

/** Where the toolbar places things in a container. */
const start = { x: 40, y: 40 };

/**
 * The width the canvas gives a parent's children, inside its padding and
 * content column, or undefined when the parent is not on screen. Layout
 * sizes ignore the canvas zoom.
 */
function measuredContentWidth(parentId: string) {
  const container = window.document.querySelector<HTMLElement>(
    `[data-node-children="${CSS.escape(parentId)}"]`,
  );

  if (!container) {
    return undefined;
  }

  const style = getComputedStyle(container);

  return (
    container.clientWidth -
    Number.parseFloat(style.paddingLeft) -
    Number.parseFloat(style.paddingRight)
  );
}

/** Adds elements to the page: drawn, dropped or placed from the toolbar. */
export function usePlacement({
  pageId,
  document,
  selection,
  edits,
  onAdded,
}: {
  pageId: string;
  /** The page as shown. */
  document: PageDocument;
  selection: PageSelection;
  edits: Edits;
  /** Runs once a drawn element or an image is on the page. */
  onAdded: () => void;
}) {
  const collections = useCollections();
  const { document: components } = useComponents();
  const elements = usePageElements();
  const linkableVariables = useLinkableVariables();
  const saveVariables = useSaveVariables();
  const canUpload = useProjectPermission('editor.editImages');
  const { uploadFiles } = useAssetUpload();
  const { update, selectAdded } = edits;

  /** The container that takes what is placed on an element, or the page. */
  function containerOf(id = selection.selected.id) {
    return dropContainer(document, id) ?? pageFrameNode(document);
  }

  function place(placed: { document: PageDocument; id: string }) {
    if (update(placed.document)) {
      selectAdded([placed.id]);
    }
  }

  /** Adds a drawn element and returns what the page calls it. */
  function draw(
    parentId: string,
    type: DrawnType,
    box: { x: number; y: number; width: number; height: number },
    index?: number,
  ) {
    const result = addElement(document, parentId, type, box, index);

    if (!update(result.document)) {
      return undefined;
    }

    onAdded();

    return selectAdded([result.id])[0];
  }

  /**
   * Adds library images where they were dropped, each a little below and to
   * the right of the one before, and selects the last.
   */
  function addImages(drop: CanvasDrop, images: DraggedAsset[]) {
    let next = document;
    let last: string | undefined;
    const available = measuredContentWidth(drop.parentId);

    images.forEach((image, at) => {
      const result = addImage(
        next,
        drop.parentId,
        image,
        { x: drop.point.x + at * 24, y: drop.point.y + at * 24 },
        drop.index === undefined ? undefined : drop.index + at,
        available,
      );
      next = result.document;
      last = result.id;
    });

    if (!last || !update(next)) {
      return;
    }

    onAdded();
    selectAdded([last]);
  }

  /**
   * Places a dropped library image, or uploads dropped files first, for those
   * who can upload.
   */
  async function dropImages(drop: CanvasDrop, dropped: DroppedImages) {
    if ('asset' in dropped) {
      addImages(drop, [dropped.asset]);

      return;
    }

    if (!canUpload) {
      return;
    }

    const added = await uploadFiles(dropped.files);

    latest.current.addImages(
      drop,
      added.map((asset) => ({
        assetId: asset.id,
        name: asset.name,
        width: asset.width,
        height: asset.height,
      })),
    );
  }

  /**
   * The page with a list of `collection` in the selected container, or the
   * page itself; undefined when the page has no room for it.
   */
  function listPlacement(
    collection: QueryCollection,
    variable: string,
    drop?: CanvasDrop,
  ) {
    const placed = addCollectionList(
      document,
      containerOf(drop?.parentId).id,
      collection,
      variable,
      drop?.point ?? start,
      drop?.index,
    );

    return placed.document.nodes.length > maximumPageNodes ? undefined : placed;
  }

  /** Puts a list of `collection` reading `variable` on the page as it is. */
  function addList(
    collection: QueryCollection,
    variable: string,
    drop?: CanvasDrop,
  ) {
    const placed = listPlacement(collection, variable, drop);

    if (placed) {
      place(placed);
    }
  }

  /**
   * Places a list of a collection's items in the selected container, or the
   * page, with a new variable of all its items for the page to read.
   */
  async function placeCollection(
    collection: QueryCollection,
    drop?: CanvasDrop,
  ) {
    const parsed = parseQuery(allItemsSql(collection), collections);

    if (!parsed.query) {
      return;
    }

    const source: VariableSource = {
      type: 'query',
      query: JSON.parse(JSON.stringify(parsed.query)),
      inputs: {},
    };

    // A page that cannot take the list gets no variable for it either.
    if (!listPlacement(collection, '', drop)) {
      notify.error(
        'The list does not fit',
        `A page holds up to ${maximumPageNodes} elements.`,
      );

      return;
    }

    let variable = '';

    await saveVariables.mutateAsync((current) => {
      const created = createVariable(
        current,
        variableNameFrom(collection.slug),
        source,
        pageId,
      );
      variable = created.id;

      return { ...current, variables: [...current.variables, created] };
    });
    latest.current.addList(collection, variable, drop);
  }

  // Uploads and saved variables finish after later edits, so what they add
  // goes onto the page as it is then.
  const latest = useRef({ addImages, addList });

  useEffect(() => {
    latest.current = { addImages, addList };
  });

  return {
    draw,
    dropImages,
    dropCollection: async (drop: CanvasDrop, id: string) => {
      const collection = collections.find((item) => item.id === id);

      if (collection) {
        await placeCollection(collection, drop);
      }
    },
    dropVariable: (targetId: string, variableId: string) => {
      const variable = linkableVariables.find(
        (item) => item.variable.id === variableId,
      );
      const next =
        variable &&
        dropVariable(
          document,
          targetId,
          variable,
          components.components,
          elements,
        );

      if (next && update(next)) {
        selection.select(targetId);
      }
    },
    placeImage: (image: DraggedAsset) =>
      addImages(
        { parentId: containerOf().id, point: start, index: undefined },
        [image],
      ),
    placeIcon: (icon: IconRef) =>
      place(addIcon(document, containerOf().id, icon, start)),
    placePluginElement: (element: PageElement) =>
      place(addPluginElement(document, containerOf().id, element, start)),
    placeComponent: (component: Component) =>
      place(addCopy(document, containerOf().id, component, start)),
    placeCollection,
  };
}
