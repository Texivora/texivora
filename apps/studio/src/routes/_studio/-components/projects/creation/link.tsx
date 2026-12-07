import { Link, useRouteContext } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { useWorkspace } from '../../../-hooks/workspace';

export function NewProjectLink({
  workspaceId,
  onClick,
  ...props
}: Pick<
  ComponentProps<'a'>,
  'children' | 'className' | 'aria-label' | 'onClick'
> & { workspaceId?: string }) {
  const { projectCreation } = useRouteContext({ from: '/_studio' });
  const { selected } = useWorkspace();

  return (
    <Link
      {...props}
      to='.'
      resetScroll={false}
      search={(previous) => ({
        ...previous,
        createProject: true,
        panel: undefined,
        type: undefined,
      })}
      onClick={(event) => {
        onClick?.(event);

        if (
          !event.defaultPrevented &&
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          projectCreation.start(workspaceId ?? selected?.id);
        }
      }}
    />
  );
}
