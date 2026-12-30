import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { workspaceInput } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldError,
  FieldLabel,
  FieldSet,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup } from '@texivora/ui/components/settings';
import { useEffect, useState } from 'react';
import { saveWorkspace } from '../../../../server/functions';
import { FormActions } from '../../-components/forms/actions';
import { useUnsavedForm } from '../../-hooks/unsaved-form';
import { useSettings } from '../../-settings/use-settings';

export function WorkspaceForm() {
  const { selected: workspace, isOpen, close } = useSettings();
  const navigate = useNavigate();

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
        <form.Field name='name'>
          {(field) => {
            const problem = field.state.meta.errors[0]?.message;
            const input = (
              <Input
                id='workspace-name'
                autoFocus
                required
                aria-invalid={Boolean(problem)}
                maxLength={100}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder='e.g. jfdevelops'
              />
            );

            return isOpen ? (
              <SettingsGroup>
                <ActionRow>
                  <ActionRowTitle controlId='workspace-name'>
                    Workspace name
                  </ActionRowTitle>
                  <ActionRowDescription>
                    The name shown in your workspace switcher and projects.
                  </ActionRowDescription>
                  <ActionRowAction problem={problem}>{input}</ActionRowAction>
                </ActionRow>
              </SettingsGroup>
            ) : (
              <Field data-invalid={Boolean(problem)}>
                <FieldLabel htmlFor='workspace-name'>Workspace name</FieldLabel>
                {input}
                <FieldError>{problem}</FieldError>
              </Field>
            );
          }}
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
      </FieldSet>
    </form>
  );
}
