import { Link, useRouteContext } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

export function NewProjectLink({
  workspaceId,
  onClick,
  ...props
}: Pick<
  ComponentProps<'a'>,
  'children' | 'className' | 'aria-label' | 'onClick'
> & { workspaceId?: string }) {
  const { projectCreation } = useRouteContext({ from: '/_studio' });

  return (
    <Link
      {...props}
      to='.'
      resetScroll={false}
      search={(previous) => ({
        ...previous,
        createProject: true,
        settings: undefined,
        fromWorkspace: undefined,
        settingsQuery: undefined,
        workspace: undefined,
        icon: undefined,
        confirmType: undefined,
        panel: undefined,
        type: undefined,
        creationStep: undefined,
        createWorkspace: undefined,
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
          projectCreation.start(workspaceId);
        }
      }}
    />
  );
}
