import {
  QueryErrorResetBoundary,
  useQueryErrorResetBoundary,
} from '@tanstack/react-query';
import { CatchBoundary, useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { type ReactNode, Suspense } from 'react';

/**
 * Loads the data again, refetching the queries that failed. A screen reloads
 * its route; a pane beside it passes `onRetry` to reset its own boundary.
 */
export function PaneRetry({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const queries = useQueryErrorResetBoundary();

  return (
    <Button
      size='sm'
      variant='outline'
      className='cursor-pointer'
      onClick={() => {
        queries.reset();

        if (onRetry) {
          onRetry();

          return;
        }

        void router.invalidate();
      }}
    >
      Retry
    </Button>
  );
}

/** What a screen, or a pane beside it, shows when its data fails to load. */
export function PaneError({
  subject,
  onRetry,
}: {
  subject: string | undefined;
  onRetry?: () => void;
}) {
  return (
    <div role='alert' className='space-y-2 p-4 text-sm'>
      <p>Unable to load {subject}.</p>
      <PaneRetry {...(onRetry && { onRetry })} />
    </div>
  );
}

/**
 * Loading and error states for a screen shown beside the focused one, which
 * the route's own states do not cover.
 */
export function PaneBoundary({
  subject,
  loading,
  children,
}: {
  subject: string;
  /** The shape of what loads. */
  loading: ReactNode;
  children: ReactNode;
}) {
  return (
    <QueryErrorResetBoundary>
      <CatchBoundary
        getResetKey={() => subject}
        errorComponent={({ reset }) => (
          <PaneError subject={subject} onRetry={reset} />
        )}
      >
        <Suspense fallback={loading}>{children}</Suspense>
      </CatchBoundary>
    </QueryErrorResetBoundary>
  );
}
