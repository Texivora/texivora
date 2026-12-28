import { Link } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { sizeClassLabels } from '../../../-utils/size-preview';
import { useEditor } from './editor';

/** Says that edits apply to one size class, with the way back to the base. */
export function SizeClassNotice() {
  const {
    sizes: { size, base },
  } = useEditor();
  const label = sizeClassLabels[size];

  return (
    <Alert
      variant='info'
      aria-label='Size class'
      className='shrink-0 rounded-none'
    >
      <AlertDescription className='flex flex-wrap items-center gap-2'>
        <span>
          Editing the {label} layout. Changes here apply to{' '}
          {label.toLowerCase()} sizes only; adding or deleting elements changes
          every size.
        </span>
        <Button variant='outline' size='sm' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, size: undefined })}
          >
            Back to {sizeClassLabels[base]}
          </Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
