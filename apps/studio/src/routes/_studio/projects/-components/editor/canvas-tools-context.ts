import type { PageElement } from '@texivora/editor-plugin/elements';
import type { Component, IconRef } from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { createContext, use } from 'react';
import type { DraggedAsset } from '../../-utils/asset-files';
import type { CanvasTool } from '../../-utils/layers';

/** What the tools of the canvas do to the page. */
export type CanvasTools = {
  /** What the pointer does now. */
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
  /** Places a library image on the page. */
  onImage: (image: DraggedAsset) => void;
  /** Places an icon of an installed pack on the page. */
  onIcon: (icon: IconRef) => void;
  /** Places something that a plugin draws. */
  onPluginElement: (element: PageElement) => void;
  /** Places a copy of a component on the page. */
  onComponent: (component: Component) => void;
  /** Places a list of a collection's items, or undefined where none can go. */
  onCollection: ((collection: QueryCollection) => void) | undefined;
};

export const CanvasToolsContext = createContext<CanvasTools | null>(null);

/** The canvas that a tool is for. */
export function useCanvasTools() {
  const tools = use(CanvasToolsContext);

  if (!tools) {
    throw new Error('A tool of the canvas is only shown beside it.');
  }

  return tools;
}
