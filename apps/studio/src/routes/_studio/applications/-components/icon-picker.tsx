import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { ColorPicker01 } from '@texivora/ui/components/color-picker/color-picker-01';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { RadioGroup } from '@texivora/ui/components/radio-group';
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
import { Check, Pipette, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useId, useRef } from 'react';
import type { listApplications } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { useSettingsNavigate } from '../../-settings/mask';
import {
  iconFailures,
  iconLabels,
  iconMutationOptions,
  iconSources,
} from '../-utils/icon';
import { IconTabPanel } from './icon-tab-panel';
import {
  MonogramColorSwatch,
  MonogramCustomColorButton,
} from './monogram-color-field';

type Application = Awaited<ReturnType<typeof listApplications>>[number];

export function ApplicationIconPicker({
  application,
}: {
  application: Application;
}) {
  const { icon } = application;
  const navigateSettings = useSettingsNavigate();
  const tab = useSearch({ strict: false, select: (search) => search.icon });
  const fileInput = useRef<HTMLInputElement>(null);
  const iconChange = useMutation(iconMutationOptions(application.id));
  const pending = iconChange.isPending ? iconChange.variables : null;
  const busy = iconChange.isPending;
  const colorTitleId = useId();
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
    void navigateSettings({ icon: open ? icon.source : undefined }, !open);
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
            <span className='block font-medium'>{iconLabels[icon.source]}</span>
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
                    void navigateSettings(
                      { icon: iconSources.find((source) => source === value) },
                      true,
                    );
                  }}
                >
                  <TabsList aria-label='Icon type'>
                    {iconSources.map((source) => (
                      <TabsTrigger key={source} value={source}>
                        {iconLabels[source]}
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
                            <div className='w-full space-y-3'>
                              <p
                                id={colorTitleId}
                                className='text-sm font-medium'
                              >
                                Background color
                              </p>
                              <div className='group/swatches flex flex-wrap gap-3'>
                                <RadioGroup
                                  aria-labelledby={colorTitleId}
                                  className='contents'
                                  value={field.state.value ?? 'default'}
                                  onValueChange={(next) =>
                                    field.handleChange(
                                      next === 'default' ? null : next,
                                    )
                                  }
                                >
                                  <MonogramColorSwatch
                                    value='default'
                                    title='Default'
                                    aria-label='Default'
                                    className='bg-accent'
                                  />
                                  <MonogramColorSwatch
                                    value='#1b2a4a'
                                    title='Navy'
                                    aria-label='Navy'
                                    style={{ backgroundColor: '#1b2a4a' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#2563eb'
                                    title='Blue'
                                    aria-label='Blue'
                                    style={{ backgroundColor: '#2563eb' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#0f766e'
                                    title='Teal'
                                    aria-label='Teal'
                                    style={{ backgroundColor: '#0f766e' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#16a34a'
                                    title='Green'
                                    aria-label='Green'
                                    style={{ backgroundColor: '#16a34a' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#facc15'
                                    title='Yellow'
                                    aria-label='Yellow'
                                    style={{ backgroundColor: '#facc15' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#ff9e48'
                                    title='Orange'
                                    aria-label='Orange'
                                    style={{ backgroundColor: '#ff9e48' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#dc2626'
                                    title='Red'
                                    aria-label='Red'
                                    style={{ backgroundColor: '#dc2626' }}
                                  />
                                  <MonogramColorSwatch
                                    value='#7c3aed'
                                    title='Purple'
                                    aria-label='Purple'
                                    style={{ backgroundColor: '#7c3aed' }}
                                  />
                                </RadioGroup>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <MonogramCustomColorButton
                                      title='Custom color'
                                      aria-label='Custom color'
                                    >
                                      <Pipette
                                        aria-hidden='true'
                                        className='size-4'
                                      />
                                    </MonogramCustomColorButton>
                                  </PopoverTrigger>
                                  {/*
  No exit animation: a popover closed during its open animation can
  stay mounted, and inside the icon picker it would then take the
  Escape meant to close the picker.
*/}
                                  <PopoverContent
                                    align='start'
                                    className='w-72 data-[state=closed]:animate-none!'
                                  >
                                    <PopoverTitle className='sr-only'>
                                      Custom color
                                    </PopoverTitle>
                                    {/* Icons are opaque, so opacity is dropped. */}
                                    <ColorPicker01
                                      value={field.state.value ?? '#ff9e48'}
                                      onChange={(hex) =>
                                        field.handleChange(
                                          hex.slice(0, 7).toLowerCase(),
                                        )
                                      }
                                    />
                                  </PopoverContent>
                                </Popover>
                              </div>
                            </div>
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
                      {iconFailures[iconChange.variables.type]}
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
