import type { PageDocument, PageLayout } from '@texivora/kernel';
import type { RefObject } from 'react';
import { arrangeLayers, isArrangeAction } from '../../../-utils/alignment';
import {
  changeLayoutDirection,
  groupLayers,
  type LayerBounds,
  measureLayers,
  reorderLayer,
  stretchChildren,
  ungroupLayers,
} from '../../../-utils/layers';
import { duplicateSelection, selectionRoots } from '../../../-utils/selection';
import {
  combineLayers,
  isShapeAction,
  shapeOperationOf,
} from '../../../-utils/shapes';
import type { SelectionAction } from '../canvas/menu';
import type { Edits } from './edits';
import { pageFrameNode } from './nodes';
import type { PageSelection } from './selection';

/** What menus, keys and the inspector do to the selected layers. */
export function layerActions({
  document,
  selection,
  edits,
  surfaceRef,
  enabled,
  onSelection,
  onRemove,
}: {
  /** The page as shown. */
  document: PageDocument;
  selection: PageSelection;
  edits: Edits;
  /** This editor's own canvas, which layers are measured on. */
  surfaceRef: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  onSelection: (ids: string[]) => void;
  onRemove: (ids: string[]) => void;
}) {
  const { update, selectAdded } = edits;
  const { ids, selected } = selection;

  /** Runs a change that needs the size of layers, while a canvas shows them. */
  function whileMeasured(change: (bounds: LayerBounds) => void) {
    if (surfaceRef.current) {
      change(measureLayers(surfaceRef.current));
    }
  }

  function bounds(): LayerBounds {
    return surfaceRef.current ? measureLayers(surfaceRef.current) : {};
  }

  /** Applies a change that puts new elements in place of the selection. */
  function replace(result: { document: PageDocument; ids: string[] }) {
    if (update(result.document)) {
      selectAdded(result.ids);
    }
  }

  /** Moves the selection over or under everything else. */
  function stack(place: 'front' | 'back') {
    const roots = selectionRoots(document, ids);
    const moved = new Set(roots.map((node) => node.id));
    const others = document.nodes.filter((node) => !moved.has(node.id));
    const frame = pageFrameNode(document);

    update({
      ...document,
      nodes:
        place === 'front'
          ? [...others, ...roots]
          : [frame, ...roots, ...others.filter((node) => node !== frame)],
    });
  }

  function run(action: SelectionAction) {
    if (!enabled) {
      return;
    }

    if (isShapeAction(action)) {
      whileMeasured((measured) =>
        replace(
          combineLayers(document, ids, shapeOperationOf(action), measured),
        ),
      );

      return;
    }

    if (isArrangeAction(action)) {
      whileMeasured((measured) =>
        update(arrangeLayers(document, ids, action, measured)),
      );

      return;
    }

    switch (action) {
      case 'group':
        whileMeasured((measured) =>
          replace(groupLayers(document, ids, measured)),
        );

        return;
      case 'ungroup':
        whileMeasured((measured) =>
          replace(ungroupLayers(document, ids, measured)),
        );

        return;
      case 'clear':
        onSelection([]);

        return;

      case 'all': {
        const frame = pageFrameNode(document);

        // Like Figma, everything on the page, not the elements inside them.
        onSelection(
          document.nodes
            .filter((node) => node.parentId === frame.id)
            .map((node) => node.id),
        );

        return;
      }
    }

    // The rest need something selected.
    const roots = selectionRoots(document, ids);

    if (!roots.length) {
      return;
    }

    switch (action) {
      case 'duplicate':
        replace(duplicateSelection(document, ids));

        return;
      case 'delete':
        onRemove(roots.map((node) => node.id));

        return;
      default:
        stack(action);
    }
  }

  return {
    run,
    reorder: (
      id: string,
      target: string,
      placement: Parameters<typeof reorderLayer>[3],
    ) =>
      whileMeasured((measured) =>
        update(reorderLayer(document, id, target, placement, measured)),
      ),
    changeDirection: (direction: PageLayout['direction']) =>
      update(changeLayoutDirection(document, selected.id, direction, bounds())),
    stretch: (stretch: boolean) =>
      update(stretchChildren(document, selected.id, stretch, bounds())),
  };
}
