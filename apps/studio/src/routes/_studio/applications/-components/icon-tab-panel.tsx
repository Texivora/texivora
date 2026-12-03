import { TabsContent } from '@texivora/ui/components/tabs';
import { cn } from '@texivora/ui/lib/utils';
import type * as React from 'react';

/**
 * A tab panel that stays mounted and shares one grid cell with the others, so
 * their parent grid is as tall as the tallest tab. Buttons animate visibility,
 * so opacity hides an inactive panel at once.
 */
export function IconTabPanel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsContent>, 'forceMount'>) {
  return (
    <TabsContent
      forceMount
      className={cn(
        'col-start-1 row-start-1 flex flex-col items-center gap-4 data-[state=inactive]:pointer-events-none data-[state=inactive]:invisible data-[state=inactive]:opacity-0',
        className,
      )}
      {...props}
    />
  );
}
