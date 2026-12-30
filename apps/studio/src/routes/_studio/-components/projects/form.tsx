import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { applicationInput } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldError,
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
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Textarea } from '@texivora/ui/components/textarea';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { saveApplication } from '../../../../server/functions';
import { useUnsavedForm } from '../../-hooks/unsaved-form';
import { useSettingsLink } from '../../-settings/link';
import { useSettings } from '../../-settings/use-settings';
import { FormActions } from '../forms/actions';

const applicationFormSchema = applicationInput.extend({
  workspaceId: z.uuid('Choose a workspace.'),
});

export function ApplicationForm() {
  const {
    selectedId: workspaceId,
    applicationId,
    application,
    workspaces,
    isNew: isOnboarding,
    close,
  } = useSettings();
  const navigate = useNavigate();
  const destination = useSettingsLink();

  function onCancel() {
    if (isOnboarding) {
      void navigate(destination('applications'));
    } else {
      close();
    }
  }

  const queryClient = useQueryClient();

  // Runs after saving so a slow site never delays the form.
  async function refreshSiteIcon(id: string) {
    try {
      await fetch(`/api/applications/${encodeURIComponent(id)}/icon`, {
        method: 'POST',
      });
      await queryClient.invalidateQueries({
        queryKey: ['applications'],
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
          queryKey: ['applications'],
        });

        if (saved) {
          if (value.externalUrl !== (application?.externalUrl ?? '')) {
            void refreshSiteIcon(saved.id);
          }

          if (applicationId) {
            close();
          } else if (isOnboarding) {
            await navigate(destination(`applications/${saved.id}`));
          } else {
            await navigate({
              to: '/projects/$projectId',
              params: { projectId: saved.id },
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
  useUnsavedForm(form);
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
        <SettingsGroup>
          {!workspaceId && (
            <form.Field name='workspaceId'>
              {(field) => (
                <SettingsRow data-invalid={field.state.meta.errors.length > 0}>
                  <FieldContent>
                    <FieldLabel htmlFor='application-workspace'>
                      Workspace
                    </FieldLabel>
                    <FieldDescription>
                      Choose the workspace that owns this project.
                    </FieldDescription>
                  </FieldContent>
                  <div className='space-y-2'>
                    <Select
                      value={field.state.value}
                      onValueChange={field.handleChange}
                    >
                      <SelectTrigger
                        id='application-workspace'
                        aria-label='Project workspace'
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
                  </div>
                </SettingsRow>
              )}
            </form.Field>
          )}
          <form.Field name='name'>
            {(field) => (
              <SettingsRow data-invalid={field.state.meta.errors.length > 0}>
                <FieldContent>
                  <FieldLabel htmlFor='application-name'>
                    Project name
                  </FieldLabel>
                  <FieldDescription>
                    The name shown in project navigation and sharing.
                  </FieldDescription>
                </FieldContent>
                <div className='space-y-2'>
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
                </div>
              </SettingsRow>
            )}
          </form.Field>
          <form.Field name='externalUrl'>
            {(field) => (
              <SettingsRow data-invalid={field.state.meta.errors.length > 0}>
                <FieldContent>
                  <FieldLabel htmlFor='application-url'>
                    External URL
                  </FieldLabel>
                  <FieldDescription>
                    Connect an existing site by its public address.
                  </FieldDescription>
                </FieldContent>
                <div className='space-y-2'>
                  <Input
                    id='application-url'
                    type='url'
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder='https://example.com'
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              </SettingsRow>
            )}
          </form.Field>
          <form.Field name='description'>
            {(field) => (
              <SettingsRow data-invalid={field.state.meta.errors.length > 0}>
                <FieldContent>
                  <FieldLabel htmlFor='application-description'>
                    Description
                  </FieldLabel>
                  <FieldDescription>
                    Describe what this project is for.
                  </FieldDescription>
                </FieldContent>
                <div className='space-y-2'>
                  <Textarea
                    id='application-description'
                    maxLength={1000}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder='What is this project for?'
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              </SettingsRow>
            )}
          </form.Field>
        </SettingsGroup>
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
                {busy ? 'Saving…' : 'Save project'}
              </Button>
            )}
          </form.Subscribe>
        </FormActions>
      </FieldSet>
    </form>
  );
}
