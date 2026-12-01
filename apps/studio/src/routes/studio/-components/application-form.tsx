import { useForm } from '@tanstack/react-form';

import { useQueryClient } from '@tanstack/react-query';

import { useEffect, useState } from 'react';

import { applicationInput } from '@management-platform/kernel';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Field, FieldError, FieldGroup, FieldLabel, FieldSet } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Textarea } from '@management-platform/ui/components/textarea';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { saveApplication, type listApplications } from '../../../server/functions';

type Application = Awaited<ReturnType<typeof listApplications>>[number];

export function ApplicationForm({
  workspaceId,
  application,
  actorId,
  onSaved,
  onCancel,
}: {
  workspaceId: string;
  application?: Application;
  actorId: string;
  onSaved: (id: string) => Promise<void>;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: {
      name: application?.name ?? '',
      description: application?.description ?? '',
      externalUrl: application?.externalUrl ?? '',
    },
    validators: { onSubmit: applicationInput },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const saved = await saveApplication({ data: { workspaceId, value, ...(application ? { id: application.id } : {}) } });
        await queryClient.invalidateQueries({ queryKey: ['applications', actorId] });

        if (saved) {
          await onSaved(saved.id);
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save application.');
      }
    },
  });
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <Card role="region" aria-label="Application details" className="max-w-2xl">
      <CardHeader>
        <CardTitle>
          <h2>{application ? 'Edit application' : 'Register application'}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldSet disabled={!isHydrated}>
            <FieldGroup>
              <form.Field name="name">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor="application-name">Application name</FieldLabel>
                    <Input
                      id="application-name"
                      autoFocus
                      required
                      maxLength={100}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder="e.g. Client website"
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>
              <form.Field name="externalUrl">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor="application-url">External URL</FieldLabel>
                    <Input
                      id="application-url"
                      type="url"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder="https://example.com"
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>
              <form.Field name="description">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0}>
                    <FieldLabel htmlFor="application-description">Description</FieldLabel>
                    <Textarea
                      id="application-description"
                      maxLength={1000}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder="What is this application for?"
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>

              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={onCancel}>
                  Cancel
                </Button>
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(busy) => (
                    <Button type="submit" disabled={busy}>
                      {busy ? 'Saving…' : 'Save application'}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
            </FieldGroup>
          </FieldSet>
        </form>
      </CardContent>
    </Card>
  );
}
