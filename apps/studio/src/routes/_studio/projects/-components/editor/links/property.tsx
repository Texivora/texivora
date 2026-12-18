import type { ValueLink } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Link2 } from 'lucide-react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';

/** A property's link chip opens the value picker and its display choices. */
export function PropertyLink({
  label,
  target,
  value,
}: {
  label: string;
  target: string;
  value?: ValueLink | undefined;
}) {
  const variables = useLinkableVariables();
  const variable = variables.find(
    (item) => item.variable.id === value?.variable,
  );
  const column = variable?.columns.find((item) => item.key === value?.column);

  return (
    <Button
      type='button'
      size='sm'
      variant='ghost'
      className='ml-auto h-6 max-w-full min-w-0 px-1.5 text-xs'
      aria-label={label}
      onClick={(event) => {
        const input = event.currentTarget
          .closest('[aria-label="Element inspector"]')
          ?.querySelector<HTMLElement>(`[aria-label="${target}"]`);
        input?.scrollIntoView({ block: 'nearest' });
        input?.focus();
      }}
    >
      <Link2 className='size-3' />
      <span className='truncate'>
        {value
          ? `${variable?.variable.name ?? 'Missing variable'} › ${column?.name ?? value.column}`
          : label}
      </span>
    </Button>
  );
}
