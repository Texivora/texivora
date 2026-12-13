import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { partName } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { z } from 'zod';
import { renamePartMutationOptions } from '../../-utils/part-mutations';

type RenamedPart = { id: string; name: string; revision: number };

const schema = z.object({ name: partName });

/** Renames one of a project's parts. */
export function RenamePart({
  projectId,
  part,
  onClose,
}: {
  projectId: string;
  part: RenamedPart;
  onClose: () => void;
}) {
  const mutation = useMutation(renamePartMutationOptions());
  const form = useForm({
    defaultValues: { name: part.name },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync({
        data: {
          projectId,
          partId: part.id,
          expectedRevision: part.revision,
          name: value.name,
        },
      });
      onClose();
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename {part.name}</DialogTitle>
          <DialogDescription>
            The name shows in the project sidebar.
          </DialogDescription>
        </DialogHeader>
        <form
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => undefined);
          }}
        >
          <form.Field name='name'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor='part-name'>Name</FieldLabel>
                <Input
                  id='part-name'
                  autoFocus
                  value={field.state.value}
                  maxLength={60}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          {mutation.isError && (
            <p role='alert' className='text-sm text-destructive'>
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'Unable to rename this part.'}
            </p>
          )}
          <DialogFooter>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <Button
                  type='submit'
                  disabled={pending}
                  className='cursor-pointer'
                >
                  Rename
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
