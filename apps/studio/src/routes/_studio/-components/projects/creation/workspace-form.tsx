import { useForm } from '@tanstack/react-form';
import { workspaceInput } from '@texivora/kernel';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import type { z } from 'zod';
import { workspaceFormOptions } from './workspace-options';

export function CreationWorkspaceForm({
  onCreate,
  pending,
}: {
  onCreate: (value: z.infer<typeof workspaceInput>) => void;
  pending: boolean;
}) {
  const form = useForm({
    ...workspaceFormOptions,
    onSubmit: ({ value }) => onCreate(value),
  });

  return (
    <form
      id='create-project-workspace'
      noValidate
      onSubmit={(event) => {
        event.preventDefault();

        if (!pending) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name='name'>
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0}>
            <FieldLabel htmlFor='creation-workspace-name'>
              Workspace name
            </FieldLabel>
            <Input
              id='creation-workspace-name'
              required
              maxLength={100}
              autoFocus
              disabled={pending}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            <FieldError errors={field.state.meta.errors} />
          </Field>
        )}
      </form.Field>
    </form>
  );
}
