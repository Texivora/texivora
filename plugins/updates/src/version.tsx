import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useState } from 'react';
import { UpdateAction } from './update-action';
import { useVersions } from './use-versions';

export function Version() {
  const { versions, hasUpdate, isChecking, hasFailed, check } = useVersions();
  // It also checks by itself, which needs no answer.
  const [hasAsked, setHasAsked] = useState(false);

  function message() {
    if (isChecking && hasAsked) {
      return 'Checking for updates…';
    }

    if (versions && hasUpdate) {
      return `Version ${versions.newest} is available.`;
    }

    if (hasFailed) {
      return 'Couldn’t check for updates.';
    }

    return hasAsked ? 'You have the newest version.' : null;
  }

  return (
    <div className='space-y-2 text-xs text-muted-foreground'>
      {versions && (
        <p>
          {versions.name} {versions.running}
        </p>
      )}
      {!versions && !hasFailed && <Skeleton className='h-4 w-24' />}
      <p role='status' className='empty:hidden'>
        {message()}
      </p>
      {hasUpdate ? (
        <UpdateAction>
          {(update) => (
            <Button
              size='sm'
              className='w-full cursor-pointer'
              onClick={() => void update()}
            >
              Update
            </Button>
          )}
        </UpdateAction>
      ) : (
        <Button
          variant='outline'
          size='sm'
          className='w-full cursor-pointer'
          disabled={isChecking && hasAsked}
          onClick={() => {
            setHasAsked(true);
            void check();
          }}
        >
          Check for updates
        </Button>
      )}
    </div>
  );
}
