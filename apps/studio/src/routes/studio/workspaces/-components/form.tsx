import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { workspaceInput } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { useEffect, useState } from 'react';
import { saveWorkspace } from '../../../../server/functions';
import { FormActions } from '../../-components/form-actions';
import { useWorkspace } from '../../-hooks/workspace';

export function WorkspaceForm() {
  const { user, selected: workspace } = useWorkspace();
  const actorId = user.id;
  const navigate = useNavigate();

  function onCancel() {
    if (workspace) {
      void navigate({
        to: '/studio/workspaces/$workspaceId',
        params: { workspaceId: workspace.id },
      });

      return;
    }

    void navigate({ to: '.', search: {} });
  }

  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: { name: workspace?.name ?? '' },
    validators: { onBlur: workspaceInput, onSubmit: workspaceInput },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const saved = await saveWorkspace({
          data: { value, ...(workspace ? { id: workspace.id } : {}) },
        });
        await queryClient.invalidateQueries({
          queryKey: ['workspaces', actorId],
        });

        if (saved) {
          await navigate({
            to: '/studio/workspaces/$workspaceId',
            params: { workspaceId: saved.id },
            search: {},
          });
        }
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : 'Unable to save workspace.',
        );
      }
    },
  });
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <form
      id='workspace-form'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldSet disabled={!isHydrated}>
        <FieldGroup>
          <form.Field name='name'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='workspace-name'>Workspace name</FieldLabel>
                <Input
                  id='workspace-name'
                  autoFocus
                  required
                  maxLength={100}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder='e.g. jfdevelops'
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          {error ? (
            <Alert variant='destructive'>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <FormActions>
            <Button type='button' variant='outline' onClick={onCancel}>
              Cancel
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(busy) => (
                <Button
                  type='submit'
                  form='workspace-form'
                  disabled={busy || !isHydrated}
                  aria-busy={busy}
                >
                  {busy ? 'Saving…' : 'Save workspace'}
                </Button>
              )}
            </form.Subscribe>
          </FormActions>
        </FieldGroup>
      </FieldSet>
    </form>
  );
}
