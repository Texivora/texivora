import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { MonitorSmartphone } from 'lucide-react';

/** Shown instead of the builder on phones, which it does not support. */
export function DesktopOnly() {
  return (
    <Empty
      className='h-dvh w-full rounded-none bg-background'
      role='main'
      aria-label='Builder unavailable on mobile'
    >
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <MonitorSmartphone />
        </EmptyMedia>
        <EmptyTitle>The builder doesn't work on mobile</EmptyTitle>
        <EmptyDescription>
          Open this page on a tablet or computer to design it.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
