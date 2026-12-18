import { createContext, use } from 'react';

/** The visible canvas, excluding Studio's header and side panels. */
export const CanvasViewportContext = createContext<HTMLElement | null>(null);

export function useCanvasViewport() {
  return use(CanvasViewportContext);
}
