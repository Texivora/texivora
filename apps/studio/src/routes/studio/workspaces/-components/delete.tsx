import { useState } from 'react';

import { useForm } from '@tanstack/react-form';

import { useQueryClient } from '@tanstack/react-query';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from '@management-platform/ui/components/alert-dialog';

import { Button } from '@management-platform/ui/components/button';

import { Field, FieldLabel } from '@management-platform/ui/components/field';

import { Input } from '@management-platform/ui/components/input';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { deleteWorkspace } from '../../../../server/functions';

export function DeleteWorkspace({
  workspace,
  actorId,
  onCancel,
  onDeleted,
}: {
  workspace: { id: string; name: string };
  actorId: string;
  onCancel: () => void;
  onDeleted: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const form = useForm({ defaultValues: { confirmation: '' }, onSubmit: remove });

  async function remove() {
    if (form.state.values.confirmation !== workspace.name) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await deleteWorkspace({ data: { id: workspace.id } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspaces', actorId] }),
        queryClient.invalidateQueries({ queryKey: ['applications', actorId] }),
      ]);
      await onDeleted();
    } catch {
      setError('Unable to delete this workspace. Please try again.');
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {workspace.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the workspace and its applications from active Studio access and revokes invitations and client access. Records are
            retained for audit; stored data is not erased.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form.Field name="confirmation">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="delete-workspace-confirmation">Type the workspace name to confirm</FieldLabel>
              <Input
                id="delete-workspace-confirmation"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
                disabled={busy}
                autoComplete="off"
              />
            </Field>
          )}
        </form.Field>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <form.Subscribe selector={(state) => state.values.confirmation}>
            {(confirmation) => (
              <Button variant="destructive" disabled={busy || confirmation !== workspace.name} onClick={() => void form.handleSubmit()}>
                {busy ? 'Deleting…' : 'Delete workspace'}
              </Button>
            )}
          </form.Subscribe>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
