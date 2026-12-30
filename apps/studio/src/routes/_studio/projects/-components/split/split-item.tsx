import { ContextMenuItem } from '@texivora/ui/components/context-menu';
import { Columns2 } from 'lucide-react';
import type { PaneResource } from '../../-utils/split';
import { SplitLink } from './split-link';

/** Opens a resource in split view, from the menu of a right click. */
export function SplitItem({
  projectId,
  pane,
}: {
  projectId: string;
  pane: PaneResource;
}) {
  return (
    <ContextMenuItem asChild className='cursor-pointer'>
      <SplitLink projectId={projectId} pane={pane}>
        <Columns2 />
        Open in split view
      </SplitLink>
    </ContextMenuItem>
  );
}
