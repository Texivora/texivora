import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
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
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Spinner } from '@texivora/ui/components/spinner';
import { Tabs, TabsList, TabsTrigger } from '@texivora/ui/components/tabs';
import { Check, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import { z } from 'zod';
import {
  type listApplications,
  setApplicationIconSource,
  setApplicationMonogram,
} from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { useSettingsNavigate } from '../../-settings/mask';
import { IconTabPanel } from './icon-tab-panel';
import { MonogramColorField } from './monogram-color-field';

type Application = Awaited<ReturnType<typeof listApplications>>[number];

const labels = {
  favicon: 'Site logo',
  upload: 'Custom',
  monogram: 'Monogram',
} as const;
const sources = ['favicon', 'upload', 'monogram'] as const;
const failures = {
  useSource: 'Unable to change the icon. Please try again.',
  useMonogram: 'Unable to change the icon. Please try again.',
  refresh: 'Unable to refresh the site logo. Please try again.',
  upload:
    'Unable to save the icon. Choose a PNG, JPEG or WebP image up to 1 MB and try again.',
  remove: 'Unable to remove the icon. Please try again.',
} as const;
const imageSchema = z
  .file()
  .max(1024 * 1024)
  .mime(['image/png', 'image/jpeg', 'image/webp']);

type IconChange =
  | { type: 'useSource'; source: 'favicon' | 'upload' }
  | { type: 'useMonogram'; color: string | null }
  | { type: 'upload'; file: File }
  | { type: 'refresh' }
  | { type: 'remove' };

export function ApplicationIconPicker({
  application,
}: {
  application: Application;
}) {
  const { icon } = application;
  const queryClient = useQueryClient();
  const navigateSettings = useSettingsNavigate();
  const tab = useSearch({ strict: false, select: (search) => search.icon });
  const fileInput = useRef<HTMLInputElement>(null);
  const endpoint = `/api/applications/${encodeURIComponent(application.id)}/icon`;

  function showTab(next: typeof tab, replace: boolean) {
    void navigateSettings({ icon: next }, replace);
  }

  async function send(init: RequestInit) {
    const response = await fetch(endpoint, init);

    if (!response.ok) {
      throw new Error(`The icon request failed with ${response.status}.`);
    }
  }

  async function changeIcon(change: IconChange) {
    switch (change.type) {
      case 'useSource':
        await setApplicationIconSource({
          data: { id: application.id, source: change.source },
        });
        break;

      case 'useMonogram':
        await setApplicationMonogram({
          data: { id: application.id, color: change.color },
        });
        break;

      case 'upload': {
        const file = imageSchema.parse(change.file);

        await send({
          method: 'PUT',
          headers: { 'content-type': file.type },
          body: file,
        });
        break;
      }

      case 'refresh':
        await send({ method: 'POST' });
        break;

      case 'remove':
        await send({ method: 'DELETE' });
        break;
    }
  }

  const iconChange = useMutation({
    mutationFn: changeIcon,
    // Fail while offline instead of waiting for a connection.
    networkMode: 'always',
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['applications'] }),
  });
  const pending = iconChange.isPending ? iconChange.variables : null;
  const busy = iconChange.isPending;
  const form = useForm({
    defaultValues: { color: icon.monogramColor },
    onSubmit: ({ value }) =>
      iconChange.mutate({ type: 'useMonogram', color: value.color }),
  });

  function clearError() {
    // Resetting a running change would hide its progress.
    if (!iconChange.isPending) {
      iconChange.reset();
    }
  }

  function onOpenChange(open: boolean) {
    clearError();
    form.reset();
    showTab(open ? icon.source : undefined, !open);
  }

  return (
    <SettingsGroup>
      <SettingsRow>
        <div className='flex items-center gap-3'>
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
        </div>
        <div className='flex sm:justify-end'>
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
                <ResponsivePopoverTitle>
                  Application icon
                </ResponsivePopoverTitle>
              </ResponsivePopoverHeader>
              <ResponsivePopoverBody className='space-y-4'>
                <Tabs
                  className='relative'
                  value={tab ?? icon.source}
                  onValueChange={(value) => {
                    clearError();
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
                  <div className='grid min-h-60 grid-cols-1'>
                    <IconTabPanel value='favicon'>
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
                      <div className='mt-auto flex w-full flex-col gap-2'>
                        <Button
                          type='button'
                          disabled={
                            busy ||
                            icon.source === 'favicon' ||
                            !application.externalUrl
                          }
                          onClick={() =>
                            iconChange.mutate({
                              type: 'useSource',
                              source: 'favicon',
                            })
                          }
                        >
                          {pending?.type === 'useSource' &&
                          pending.source === 'favicon' ? (
                            <Spinner />
                          ) : icon.source === 'favicon' ? (
                            <Check />
                          ) : null}
                          {icon.source === 'favicon'
                            ? 'In use'
                            : 'Use site logo'}
                        </Button>
                        {application.externalUrl ? (
                          <Button
                            type='button'
                            variant='outline'
                            disabled={busy}
                            onClick={() =>
                              iconChange.mutate({ type: 'refresh' })
                            }
                          >
                            {pending?.type === 'refresh' ? (
                              <Spinner />
                            ) : (
                              <RefreshCw />
                            )}
                            Refresh site logo
                          </Button>
                        ) : null}
                      </div>
                    </IconTabPanel>
                    <IconTabPanel value='upload'>
                      <ApplicationIcon
                        name={application.name}
                        url={icon.uploadUrl}
                        monogramColor={icon.monogramColor}
                        className='size-16 text-xl'
                      />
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
                            iconChange.mutate({ type: 'upload', file });
                          }

                          event.target.value = '';
                        }}
                      />
                      <div className='mt-auto flex w-full flex-col gap-2'>
                        {icon.uploadUrl ? (
                          <Button
                            type='button'
                            disabled={busy || icon.source === 'upload'}
                            onClick={() =>
                              iconChange.mutate({
                                type: 'useSource',
                                source: 'upload',
                              })
                            }
                          >
                            {pending?.type === 'useSource' &&
                            pending.source === 'upload' ? (
                              <Spinner />
                            ) : icon.source === 'upload' ? (
                              <Check />
                            ) : null}
                            {icon.source === 'upload'
                              ? 'In use'
                              : 'Use custom icon'}
                          </Button>
                        ) : null}
                        <Button
                          type='button'
                          variant={icon.uploadUrl ? 'outline' : 'default'}
                          disabled={busy}
                          onClick={() => fileInput.current?.click()}
                        >
                          {pending?.type === 'upload' ? (
                            <Spinner />
                          ) : (
                            <Upload />
                          )}
                          {icon.uploadUrl ? 'Replace image' : 'Upload image'}
                        </Button>
                        {icon.uploadUrl ? (
                          <Button
                            type='button'
                            variant='outline'
                            disabled={busy}
                            onClick={() =>
                              iconChange.mutate({ type: 'remove' })
                            }
                          >
                            {pending?.type === 'remove' ? (
                              <Spinner />
                            ) : (
                              <Trash2 />
                            )}
                            Remove image
                          </Button>
                        ) : null}
                      </div>
                    </IconTabPanel>
                    <IconTabPanel value='monogram'>
                      <form
                        noValidate
                        className='flex w-full flex-1 flex-col items-center gap-4'
                        onSubmit={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          void form.handleSubmit();
                        }}
                      >
                        <form.Subscribe
                          selector={(state) => state.values.color}
                        >
                          {(color) => (
                            <ApplicationIcon
                              name={application.name}
                              url={null}
                              monogramColor={color}
                              className='size-16 text-xl'
                            />
                          )}
                        </form.Subscribe>
                        <form.Field name='color'>
                          {(field) => (
                            <MonogramColorField
                              value={field.state.value}
                              onChange={field.handleChange}
                            />
                          )}
                        </form.Field>
                        <form.Subscribe
                          selector={(state) =>
                            state.values.color === icon.monogramColor
                          }
                        >
                          {(isSavedColor) => (
                            <Button
                              type='submit'
                              className='mt-auto w-full'
                              disabled={
                                busy ||
                                (icon.source === 'monogram' && isSavedColor)
                              }
                            >
                              {pending?.type === 'useMonogram' ? (
                                <Spinner />
                              ) : icon.source === 'monogram' && isSavedColor ? (
                                <Check />
                              ) : null}
                              {icon.source !== 'monogram'
                                ? 'Use monogram'
                                : isSavedColor
                                  ? 'In use'
                                  : 'Save color'}
                            </Button>
                          )}
                        </form.Subscribe>
                      </form>
                    </IconTabPanel>
                  </div>
                  <p role='status' className='sr-only'>
                    {busy ? 'Updating icon…' : null}
                  </p>
                </Tabs>
                {iconChange.isError ? (
                  <Alert variant='destructive'>
                    <AlertDescription>
                      {failures[iconChange.variables.type]}
                    </AlertDescription>
                  </Alert>
                ) : null}
              </ResponsivePopoverBody>
            </ResponsivePopoverContent>
          </ResponsivePopover>
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
