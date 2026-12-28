import { withRenderIf } from '@texivora/ui/lib/render-if';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import {
  StudioHeaderSlot,
  useFillsHeader,
} from '../../-components/shell/header-slot';

/** A screen in a project's content area. */
export function ProjectPane({ className, ...props }: ComponentProps<'div'>) {
  useFillsHeader();

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)} {...props} />
  );
}

/** The screen's title and actions, which the project bar shows. */
export function ProjectPaneToolbar(props: ComponentProps<'div'>) {
  return (
    <StudioHeaderSlot name='page'>
      <ProjectPaneBar {...props} />
    </StudioHeaderSlot>
  );
}

/** How the title and actions are laid out in the project bar. */
export function ProjectPaneBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-wrap items-center gap-2 pl-1',
        className,
      )}
      {...props}
    />
  );
}

export function ProjectPaneTitle({
  className,
  ...props
}: ComponentProps<'h1'>) {
  return <h1 className={cn('text-sm font-semibold', className)} {...props} />;
}

export const ProjectPaneActions = withRenderIf(function ProjectPaneActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-min flex-1 flex-wrap items-center justify-end gap-2',
        className,
      )}
      {...props}
    />
  );
});

export function ProjectPaneContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)} {...props} />
  );
}
