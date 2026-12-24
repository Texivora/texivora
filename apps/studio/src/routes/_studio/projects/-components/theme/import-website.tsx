import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { useId } from 'react';
import { readWebsiteTheme } from '../../../../../server/functions';
import { ThemeImportDialog } from './import-dialog';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const formId = 'theme-website';

/** Asks for a website's address, then compares its design to the theme. */
export function ThemeWebsiteDialog({ onClose }: { onClose: () => void }) {
  const { projectId } = projectRoute.useParams();
  const addressId = useId();
  const helpId = useId();
  const read = useMutation({
    mutationFn: (address: string) =>
      readWebsiteTheme({ data: { projectId, address } }),
  });
  const form = useForm({
    defaultValues: { address: '' },
    onSubmit: ({ value }) => read.mutate(value.address),
  });

  if (read.data) {
    return (
      <ThemeImportDialog
        imported={read.data.theme}
        site={read.data.site}
        onClose={onClose}
      />
    );
  }

  return (
    <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent className={{ dialog: 'sm:max-w-md' }}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Import from a website</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Reads the site’s colors, type and corners. Its text, images and font
            files are not copied.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <form
            id={formId}
            aria-label='Import from a website'
            onSubmit={(event) => {
              event.preventDefault();
              // The dialog is drawn inside the theme's own form.
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <form.Field name='address'>
              {(field) => (
                <Field className='gap-1'>
                  <FieldLabel htmlFor={addressId}>Website address</FieldLabel>
                  <Input
                    id={addressId}
                    inputMode='url'
                    autoComplete='url'
                    autoFocus
                    required
                    maxLength={2048}
                    placeholder='acme.com'
                    aria-describedby={helpId}
                    aria-invalid={read.isError}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <div id={helpId}>
                    {read.isError ? (
                      <FieldError errors={[read.error]} />
                    ) : (
                      <FieldDescription>
                        Only one page is read, so pick one that shows the design
                        well.
                      </FieldDescription>
                    )}
                  </div>
                </Field>
              )}
            </form.Field>
          </form>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <ResponsiveDialogClose asChild>
            <Button type='button' variant='outline' className='cursor-pointer'>
              Cancel
            </Button>
          </ResponsiveDialogClose>
          <Button
            type='submit'
            form={formId}
            disabled={read.isPending}
            className='cursor-pointer'
          >
            {read.isPending && <Spinner />}
            Read website
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
