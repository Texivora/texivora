import { useForm } from '@tanstack/react-form';
import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  SettingsBar,
  SettingsGroup,
  SettingsHeader,
  SettingsMain,
  SettingsPreview,
  SettingsScreen,
  SettingsSection,
  SettingsSections,
} from '@texivora/settings-ui-plugin';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import type { SiteScreenProps } from '@texivora/workspace-plugin';
import { type ReactNode, useId } from 'react';
import { ChosenImage, ImageButtons } from './image-choice';
import { pageDetails, type SiteDetails, siteDetails } from './index';
import { Previews, PreviewsSkeleton } from './previews';
import { reasonOf, useSaveSite, useSite } from './use-site';

/** What the site opens with has of its own, which shows in place of these. */
function useHome({ home, imageUrl }: SiteScreenProps) {
  const {
    title = '',
    description = '',
    image = '',
  } = pageDetails.safeParse(home?.values).data ?? {};
  const own = [
    title && 'title',
    description && 'description',
    image && 'share image',
  ].filter(Boolean);

  return {
    title,
    description,
    image: image ? imageUrl(image) : undefined,
    note:
      home && own.length > 0
        ? `${home.name} has its own ${new Intl.ListFormat('en').format(own)}, which ${own.length > 1 ? 'show' : 'shows'} here in place of the site’s. Choose Inherit under Search and sharing on that page to use the site’s.`
        : undefined,
  };
}

/** What each field is called and is for, also while its value loads. */
const fields = {
  title: {
    label: 'Title',
    hint: 'What the site is called in tabs and search results.',
  },
  description: {
    label: 'Description',
    hint: 'For pages that have none of their own.',
  },
  isListed: {
    label: 'Show in search engines',
    hint: 'Off, search engines are asked to leave the site out.',
  },
  icon: {
    label: 'Icon',
    hint: 'For browser tabs and bookmarks. Best when it is square.',
  },
  image: {
    label: 'Share image',
    hint: 'Goes with links to the site. Best at 1200 × 630.',
  },
};

function SiteField({
  name,
  controlId,
  problem,
  children,
}: {
  name: keyof typeof fields;
  controlId?: string;
  problem?: string | undefined;
  children: ReactNode;
}) {
  const { label, hint } = fields[name];

  return (
    <ActionRow>
      <ActionRowTitle controlId={controlId}>{label}</ActionRowTitle>
      <ActionRowDescription>{hint}</ActionRowDescription>
      <ActionRowAction problem={problem}>{children}</ActionRowAction>
    </ActionRow>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingsSection title={title}>
      <SettingsHeader title={title} />
      <SettingsGroup>{children}</SettingsGroup>
    </SettingsSection>
  );
}

