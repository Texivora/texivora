import { useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { WorkspaceAvatar } from '../../-components/navigation/workspace-avatar';
import { useSettings } from '../../-settings/use-settings';

export function WorkspaceImageEditor() {
  const { selected: workspace } = useSettings();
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
        queryKey: ['workspaces'],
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
    <div className='space-y-4'>
      <SettingsGroup>
        <SettingsRow>
          <FieldContent>
            <FieldLabel htmlFor='workspace-image'>Workspace image</FieldLabel>
            <FieldDescription>
              PNG, JPEG or WebP, up to 1 MB. Your workspace initial is used when
              no image is set.
            </FieldDescription>
          </FieldContent>
          <div className='space-y-3'>
            <div className='flex items-center gap-3'>
              <WorkspaceAvatar
                name={workspace.name}
                imageUrl={workspace.imageUrl}
                className='size-10 shrink-0 rounded-lg'
              />
              <Input
                className='min-w-0 flex-1'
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
            </div>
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
        </SettingsRow>
      </SettingsGroup>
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
