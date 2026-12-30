import { useForm } from '@tanstack/react-form';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import type { siteScreenProps } from '@texivora/workspace-plugin';
import { ImageIcon } from 'lucide-react';
import { useId } from 'react';
import type { z } from 'zod';
import { type SiteDetails, siteDetails } from './index';
import { Previews, PreviewsSkeleton } from './previews';
import { reasonOf, useSaveSite, useSite } from './use-site';

type ScreenProps = z.infer<z.ZodObject<typeof siteScreenProps>>;

/** What each row is called and is for, also while its value loads. */
const rows = {
  title: {
    label: 'Title',
    description: 'What the site is called in tabs and search results.',
  },
  description: {
    label: 'Description',
    description: 'For pages that have none of their own.',
  },
  icon: {
    label: 'Icon',
    description:
      'Shown in browser tabs and bookmarks. A square image works best.',
  },
  image: {
    label: 'Share image',
    description:
      'Shown with links to the site, such as in messages. 1200 × 630 works best.',
  },
  isListed: {
    label: 'Show in search engines',
    description: 'Without it, search engines are asked to leave the site out.',
  },
};

function RowText({
  row,
  controlId,
}: {
  row: keyof typeof rows;
  controlId?: string;
}) {
  const { label, description } = rows[row];

  return (
    <FieldContent>
      {controlId ? (
        <FieldLabel htmlFor={controlId}>{label}</FieldLabel>
      ) : (
        <p className='text-sm font-medium'>{label}</p>
      )}
      <FieldDescription>{description}</FieldDescription>
    </FieldContent>
  );
}

function ImageField({
  row,
  value,
  onChange,
  imageUrl,
  imagePicker,
}: Pick<ScreenProps, 'imageUrl' | 'imagePicker'> & {
  row: 'icon' | 'image';
  value: string | null;
  onChange: (assetId: string | null) => void;
}) {
  const name = rows[row].label.toLowerCase();

  return (
    <SettingsRow>
      <RowText row={row} />
      <div className='flex items-center gap-2 @lg/settings:justify-end'>
        <div className='flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted'>
          {value ? (
            <img
              src={imageUrl(value)}
              alt=''
              className='size-full object-contain'
            />
          ) : (
            <ImageIcon className='size-4 text-muted-foreground' />
          )}
        </div>
        {imagePicker({
          onPick: onChange,
          children: (
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-label={value ? `Change ${name}` : `Choose ${name}`}
            >
              {value ? 'Change' : 'Choose'}
            </Button>
          ),
        })}
        {value && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            aria-label={`Remove ${name}`}
            onClick={() => onChange(null)}
          >
            Remove
          </Button>
        )}
      </div>
    </SettingsRow>
  );
}

