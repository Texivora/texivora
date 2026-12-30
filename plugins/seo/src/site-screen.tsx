import { useForm } from '@tanstack/react-form';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import type { SiteScreenProps } from '@texivora/workspace-plugin';
import { type ReactNode, useId } from 'react';
import { ChosenImage, ImageButtons } from './image-choice';
import { type SiteDetails, siteDetails } from './index';
import {
  Canvas,
  CanvasBar,
  CanvasContent,
  Panel,
  PanelActions,
  PanelFields,
  ScreenLayout,
} from './layout';
import { Previews, PreviewsSkeleton } from './previews';
import { reasonOf, useSaveSite, useSite } from './use-site';

/** What each field is called and is for, also while its value loads. */
const fields = {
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
    description: 'For browser tabs and bookmarks. Best when it is square.',
  },
  image: {
    label: 'Share image',
    description: 'Goes with links to the site. Best at 1200 × 630.',
  },
  isListed: {
    label: 'Show in search engines',
    description: 'Off, search engines are asked to leave the site out.',
  },
};
type FieldName = keyof typeof fields;

function Label({ name, controlId }: { name: FieldName; controlId?: string }) {
  const { label } = fields[name];

  return controlId ? (
    <FieldLabel htmlFor={controlId}>{label}</FieldLabel>
  ) : (
    <p className='text-sm leading-snug font-medium'>{label}</p>
  );
}

function Hint({ name }: { name: FieldName }) {
  return (
    <FieldDescription className='text-xs'>
      {fields[name].description}
    </FieldDescription>
  );
}

/** A small image beside the buttons that change it. */
function ImageField({
  name,
  image,
  children,
}: {
  name: 'icon' | 'image';
  image: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Field className='gap-1.5'>
      <Label name={name} />
      <div className='flex items-center gap-3'>
        {image}
        {children}
      </div>
      <Hint name={name} />
    </Field>
  );
}

function ListedField({
  controlId,
  children,
}: {
  controlId?: string;
  children: ReactNode;
}) {
  return (
    <Field className='gap-1.5'>
      <div className='flex items-center justify-between gap-3'>
        <Label name='isListed' {...(controlId && { controlId })} />
        {children}
      </div>
      <Hint name='isListed' />
    </Field>
  );
}

function PreviewBar({ children }: { children?: ReactNode }) {
  return (
    <CanvasBar>
      <h2 className='text-sm font-semibold'>Preview</h2>
      {children}
    </CanvasBar>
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
}: SiteScreenProps & { saved: SiteDetails }) {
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
    <ScreenLayout>
      <Panel>
        <form
          className='flex min-h-0 flex-1 flex-col'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <PanelFields>
            <form.Field name='title'>
              {({ state, handleBlur, handleChange }) => (
                <Field
                  className='gap-1.5'
                  data-invalid={state.meta.errors.length > 0}
                >
                  <Label name='title' controlId={`${id}-title`} />
                  <Input
                    id={`${id}-title`}
                    maxLength={100}
                    placeholder={siteName}
                    value={state.value}
                    onBlur={handleBlur}
                    onChange={(event) => handleChange(event.target.value)}
                  />
                  <Hint name='title' />
                  <FieldError errors={state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='description'>
              {({ state, handleBlur, handleChange }) => (
                <Field
                  className='gap-1.5'
                  data-invalid={state.meta.errors.length > 0}
                >
                  <Label name='description' controlId={`${id}-description`} />
                  <Textarea
                    id={`${id}-description`}
                    rows={3}
                    maxLength={300}
                    placeholder={siteDescription}
                    value={state.value}
                    onBlur={handleBlur}
                    onChange={(event) => handleChange(event.target.value)}
                  />
                  <Hint name='description' />
                  <FieldError errors={state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='icon'>
              {({ state: { value }, handleChange }) => (
                <ImageField
                  name='icon'
                  image={
                    <ChosenImage
                      src={value ? imageUrl(value) : undefined}
                      className='size-10'
                    />
                  }
                >
                  <ImageButtons
                    name='icon'
                    value={value}
                    onChange={handleChange}
                    imagePicker={imagePicker}
                  />
                </ImageField>
              )}
            </form.Field>
            <form.Field name='image'>
              {({ state: { value }, handleChange }) => (
                <ImageField
                  name='image'
                  image={
                    <ChosenImage
                      src={value ? imageUrl(value) : undefined}
                      className='aspect-[1.91] h-10'
                    />
                  }
                >
                  <ImageButtons
                    name='share image'
                    value={value}
                    onChange={handleChange}
                    imagePicker={imagePicker}
                  />
                </ImageField>
              )}
            </form.Field>
            <form.Field name='isListed'>
              {({ state, handleChange }) => (
                <ListedField controlId={`${id}-listed`}>
                  <Switch
                    id={`${id}-listed`}
                    checked={state.value}
                    onCheckedChange={handleChange}
                  />
                </ListedField>
              )}
            </form.Field>
            {save.isError && (
              <Alert variant='destructive'>
                <AlertDescription>{reasonOf(save.error)}</AlertDescription>
              </Alert>
            )}
          </PanelFields>
          <form.Subscribe selector={({ isDefaultValue }) => isDefaultValue}>
            {(isDefaultValue) => (
              <PanelActions>
                <p role='status' className='text-xs text-muted-foreground'>
                  {save.isSuccess &&
                    isDefaultValue &&
                    'Saved. Unless your site publishes by itself, publish it to show this.'}
                </p>
                <Button
                  type='submit'
                  size='sm'
                  disabled={isDefaultValue || save.isPending}
                >
                  {save.isPending && <Spinner />}
                  Save
                </Button>
              </PanelActions>
            )}
          </form.Subscribe>
        </form>
      </Panel>
      <Canvas>
        <PreviewBar />
        <CanvasContent>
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
        </CanvasContent>
      </Canvas>
    </ScreenLayout>
  );
}

function ScreenSkeleton() {
  return (
    <ScreenLayout role='status' aria-label='Loading SEO'>
      <Panel aria-hidden='true'>
        <PanelFields>
          <Field className='gap-1.5'>
            <Label name='title' />
            <Skeleton className='h-9 w-full' />
            <Hint name='title' />
          </Field>
          <Field className='gap-1.5'>
            <Label name='description' />
            <Skeleton className='h-20 w-full' />
            <Hint name='description' />
          </Field>
          <ImageField name='icon' image={<Skeleton className='size-10' />}>
            <Skeleton className='h-8 w-18' />
          </ImageField>
          <ImageField
            name='image'
            image={<Skeleton className='aspect-[1.91] h-10' />}
          >
            <Skeleton className='h-8 w-18' />
          </ImageField>
          <ListedField>
            <Switch disabled />
          </ListedField>
        </PanelFields>
        <PanelActions className='justify-end'>
          <Button size='sm' disabled>
            Save
          </Button>
        </PanelActions>
      </Panel>
      <Canvas>
        <PreviewBar />
        <CanvasContent>
          <PreviewsSkeleton />
        </CanvasContent>
      </Canvas>
    </ScreenLayout>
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
