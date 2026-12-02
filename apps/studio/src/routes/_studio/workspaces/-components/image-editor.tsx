import { useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { WorkspaceAvatar } from '../../-components/workspace-avatar';
import { useWorkspace } from '../../-hooks/workspace';

export function WorkspaceImageEditor() {
  const { selected: workspace, user } = useWorkspace();
  const actorId = user.id;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function update(file?: File) {
    if (!workspace) {
      return;
    }

    if (
      file &&
      (file.size > 1024 * 1024 ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    ) {
      setError('Choose a PNG, JPEG or WebP image up to 1 MB.');

      return;
    }

    setBusy(true);
    setError('');

    try {
      const response = await fetch(
        `/api/workspaces/${encodeURIComponent(workspace.id)}/image`,
        file
          ? {
              method: 'PUT',
              headers: { 'content-type': file.type },
              body: file,
            }
          : { method: 'DELETE' },
      );

      if (!response.ok) {
        setError(
          'Unable to save image. Choose a PNG, JPEG or WebP image up to 1 MB and try again.',
        );

        return;
      }

      await queryClient.invalidateQueries({
        queryKey: ['workspaces', actorId],
      });
    } catch {
      setError('Unable to save image. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!workspace) {
    return null;
  }

  return (
    <div className='space-y-4 rounded-xl border bg-card p-5'>
      <div className='flex flex-wrap items-center gap-4'>
        <WorkspaceAvatar
          name={workspace.name}
          imageUrl={workspace.imageUrl}
          className='size-16 rounded-2xl'
        />
        <Field className='min-w-0 flex-1'>
          <FieldLabel htmlFor='workspace-image'>
            <Upload className='size-4' />
            Workspace image
          </FieldLabel>
          <Input
            id='workspace-image'
            type='file'
            accept='image/png,image/jpeg,image/webp'
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];

              if (file) {
                void update(file);
              }

              event.target.value = '';
            }}
          />
          <FieldDescription>
            PNG, JPEG or WebP, up to 1 MB. Your workspace initial is used when
            no image is set.
          </FieldDescription>
        </Field>
        {workspace.imageUrl ? (
          <Button
            variant='outline'
            size='sm'
            disabled={busy}
            onClick={() => void update()}
          >
            <Trash2 />
            Remove image
          </Button>
        ) : null}
      </div>
      {busy ? (
        <p role='status' className='text-sm text-muted-foreground'>
          Saving workspace image…
        </p>
      ) : null}
      {error ? (
        <Alert variant='destructive'>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
