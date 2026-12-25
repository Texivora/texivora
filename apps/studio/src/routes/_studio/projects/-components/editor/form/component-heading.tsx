import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ArrowLeft, Component as ComponentIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** The heading of a component's main design, with the way back to its page. */
export function ComponentHeading({ children }: { children: ReactNode }) {
  return (
    <div className='flex min-w-0 items-center gap-1'>
      <Button variant='ghost' size='sm' className='h-8 gap-1 px-2' asChild>
        <Link
          to='.'
          search={(previous) => ({ ...previous, component: undefined })}
        >
          <ArrowLeft />
          Page
        </Link>
      </Button>
      <ComponentIcon
        aria-hidden='true'
        className='size-4 shrink-0 text-muted-foreground'
      />
      {children}
    </div>
  );
}
