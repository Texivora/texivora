import { Button } from '@texivora/ui/components/button';

/** The decisions about a draft, while it loads. */
export function DraftActionsLoading() {
  return (
    <>
      <Button type='button' size='sm' variant='ghost' disabled>
        Discard
      </Button>
      <Button type='button' size='sm' disabled>
        Add to project
      </Button>
    </>
  );
}
