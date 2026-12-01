import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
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
import { Textarea } from '@texivora/ui/components/textarea';
import { useEffect, useState } from 'react';
import { saveApplication } from '../../../server/functions';
import { useWorkspace } from '../-hooks/workspace';
import { FormActions } from './form-actions';

export function ApplicationForm() {
  const {
    user,
    selectedId: workspaceId,
    applicationId,
    applications,
  } = useWorkspace();
  const application = applications.data?.find(
    (item) => item.id === applicationId,
  );
  const navigate = useNavigate();
  const actorId = user.id;

  function onCancel() {
    if (applicationId) {
      void navigate({
        to: '/studio/applications/$applicationId',
        params: { applicationId },
      });

      return;
    }

    void navigate({ to: '.', search: {} });
  }

  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: {
      name: application?.name ?? '',
      description: application?.description ?? '',
      externalUrl: application?.externalUrl ?? '',
    },
    validators: { onBlur: applicationInput, onSubmit: applicationInput },
    onSubmit: async ({ value }) => {
      setError('');

      if (!workspaceId) {
        return;
      }

      try {
        const saved = await saveApplication({
          data: {
            workspaceId,
            value,
            ...(application ? { id: application.id } : {}),
          },
        });
        await queryClient.invalidateQueries({
          queryKey: ['applications', actorId],
        });

        if (saved) {
          if (applicationId) {
            await navigate({
              to: '/studio/applications/$applicationId',
              params: { applicationId },
            });
          } else {
            await navigate({
              to: '/studio/applications/$applicationId',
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
