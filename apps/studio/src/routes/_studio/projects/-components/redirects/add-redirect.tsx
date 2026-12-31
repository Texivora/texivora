import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SiteRedirect } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { useId } from 'react';
import { saveRedirect } from '../../../../../server/functions';
import { useSiteApp } from '../../-hooks/site-app';
import { redirectsKey } from '../../-utils/redirects';

const addresses = [
  { name: 'source', label: 'Old address', placeholder: '/blog/hello' },
  { name: 'target', label: 'New address', placeholder: '/posts/hello' },
] as const;

/** Adds a redirect to a site. The server says when it can't be one. */
export function AddRedirect() {
  const id = useId();
  const { projectId, partId } = useSiteApp();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (redirect: SiteRedirect) =>
      saveRedirect({ data: { projectId, partId, ...redirect } }),
    onSuccess: async () => {
      form.reset();
      await queryClient.invalidateQueries({
        queryKey: redirectsKey(projectId, partId),
      });
    },
  });
  const form = useForm({
    defaultValues: { source: '', target: '' },
    onSubmit: ({ value }) => save.mutate(value),
  });

  return (
    <form
      className='@container space-y-1'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className='flex flex-col gap-2 @md:flex-row @md:items-end'>
        {addresses.map(({ name, label, placeholder }) => (
          <form.Field key={name} name={name}>
            {(field) => (
              <Field className='gap-1' data-invalid={save.isError}>
                <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
                <Input
                  id={`${id}-${name}`}
                  placeholder={placeholder}
                  autoCapitalize='none'
                  autoComplete='off'
                  spellCheck={false}
                  aria-invalid={save.isError}
                  value={field.state.value}
                  onChange={(event) => {
                    save.reset();
                    field.handleChange(event.target.value);
                  }}
                />
              </Field>
            )}
          </form.Field>
        ))}
        <form.Subscribe
          selector={({ values }) =>
            !!values.source.trim() && !!values.target.trim()
          }
        >
          {(filled) => (
            <Button
              type='submit'
              variant='outline'
              disabled={save.isPending || !filled}
              className='cursor-pointer'
            >
              {save.isPending && <Spinner />}
              Add redirect
            </Button>
          )}
        </form.Subscribe>
      </div>
      {save.isError && <FieldError>{save.error.message}</FieldError>}
    </form>
  );
}
