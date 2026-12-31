import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import { cn } from '@texivora/ui/lib/utils';
import type { ReactNode } from 'react';
import { useDockedVariable, useQueryDock } from '../../../-hooks/query-dock';
import { QueryWorkbenchSection } from '../../query/workbench';
import { DockPanel } from './dock-panel';

/**
 * The space beside the canvas, or under it on phones and tablets, where the
 * inspector shares it with a docked panel through tabs.
 */
export function InspectorArea({
  open,
  tabbed,
  showsProps,
  children,
}: {
  open: boolean;
  /** Whether a docked panel shares the space. */
  tabbed: boolean;
  /** Whether the canvas shows an element's props, edited in the inspector. */
  showsProps: boolean;
  /** The inspector. */
  children: ReactNode;
}) {
  const { variableId } = useDockedVariable();
  const { value } = useQueryDock();
  const view = showsProps ? 'props' : 'query';

  return (
    <div
      aria-hidden={!open}
      inert={!open}
      className={cn(
        'relative min-h-0 overflow-hidden transition-opacity duration-150 motion-reduce:transition-none',
        !open && 'opacity-0 pane-narrow:hidden',
      )}
    >
      {tabbed ? (
        <Tabs
          // Each opened panel starts on its own tab.
          key={`${value ? JSON.stringify(value) : variableId}:${view}`}
          defaultValue={showsProps ? 'inspector' : 'query'}
          className='flex h-full min-h-0 flex-col gap-0 bg-card'
        >
          <TabsList className='m-2 shrink-0 self-start'>
            <TabsTrigger value='query'>{value ? 'Value' : 'Query'}</TabsTrigger>
            <TabsTrigger value='inspector'>Inspector</TabsTrigger>
          </TabsList>
          <TabsContent value='query' className='min-h-0 flex-1'>
            <QueryWorkbenchSection tabbed>
              <DockPanel />
            </QueryWorkbenchSection>
          </TabsContent>
          <TabsContent value='inspector' className='min-h-0 flex-1'>
            {children}
          </TabsContent>
        </Tabs>
      ) : (
        children
      )}
    </div>
  );
}
