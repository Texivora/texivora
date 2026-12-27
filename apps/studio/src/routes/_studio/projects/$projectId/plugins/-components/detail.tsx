import { withRenderIf } from '@texivora/ui/lib/render-if';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** One plugin in full: a header above everything about it. */
export function PluginDetail({
  className,
  ...props
}: ComponentProps<'article'>) {
  return (
    <article
      className={cn('flex w-full flex-col gap-6 p-6', className)}
      {...props}
    />
  );
}

export function PluginDetailHeader({
  className,
  ...props
}: ComponentProps<'header'>) {
  return (
    <header
      className={cn('flex flex-wrap items-start gap-3', className)}
      {...props}
    />
  );
}

export function PluginDetailHeading({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div className={cn('min-w-0 flex-1 space-y-1', className)} {...props} />
  );
}

export const PluginDetailTitle = withRenderIf(function PluginDetailTitle({
  className,
  ...props
}: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-xl font-semibold',
        className,
      )}
      {...props}
    />
  );
});

export const PluginDetailDescription = withRenderIf(
  function PluginDetailDescription({
    className,
    ...props
  }: ComponentProps<'p'>) {
    return (
      <p
        className={cn('text-sm text-muted-foreground', className)}
        {...props}
      />
    );
  },
);
