import { useRouter } from '@tanstack/react-router';
import { maximumPageNodes } from '@texivora/kernel';
import { useStudioTabs } from '../../../../-components/tabs/state';
import { useProjectPermission } from '../../../-hooks/project-access';
import { canCombine } from '../../../-utils/shapes';
import { splitSearch } from '../../../-utils/split';
import { CanvasBoundary } from '../canvas/boundary';
import { PageCanvas } from '../canvas/surface';
import { EditorToolbar } from '../toolbar';
import { EditorViews } from '../views';
import { InspectorWidget } from '../widget';
import { inspectorControls } from './controls';
import { useEditor } from './editor';
import { ElementProps } from './element-props';

export type CanvasMode = 'page' | 'overview' | 'split';

/** The canvas with its tools, and the quick inspector while it is alone. */
export function EditorCanvas({
  mode,
  zoom,
  inspector,
  elementPanel,
  onElementPanel,
  onMode,
  onZoom,
  onFocusPage,
  onPreview,
  onToggleInspector,
  onQuickInspector,
}: {
  mode: CanvasMode;
  zoom: number | undefined;
  inspector: 'open' | 'closed' | 'floating';
  /** The panel open on the selected element, such as its props. */
  elementPanel: string | undefined;
  onElementPanel: (panel: string | undefined) => void;
  onMode: (mode: 'page' | 'overview') => void;
  onZoom: (zoom: number | undefined) => void;
  onFocusPage: (id: string, node?: string) => void;
  onPreview: () => void;
  onToggleInspector: () => void;
  onQuickInspector: (open: boolean) => void;
}) {
  const canEditData = useProjectPermission('editor.editData');
  const editor = useEditor();
  const {
    initialPage,
    kind,
    preview,
    document,
    surfaceRef,
    tool,
    setTool,
    sizes,
    state: { formId, disabled },
    copy,
    edits,
    selection,
    actions,
    limits,
    placement,
    onSelection,
  } = editor;
  const router = useRouter();
  const tabs = useStudioTabs();
  const controls = inspectorControls(editor);
  const isComponent = kind === 'component';
  const hasProps = isComponent || copy.design.component !== undefined;

  /** Opens the page a link leads to, in this pane, so a split stays. */
  function follow(pageId: string) {
    const { href } = router.buildLocation({
      to: '/projects/$projectId/apps/$partId/pages/$pageId',
      params: {
        projectId: initialPage.applicationId,
        partId: initialPage.partId,
        pageId,
      },
      search: (previous) => ({
        ...splitSearch.parse(previous),
        view: 'preview',
      }),
    });

    void tabs.navigate(href);
  }

  return (
    <CanvasBoundary
      document={document}
      scope={formId}
      onChangeDocument={(next) => edits.update(next)}
    >
      <EditorViews
        partId={initialPage.partId}
        pageId={initialPage.id}
        mode={mode}
        zoom={zoom}
        previewSize={preview && !isComponent ? sizes.size : undefined}
        onFocusPage={onFocusPage}
        onMode={onMode}
        onZoom={onZoom}
        tool={tool}
      >
        <PageCanvas
          document={document}
          openCopy={copy.open?.copy}
          elementPanel={elementPanel}
          onElementPanel={onElementPanel}
          propsEditor={
            hasProps ? (
              <>
                {elementPanel === 'props' && !preview && (
                  <ElementProps onClose={() => onElementPanel(undefined)} />
                )}
              </>
            ) : undefined
          }
          contextMenu={mode !== 'overview'}
          scope={formId}
          surfaceRef={surfaceRef}
          selectedId={selection.selected.id}
          selectedIds={selection.ids}
          onSelection={onSelection}
          onAction={actions.run}
          onChangeDocument={(next) => edits.update(next)}
          preview={preview || disabled}
          tool={tool}
          onCreate={placement.draw}
          onDropImages={
            document.nodes.length < 100
              ? (drop, images) => void placement.dropImages(drop, images)
              : undefined
          }
          onDropVariable={placement.dropVariable}
          onDropCollection={
            isComponent || !canEditData
              ? undefined
              : (drop, id) => void placement.dropCollection(drop, id)
          }
          isLimited={(id, group) => limits.isLimited(edits.source, id, group)}
          onChange={controls.onChange}
          onSelect={disabled ? () => undefined : selection.select}
          onFollow={follow}
        />
      </EditorViews>
      <EditorToolbar
        onImage={placement.placeImage}
        onIcon={placement.placeIcon}
        onComponent={placement.placeComponent}
        onPluginElement={placement.placePluginElement}
        onCollection={
          isComponent || !canEditData
            ? undefined
            : (collection) => void placement.placeCollection(collection)
        }
        isDisabled={disabled || document.nodes.length >= maximumPageNodes}
        preview={preview}
        tool={tool}
        onTool={setTool}
        onPreview={onPreview}
        onInspector={onToggleInspector}
      />
      {!preview && inspector !== 'open' && (
        <InspectorWidget
          {...controls}
          selectionCount={selection.ids.length}
          combinable={canCombine(document, selection.ids)}
          open={inspector === 'floating'}
          onOpenChange={onQuickInspector}
          onExpand={onToggleInspector}
        />
      )}
    </CanvasBoundary>
  );
}
