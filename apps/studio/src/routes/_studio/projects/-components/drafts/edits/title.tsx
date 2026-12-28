import { useAppEdits, useListedDraft } from '../../../-hooks/app-edits';

/** The app whose pages an agent changed. */
export function EditsTitle() {
  const { data: listed } = useListedDraft();
  const { review } = useAppEdits();
  const { name, agent } = review.data ?? listed ?? {};

  return (
    <>
      Changes to {name}{' '}
      <span className='font-normal text-muted-foreground max-sm:hidden'>
        by {agent}
      </span>
    </>
  );
}
