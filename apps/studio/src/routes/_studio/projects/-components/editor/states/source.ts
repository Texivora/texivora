import type { PageDocument } from '@texivora/kernel';
import { createContext, use } from 'react';

/**
 * The page as saved, with every size class and state, and how to keep a new
 * version of it. States and loaders belong to an element in every size class
 * and state, so they change the saved page directly.
 */
type PageSource = {
  document: PageDocument;
  commit: (document: PageDocument) => boolean;
  /** The page and commit as they are now, for work that awaits first. */
  latest: () => Pick<PageSource, 'document' | 'commit'>;
};

export const PageSourceContext = createContext<PageSource | null>(null);

/** The saved page and its commit, outside a page editor none. */
export function usePageSource() {
  return use(PageSourceContext);
}
