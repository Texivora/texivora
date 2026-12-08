import { useForm, useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useBlocker } from '@tanstack/react-router';
import {
  type PageDocument,
  type PageNode,
  pageDocument,
  pageName,
} from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import {
  Eye,
  LayoutTemplate,
  MousePointer2,
  PanelRight,
  Save,
  Type,
} from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { getPage, savePage } from '../../../../../server/functions';
import {
  addElement,
  moveElement,
  pageQueryOptions,
  pagesQueryOptions,
  removeElement,
} from '../../-utils/pages';
import { PageCanvas } from './canvas';
import { ElementInspector } from './inspector';

const formSchema = z.object({ name: pageName, document: pageDocument });

export function PageEditorForm({
  initialPage,
  selectedId,
  preview,
  inspector,
  onSelect,
  onPreview,
  onInspector,
}: {
  initialPage: Awaited<ReturnType<typeof getPage>>;
  selectedId?: string | undefined;
  preview: boolean;
  inspector: boolean;
  onSelect: (id: string) => void;
  onPreview: () => void;
  onInspector: () => void;
}) {
  const queryClient = useQueryClient();
  const [revision, setRevision] = useState(initialPage.revision);
  const [error, setError] = useState('');
  const [reloading, setReloading] = useState(false);
  const form = useForm({
    defaultValues: { name: initialPage.name, document: initialPage.document },
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const saved = await savePage({
          data: {
            projectId: initialPage.applicationId,
            pageId: initialPage.id,
            expectedRevision: revision,
            ...value,
          },
        });
        setRevision(saved.revision);
        form.reset({ name: saved.name, document: saved.document });
        queryClient.setQueryData(
          pageQueryOptions(saved.applicationId, saved.id).queryKey,
          saved,
        );
        await queryClient.invalidateQueries({
          queryKey: pagesQueryOptions(saved.applicationId).queryKey,
        });
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to save this page. Try again.',
        );
      }
    },
  });
  const document = useStore(form.store, (state) => state.values.document);
  const dirty = useStore(form.store, (state) => !state.isDefaultValue);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const disabled = submitting || reloading;
  const selected =
    document.nodes.find((node) => node.id === selectedId) ??
    document.nodes.find((node) => node.parentId === null)!;
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty &&
      (current.pathname.split('/settings')[0] !==
        next.pathname.split('/settings')[0] ||
        ('panel' in next.search && next.search.panel === 'type') ||
        ('confirmType' in next.search && !!next.search.confirmType)),
    enableBeforeUnload: dirty,
    withResolver: true,
  });

  function update(value: PageDocument) {
    const parsed = pageDocument.safeParse(value);

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'This page is invalid.');

      return false;
    }

    setError('');
    form.setFieldValue('document', parsed.data);

    return true;
  }

  function add(type: PageNode['type']) {
    const result = addElement(document, selected, type);

    if (update(result.document)) {
      onSelect(result.id);
    }
  }

  async function reload() {
    setReloading(true);

    try {
      const saved = await getPage({
        data: { projectId: initialPage.applicationId, pageId: initialPage.id },
      });
      setRevision(saved.revision);
      form.reset({ name: saved.name, document: saved.document });
      queryClient.setQueryData(
        pageQueryOptions(saved.applicationId, saved.id).queryKey,
        saved,
      );
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to reload this page.',
      );
    } finally {
      setReloading(false);
    }
  }

  return (
    <>
      <form
        aria-label='Page editor'
        className='flex h-full min-h-0 flex-col'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        <div className='flex shrink-0 flex-wrap items-center gap-2 border-b bg-card p-3'>
          <form.Field name='name'>
            {(field) => (
              <Field className='mr-auto w-40 gap-1'>
                <FieldLabel htmlFor='page-name' className='sr-only'>
                  Page name
                </FieldLabel>
                <Input
                  id='page-name'
                  disabled={disabled}
                  value={field.state.value}
                  maxLength={100}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          {!preview && (
            <div
              className='flex items-center gap-1'
              role='group'
              aria-label='Add elements'
            >
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={disabled || document.nodes.length >= 100}
                className='cursor-pointer'
                onClick={() => add('container')}
              >
                <LayoutTemplate />
                Container
              </Button>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={disabled || document.nodes.length >= 100}
                className='cursor-pointer'
                onClick={() => add('text')}
              >
                <Type />
                Text
              </Button>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={disabled || document.nodes.length >= 100}
                className='cursor-pointer'
                onClick={() => add('button')}
              >
                <MousePointer2 />
                Button
              </Button>
            </div>
          )}
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label={preview ? 'Edit page' : 'Preview page'}
            aria-pressed={preview}
            className='cursor-pointer'
            onClick={onPreview}
          >
            <Eye />
          </Button>
          {!preview && (
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              aria-label='Toggle inspector'
              aria-pressed={inspector}
              className='cursor-pointer'
              onClick={onInspector}
            >
              <PanelRight />
            </Button>
          )}
          <span role='status' className='text-xs text-muted-foreground'>
            {submitting ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}
          </span>
          <Button
            type='submit'
            size='sm'
            disabled={disabled || !dirty}
            className='cursor-pointer'
          >
            <Save />
            Save page
          </Button>
        </div>
        {error && (
          <Alert variant='destructive' className='shrink-0 rounded-none'>
            <AlertDescription>
              {error} <span>Reloading replaces your unsaved changes.</span>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={disabled}
                className='cursor-pointer'
                onClick={() => void reload()}
              >
                Reload saved page
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <div
          className={cn(
            'min-h-0 flex-1 overflow-auto',
            inspector &&
              !preview &&
              'grid grid-rows-[minmax(18rem,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-1',
          )}
        >
          <div className='min-h-0 min-w-0 overflow-auto'>
            <PageCanvas
              document={document}
              selectedId={selected.id}
              preview={preview}
              onSelect={disabled ? () => undefined : onSelect}
            />
          </div>
          {inspector && !preview && (
            <ElementInspector
              node={selected}
              disabled={disabled}
              onChange={(node) =>
                update({
                  ...document,
                  nodes: document.nodes.map((item) =>
                    item.id === node.id ? node : item,
                  ),
                })
              }
              onMove={(direction) =>
                update(moveElement(document, selected, direction))
              }
              onRemove={() => {
                update(removeElement(document, selected.id));
                onSelect(selected.parentId ?? 'root');
              }}
            />
          )}
        </div>
      </form>
      <AlertDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) {
            blocker.reset?.();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved page changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your saved page will stay unchanged. Discard this draft to
              continue, or stay and save it first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className='cursor-pointer'
              onClick={() => blocker.reset?.()}
            >
              Stay
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={disabled}
              className='cursor-pointer'
              onClick={() => {
                form.reset();
                blocker.proceed?.();
              }}
            >
              Discard and continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
