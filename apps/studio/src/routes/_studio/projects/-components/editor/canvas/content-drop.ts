import type { PageDocument } from '@texivora/kernel';
import { type DragEvent, useRef, useState } from 'react';
import {
  assetDragType,
  type DraggedAsset,
  readDraggedAsset,
} from '../../../-utils/asset-files';
import { isFree } from '../../../-utils/layers';
import { shapeOwner } from '../../../-utils/shapes';
import { flowingBoxes } from './drag';
import { insertionIndex } from './geometry';

/** What was dropped on a page: files from the computer, or a library image. */
export type DroppedImages = { files: File[] } | { asset: DraggedAsset };

/** Where dropped content goes: a container, a point in it and a stack place. */
export type CanvasDrop = {
  parentId: string;
  point: { x: number; y: number };
  index: number | undefined;
};

export const variableDragType = 'application/x-texivora-variable';
export const collectionDragType = 'application/x-texivora-collection';

function carriesImages(event: DragEvent<HTMLElement>) {
  const { types } = event.dataTransfer;

  return types.includes('Files') || types.includes(assetDragType);
}

/**
 * Keeps a library image or collection drag from the layer drag and drop, which listens
 * on the window and refuses drops of anything it doesn't know. Files are
 * left to it, since it knows them and tracks their drags.
 */
function keepFromLayers(event: DragEvent<HTMLElement>) {
  if (
    event.dataTransfer.types.includes(assetDragType) ||
    event.dataTransfer.types.includes(collectionDragType) ||
    event.dataTransfer.types.includes(variableDragType)
  ) {
    event.stopPropagation();
  }
}

/**
 * The container that takes what is dropped on an element: a rectangle takes
 * it itself, anything else gives it to its parent, and combined shapes and
 * their parts hand it to the container around them.
 */
export function dropContainer(model: PageDocument, id: string) {
  let node = model.nodes.find((item) => item.id === id);

  if (node && node.type !== 'rectangle') {
    node = model.nodes.find((item) => item.id === node!.parentId);
  }

  const owner = node ? shapeOwner(model, node.id) : undefined;

  if (owner) {
    node = model.nodes.find((item) => item.id === owner);
  }

  while (
    node?.type === 'rectangle' &&
    (node.operation || node.isGroup) &&
    node.parentId !== null
  ) {
    const parentId: string = node.parentId;
    node = model.nodes.find((item) => item.id === parentId);
  }

  return node?.type === 'rectangle' ? node : undefined;
}

/**
 * Lets images and collections be dropped on a page canvas. A drop
 * lands in the container under the pointer: at the pointer in a free one,
 * or at the nearest place among a stack's children.
 */
export function useContentDrop({
  model,
  enabled,
  onDropImages,
  onDropCollection,
  onDropVariable,
}: {
  model: PageDocument;
  enabled: boolean;
  onDropImages: ((drop: CanvasDrop, images: DroppedImages) => void) | undefined;
  onDropVariable: ((targetId: string, variableId: string) => void) | undefined;
  onDropCollection: ((drop: CanvasDrop, id: string) => void) | undefined;
}) {
  const [over, setOver] = useState(false);
  // Entering a child leaves its parent first, so count the elements entered.
  const depth = useRef(0);

  function accepts(event: DragEvent<HTMLDivElement>) {
    return (
      enabled &&
      ((onDropImages !== undefined && carriesImages(event)) ||
        (onDropVariable !== undefined &&
          event.dataTransfer.types.includes(variableDragType)) ||
        (onDropCollection !== undefined &&
          event.dataTransfer.types.includes(collectionDragType)))
    );
  }

  function leave() {
    depth.current = 0;
    setOver(false);
  }

  return {
    over,
    handlers: {
      onDragEnter(event: DragEvent<HTMLDivElement>) {
        if (accepts(event)) {
          event.preventDefault();
          keepFromLayers(event);
          depth.current += 1;
          setOver(true);
        }
      },
      onDragOver(event: DragEvent<HTMLDivElement>) {
        if (accepts(event)) {
          event.preventDefault();
          keepFromLayers(event);
          event.dataTransfer.dropEffect = 'copy';
        }
      },
      onDragLeave(event: DragEvent<HTMLDivElement>) {
        if (accepts(event)) {
          keepFromLayers(event);
          depth.current = Math.max(0, depth.current - 1);

          if (depth.current === 0) {
            setOver(false);
          }
        }
      },
      onDrop(event: DragEvent<HTMLDivElement>) {
        if (!accepts(event)) {
          return;
        }

        event.preventDefault();
        keepFromLayers(event);
        leave();

        const element =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>('[data-element-id]')
            : null;
        const variable = event.dataTransfer.getData(variableDragType);

        if (variable) {
          if (element?.dataset.elementId) {
            onDropVariable?.(element.dataset.elementId, variable);
          }

          return;
        }

        const container = dropContainer(
          model,
          element?.dataset.elementId ??
            model.nodes.find((node) => node.parentId === null)!.id,
        );
        const children = container
          ? event.currentTarget.querySelector<HTMLElement>(
              `[data-node-children="${CSS.escape(container.id)}"]`,
            )
          : null;

        if (!container || !children) {
          return;
        }

        const bounds = children.getBoundingClientRect();
        const scale = bounds.width / children.offsetWidth || 1;
        const pointer = { x: event.clientX, y: event.clientY };
        const drop: CanvasDrop = {
          parentId: container.id,
          point: {
            x: Math.max(
              0,
              (pointer.x - bounds.left) / scale + children.scrollLeft,
            ),
            y: Math.max(
              0,
              (pointer.y - bounds.top) / scale + children.scrollTop,
            ),
          },
          index: isFree(container)
            ? undefined
            : insertionIndex(
                container.layout.direction === 'horizontal'
                  ? 'horizontal'
                  : 'vertical',
                flowingBoxes(children, model, container.id, []),
                pointer,
              ),
        };
        const collection = event.dataTransfer.getData(collectionDragType);

        if (collection) {
          onDropCollection?.(drop, collection);

          return;
        }

        const asset = readDraggedAsset(
          event.dataTransfer.getData(assetDragType),
        );
        const files = [...event.dataTransfer.files];

        if (asset) {
          onDropImages?.(drop, { asset });
        } else if (files.length > 0) {
          onDropImages?.(drop, { files });
        }
      },
    },
  };
}
