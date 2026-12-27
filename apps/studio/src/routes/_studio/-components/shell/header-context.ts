import { createContext } from 'react';

export type HeaderSlot =
  | 'heading'
  | 'page'
  | 'views'
  | 'save'
  | 'actions'
  | 'layers';

/**
 * Where the Studio header takes a screen's controls. It has a file of its own
 * that imports nothing from Studio: during development, editing anything the
 * header imports would otherwise give screens loaded later a second context,
 * and their controls would not show.
 */
export const HeaderContext = createContext<{
  slots: Partial<Record<HeaderSlot, HTMLElement | null>>;
  setLayers?: (element: HTMLDivElement | null) => void;
  /** Set once a screen fills the header itself. */
  setFilled?: (filled: boolean) => void;
}>({ slots: {} });
