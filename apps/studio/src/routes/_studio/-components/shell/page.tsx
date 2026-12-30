import { core } from '@texivora/core-plugin';
import { defineViews, HostContent } from '@texivora/plugin-sdk-react';
import { createContext, type ReactNode, use } from 'react';
import { PageBoundary } from './page-boundary';

export const PageContext = createContext<ReactNode>(null);

function Page() {
  return (
    <HostContent>
      <PageBoundary>{use(PageContext)}</PageBoundary>
    </HostContent>
  );
}

/** What Studio draws for the core. */
export const views = defineViews(core, { page: Page });
