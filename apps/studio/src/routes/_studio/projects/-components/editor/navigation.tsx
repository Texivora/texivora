import { useForm, useStore } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { pageName } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { createPage } from '../../../../../server/functions';
import { pagesQueryOptions } from '../../-utils/pages';

const schema = z.object({ name: pageName });

export function PageNavigation({
  projectId,
  preview = false,
}: {
  projectId: string;
  preview?: boolean;
}) {
  const pages = useQuery(pagesQueryOptions(projectId));
  const { pageId } = useParams({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { panel } = useSearch({ strict: false });
  const creating = !preview && panel === 'new-page';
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
        setCreating(false);
        form.reset();
        await navigate({
          to: '/projects/$projectId/pages/$pageId',
          params: { projectId, pageId: page.id },
          search: {},
        });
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
    <nav aria-label='Pages' className='mb-5'>
      <div className='mb-2 flex items-center justify-between'>
        <h2 className='text-xs font-semibold'>Pages</h2>
        <Button
          variant='ghost'
          size='icon-xs'
          aria-label='Add page'
          disabled={preview}
          className='cursor-pointer'
          onClick={() => setCreating(true)}
        >
          <Plus />
        </Button>
      </div>
      {creating && (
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
                    setCreating(false);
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
      )}
      <div className='sm:hidden'>
        <Select
          value={pageId}
          onValueChange={(id) =>
            void navigate({
              to: '/projects/$projectId/pages/$pageId',
              params: { projectId, pageId: id },
              search: {},
            })
          }
        >
          <SelectTrigger aria-label='Select page'>
            <SelectValue placeholder='Select page' />
          </SelectTrigger>
          <SelectContent>
            {pages.data?.map((page) => (
              <SelectItem key={page.id} value={page.id}>
                {page.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className='hidden sm:block'>
        {pages.isError ? (
          <Button
            variant='ghost'
            size='sm'
            className='cursor-pointer'
            onClick={() => void pages.refetch()}
          >
            Retry pages
          </Button>
        ) : (
          pages.data?.map((page) => (
            <ContextMenu key={page.id}>
              <ContextMenuTrigger asChild>
                <Button
                  variant={page.id === pageId ? 'secondary' : 'ghost'}
                  size='sm'
                  asChild
                  className='mb-1 w-full justify-start truncate'
                >
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{}}
                    aria-current={page.id === pageId ? 'page' : undefined}
                    className='cursor-pointer'
                  >
                    {page.name}
                  </Link>
                </Button>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem className='cursor-pointer' asChild>
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{}}
                  >
                    Edit page
                  </Link>
                </ContextMenuItem>
                <ContextMenuItem className='cursor-pointer' asChild>
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{ view: 'preview' }}
                  >
                    Preview page
                  </Link>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))
        )}
      </div>
    </nav>
  );
}
