import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { TriangleAlert } from 'lucide-react';
import { PaneRetry } from '../../../-components/pane-boundary';

/** Why the collections could not load, in the middle of their place. */
export function DataLoadError() {
  return (
    <Empty role='alert'>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <TriangleAlert />
        </EmptyMedia>
        <EmptyTitle>The collections could not be loaded</EmptyTitle>
        <EmptyDescription>
          Check your connection and try again.
        </EmptyDescription>
      </EmptyHeader>
      <PaneRetry />
    </Empty>
  );
}
