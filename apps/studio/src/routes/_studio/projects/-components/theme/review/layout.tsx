import type { ProjectTheme, ThemeScheme } from '@texivora/kernel';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Moon, Sun } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { ThemePreview } from '../preview';

/** Small enough that both pages fit on a screen. */
const previewSize = '[zoom:0.65]';

/** The changes beside a page before and after them, or above on phones. */
export function ThemeReviewLayout({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem]',
        className,
      )}
      {...props}
    />
  );
}

/** A page with the theme as it is, above one with the changes. */
export function ThemeComparison({
  before,
  after,
  unseen = [],
}: {
  before: ProjectTheme;
  /** Undefined while the changes load. */
  after: ProjectTheme | undefined;
  /** The names of chosen changes that the page has no example of. */
  unseen?: string[];
}) {
  const [scheme, setScheme] = useState<ThemeScheme>('light');

  return (
    <aside
      aria-label='Before and after'
      className='space-y-2 md:sticky md:top-0'
    >
      <div className='flex items-center justify-between'>
        <h3 className='text-xs font-medium text-muted-foreground'>Now</h3>
        <SegmentedControl
          aria-label='Colors'
          value={scheme}
          onValueChange={(next) => setScheme(next as ThemeScheme)}
        >
          <SegmentedControlItem value='light' aria-label='Light'>
            <Sun />
          </SegmentedControlItem>
          <SegmentedControlItem value='dark' aria-label='Dark'>
            <Moon />
          </SegmentedControlItem>
        </SegmentedControl>
      </div>
      <ThemePreview theme={before} scheme={scheme} className={previewSize} />
      <h3 className='pt-1 text-xs font-medium text-muted-foreground'>
        With the changes
      </h3>
      {after ? (
        <ThemePreview theme={after} scheme={scheme} className={previewSize} />
      ) : (
        <Skeleton aria-hidden>
          <ThemePreview
            theme={before}
            scheme={scheme}
            className={`invisible ${previewSize}`}
          />
        </Skeleton>
      )}
      {unseen.length > 0 && (
        <p className='text-xs text-muted-foreground'>
          Not on this page: {unseen.join(', ')}
        </p>
      )}
    </aside>
  );
}
