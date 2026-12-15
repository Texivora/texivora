import { withRenderIf } from '@texivora/ui/lib/render-if';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A screen in a project's content area: a toolbar above its content. */
export function ProjectPane({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)} {...props} />
  );
}

export function ProjectPaneToolbar({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2',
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
  return (
    <h1 className={cn('mr-auto text-sm font-semibold', className)} {...props} />
  );
}

export const ProjectPaneActions = withRenderIf(function ProjectPaneActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center gap-2', className)}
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
