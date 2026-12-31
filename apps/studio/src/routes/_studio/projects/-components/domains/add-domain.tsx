import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { useId } from 'react';
import { addDomain } from '../../../../../server/functions';
import { useSiteApp } from '../../-hooks/site-app';
import { domainsKey } from '../../-utils/domains';

/** Adds a domain to a site. The server says when it can't be one. */
export function AddDomain() {
  const id = useId();
  const { projectId, partId } = useSiteApp();
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: (domain: string) =>
      addDomain({ data: { projectId, partId, domain } }),
    onSuccess: async () => {
      form.reset();
      await queryClient.invalidateQueries({
        queryKey: domainsKey(projectId, partId),
      });
    },
  });
  const form = useForm({
    defaultValues: { domain: '' },
    onSubmit: ({ value }) => add.mutate(value.domain),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name='domain'>
        {(field) => (
          <Field className='gap-1' data-invalid={add.isError}>
            <FieldLabel htmlFor={id} className='sr-only'>
              Domain
            </FieldLabel>
            <div className='flex gap-2'>
              <Input
                id={id}
                placeholder='www.example.com'
                autoCapitalize='none'
                autoComplete='off'
                spellCheck={false}
                aria-invalid={add.isError}
                value={field.state.value}
                onChange={(event) => {
                  add.reset();
                  field.handleChange(event.target.value);
                }}
              />
              <Button
                type='submit'
                variant='outline'
                disabled={add.isPending || !field.state.value.trim()}
                className='cursor-pointer'
              >
                {add.isPending && <Spinner />}
                Add domain
              </Button>
            </div>
            {add.isError && <FieldError>{add.error.message}</FieldError>}
          </Field>
        )}
      </form.Field>
    </form>
  );
}
