import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** The tokens of a theme beside previews of them, or above in narrow panes. */
export function ThemeLayout({ className, ...props }: ComponentProps<'form'>) {
  return (
    <form
      // Side by side, the tokens and the previews scroll on their own, so the previews stay in view. Stacked, they scroll together.
      className={cn(
        'grid min-h-0 flex-1 overflow-auto @3xl/pane:grid-cols-[minmax(0,1fr)_21rem] @3xl/pane:grid-rows-[minmax(0,1fr)] @3xl/pane:overflow-hidden',
        className,
      )}
      {...props}
    />
  );
}

/** The tokens, and what plugins put below them. */
export function ThemeSections({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-w-0 space-y-6 p-4 @3xl/pane:overflow-auto', className)}
      {...props}
    />
  );
}

export function ThemeTokens({
  className,
  ...props
}: ComponentProps<'fieldset'>) {
  return <fieldset className={cn('min-w-0 space-y-6', className)} {...props} />;
}

export function ThemePreviews({
  className,
  ...props
}: ComponentProps<'aside'>) {
  return (
    <aside
      className={cn(
        'space-y-3 p-4 pt-0 @3xl/pane:overflow-auto @3xl/pane:pt-4 @3xl/pane:pl-0',
        className,
      )}
      {...props}
    />
  );
}
