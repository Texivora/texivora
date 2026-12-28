import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  useResizableLayout,
} from '@texivora/ui/components/resizable';
import type { ReactNode } from 'react';
import { useStudioTabs } from '../../../-components/tabs/state';
import { splitSizesStorage } from '../split/state';

const panelIds = ['query-editor', 'query-results'];

/**
 * A query beside the rows it returns. The Studio tab keeps the divider where
 * it was left, also when it moved while the query was loading.
 */
export function QuerySplit({
  editor,
  results,
}: {
  editor: ReactNode;
  results: ReactNode;
}) {
  const tabs = useStudioTabs();
  const sizes = useResizableLayout({
    id: `${tabs.currentId ?? 'none'}-query`,
    panelIds,
    storage: splitSizesStorage,
  });

  return (
    <ResizablePanelGroup
      {...sizes}
      orientation='horizontal'
      className='min-h-0 flex-1'
    >
      <ResizablePanel id='query-editor' defaultSize='60' minSize='20'>
        {editor}
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id='query-results' defaultSize='40' minSize='15'>
        {results}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
