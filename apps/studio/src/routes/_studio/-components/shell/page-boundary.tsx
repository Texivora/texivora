import {
  CatchBoundary,
  isNotFound,
  Link,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import type { ReactNode } from 'react';
import { NotFound } from '../../../-components/not-found';

function PageError({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();

  if (isNotFound(error)) {
    return <NotFound />;
  }

  return (
    <Empty className='h-full'>
      <EmptyHeader>
        <EmptyTitle>This page could not be shown</EmptyTitle>
        <EmptyDescription>
          Try again. If that does not help, a plugin can be the cause, which you
          can turn off.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className='flex-row justify-center'>
        <Button
          onClick={() => {
            // What failed may be loading the page, and not drawing it.
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
        <Button asChild variant='outline'>
          <Link to='/recovery'>Choose plugins</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

/** Keeps an error in a page from taking the layout around it down. */
export function PageBoundary({ children }: { children: ReactNode }) {
  const href = useLocation({ select: (location) => location.href });

  return (
    <CatchBoundary getResetKey={() => href} errorComponent={PageError}>
      {children}
    </CatchBoundary>
  );
}
