import { Button } from '@texivora/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@texivora/ui/components/collapsible';
import { cn } from '@texivora/ui/lib/utils';
import { ChevronRight } from 'lucide-react';
import { type ComponentProps, createContext, use } from 'react';
import {
  updateProjectSession,
  useProjectSession,
} from '../../-utils/studio-session';

export const ExplorerSearchContext = createContext('');
// Flyouts can explore a different project from the current route.
export const ExplorerProjectContext = createContext('');

export function useExplorerSearch() {
  return use(ExplorerSearchContext).trim().toLocaleLowerCase();
}

export function ExplorerGroup({
  groupId,
  defaultOpen = true,
  className,
  ...props
}: ComponentProps<typeof Collapsible> & { groupId: string }) {
  const projectId = use(ExplorerProjectContext);
  const groups = useProjectSession(projectId, 'explorer');
  const query = useExplorerSearch();
  const open = !!query || (groups?.[groupId] ?? defaultOpen);

  return (
    <Collapsible
      className={cn('group/explorer mb-2 min-w-0', className)}
      open={open}
      onOpenChange={(value) => {
        if (!query) {
          updateProjectSession(projectId, (previous) => ({
            ...previous,
            explorer: { ...previous.explorer, [groupId]: value },
          }));
        }
      }}
      {...props}
    />
  );
}

export function ExplorerGroupHeading({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex min-h-8 min-w-0 items-center gap-0.5', className)}
      {...props}
    />
  );
}

export function ExplorerGroupTrigger({
  children,
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <CollapsibleTrigger asChild>
      <Button
        type='button'
        variant='ghost'
        size='sm'
        className={cn(
          'min-w-0 flex-1 justify-start gap-1 px-1 text-xs font-medium data-[state=open]:[&>svg:first-child]:rotate-90',
          className,
        )}
        {...props}
      >
        <ChevronRight className='size-3.5 shrink-0 transition-transform' />
        {children}
      </Button>
    </CollapsibleTrigger>
  );
}

export function ExplorerGroupContent({
  className,
  ...props
}: ComponentProps<typeof CollapsibleContent>) {
  return (
    <CollapsibleContent
      className={cn('ml-2 min-w-0 border-l border-border/50 pl-2', className)}
      {...props}
    />
  );
}
