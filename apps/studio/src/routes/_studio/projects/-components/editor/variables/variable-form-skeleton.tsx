import { Button } from '@texivora/ui/components/button';
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Trash2 } from 'lucide-react';

/** A variable's settings while the variable loads. */
export function VariableFormSkeleton() {
  return (
    <>
      <DialogHeader>
        <DialogTitle className='flex h-7 items-center'>
          <span className='sr-only'>Variable</span>
          <Skeleton className='h-4 w-32' />
        </DialogTitle>
        <DialogDescription>
          Rename it, or choose the pages it is offered on.
        </DialogDescription>
      </DialogHeader>
      <div
        role='status'
        aria-label='Loading the variable'
        className='space-y-4'
      >
        <Field className='gap-1'>
          <FieldLabel>Name</FieldLabel>
          <Skeleton className='h-9' />
          <FieldDescription className='flex h-5 items-center'>
            <Skeleton className='h-3.5 w-52' />
          </FieldDescription>
        </Field>
        <Field className='gap-1'>
          <FieldLabel>Offered on</FieldLabel>
          <Skeleton className='h-9' />
        </Field>
        <DialogFooter>
          <Button type='button' variant='ghost' disabled className='mr-auto'>
            <Trash2 />
            Delete
          </Button>
          <DialogClose asChild>
            <Button type='button' variant='outline' className='cursor-pointer'>
              Cancel
            </Button>
          </DialogClose>
          <Button type='button' disabled>
            Save
          </Button>
        </DialogFooter>
      </div>
    </>
  );
}
