import type {
  CopyNode,
  PageDocument,
  PageNode,
  PropertyGroup,
  ScopedPage,
} from '@texivora/kernel';
import {
  ContextMenu,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { cn } from '@texivora/ui/lib/utils';
import { type ReactNode, type Ref, use, useId, useRef, useState } from 'react';
import {
  type CanvasTool,
  type DrawnType,
  isFree,
} from '../../../-utils/layers';
import {
  canCombine,
  clickTarget,
  enterTarget,
  resizeCombinedShape,
  shapeOwner,
} from '../../../-utils/shapes';
import type { TemplateCaret } from '../../../-utils/text-template';
import { ElementActionBar } from '../action-bar';
import { TextCaretContext } from './caret';
import {
  type CanvasDrop,
  type DroppedImages,
  useContentDrop,
} from './content-drop';
import { useExpandedPage } from './copies';
import { CanvasDataProvider } from './data';
import { flowingBoxes } from './drag';
import { CanvasElement } from './element';
import { type drawBox, insertionIndex } from './geometry';
import { useCanvasGestures } from './gestures';
import { useMarquee } from './marquee';
import { CanvasMenu, type SelectionAction } from './menu';
import { themeVariables, useCanvasTheme } from './theme';
import { PreviewWindowContext } from './window';

export function PageCanvas({
  document: model,
  selectedId,
  preview,
  onSelect,
  tool = 'select',
  onCreate,
  onChange,
  onDropImages,
  onDropCollection,
  onDropVariable,
  label = 'Page canvas',
  scope = 'page',
  selectedIds = [],
  onSelection,
  onChangeDocument,
  onAction,
  onFollow,
  contextMenu = true,
  interactive = true,
  surfaceRef,
  dataPage,
  isLimited,
  propsEditor,
  elementPanel,
  onElementPanel,
  openCopy,
}: {
  document: PageDocument;
  propsEditor?: ReactNode;
  /** The panel open beside the selected element's action bar. */
  elementPanel?: string | undefined;
  onElementPanel?: ((panel: string | undefined) => void) | undefined;
  /** The copy whose elements are being edited, which keeps the action bar. */
  openCopy?: CopyNode | undefined;
  dataPage?: ScopedPage | undefined;
  /** Whether the words of an element cannot be edited. */
  isLimited?: ((id: string, group: PropertyGroup) => boolean) | undefined;
  selectedId: string;
  preview: boolean;
  onSelect: (id: string, additive?: boolean) => void;
  selectedIds?: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeDocument?:
    | ((document: PageDocument, focusId: string) => void)
    | undefined;
  onAction?: ((action: SelectionAction) => void) | undefined;
  onFollow?: ((pageId: string) => void) | undefined;
  contextMenu?: boolean;
  interactive?: boolean;
  /** The surface element, for measuring this canvas's layers. */
  surfaceRef?: Ref<HTMLDivElement>;
  tool?: CanvasTool;
  scope?: string;
  /** Adds an element and returns its ID, or undefined if it was refused. */
  onCreate?: (
    parentId: string,
    type: DrawnType,
    box: ReturnType<typeof drawBox>,
    /** Where it goes among a stack's flowing children. */
    index?: number,
  ) => string | undefined;
  onChange?: (node: PageNode) => void;
  /** Places image files or a library image dropped on the page. */
  onDropImages?:
    | ((drop: CanvasDrop, images: DroppedImages) => void)
    | undefined;
  onDropVariable?: ((targetId: string, variableId: string) => void) | undefined;
  onDropCollection?: ((drop: CanvasDrop, id: string) => void) | undefined;
  label?: string;
}) {
  const { draft, begin, moving, finish, cancel, consumeClick } =
    useCanvasGestures({
      model,
      preview,
      tool,
      onCreate,
      onChange,
      onSelect: choose,
    });
  const resizing =
    draft && !draft.creating
      ? model.nodes.find((node) => node.id === draft.id)
      : undefined;
  const displayed =
    resizing && draft && resizing.type === 'rectangle' && resizing.operation
      ? resizeCombinedShape(model, {
          ...resizing,
          width: { ...resizing.width, mode: 'fixed', value: draft.box.width },
          height: {
            ...resizing.height,
            mode: 'fixed',
            value: draft.box.height,
          },
        })
      : model;
  const root = displayed.nodes.find((node) => node.parentId === null)!;
  // Data and states reach into copies, whose contents the page lacks.
  const expanded = useExpandedPage(displayed);
  const instance = useId();
  const { theme, scheme } = useCanvasTheme();
  const previewed = use(PreviewWindowContext);
  const [editingId, setEditingId] = useState<string | null>(null);
  const caret = useRef<TemplateCaret | null>(null);
  // Whether the page itself was last clicked. With nothing chosen the page
  // is selected, but it gets the action bar only when clicked, so the bar
  // is not always on screen.
  const [pageChosen, setPageChosen] = useState(false);

  /** Selects an element, noting whether it was the page itself. */
  function choose(id: string, additive = false) {
    setPageChosen(id === root.id && !additive);
    onSelect(id, additive);
  }

  // One element chosen on its own gets the action bar.
  const single =
    selectedIds.length === 1 || (selectedIds.length === 0 && pageChosen)
      ? (selectedIds[0] ?? selectedId)
      : undefined;
  const acted =
    !preview && tool === 'select' && !draft && single
      ? (openCopy ?? model.nodes.find((node) => node.id === single))
      : undefined;
  const contentDrop = useContentDrop({
    model,
    enabled: !preview,
    onDropImages,
    onDropCollection,
    onDropVariable,
  });
  const marquee = useMarquee({
    enabled: !preview && tool === 'select',
    selectedIds,
    onSelection,
  });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={preview || !contextMenu}>
        <div
          ref={surfaceRef}
          data-canvas-instance={instance}
          onContextMenuCapture={(event) => {
            if (!preview && event.target instanceof HTMLElement) {
              const id =
                event.target.closest<HTMLElement>('[data-element-id]')?.dataset
                  .elementId;

              // Right-click selects what a click would.
              const target =
                id &&
                (event.ctrlKey || event.metaKey
                  ? id
                  : clickTarget(model, id, selectedIds));

              if (target && !selectedIds.includes(target)) {
                choose(target);
              }
            }
          }}
          aria-label={label}
          tabIndex={preview ? undefined : 0}
          data-page-surface
          data-image-drop={contentDrop.over ? '' : undefined}
          data-scheme={scheme}
          {...contentDrop.handlers}
          style={{
            ...themeVariables(theme, scheme),
            ...(previewed && { width: previewed.width }),
          }}
          className={cn(
            'relative',
            !previewed && 'w-max touch-none select-none',
            tool !== 'select' && !preview && 'cursor-crosshair',
            contentDrop.over &&
              'outline-2 outline-offset-8 outline-primary outline-dashed',
          )}
          onClickCapture={(event) => {
            marquee.consumeClick(event);
            consumeClick(event);
          }}
          onPointerDownCapture={marquee.begin}
          onPointerDown={begin}
          onPointerMove={(event) => {
            if (!marquee.move(event)) {
              moving(event);
            }
          }}
          onPointerUp={(event) => {
            if (!marquee.finish(event)) {
              finish(event);
            }
          }}
          onPointerCancel={() => {
            cancel();
            marquee.cancel();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              cancel();
              marquee.cancel();
            }
          }}
          // Double-click steps into groups, edits text in place, or adds text where it lands.
          onDoubleClick={(event) => {
            if (
              preview ||
              tool !== 'select' ||
              !(event.target instanceof HTMLElement)
            ) {
              return;
            }

            const element =
              event.target.closest<HTMLElement>('[data-element-id]');
            const node = model.nodes.find(
              (item) => item.id === element?.dataset.elementId,
            );

            // Double-clicking inside a group steps one level into it.
            const entered = node && enterTarget(model, node.id, selectedIds);

            if (entered) {
              choose(entered);

              return;
            }

            if (node?.type === 'text') {
              choose(node.id);

              // Its words can still be made links when only they have to stay.
              if (
                !isLimited?.(node.id, 'text') ||
                !isLimited(node.id, 'links')
              ) {
                setEditingId(node.id);
              }

              return;
            }

            // Double-clicking a combined shape picks the shape inside it
            // under the pointer, the topmost first.
            if (element && node?.type === 'rectangle' && node.operation) {
              const inside = [
                ...element.querySelectorAll<HTMLElement>(
                  `[data-node-children="${CSS.escape(node.id)}"] > [data-element-id]`,
                ),
              ]
                .reverse()
                .find((child) => {
                  const box = child.getBoundingClientRect();

                  return (
                    event.clientX >= box.left &&
                    event.clientX <= box.right &&
                    event.clientY >= box.top &&
                    event.clientY <= box.bottom
                  );
                });

              if (inside?.dataset.elementId) {
                choose(inside.dataset.elementId);
              }

              return;
            }

            if (node && shapeOwner(model, node.id)) {
              choose(node.id);

              return;
            }

            const container = element?.querySelector<HTMLElement>(
              `[data-node-children="${CSS.escape(node?.id ?? '')}"]`,
            );

            if (
              node?.type !== 'rectangle' ||
              node.isGroup ||
              !container ||
              !onCreate
            ) {
              return;
            }

            const bounds = container.getBoundingClientRect();
            const scale = bounds.width / container.offsetWidth || 1;
            const id = onCreate(
              node.id,
              'text',
              {
                x: Math.max(0, (event.clientX - bounds.left) / scale),
                y: Math.max(0, (event.clientY - bounds.top) / scale),
                width: 240,
                height: 64,
              },
              isFree(node)
                ? undefined
                : insertionIndex(
                    node.layout.direction === 'horizontal'
                      ? 'horizontal'
                      : 'vertical',
                    flowingBoxes(container, model, node.id, []),
                    { x: event.clientX, y: event.clientY },
                  ),
            );

            if (id) {
              setEditingId(id);
            }
          }}
        >
          <CanvasDataProvider
            document={expanded}
            page={dataPage}
            editing={!preview}
          >
            <TextCaretContext value={caret}>
              <CanvasElement
                node={root}
                model={displayed}
                selectedId={selectedId}
                selectedIds={selectedIds}
                onSelection={onSelection}
                onChangeDocument={onChangeDocument}
                preview={preview}
                interactive={interactive}
                tool={tool}
                draft={draft}
                scope={`${scope}:${instance}`}
                onChange={onChange}
                onFollow={onFollow}
                onSelect={choose}
                editingId={editingId}
                keepsWords={
                  editingId !== null && isLimited?.(editingId, 'text')
                }
                onEditDone={(node, next) => {
                  setEditingId(null);

                  if (JSON.stringify(next) !== JSON.stringify(node)) {
                    onChange?.(next);
                  }
                }}
              />
              {acted && onChange && (
                <ElementActionBar
                  node={acted}
                  inner={
                    openCopy && model.nodes.find((node) => node.id === single)
                  }
                  instance={instance}
                  propsEditor={propsEditor}
                  panel={elementPanel}
                  onPanel={onElementPanel}
                  anchor={{
                    getBoundingClientRect: () =>
                      globalThis.document
                        .querySelector(
                          `[data-canvas-instance="${CSS.escape(instance)}"] [data-element-id="${CSS.escape(acted.id)}"]`,
                        )
                        ?.getBoundingClientRect() ?? new DOMRect(),
                  }}
                  onChange={onChange}
                />
              )}
            </TextCaretContext>
          </CanvasDataProvider>
          {marquee.box && (
            <div
              data-selection-marquee
              className='pointer-events-none absolute border border-primary bg-primary/10'
              style={{
                left: marquee.box.x,
                top: marquee.box.y,
                width: marquee.box.width,
                height: marquee.box.height,
              }}
            />
          )}
        </div>
      </ContextMenuTrigger>
      {!preview && contextMenu && onAction && (
        <CanvasMenu
          count={
            selectedIds.filter((id) =>
              model.nodes.some(
                (node) => node.id === id && node.parentId !== null,
              ),
            ).length
          }
          combinable={canCombine(model, selectedIds)}
          disabled={preview}
          onAction={onAction}
        />
      )}
    </ContextMenu>
  );
}
