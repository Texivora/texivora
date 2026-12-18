import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { sampleItemAmount, sampleItemCount } from '@texivora/kernel';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { Spinner } from '@texivora/ui/components/spinner';
import { useId, useState } from 'react';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import {
  addSampleItemsMutationOptions,
  type ProjectCollection,
} from '../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function SampleDataDialog({
  collection,
  open,
  onOpenChange,
}: {
  collection: ProjectCollection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const inputId = useId();
  const [count, setCount] = useState(String(sampleItemCount));
  const parsed = sampleItemAmount.safeParse(Number(count));
  const samples = useMutation({
    ...addSampleItemsMutationOptions(projectId),
    onSuccess: () => {
      notify.success('Added sample items');
      onOpenChange(false);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!samples.isPending) {
          samples.reset();
          onOpenChange(next);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add sample items</DialogTitle>
          <DialogDescription>
            Choose how many made-up items to add to {collection.name}’s
            development data.
          </DialogDescription>
        </DialogHeader>
        <form
          className='grid gap-4'
          onSubmit={(event) => {
            event.preventDefault();

            if (parsed.success && !samples.isPending) {
              samples.mutate({
                data: {
                  projectId,
                  partId: backend?.id ?? '',
                  collectionId: collection.id,
                  count: parsed.data,
                },
              });
            }
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor={inputId}>Number of items</Label>
            <Input
              id={inputId}
              type='number'
              min={1}
              max={100}
              step={1}
              value={count}
              disabled={samples.isPending}
              onChange={(event) => {
                setCount(event.target.value);

                if (samples.isError) {
                  samples.reset();
                }
              }}
            />
            <p className='text-xs text-muted-foreground'>
              Add between 1 and 100 items.
            </p>
          </div>
          {samples.isError && (
            <Alert variant='destructive'>
              <AlertTitle>Sample items not added</AlertTitle>
              <AlertDescription className='min-w-0 break-words'>
                {samples.error.message}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button
                type='button'
                variant='outline'
                disabled={samples.isPending}
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              type='submit'
              disabled={!parsed.success || samples.isPending}
            >
              {samples.isPending && <Spinner />}Add items
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
