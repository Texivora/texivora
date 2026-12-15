import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import {
  getRouteApi,
  useLocation,
  useNavigate,
  useRouter,
} from '@tanstack/react-router';
import { pageName } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { z } from 'zod';
import { useStudioTabs } from '../../../-components/tabs/state';
import { createPageMutationOptions } from '../../-utils/pages';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

type PageApp = { id: string; name: string };

const schema = z.object({ name: pageName });

/** Adds a page to one of the project's apps and opens it. */
export function PageCreation({ app, open }: { app: PageApp; open: boolean }) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const tabs = useStudioTabs();
  const canvasMode = useLocation({
    select: (location) => location.search.canvas,
  });
  const mutation = useMutation(createPageMutationOptions());

  function setCreating(open: boolean) {
    if (!open) {
      form.reset();
      mutation.reset();
    }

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
      const page = await mutation.mutateAsync({
        data: { projectId, partId: app.id, name: value.name },
      });
      form.reset();

      if (canvasMode === 'overview') {
        setCreating(false);

        return;
      }

      await tabs.navigate(
        router.buildLocation({
          to: '/projects/$projectId/apps/$partId/pages/$pageId',
          params: { projectId, partId: app.id, pageId: page.id },
          search: (previous) => ({
            ...previous,
            panel: undefined,
            canvas: canvasMode ?? 'page',
          }),
        }).href,
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={setCreating}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New page</DialogTitle>
          <DialogDescription>
            Add a page to {app.name}. It opens in the editor when it is created.
          </DialogDescription>
        </DialogHeader>
        <form
          className='space-y-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => undefined);
          }}
        >
          <form.Field name='name'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor='new-page-name'>Name</FieldLabel>
                <Input
                  id='new-page-name'
                  // The editor's own "Page name" field can sit behind the dialog.
                  aria-label='New page name'
                  autoFocus
                  placeholder='About'
                  value={field.state.value}
                  maxLength={100}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          {mutation.isError && (
            <p role='alert' className='text-sm text-destructive'>
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'Unable to create this page.'}
            </p>
          )}
          <DialogFooter>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <>
                  <DialogClose asChild>
                    <Button
                      type='button'
                      variant='outline'
                      disabled={pending}
                      className='cursor-pointer'
                    >
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button
                    type='submit'
                    disabled={pending}
                    className='cursor-pointer'
                  >
                    Create page
                  </Button>
                </>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
