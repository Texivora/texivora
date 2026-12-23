import { createContext } from 'react';

/**
 * The window a previewed page fills, in the page's own pixels, or null while
 * the canvas shows the page at the size of its frame.
 */
export const PreviewWindowContext = createContext<{
  width: number;
  height: number;
} | null>(null);
