import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';

/** The page picker and the decisions about a draft, while it loads. */
export function DraftActionsLoading() {
  return (
    <>
      <Skeleton aria-hidden='true' className='h-8 w-40' />
      <Button type='button' size='sm' variant='outline' disabled>
        Discard
      </Button>
      <Button type='button' size='sm' disabled>
        Add to project
      </Button>
    </>
  );
}
