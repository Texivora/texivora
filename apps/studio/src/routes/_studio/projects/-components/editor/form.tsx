import { useForm, useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useBlocker } from '@tanstack/react-router';
import {
  type PageDocument,
  type PageNode,
  pageDocument,
  pageName,
  positionedPageDocument,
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
import { Sidebar, SidebarProvider } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import { PanelRightClose, Save } from 'lucide-react';
import { type ComponentProps, useContext, useState } from 'react';
import { DndProvider } from 'react-dnd';
import { MultiBackend } from 'react-dnd-multi-backend';
import { createPortal } from 'react-dom';
import { z } from 'zod';
import { getPage, savePage } from '../../../../../server/functions';
import {
  addElement,
  moveElement,
  pageQueryOptions,
  pagesQueryOptions,
  removeElement,
} from '../../-utils/pages';
import { canvasBackends } from './canvas/backends';
import { CanvasDragPreview } from './canvas/preview';
import { PageCanvas } from './canvas/surface';
import { EditorHeaderContext } from './header';
import { ElementInspector } from './inspector';
import { EditorToolbar } from './toolbar';
import { EditorViews } from './views';
import { InspectorWidget } from './widget';

const formSchema = z.object({
  name: pageName,
  document: positionedPageDocument,
});

export function PageEditorForm({
  initialPage,
  selectedId,
  preview,
  inspector,
  onSelect,
  onPreview,
  onInspector,
  onQuickInspector,
  canvasMode,
  openPages,
  zoom,
  onCanvasMode,
  onOpenPages,
  onZoom,
}: {
  initialPage: Awaited<ReturnType<typeof getPage>>;
  selectedId?: string | undefined;
  preview: boolean;
  inspector: 'open' | 'closed' | 'floating';
  canvasMode: 'page' | 'overview' | 'split';
  openPages: string[];
  zoom: number;
  onCanvasMode: (mode: 'page' | 'overview' | 'split') => void;
  onOpenPages: (pages: string[]) => void;
  onZoom: (zoom: number) => void;
  onSelect: (id: string) => void;
  onPreview: () => void;
  onInspector: () => void;
  onQuickInspector: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const header = useContext(EditorHeaderContext);
  const formId = `page-editor-${initialPage.id}`;
  const [tool, setTool] = useState<'select' | PageNode['type']>('select');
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

  function add(
    parentId: string,
    type: PageNode['type'],
    box: { x: number; y: number; width: number; height: number },
  ) {
    const result = addElement(document, parentId, type, box);

    if (update(result.document)) {
      setTool('select');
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

  const controls = {
    node: selected,
    disabled,
    onChange: (node) =>
      update({
        ...document,
        nodes: document.nodes.map((item) =>
          item.id === node.id ? node : item,
        ),
      }),
    onMove: (direction) => update(moveElement(document, selected, direction)),
    onRemove: () => {
      if (update(removeElement(document, selected.id))) {
        onSelect(selected.parentId ?? 'root');
      }
    },
  } satisfies ComponentProps<typeof ElementInspector>;

  return (
    <DndProvider backend={MultiBackend} options={canvasBackends}>
      <CanvasDragPreview />
      <form
        id={formId}
        aria-label='Page editor'
        className='flex h-full min-h-0 flex-col'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        {header.leading &&
          createPortal(
            <form.Field name='name'>
              {(field) => (
                <Field className='min-w-0 max-w-48 gap-0'>
                  <FieldLabel htmlFor='page-name' className='sr-only'>
                    Page name
                  </FieldLabel>
                  <Input
                    form={formId}
                    id='page-name'
                    disabled={disabled}
                    value={field.state.value}
                    maxLength={100}
                    className='h-8 min-w-0 border-transparent bg-transparent px-2 text-sm font-medium shadow-none hover:bg-muted/60 focus-visible:bg-background'
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={field.handleBlur}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>,
            header.leading,
          )}
        {header.trailing &&
          createPortal(
            <>
              <span
                role='status'
                className='sr-only text-xs whitespace-nowrap text-muted-foreground sm:not-sr-only'
              >
                {submitting ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}
              </span>
              <Button
                form={formId}
                type='submit'
                size='sm'
                aria-label='Save page'
                disabled={disabled || !dirty}
                className='cursor-pointer px-2 sm:px-3'
              >
                <Save />
                <span className='hidden sm:inline'>Save</span>
              </Button>
            </>,
            header.trailing,
          )}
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
        <SidebarProvider
          keyboardShortcut={false}
          open={inspector === 'open'}
          className={cn(
            'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-auto',
            inspector === 'open' &&
              !preview &&
              'grid-rows-[minmax(18rem,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_17rem] lg:grid-rows-1',
          )}
        >
          <div className='relative min-h-0 min-w-0 overflow-hidden'>
            <EditorViews
              projectId={initialPage.applicationId}
              pageId={initialPage.id}
              mode={canvasMode}
              openPages={openPages}
              zoom={zoom}
              onMode={onCanvasMode}
              onPages={onOpenPages}
              onZoom={onZoom}
            >
              <PageCanvas
                document={document}
                scope={formId}
                selectedId={selected.id}
                preview={preview || disabled}
                tool={tool}
                onCreate={add}
                onChange={(node) => controls.onChange(node)}
                onSelect={disabled ? () => undefined : onSelect}
              />
            </EditorViews>
            <EditorToolbar
              disabled={disabled}
              full={document.nodes.length >= 100}
              preview={preview}
              inspector={inspector === 'open'}
              tool={tool}
              onTool={setTool}
              onPreview={onPreview}
              onInspector={onInspector}
            />
            {!preview && inspector !== 'open' && (
              <InspectorWidget
                {...controls}
                open={inspector === 'floating'}
                onOpenChange={onQuickInspector}
                onExpand={onInspector}
              />
            )}
          </div>
          {inspector === 'open' && !preview && (
            <Sidebar
              side='right'
              collapsible='none'
              className='min-h-0 w-full bg-card lg:w-68'
            >
              <ElementInspector {...controls} className='h-full'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-xs'
                  aria-label='Collapse inspector'
                  title='Collapse inspector'
                  className='cursor-pointer'
                  onClick={onInspector}
                >
                  <PanelRightClose />
                </Button>
              </ElementInspector>
            </Sidebar>
          )}
        </SidebarProvider>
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
    </DndProvider>
  );
}
