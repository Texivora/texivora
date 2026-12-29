import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { adapts, pageDocument, pageFrames } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import type { getPage } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { usePageSession } from '../../../-utils/studio-session';
import {
  pageHistory,
  recordChange,
  setPageHistory,
} from '../../-utils/history';
import { addElement, type CanvasTool } from '../../-utils/layers';
import { pageFormValues, pageQueryOptions } from '../../-utils/pages';
import { fitCombinedShapes, resizeCombinedShape } from '../../-utils/shapes';
import { editInSizeClass } from '../../-utils/size-overrides';
import { useSizePreview } from './canvas/size';
import { PageCanvas } from './canvas/surface';
import { SizeClassCanvasTheme } from './canvas/theme';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function CompanionBoard({
  partId,
  pageId,
  name,
  onFocus,
  showTitle = true,
  tool = 'select',
  editable = false,
  contextMenu = true,
  focusOnClick = false,
}: {
  partId: string;
  pageId: string;
  name: string;
  showTitle?: boolean;
  onFocus: (node?: string) => void;
  tool?: CanvasTool;
  editable?: boolean;
  contextMenu?: boolean;
  /** Whether one click focuses the page, as two clicks always do. */
  focusOnClick?: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const query = useQuery({
    ...pageQueryOptions(projectId, partId, pageId),
    // It can have changed elsewhere while it was shown before.
    refetchOnMount: ({ state }) => state.isInvalidated,
  });

  function focusElement(target: EventTarget) {
    onFocus(
      target instanceof HTMLElement
        ? target.closest<HTMLElement>('[data-element-id]')?.dataset.elementId
        : undefined,
    );
  }

  return (
    <section aria-label={`Page board ${name}`} className='w-max'>
      {showTitle && (
        <Button
          type='button'
          variant='link'
          size='sm'
          className='mb-2 cursor-pointer px-0'
          onClick={() => onFocus()}
        >
          Edit {name}
        </Button>
      )}
      {query.data ? (
        // Pointer shortcuts to focus the page; keyboards use the pane's
        // Focus button or the page's Edit link.
        // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: see above.
        <div
          onClick={
            focusOnClick ? (event) => focusElement(event.target) : undefined
          }
          onDoubleClick={(event) => focusElement(event.target)}
        >
          <CompanionEditor
            key={pageId}
            initialPage={query.data}
            tool={tool}
            editable={editable}
            contextMenu={contextMenu}
            // Clicking a page's background focuses it but keeps its selection.
            onFocus={(node) => onFocus(node === 'root' ? undefined : node)}
            label={`Preview ${name}`}
          />
        </div>
      ) : query.isError ? (
        <div className='p-6 text-sm'>
          This page could not be loaded. {query.error.message}{' '}
          <Button
            type='button'
            variant='link'
            className='cursor-pointer'
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <BoardSkeleton partId={partId} />
      )}
    </section>
  );
}

// The frames that new pages start with, which most keep.
const boardFrames = {
  compact: pageFrames.phone,
  medium: pageFrames.tablet,
  expanded: pageFrames.desktop,
};

/** A page that is not here yet, as large as it most likely is. */
function BoardSkeleton({ partId }: { partId: string }) {
  const { projectId } = projectRoute.useParams();
  const { size } = useSizePreview(projectId, partId);

  return (
    <Skeleton
      role='status'
      aria-label='Loading page'
      className='rounded-none'
      style={boardFrames[size]}
    />
  );
}

function CompanionEditor({
  initialPage,
  tool,
  editable,
  contextMenu,
  onFocus,
  label,
}: {
  initialPage: Awaited<ReturnType<typeof getPage>>;
  tool: CanvasTool;
  editable: boolean;
  contextMenu: boolean;
  onFocus: (node?: string) => void;
  label: string;
}) {
  const tabs = useStudioTabs();
  const key = `${initialPage.applicationId}/${initialPage.id}`;
  // The page's draft is read as it changes, so this board follows edits
  // made to the same page in another pane.
  const draft = usePageSession(
    initialPage.applicationId,
    initialPage.id,
    'draft',
  );
  const saved = pageFormValues(initialPage);
  // Drafts from before page details existed lack them.
  const baseline = { ...saved, ...draft?.baseline };
  const revision = draft?.revision ?? initialPage.revision;
  const values = { ...baseline, ...draft?.values };
  const source = values.document;
  const sizes = useSizePreview(initialPage.applicationId, initialPage.partId);
  // The page as the chosen size class shows it; edits write back to source.
  const document = sizes.preview(source);

  function update(next: typeof document, selected?: string) {
    const written = editInSizeClass(
      source,
      document,
      fitCombinedShapes(next),
      sizes.size,
      sizes.base,
      sizes.theme,
    );
    const parsed = written.document
      ? pageDocument.safeParse(written.document)
      : undefined;

    if (parsed?.success) {
      // Edits here can be undone once this page is the one being edited.
      setPageHistory(
        key,
        recordChange(pageHistory(key), {
          page: { document: source, props: [] },
        }),
      );
      tabs.setDraft(key, {
        values: { ...values, document: parsed.data },
        baseline,
        revision,
        selection: selected ? [selected] : [],
      });
      onFocus(selected);
    }
  }

  return (
    <SizeClassCanvasTheme
      size={sizes.size}
      adapting={adapts(source, sizes.size, sizes.base)}
    >
      <PageCanvas
        document={document}
        selectedId=''
        preview={!editable}
        interactive={false}
        tool={tool}
        contextMenu={contextMenu}
        onSelect={(id) => onFocus(id)}
        label={label}
        scope={`page-editor-${initialPage.id}`}
        dataPage={{ id: initialPage.id, partId: initialPage.partId }}
        onCreate={(parentId, type, box, index) => {
          const result = addElement(document, parentId, type, box, index);
          update(result.document, result.id);

          return result.id;
        }}
        onChange={(node) =>
          update(resizeCombinedShape(document, node), node.id)
        }
        onChangeDocument={(next, focusId) => update(next, focusId)}
      />
    </SizeClassCanvasTheme>
  );
}
