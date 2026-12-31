import { adapts } from '@texivora/kernel';
import { SidebarProvider } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import {
  type ComponentProps,
  type CSSProperties,
  startTransition,
  useOptimistic,
  useState,
} from 'react';
import { useNarrowPane } from '../../-hooks/narrow-pane';
import { useQueryDock } from '../../-hooks/query-dock';
import type { EditorPage } from '../../-utils/components';
import { EditorWorkbench } from '../query/workbench';
import { CanvasDragPreview } from './canvas/preview';
import { SizeClassCanvasTheme } from './canvas/theme';
import { type CanvasMode, EditorCanvas } from './form/canvas';
import { DeleteDialog } from './form/delete-dialog';
import { DiscardDialog } from './form/discard-dialog';
import { DockPanel } from './form/dock-panel';
import { PageEditorContext, usePageEditor } from './form/editor';
import { EditorHeader } from './form/header';
import { InspectorArea } from './form/inspector-area';
import { InspectorColumn } from './form/inspector-column';
import { EditorNotices } from './form/notices';
import { EditorProviders } from './form/providers';
import type { EditedKind } from './form/values';
import { PageSourceContext } from './states/source';

/** Edits a page, or a component's main design. */
export function PageEditorForm({
  initialPage,
  kind = 'page',
  preview,
  inspector,
  onSelect,
  onPreview,
  onInspector,
  onQuickInspector,
  canvasMode,
  zoom,
  onCanvasMode,
  onZoom,
  onFocusPage,
  onSelection,
}: {
  initialPage: EditorPage;
  kind?: EditedKind;
  preview: boolean;
  inspector: 'open' | 'closed' | 'floating';
  canvasMode: CanvasMode;
  zoom?: number | undefined;
  onFocusPage: (id: string, node?: string) => void;
  onSelection: (ids: string[]) => void;
  onCanvasMode: (mode: 'page' | 'overview') => void;
  onZoom: (zoom: number | undefined) => void;
  onSelect: (id: string) => void;
  onPreview: () => void;
  onInspector: (next?: 'open' | 'closed') => Promise<void>;
  onQuickInspector: (open: boolean) => void;
}) {
  const editor = usePageEditor({
    initialPage,
    kind,
    preview,
    onSelect,
    onSelection,
  });
  const { sizes, edits, state, copy } = editor;
  const [visibleInspector, setVisibleInspector] = useOptimistic(inspector);
  const [elementPanel, setElementPanel] = useState<string>();
  const [layout, setLayout] = useState<HTMLDivElement | null>(null);
  const narrow = useNarrowPane(layout);
  const dock = useQueryDock();
  const inspectorOpen = visibleInspector === 'open' && !preview;
  // Stacked under the canvas, a docked query and the inspector take turns.
  const tabbed = narrow && dock.open && inspectorOpen;
  const showsProps =
    elementPanel === 'props' &&
    !preview &&
    (kind === 'component' || copy.design.component !== undefined);

  function toggleInspector() {
    const next = visibleInspector === 'open' ? 'closed' : 'open';
    startTransition(async () => {
      setVisibleInspector(next);
      await onInspector(next);
    });
  }

  function submit(
    event: Parameters<NonNullable<ComponentProps<'form'>['onSubmit']>>[0],
  ) {
    event.preventDefault();
    event.stopPropagation();

    // A query's own buttons sit inside this form but never save the page.
    if (
      event.nativeEvent instanceof SubmitEvent &&
      event.nativeEvent.submitter?.closest('[data-query-workbench]')
    ) {
      return;
    }

    void editor.save();
  }

  return (
    <PageEditorContext value={editor}>
      <CanvasDragPreview />
      <form
        id={state.formId}
        aria-label='Page editor'
        data-editor-page={initialPage.id}
        className='flex h-full min-h-0 flex-col'
        onSubmit={submit}
      >
        <EditorHeader onFocusPage={onFocusPage} />
        <EditorNotices />
        <SizeClassCanvasTheme
          size={sizes.size}
          adapting={adapts(edits.source, sizes.size, sizes.base)}
        >
          <EditorProviders>
            <SidebarProvider
              ref={setLayout}
              keyboardShortcut={false}
              open={visibleInspector === 'open'}
              // Phones and tablets stack the inspector under the canvas; wide
              // screens animate it in as a side column.
              className={cn(
                'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden pane-wide:grid-cols-[minmax(0,1fr)_var(--inspector-width)] pane-wide:transition-[grid-template-columns] pane-wide:duration-150 pane-wide:ease-out motion-reduce:transition-none',
                inspectorOpen &&
                  'pane-narrow:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]',
              )}
              style={
                {
                  '--inspector-width': inspectorOpen ? '17rem' : '0rem',
                } as CSSProperties
              }
            >
              {/* States and loaders change the saved page directly. */}
              <PageSourceContext
                value={{
                  document: edits.source,
                  commit: edits.commit,
                  latest: edits.latest,
                }}
              >
                <EditorWorkbench docked={!tabbed} panel={<DockPanel />}>
                  <EditorCanvas
                    mode={canvasMode}
                    zoom={zoom}
                    inspector={visibleInspector}
                    elementPanel={elementPanel}
                    onElementPanel={setElementPanel}
                    onMode={onCanvasMode}
                    onZoom={onZoom}
                    onFocusPage={onFocusPage}
                    onPreview={onPreview}
                    onToggleInspector={toggleInspector}
                    onQuickInspector={onQuickInspector}
                  />
                </EditorWorkbench>
              </PageSourceContext>
              <InspectorArea
                open={inspectorOpen}
                tabbed={tabbed}
                showsProps={showsProps}
              >
                <InspectorColumn onCollapse={toggleInspector} />
              </InspectorArea>
            </SidebarProvider>
          </EditorProviders>
        </SizeClassCanvasTheme>
      </form>
      <DeleteDialog />
      <DiscardDialog />
    </PageEditorContext>
  );
}
