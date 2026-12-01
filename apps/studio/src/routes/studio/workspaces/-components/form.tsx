import { useForm } from '@tanstack/react-form';

import { useQueryClient } from '@tanstack/react-query';

import { useEffect, useState } from 'react';

import { workspaceInput } from '@management-platform/kernel';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardHeader, CardTitle } from '@management-platform/ui/components/card';

import { Field, FieldError, FieldGroup, FieldLabel, FieldSet } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { saveWorkspace } from '../../../../server/functions';

export function WorkspaceForm({
  workspace,
  actorId,
  onSaved,
  onCancel,
}: {
  workspace?: { id: string; name: string };
  actorId: string;
  onSaved: (id: string) => Promise<void>;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);
  const form = useForm({
    defaultValues: { name: workspace?.name ?? '' },
    validators: { onSubmit: workspaceInput },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const saved = await saveWorkspace({ data: { value, ...(workspace ? { id: workspace.id } : {}) } });
        await queryClient.invalidateQueries({ queryKey: ['workspaces', actorId] });

        if (saved) {
          await onSaved(saved.id);
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save workspace.');
      }
    },
  });
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <Card role="region" aria-label={workspace ? 'Edit workspace' : 'Create workspace'} className="max-w-xl">
      <CardHeader>
        <CardTitle>
          <h2>{workspace ? 'Edit workspace' : 'New workspace'}</h2>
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
                    <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
                    <Input
                      id="workspace-name"
                      autoFocus
                      required
                      maxLength={100}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder="e.g. jfdevelops"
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
                      {busy ? 'Saving…' : 'Save workspace'}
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
