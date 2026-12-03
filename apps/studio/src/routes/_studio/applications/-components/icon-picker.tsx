import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from '@texivora/ui/components/responsive-popover';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import { Check, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  type listApplications,
  setApplicationIconSource,
  setApplicationMonogram,
} from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/application-icon';
import { MonogramColorField } from './monogram-color-field';

type Application = Awaited<ReturnType<typeof listApplications>>[number];

const route = getRouteApi('/_studio/settings/applications/$applicationId');
const labels = {
  favicon: 'Site logo',
  upload: 'Custom',
  monogram: 'Monogram',
} as const;
const sources = ['favicon', 'upload', 'monogram'] as const;

export function ApplicationIconPicker({
  application,
}: {
  application: Application;
}) {
  const { icon } = application;
  const queryClient = useQueryClient();
  const navigate = route.useNavigate();
  const tab = route.useSearch({ select: (search) => search.icon });
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [color, setColor] = useState(icon.monogramColor);
  const endpoint = `/api/applications/${encodeURIComponent(application.id)}/icon`;

  function showTab(next: typeof tab, replace: boolean) {
    void navigate({
      search: (search) => ({ ...search, icon: next }),
      replace,
    });
  }

  function onOpenChange(open: boolean) {
    setError('');
    setColor(icon.monogramColor);
    showTab(open ? icon.source : undefined, !open);
  }

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError('');

    try {
      const message = await action();

      if (message) {
        setError(message);
      }

      await queryClient.invalidateQueries({ queryKey: ['applications'] });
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

  function select(source: 'favicon' | 'upload') {
    return run(async () => {
      await setApplicationIconSource({ data: { id: application.id, source } });

      return null;
    });
  }

  function selectMonogram() {
    return run(async () => {
      await setApplicationMonogram({ data: { id: application.id, color } });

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
    <div className='flex items-center gap-4 rounded-xl border bg-card p-5'>
      <ApplicationIcon
        name={application.name}
        url={icon.url}
        monogramColor={icon.monogramColor}
        className='size-12 text-base'
      />
      <p className='min-w-0 flex-1 text-sm'>
        <span className='block font-medium'>{labels[icon.source]}</span>
        {icon.source === 'favicon' && !icon.faviconUrl ? (
          <span className='block text-muted-foreground'>
            No logo found, so a monogram takes its place.
          </span>
        ) : null}
      </p>
      <ResponsivePopover open={Boolean(tab)} onOpenChange={onOpenChange}>
        <ResponsivePopoverTrigger asChild>
          <Button type='button' variant='outline'>
            Change icon
          </Button>
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          align='end'
          className={{ popover: 'w-88 max-w-[calc(100vw-2rem)]' }}
        >
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>Application icon</ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
          <ResponsivePopoverBody className='space-y-4'>
            <Tabs
              value={tab ?? icon.source}
              onValueChange={(value) => {
                setError('');
                showTab(
                  sources.find((source) => source === value),
                  true,
                );
              }}
            >
              <TabsList aria-label='Icon type'>
                {sources.map((source) => (
                  <TabsTrigger key={source} value={source}>
                    {labels[source]}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent
                value='favicon'
                className='flex flex-col items-center gap-4'
              >
                <ApplicationIcon
                  name={application.name}
                  url={icon.faviconUrl}
                  monogramColor={icon.monogramColor}
                  className='size-16 text-xl'
                />
                <p className='text-center text-sm text-muted-foreground'>
                  {!application.externalUrl
                    ? 'Add an external URL to use its logo.'
                    : icon.faviconUrl
                      ? 'This logo comes from the external URL.'
                      : 'No logo was found, so a monogram takes its place.'}
                </p>
                <div className='flex w-full flex-col gap-2'>
                  <Button
                    type='button'
                    disabled={
                      busy ||
                      icon.source === 'favicon' ||
                      !application.externalUrl
                    }
                    onClick={() => void select('favicon')}
                  >
                    {icon.source === 'favicon' ? <Check /> : null}
                    {icon.source === 'favicon' ? 'In use' : 'Use site logo'}
                  </Button>
                  {application.externalUrl ? (
                    <Button
                      type='button'
                      variant='outline'
                      disabled={busy}
                      onClick={() =>
                        void send(
                          { method: 'POST' },
                          'Unable to refresh the site logo. Please try again.',
                        )
                      }
                    >
                      <RefreshCw />
                      Refresh site logo
                    </Button>
                  ) : null}
                </div>
              </TabsContent>
              <TabsContent
                value='upload'
                className='flex flex-col items-center gap-4'
              >
                {icon.uploadUrl ? (
                  <ApplicationIcon
                    name={application.name}
                    url={icon.uploadUrl}
                    monogramColor={icon.monogramColor}
                    className='size-16 text-xl'
                  />
                ) : null}
                <p className='text-center text-sm text-muted-foreground'>
                  PNG, JPEG or WebP, up to 1 MB.
                </p>
                <Input
                  ref={fileInput}
                  type='file'
                  aria-label='Icon image'
                  className='hidden'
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
                <div className='flex w-full flex-col gap-2'>
                  {icon.uploadUrl ? (
                    <Button
                      type='button'
                      disabled={busy || icon.source === 'upload'}
                      onClick={() => void select('upload')}
                    >
                      {icon.source === 'upload' ? <Check /> : null}
                      {icon.source === 'upload' ? 'In use' : 'Use custom icon'}
                    </Button>
                  ) : null}
                  <Button
                    type='button'
                    variant={icon.uploadUrl ? 'outline' : 'default'}
                    disabled={busy}
                    onClick={() => fileInput.current?.click()}
                  >
                    <Upload />
                    {icon.uploadUrl ? 'Replace image' : 'Upload image'}
                  </Button>
                  {icon.uploadUrl ? (
                    <Button
                      type='button'
                      variant='outline'
                      disabled={busy}
                      onClick={() =>
                        void send(
                          { method: 'DELETE' },
                          'Unable to remove the icon. Please try again.',
                        )
                      }
                    >
                      <Trash2 />
                      Remove image
                    </Button>
                  ) : null}
                </div>
              </TabsContent>
              <TabsContent
                value='monogram'
                className='flex flex-col items-center gap-4'
              >
                <ApplicationIcon
                  name={application.name}
                  url={null}
                  monogramColor={color}
                  className='size-16 text-xl'
                />
                <MonogramColorField value={color} onChange={setColor} />
                <Button
                  type='button'
                  className='w-full'
                  disabled={
                    busy ||
                    (icon.source === 'monogram' && color === icon.monogramColor)
                  }
                  onClick={() => void selectMonogram()}
                >
                  {icon.source !== 'monogram' ? (
                    'Use monogram'
                  ) : color === icon.monogramColor ? (
                    <>
                      <Check />
                      In use
                    </>
                  ) : (
                    'Save color'
                  )}
                </Button>
              </TabsContent>
            </Tabs>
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
          </ResponsivePopoverBody>
        </ResponsivePopoverContent>
      </ResponsivePopover>
    </div>
  );
}
