import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSeparator,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsiveDialogBody,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { FileUp } from 'lucide-react';
import { type Ref, useId } from 'react';
import { useDropzone } from 'react-dropzone';
import { readWebsiteTheme } from '../../../../../server/functions';
import type { ThemeSource } from './import-wizard';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Reads a theme file in the browser. The reader loads when first needed. */
async function readFile([file, ...others]: File[]): Promise<ThemeSource> {
  if (!file || others.length > 0) {
    throw new Error('Choose one file at a time.');
  }

  const { maximumThemeFile, readThemeFile, ThemeFileError } = await import(
    '@texivora/theme-import/file'
  );

  if (file.size > maximumThemeFile) {
    throw new ThemeFileError('Choose a file of at most 1 MB.');
  }

  return { imported: readThemeFile(await file.text()) };
}

/** The first step: a theme file, or the address of a website. */
export function ThemeImportSource({
  address,
  titleRef,
  onRead,
}: {
  /** The address read before, when coming back to this step. */
  address: string;
  titleRef: Ref<HTMLHeadingElement>;
  onRead: (source: ThemeSource) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const addressId = useId();
  const helpId = useId();
  const file = useMutation({ mutationFn: readFile, onSuccess: onRead });
  const website = useMutation({
    mutationFn: async (typed: string): Promise<ThemeSource> => {
      const { site, theme } = await readWebsiteTheme({
        data: { projectId, address: typed },
      });

      return { imported: theme, website: { site, address: typed } };
    },
    onSuccess: onRead,
  });
  const pending = file.isPending || website.isPending;
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    disabled: pending,
    onDrop: (accepted, rejected) => {
      // Several files at once are all rejected.
      const files = [...accepted, ...rejected.map((item) => item.file)];

      if (files.length > 0) {
        website.reset();
        file.mutate(files);
      }
    },
  });
  const form = useForm({
    defaultValues: { address },
    onSubmit: ({ value }) => {
      file.reset();
      website.mutate(value.address);
    },
  });

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle
          ref={titleRef}
          tabIndex={-1}
          className='outline-none'
        >
          Import theme
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          Step 1 of 2: choose where the theme comes from.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <ResponsiveDialogBody className='flex flex-col gap-4 pb-1'>
        <div className='space-y-2'>
          <div
            {...getRootProps({
              role: 'button',
              'aria-label': 'Choose a theme file',
              className: cn(
                'flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-muted-foreground/50 px-4 py-8 text-center outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                isDragActive && 'border-primary bg-primary/5',
                pending && 'pointer-events-none opacity-60',
              ),
            })}
          >
            <Input {...getInputProps({ 'aria-label': 'Theme file' })} />
            {file.isPending ? (
              <Spinner className='mb-2 size-5' />
            ) : (
              <FileUp className='mb-2 size-5 text-muted-foreground' />
            )}
            <span className='text-sm font-medium'>
              Drop a file here, or click to choose one
            </span>
            <span className='text-xs text-muted-foreground'>
              A Texivora theme, design tokens or a CSS file
            </span>
          </div>
          {file.isError && <FieldError errors={[file.error]} />}
        </div>
        <FieldSeparator className='my-0'>or</FieldSeparator>
        <form
          aria-label='Website'
          onSubmit={(event) => {
            event.preventDefault();
            // The dialog is drawn inside the theme's own form.
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Field name='address'>
            {(field) => (
              <Field className='gap-2'>
                <FieldLabel htmlFor={addressId}>Website address</FieldLabel>
                <div className='flex gap-2'>
                  <Input
                    id={addressId}
                    inputMode='url'
                    autoComplete='url'
                    required
                    maxLength={2048}
                    placeholder='acme.com'
                    aria-describedby={helpId}
                    aria-invalid={website.isError}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <Button
                    type='submit'
                    disabled={pending}
                    className='cursor-pointer'
                  >
                    {website.isPending && <Spinner />}
                    Read website
                  </Button>
                </div>
                <div id={helpId}>
                  {website.isError ? (
                    <FieldError errors={[website.error]} />
                  ) : (
                    <FieldDescription className='text-xs'>
                      Reads the page’s colors, type and corners. Its text,
                      images and font files are not copied.
                    </FieldDescription>
                  )}
                </div>
              </Field>
            )}
          </form.Field>
        </form>
      </ResponsiveDialogBody>
    </>
  );
}
