import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import type { ComponentProps } from 'react';

export function PluginRemoveButton({
  name,
  pending,
  ...props
}: ComponentProps<typeof Button> & { name: string; pending: boolean }) {
  return (
    <Button
      size='sm'
      variant='outline'
      aria-label={`Remove ${name}`}
      disabled={pending}
      className='cursor-pointer'
      {...props}
    >
      {pending && <Spinner />}
      Remove
    </Button>
  );
}
