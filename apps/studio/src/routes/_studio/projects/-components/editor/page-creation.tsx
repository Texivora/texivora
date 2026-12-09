import { useForm, useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { pageName } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { X } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { createPage } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { pagesQueryOptions } from '../../-utils/pages';

const schema = z.object({ name: pageName });

export function PageCreation({
  projectId,
  open,
}: {
  projectId: string;
  open: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const router = useRouter();
  const tabs = useStudioTabs();
  const canvasMode = useLocation({
    select: (location) => location.search.canvas,
  });
  const [error, setError] = useState('');

  function setCreating(open: boolean) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        panel: open ? 'new-page' : undefined,
      }),
    });
  }

  const form = useForm({
    defaultValues: { name: '' },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const page = await createPage({
          data: { projectId, name: value.name },
        });
        await queryClient.invalidateQueries({
          queryKey: pagesQueryOptions(projectId).queryKey,
        });
        form.reset();

        if (canvasMode === 'overview') {
          setCreating(false);

          return;
        }

        await tabs.navigate(
          router.buildLocation({
            to: '/projects/$projectId/pages/$pageId',
            params: { projectId, pageId: page.id },
            search: (previous) => ({
              ...previous,
              panel: undefined,
              node: undefined,
              selection: undefined,
              pages: [],
              canvas: canvasMode ?? 'page',
            }),
          }).href,
        );
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to create this page.',
        );
      }
    },
  });
  const pending = useStore(form.store, (state) => state.isSubmitting);

  return (
    <Dialog open={open} onOpenChange={setCreating}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New page</DialogTitle>
          <DialogDescription>Add a page to this project.</DialogDescription>
        </DialogHeader>

        <form
          className='mb-3 space-y-2'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name='name'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor='new-page-name' className='sr-only'>
                  New page name
                </FieldLabel>
                <Input
                  id='new-page-name'
                  disabled={pending}
                  autoFocus
                  placeholder='Page name'
                  value={field.state.value}
                  maxLength={100}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(pending) => (
              <div className='flex gap-1'>
                <Button
                  size='xs'
                  type='submit'
                  disabled={pending}
                  className='cursor-pointer'
                >
                  Create page
                </Button>
                <Button
                  variant='ghost'
                  type='button'
                  size='icon-xs'
                  disabled={pending}
                  aria-label='Cancel new page'
                  className='cursor-pointer'
                  onClick={() => {
                    form.reset();
                    setError('');
                  }}
                >
                  <X />
                </Button>
              </div>
            )}
          </form.Subscribe>
          {error && (
            <p role='alert' className='text-xs text-destructive'>
              {error}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