function SiteForm({
  saved,
  appId,
  siteName,
  siteDescription,
  address,
  imageUrl,
  imagePicker,
}: ScreenProps & { saved: SiteDetails }) {
  const id = useId();
  const save = useSaveSite(appId);
  const form = useForm({
    defaultValues: saved,
    validators: { onSubmit: siteDetails },
    onSubmit: async ({ value, formApi }) => {
      const details = siteDetails.parse(value);

      // What went wrong shows from the mutation.
      await save.mutateAsync(details).then(
        () => formApi.reset(details),
        () => undefined,
      );
    },
  });

  return (
    <form
      className='space-y-4'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Subscribe selector={({ values }) => values}>
        {({ title, description, icon, image, isListed }) => (
          <Previews
            title={title.trim() || siteName}
            description={description.trim() || siteDescription}
            icon={icon ? imageUrl(icon) : undefined}
            image={image ? imageUrl(image) : undefined}
            isListed={isListed}
            address={address ?? 'Your site’s address'}
          />
        )}
      </form.Subscribe>
      <SettingsGroup>
        <form.Field name='title'>
          {({ state, handleBlur, handleChange }) => (
            <SettingsRow data-invalid={state.meta.errors.length > 0}>
              <RowText row='title' controlId={`${id}-title`} />
              <div className='space-y-2'>
                <Input
                  id={`${id}-title`}
                  maxLength={100}
                  placeholder={siteName}
                  value={state.value}
                  onBlur={handleBlur}
                  onChange={(event) => handleChange(event.target.value)}
                />
                <FieldError errors={state.meta.errors} />
              </div>
            </SettingsRow>
          )}
        </form.Field>
        <form.Field name='description'>
          {({ state, handleBlur, handleChange }) => (
            <SettingsRow data-invalid={state.meta.errors.length > 0}>
              <RowText row='description' controlId={`${id}-description`} />
              <div className='space-y-2'>
                <Textarea
                  id={`${id}-description`}
                  rows={3}
                  maxLength={300}
                  placeholder={siteDescription}
                  value={state.value}
                  onBlur={handleBlur}
                  onChange={(event) => handleChange(event.target.value)}
                />
                <FieldError errors={state.meta.errors} />
              </div>
            </SettingsRow>
          )}
        </form.Field>
        <form.Field name='icon'>
          {({ state, handleChange }) => (
            <ImageField
              row='icon'
              value={state.value}
              onChange={handleChange}
              imageUrl={imageUrl}
              imagePicker={imagePicker}
            />
          )}
        </form.Field>
        <form.Field name='image'>
          {({ state, handleChange }) => (
            <ImageField
              row='image'
              value={state.value}
              onChange={handleChange}
              imageUrl={imageUrl}
              imagePicker={imagePicker}
            />
          )}
        </form.Field>
        <form.Field name='isListed'>
          {({ state, handleChange }) => (
            <SettingsRow>
              <RowText row='isListed' controlId={`${id}-listed`} />
              <div className='flex @lg/settings:justify-end'>
                <Switch
                  id={`${id}-listed`}
                  checked={state.value}
                  onCheckedChange={handleChange}
                />
              </div>
            </SettingsRow>
          )}
        </form.Field>
      </SettingsGroup>
      {save.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(save.error)}</AlertDescription>
        </Alert>
      )}
      <div className='flex items-center justify-end gap-3'>
        <form.Subscribe selector={({ isDefaultValue }) => isDefaultValue}>
          {(isDefaultValue) => (
            <>
              <p role='status' className='text-xs text-muted-foreground'>
                {save.isSuccess &&
                  isDefaultValue &&
                  'Saved. The site shows it once it is published.'}
              </p>
              <Button
                type='submit'
                size='sm'
                disabled={isDefaultValue || save.isPending}
              >
                {save.isPending && <Spinner />}
                Save
              </Button>
            </>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

function ScreenSkeleton() {
  return (
    <div role='status' aria-label='Loading SEO' className='space-y-4'>
      <PreviewsSkeleton />
      <SettingsGroup aria-hidden='true'>
        <SettingsRow>
          <RowText row='title' />
          <Skeleton className='h-9 w-full' />
        </SettingsRow>
        <SettingsRow>
          <RowText row='description' />
          <Skeleton className='h-20 w-full' />
        </SettingsRow>
        {(['icon', 'image'] as const).map((row) => (
          <SettingsRow key={row}>
            <RowText row={row} />
            <div className='flex items-center gap-2 @lg/settings:justify-end'>
              <Skeleton className='size-10' />
              <Skeleton className='h-8 w-18' />
            </div>
          </SettingsRow>
        ))}
        <SettingsRow>
          <RowText row='isListed' />
          <div className='flex @lg/settings:justify-end'>
            <Switch disabled />
          </div>
        </SettingsRow>
      </SettingsGroup>
      <div className='flex justify-end'>
        <Button size='sm' disabled>
          Save
        </Button>
      </div>
    </div>
  );
}

/** How one site shows in browsers, search engines and shared links. */
export function SiteScreen(props: ScreenProps) {
  const { data: saved, isError, refetch } = useSite(props.appId);

  if (isError) {
    return (
      <Alert variant='destructive'>
        <AlertDescription>
          Unable to load what was chosen for this site.
          <Button variant='link' onClick={() => void refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className='@container/seo'>
      {saved ? <SiteForm saved={saved} {...props} /> : <ScreenSkeleton />}
    </div>
  );
}
