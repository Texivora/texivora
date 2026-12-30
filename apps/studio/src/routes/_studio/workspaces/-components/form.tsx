import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { workspaceInput } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { useEffect, useState } from 'react';
import { saveWorkspace } from '../../../../server/functions';
import { FormActions } from '../../-components/forms/actions';
import { useUnsavedForm } from '../../-hooks/unsaved-form';
import { useSettings } from '../../-settings/use-settings';

export function WorkspaceForm() {
  const { selected: workspace, isOpen, close } = useSettings();
  const navigate = useNavigate();
  const Row = isOpen ? SettingsRow : Field;
  const Group = isOpen ? SettingsGroup : FieldGroup;

  function onCancel() {
    if (isOpen) {
      close();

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
          queryKey: ['workspaces'],
        });

        if (saved && isOpen) {
          close();
        } else if (saved) {
          await navigate({
            to: '/workspaces/$workspaceId',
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
  useUnsavedForm(form);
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
        <Group>
          <form.Field name='name'>
            {(field) => (
              <Row data-invalid={field.state.meta.errors.length > 0}>
                <FieldContent>
                  <FieldLabel htmlFor='workspace-name'>
                    Workspace name
                  </FieldLabel>
                  {isOpen && (
                    <FieldDescription>
                      The name shown in your workspace switcher and projects.
                    </FieldDescription>
                  )}
                </FieldContent>
                <div className='space-y-2'>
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
                </div>
              </Row>
            )}
          </form.Field>
        </Group>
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
      </FieldSet>
    </form>
  );
}
