import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Spinner } from '@texivora/ui/components/spinner';
import { Textarea } from '@texivora/ui/components/textarea';
import { useId, useState } from 'react';
import { useWorkspace } from '../../../../-hooks/workspace';
import { notify } from '../../../../-utils/notify';
import { startSampleJob } from '../../../../-utils/sample-job';
import { useBackendPart } from '../../../-hooks/backend-part';
import {
  addSampleItemsMutationOptions,
  type ProjectCollection,
} from '../../../-utils/collections';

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
  const client = useQueryClient();
  const workspace = useWorkspace();
  const backend = useBackendPart();
  const inputId = useId();
  const [count, setCount] = useState(String(sampleItemCount));
  const [source, setSource] = useState<'ai' | 'basic'>('ai');
  const [prompt, setPrompt] = useState('');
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
              if (source === 'ai') {
                const project = workspace.applications.data?.find(
                  (item) => item.id === projectId,
                );

                if (!project || !backend) {
                  return;
                }

                void startSampleJob(
                  {
                    id: crypto.randomUUID(),
                    projectId,
                    project: project.name,
                    partId: backend.id,
                    collectionId: collection.id,
                    collection: collection.name,
                    count: parsed.data,
                  },
                  prompt,
                  client,
                );
                onOpenChange(false);

                return;
              }

              samples.mutate({
                data: {
                  projectId,
                  partId: backend?.id ?? '',
                  collectionId: collection.id,
                  count: parsed.data,
                  source,
                  prompt,
                },
              });
            }
          }}
        >
          <div className='grid gap-2'>
            <Label htmlFor={`${inputId}-source`}>Generate with</Label>
            <Select
              value={source}
              disabled={samples.isPending}
              onValueChange={(value) => {
                if (value === 'ai' || value === 'basic') {
                  setSource(value);
                  samples.reset();
                }
              }}
            >
              <SelectTrigger id={`${inputId}-source`} className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='ai'>AI generated</SelectItem>
                <SelectItem value='basic'>Basic samples</SelectItem>
              </SelectContent>
            </Select>
            {source === 'ai' && (
              <>
                <p className='text-xs text-muted-foreground'>
                  Generation uses the collection name, field names and brief.
                  Existing items stay private. Images, links and references stay
                  empty.
                </p>
                <Label htmlFor={`${inputId}-prompt`}>
                  What should the examples be about?
                </Label>
                <Textarea
                  id={`${inputId}-prompt`}
                  value={prompt}
                  maxLength={500}
                  disabled={samples.isPending}
                  placeholder='For example, outdoor gear for a camping shop'
                  onChange={(event) => {
                    setPrompt(event.target.value);
                    samples.reset();
                  }}
                />
              </>
            )}
          </div>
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
