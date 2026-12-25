import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { ImportedTheme } from '@texivora/theme-import';
import { Button } from '@texivora/ui/components/button';
import {
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  Field as FieldLayout,
  FieldSeparator,
  FieldTitle,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { ResponsiveDialogBody } from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { useId } from 'react';
import { readWebsiteTheme } from '../../../../../../server/functions';
import { ThemeFileDrop } from './file-drop';
import { themeImport } from './form';
import { readFile } from './read-file';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The first step: a theme file, the address of a website, or an agent. */
export const ThemeSourceStep = themeImport.createComponent({
  stepData: ['step1'],
  // Without this, the types expect a form library and give no input. The
  // step's own `createComponent` has the same problem and no way around it.
  formLibrary: false,
  render: function ThemeSourceStep(
    { Form, Field },
    {
      onAskAgent,
      onRead,
    }: {
      onAskAgent: () => void;
      /** Takes the theme that was read, and its site unless it is a file. */
      onRead: (imported: ImportedTheme, site?: string) => void;
    },
  ) {
    const { projectId } = projectRoute.useParams();
    const addressId = useId();
    const helpId = useId();
    const file = useMutation({ mutationFn: readFile });
    const website = useMutation({
      mutationFn: (address: string) =>
        readWebsiteTheme({ data: { projectId, address } }),
    });
    const pending = file.isPending || website.isPending;

    // The callbacks are passed to `mutate`, which drops them once the dialog
    // is closed. A slow website then can't change the next import.
    function chooseFile(files: File[]) {
      website.reset();
      file.mutate(files, { onSuccess: (imported) => onRead(imported) });
    }

    function readWebsite() {
      if (pending) {
        return;
      }

      file.reset();
      website.mutate(
        themeImport.stepSchema.value.step1.fields.address.defaultValue,
        { onSuccess: ({ theme, site }) => onRead(theme, site) },
      );
    }

    return (
      <Form onSubmit={readWebsite}>
        <ResponsiveDialogBody className='flex flex-col gap-4 pb-1'>
          <div className='space-y-2'>
            <ThemeFileDrop
              reading={file.isPending}
              disabled={pending}
              onFiles={chooseFile}
            />
            {file.isError && <FieldError errors={[file.error]} />}
          </div>
          <FieldSeparator className='my-0'>or</FieldSeparator>
          <Field name='address'>
            {({ defaultValue, label, placeholder, onInputChange }) => (
              <FieldLayout className='gap-2'>
                <FieldLabel htmlFor={addressId}>{label}</FieldLabel>
                <div className='flex gap-2'>
                  <Input
                    id={addressId}
                    aria-describedby={helpId}
                    aria-invalid={website.isError}
                    inputMode='url'
                    autoComplete='url'
                    required
                    maxLength={2048}
                    placeholder={placeholder}
                    value={defaultValue}
                    onChange={(event) => onInputChange(event.target.value)}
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
              </FieldLayout>
            )}
          </Field>
          <FieldSeparator className='my-0'>or</FieldSeparator>
          <FieldLayout orientation='horizontal'>
            <FieldContent>
              <FieldTitle>For your agent</FieldTitle>
              <FieldDescription className='text-xs'>
                Claude Code or Codex makes the theme you ask for, from a
                description, a website or your code.
              </FieldDescription>
            </FieldContent>
            <Button
              type='button'
              variant='outline'
              disabled={pending}
              className='cursor-pointer'
              onClick={onAskAgent}
            >
              Get the prompt
            </Button>
          </FieldLayout>
        </ResponsiveDialogBody>
      </Form>
    );
  },
});
