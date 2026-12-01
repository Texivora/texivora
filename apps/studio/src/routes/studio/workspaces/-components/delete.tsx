import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { useState } from 'react';
import { deleteWorkspace } from '../../../../server/functions';
import { useWorkspace } from '../../-hooks/workspace';

const route = getRouteApi('/studio/workspaces/$workspaceId');

export function DeleteWorkspace() {
  const { selected: workspace, user } = useWorkspace();
  const { panel } = route.useSearch();
  const navigate = route.useNavigate();
  const actorId = user.id;

  function onCancel() {
    void navigate({ search: {} });
  }

  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const form = useForm({
    defaultValues: { confirmation: '' },
    onSubmit: remove,
  });

  async function remove() {
    if (!workspace || form.state.values.confirmation !== workspace.name) {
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
      await navigate({ to: '/studio/workspaces' });
    } catch {
      setError('Unable to delete this workspace. Please try again.');
      setBusy(false);
    }
  }

  if (panel !== 'delete' || !workspace) {
    return null;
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
            This removes the workspace and its applications from active Studio
            access and revokes invitations and client access. Records are
            retained for audit; stored data is not erased.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form.Field name='confirmation'>
          {(field) => (
            <Field>
              <FieldLabel htmlFor='delete-workspace-confirmation'>
                Type the workspace name to confirm
              </FieldLabel>
              <Input
                id='delete-workspace-confirmation'
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
                disabled={busy}
                autoComplete='off'
              />
            </Field>
          )}
        </form.Field>
        {error ? (
          <Alert variant='destructive'>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <form.Subscribe selector={(state) => state.values.confirmation}>
            {(confirmation) => (
              <Button
                variant='destructive'
                disabled={busy || confirmation !== workspace.name}
                onClick={() => void form.handleSubmit()}
              >
                {busy ? 'Deleting…' : 'Delete workspace'}
              </Button>
            )}
          </form.Subscribe>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
