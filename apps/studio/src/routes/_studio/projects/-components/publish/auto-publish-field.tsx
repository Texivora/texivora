import { FieldLabel } from '@texivora/ui/components/field';
import { Switch } from '@texivora/ui/components/switch';
import type { ComponentProps } from 'react';

/** The auto publish switch with its label and description. */
export function AutoPublishField({
  id = 'auto-publish',
  'aria-describedby': describedBy = 'auto-publish-description',
  ...props
}: ComponentProps<typeof Switch>) {
  return (
    <div className='flex items-center justify-between gap-4'>
      <div>
        <FieldLabel htmlFor={id}>Auto publish</FieldLabel>
        <p id={describedBy} className='text-xs text-muted-foreground'>
          Each time you save by hand, except while autosaved changes wait to be
          published
        </p>
      </div>
      <Switch id={id} aria-describedby={describedBy} {...props} />
    </div>
  );
}
