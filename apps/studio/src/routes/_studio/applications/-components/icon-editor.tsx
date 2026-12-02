import { useQueryClient } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import {
  type listApplications,
  setApplicationIconSource,
} from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/application-icon';
import { useWorkspace } from '../../-hooks/workspace';

type Application = Awaited<ReturnType<typeof listApplications>>[number];

export function ApplicationIconEditor({
  application,
}: {
  application: Application;
}) {
  const { user } = useWorkspace();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endpoint = `/api/applications/${encodeURIComponent(application.id)}/icon`;
  const { icon } = application;
  const choices = [
    {
      source: 'favicon',
      label: 'Site icon',
      url: icon.faviconUrl,
      isAvailable: Boolean(application.externalUrl),
    },
    {
      source: 'upload',
      label: 'Uploaded',
      url: icon.uploadUrl,
      isAvailable: Boolean(icon.uploadUrl),
    },
    { source: 'monogram', label: 'Monogram', url: null, isAvailable: true },
  ] as const;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError('');

    try {
      const message = await action();

      if (message) {
        setError(message);
      }

      await queryClient.invalidateQueries({
        queryKey: ['applications', user.id],
      });
    } catch {
      setError('Unable to change the icon. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function send(init: RequestInit, failure: string) {
    return run(async () => {
      const response = await fetch(endpoint, init);

      return response.ok ? null : failure;
    });
  }

  function select(source: (typeof choices)[number]['source']) {
    return run(async () => {
      await setApplicationIconSource({ data: { id: application.id, source } });

      return null;
    });
  }

  function upload(file: File) {
    if (
      file.size > 1024 * 1024 ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
    ) {
      setError('Choose a PNG, JPEG or WebP image up to 1 MB.');

      return;
    }

    void send(
      { method: 'PUT', headers: { 'content-type': file.type }, body: file },
      'Unable to save the icon. Choose a PNG, JPEG or WebP image up to 1 MB and try again.',
    );
  }

  return (
    <div className='space-y-4 rounded-xl border bg-card p-5'>
      <fieldset className='space-y-3'>
        <legend className='text-sm font-medium'>Icon to show</legend>
        <div className='flex flex-wrap gap-3'>
          {choices.map((choice) => (
            <Button
              key={choice.source}
              type='button'
              variant={icon.source === choice.source ? 'secondary' : 'outline'}
              aria-pressed={icon.source === choice.source}
              disabled={busy || !choice.isAvailable}
              className='h-auto gap-3 px-3 py-2'
              onClick={() => void select(choice.source)}
            >
              <ApplicationIcon name={application.name} url={choice.url} />
              {choice.label}
            </Button>
          ))}
        </div>
        <p className='text-sm text-muted-foreground'>
          {application.externalUrl && !icon.faviconUrl
            ? 'No site icon was found, so a monogram takes its place.'
            : 'The site icon comes from the external URL. Without one, a monogram takes its place.'}
        </p>
      </fieldset>
      <Field>
        <FieldLabel htmlFor='application-icon'>
          <Upload className='size-4' />
          Upload icon
        </FieldLabel>
        <Input
          id='application-icon'
          type='file'
          accept='image/png,image/jpeg,image/webp'
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];

            if (file) {
              upload(file);
            }

            event.target.value = '';
          }}
        />
        <FieldDescription>PNG, JPEG or WebP, up to 1 MB.</FieldDescription>
      </Field>
      <div className='flex flex-wrap gap-3 empty:hidden'>
        {application.externalUrl ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={busy}
            onClick={() =>
              void send(
                { method: 'POST' },
                'Unable to refresh the site icon. Please try again.',
              )
            }
          >
            <RefreshCw />
            Refresh site icon
          </Button>
        ) : null}
        {icon.uploadUrl ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={busy}
            onClick={() =>
              void send(
                { method: 'DELETE' },
                'Unable to remove the icon. Please try again.',
              )
            }
          >
            <Trash2 />
            Remove uploaded icon
          </Button>
        ) : null}
      </div>
      {busy ? (
        <p role='status' className='text-sm text-muted-foreground'>
          Updating icon…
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
