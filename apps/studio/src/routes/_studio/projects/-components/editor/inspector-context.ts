import type { PageDocument, PageLayout, PageNode } from '@texivora/kernel';
import type { Query } from '@texivora/queries';
import { createContext, type ReactNode, use } from 'react';
import type { SavedElement } from '../../-utils/tokens';
import type { SelectionAction } from './canvas/menu';

/** A page's Adapt automatically switch. */
export type PageAdapting = { on: boolean; onChange: (on: boolean) => void };

/** Hiding an element in the size class being edited. */
export type ElementVisibility = {
  hidden: boolean;
  /** What the button does, such as Hide on Phone. */
  label: string;
  /** Whether a class other than the base is being edited. */
  sizeClass: boolean;
  onToggle: () => void;
};

/** What the inspector shows of an element, and how it changes it. */
export type InspectedElement = {
  node: PageNode;
  /** The page the element belongs to. */
  document: PageDocument;
  savedElement: SavedElement;
  disabled: boolean;
  /** How many selected elements alignment can move. */
  arrangeable?: number;
  onAction?: ((action: SelectionAction) => void) | undefined;
  onChange: (node: PageNode) => void;
  /** Replaces the whole page, as switching its frame does. */
  onPageChange?: (document: PageDocument) => void;
  onListQueryChange: (id: string, query: Query, onSaved: () => void) => void;
  /** Changes a rectangle's layout direction, placing or freeing its children. */
  onLayoutDirection?: (direction: PageLayout['direction']) => void;
  onStretch?: (stretch: boolean) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /**
   * Hides or shows the element in the size class being edited. The page
   * frame is the base design's, so it is only offered in the base.
   */
  visibility?: ElementVisibility | undefined;
  /** Whether the page adapts to narrower screens on its own, and its switch. */
  adapt?: PageAdapting | undefined;
  /** Page-level fields, shown when the page itself is selected. */
  pageDetails?: ReactNode;
};

export const InspectorContext = createContext<InspectedElement | null>(null);

/** The element that a section of the inspector is about. */
export function useInspector() {
  const inspected = use(InspectorContext);

  if (!inspected) {
    throw new Error('A section of the inspector is only shown in it.');
  }

  return inspected;
}
