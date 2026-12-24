import { createContext, use } from 'react';

/** The element whose hover design is shown and edited, and how to choose it. */
export const HoverDesignContext = createContext<{
  hovered: string | null;
  setHovered: (id: string | null) => void;
}>({ hovered: null, setHovered: () => undefined });

export function useHoverDesign() {
  return use(HoverDesignContext);
}
