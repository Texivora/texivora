import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useState } from 'react';
import { deleteWorkspace } from '../../../../server/functions';
import { useWorkspace } from '../../-hooks/workspace';

const route = getRouteApi('/_studio/workspaces/$workspaceId');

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
      await navigate({ to: '/workspaces' });
    } catch {
      setError('Unable to delete this workspace. Please try again.');
      setBusy(false);
    }
  }

  if (panel !== 'delete' || !workspace) {
    return null;
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onCancel();
        }
      }}
    >
      <ResponsiveDialogContent
        role='alertdialog'
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
        className={{ dialog: 'max-w-lg' }}
      >
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            Delete {workspace.name}?
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            This removes the workspace and its applications from active Studio
            access and revokes invitations and client access. Records are
            retained for audit; stored data is not erased.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody className='space-y-4'>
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
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <ResponsiveDialogClose asChild>
            <Button variant='outline' disabled={busy}>
              Cancel
            </Button>
          </ResponsiveDialogClose>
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
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
