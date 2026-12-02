import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { applicationInput } from '@texivora/kernel';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Textarea } from '@texivora/ui/components/textarea';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { saveApplication } from '../../../server/functions';
import { useWorkspace } from '../-hooks/workspace';
import { FormActions } from './form-actions';

const applicationFormSchema = applicationInput.extend({
  workspaceId: z.uuid('Choose a workspace.'),
});

export function ApplicationForm() {
  const {
    user,
    selectedId: workspaceId,
    applicationId,
    applications,
    workspaces,
  } = useWorkspace();
  const application = applications.data?.find(
    (item) => item.id === applicationId,
  );
  const navigate = useNavigate();
  const isOnboarding = useLocation({
    select: (location) => location.pathname === '/settings/applications/new',
  });
  const actorId = user.id;

  function onCancel() {
    if (isOnboarding) {
      void navigate({ to: '/settings/applications' });

      return;
    }

    if (applicationId) {
      void navigate({
        to: '/applications/$applicationId',
        params: { applicationId },
      });

      return;
    }

    void navigate({ to: '.', search: {} });
  }

  const queryClient = useQueryClient();

  // Runs after saving so a slow site never delays the form.
  async function refreshSiteIcon(id: string) {
    try {
      await fetch(`/api/applications/${encodeURIComponent(id)}/icon`, {
        method: 'POST',
      });
      await queryClient.invalidateQueries({
        queryKey: ['applications', actorId],
      });
    } catch {
      // The monogram stays in place; settings can refresh the icon later.
    }
  }

  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: {
      workspaceId: workspaceId ?? '',
      name: application?.name ?? '',
      description: application?.description ?? '',
      externalUrl: application?.externalUrl ?? '',
    },
    validators: {
      onBlur: applicationFormSchema,
      onSubmit: applicationFormSchema,
    },
    onSubmit: async ({ value }) => {
      setError('');

      const { workspaceId: targetWorkspaceId, ...applicationValue } = value;

      try {
        const saved = await saveApplication({
          data: {
            workspaceId: targetWorkspaceId,
            value: applicationValue,
            ...(application ? { id: application.id } : {}),
          },
        });
        await queryClient.invalidateQueries({
          queryKey: ['applications', actorId],
        });

        if (saved) {
          if (value.externalUrl !== (application?.externalUrl ?? '')) {
            void refreshSiteIcon(saved.id);
          }

          if (applicationId) {
            await navigate({
              to: '/applications/$applicationId',
              params: { applicationId },
            });
          } else if (isOnboarding) {
            await navigate({
              to: '/settings/applications/$applicationId',
              params: { applicationId: saved.id },
            });
          } else {
            await navigate({
              to: '/applications/$applicationId',
              params: { applicationId: saved.id },
            });
          }
        }
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to save application.',
        );
      }
    },
  });
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <form
      id='application-form'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldSet disabled={!isHydrated}>
        <FieldGroup>
          {!workspaceId && (
            <form.Field name='workspaceId'>
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0}>
                  <FieldLabel htmlFor='application-workspace'>
                    Workspace
                  </FieldLabel>
                  <Select
                    value={field.state.value}
                    onValueChange={field.handleChange}
                  >
                    <SelectTrigger
                      id='application-workspace'
                      aria-label='Application workspace'
                      onBlur={field.handleBlur}
                    >
                      <SelectValue placeholder='Choose a workspace' />
                    </SelectTrigger>
                    <SelectContent>
                      {workspaces.data?.map((workspace) => (
                        <SelectItem key={workspace.id} value={workspace.id}>
                          {workspace.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
          )}
          <form.Field name='name'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='application-name'>
                  Application name
                </FieldLabel>
                <Input
                  id='application-name'
                  autoFocus
                  required
                  maxLength={100}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder='e.g. Client website'
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field name='externalUrl'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='application-url'>External URL</FieldLabel>
                <Input
                  id='application-url'
                  type='url'
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder='https://example.com'
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Field name='description'>
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor='application-description'>
                  Description
                </FieldLabel>
                <Textarea
                  id='application-description'
                  maxLength={1000}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder='What is this application for?'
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
                  form='application-form'
                  disabled={busy || !isHydrated}
                  aria-busy={busy}
                >
                  {busy ? 'Saving…' : 'Save application'}
                </Button>
              )}
            </form.Subscribe>
          </FormActions>
        </FieldGroup>
      </FieldSet>
    </form>
  );
}
