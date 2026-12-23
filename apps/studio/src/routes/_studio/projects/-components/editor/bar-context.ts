import { createContext, type RefObject } from 'react';

/**
 * The selected element's action bar and the canvas it is on. It is kept apart
 * from components, so hot reloading one never makes a second context.
 */
export const ElementBarContext = createContext<{
  toolbar: RefObject<HTMLDivElement | null>;
  instance: string;
} | null>(null);