function SiteForm({
  saved,
  ...screen
}: SiteScreenProps & { saved: SiteDetails }) {
  const { appId, siteName, siteDescription, address, imageUrl, imagePicker } =
    screen;
  const id = useId();
  const home = useHome(screen);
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
    <SettingsScreen>
      <SettingsMain>
        <form
          className='contents'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <SettingsSections>
            <Section title='Details'>
              <form.Field name='title'>
                {({ state, handleBlur, handleChange }) => (
                  <SiteField
                    name='title'
                    controlId={`${id}-title`}
                    problem={state.meta.errors[0]?.message}
                  >
                    <Input
                      id={`${id}-title`}
                      aria-invalid={state.meta.errors.length > 0}
                      maxLength={100}
                      placeholder={siteName}
                      value={state.value}
                      onBlur={handleBlur}
                      onChange={(event) => handleChange(event.target.value)}
                    />
                  </SiteField>
                )}
              </form.Field>
              <form.Field name='description'>
                {({ state, handleBlur, handleChange }) => (
                  <SiteField
                    name='description'
                    controlId={`${id}-description`}
                    problem={state.meta.errors[0]?.message}
                  >
                    <Textarea
                      id={`${id}-description`}
                      aria-invalid={state.meta.errors.length > 0}
                      rows={3}
                      maxLength={300}
                      placeholder={siteDescription}
                      value={state.value}
                      onBlur={handleBlur}
                      onChange={(event) => handleChange(event.target.value)}
                    />
                  </SiteField>
                )}
              </form.Field>
              <form.Field name='isListed'>
                {({ state, handleChange }) => (
                  <SiteField name='isListed' controlId={`${id}-listed`}>
                    <Switch
                      id={`${id}-listed`}
                      checked={state.value}
                      onCheckedChange={handleChange}
                    />
                  </SiteField>
                )}
              </form.Field>
            </Section>
            <Section title='Images'>
              <form.Field name='icon'>
                {({ state: { value }, handleChange }) => (
                  <SiteField name='icon'>
                    <ChosenImage
                      src={value ? imageUrl(value) : undefined}
                      className='size-10'
                    />
                    <ImageButtons
                      name='icon'
                      value={value}
                      onChange={handleChange}
                      imagePicker={imagePicker}
                    />
                  </SiteField>
                )}
              </form.Field>
              <form.Field name='image'>
                {({ state: { value }, handleChange }) => (
                  <SiteField name='image'>
                    <ChosenImage
                      src={value ? imageUrl(value) : undefined}
                      className='aspect-[1.91] h-10'
                    />
                    <ImageButtons
                      name='share image'
                      value={value}
                      onChange={handleChange}
                      imagePicker={imagePicker}
                    />
                  </SiteField>
                )}
              </form.Field>
            </Section>
            {save.isError && (
              <Alert variant='destructive'>
                <AlertDescription>{reasonOf(save.error)}</AlertDescription>
              </Alert>
            )}
          </SettingsSections>
          <form.Subscribe selector={({ isDefaultValue }) => isDefaultValue}>
            {(isDefaultValue) => (
              <SettingsBar
                message={
                  save.isSuccess && isDefaultValue
                    ? 'Saved. Unless your site publishes by itself, publish it to show this.'
                    : undefined
                }
              >
                <Button
                  type='submit'
                  size='sm'
                  disabled={isDefaultValue || save.isPending}
                >
                  {save.isPending && <Spinner />}
                  Save
                </Button>
              </SettingsBar>
            )}
          </form.Subscribe>
        </form>
      </SettingsMain>
      <SettingsPreview label='Preview'>
        {home.note && (
          <p className='mx-auto mb-6 max-w-md text-xs text-muted-foreground'>
            {home.note}
          </p>
        )}
        <form.Subscribe selector={({ values }) => values}>
          {({ title, description, icon, image, isListed }) => (
            <Previews
              title={home.title || title.trim() || siteName}
              description={
                home.description || description.trim() || siteDescription
              }
              icon={icon ? imageUrl(icon) : undefined}
              image={home.image ?? (image ? imageUrl(image) : undefined)}
              isListed={isListed}
              address={address ?? 'Your site’s address'}
            />
          )}
        </form.Subscribe>
      </SettingsPreview>
    </SettingsScreen>
  );
}

function ScreenSkeleton() {
  return (
    <div role='status' aria-label='Loading SEO' className='contents'>
      <SettingsScreen>
        <SettingsMain>
          <SettingsSections>
            <Section title='Details'>
              <SiteField name='title'>
                <Skeleton className='h-9 w-full' />
              </SiteField>
              <SiteField name='description'>
                <Skeleton className='h-20 w-full' />
              </SiteField>
              <SiteField name='isListed'>
                <Switch disabled />
              </SiteField>
            </Section>
            <Section title='Images'>
              <SiteField name='icon'>
                <Skeleton className='size-10' />
                <Skeleton className='h-8 w-18' />
              </SiteField>
              <SiteField name='image'>
                <Skeleton className='aspect-[1.91] h-10' />
                <Skeleton className='h-8 w-18' />
              </SiteField>
            </Section>
          </SettingsSections>
          <SettingsBar>
            <Button size='sm' disabled>
              Save
            </Button>
          </SettingsBar>
        </SettingsMain>
        <SettingsPreview label='Preview'>
          <PreviewsSkeleton />
        </SettingsPreview>
      </SettingsScreen>
    </div>
  );
}

/** How one site shows in browsers, search engines and shared links. */
export function SiteScreen(props: SiteScreenProps) {
  const { data: saved, isError, refetch } = useSite(props.appId);

  if (isError) {
    return (
      <Alert variant='destructive' className='m-4 w-auto'>
        <AlertDescription>
          Unable to load what was chosen for this site.
          <Button variant='link' onClick={() => void refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return saved ? <SiteForm saved={saved} {...props} /> : <ScreenSkeleton />;
}
