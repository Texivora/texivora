import { useForm } from '@tanstack/react-form';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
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
import { useId } from 'react';
import { fileName, type ProjectFile } from './index';
import { useRename } from './use-project-files';
import { reasonOf } from './utils';

/** Gives a file another name, which a public one also has in its address. */
export function RenameDialog({
  projectId,
  file,
  onClose,
}: {
  projectId: string;
  file: ProjectFile;
  onClose: () => void;
}) {
  const id = useId();
  const rename = useRename(projectId, file.id);
  const form = useForm({
    defaultValues: { name: file.name },
    onSubmit: ({ value }) =>
      // What went wrong shows from the mutation.
      rename.mutateAsync(value.name.trim()).then(onClose, () => undefined),
  });

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename {file.name}</DialogTitle>
            <DialogDescription>
              {file.isPublic
                ? 'Its address on the site changes too, so links to it stop working.'
                : 'The end of the name says what type of file it is.'}
            </DialogDescription>
          </DialogHeader>
          <form.Field name='name' validators={{ onSubmit: fileName }}>
            {({ state, handleBlur, handleChange }) => (
              <Field data-invalid={state.meta.errors.length > 0}>
                <FieldLabel htmlFor={id}>Name</FieldLabel>
                <Input
                  id={id}
                  maxLength={100}
                  value={state.value}
                  onBlur={handleBlur}
                  onChange={(event) => handleChange(event.target.value)}
                />
                <FieldError errors={state.meta.errors} />
              </Field>
            )}
          </form.Field>
          {rename.isError && (
            <Alert variant='destructive'>
              <AlertDescription>{reasonOf(rename.error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <Button type='submit' disabled={rename.isPending}>
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
