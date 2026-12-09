import type { PageDocument, PageNode } from '@texivora/kernel';
import {
  ContextMenu,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { cn } from '@texivora/ui/lib/utils';
import { type Ref, useId } from 'react';
import { CanvasElement } from './element';
import type { drawBox } from './geometry';
import { useCanvasGestures } from './gestures';
import { useMarquee } from './marquee';
import { CanvasMenu, type SelectionAction } from './menu';

export function PageCanvas({
  document: model,
  selectedId,
  preview,
  onSelect,
  tool = 'select',
  onCreate,
  onChange,
  label = 'Page canvas',
  scope = 'page',
  selectedIds = [],
  onSelection,
  onChangeNodes,
  onAction,
  onFollow,
  contextMenu = true,
  interactive = true,
  surfaceRef,
}: {
  document: PageDocument;
  selectedId: string;
  preview: boolean;
  onSelect: (id: string, additive?: boolean) => void;
  selectedIds?: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeNodes?: ((nodes: PageNode[]) => void) | undefined;
  onAction?: ((action: SelectionAction) => void) | undefined;
  onFollow?: ((pageId: string) => void) | undefined;
  contextMenu?: boolean;
  interactive?: boolean;
  /** The surface element, for measuring this canvas's layers. */
  surfaceRef?: Ref<HTMLDivElement>;
  tool?: 'select' | PageNode['type'];
  scope?: string;
  onCreate?: (
    parentId: string,
    type: PageNode['type'],
    box: ReturnType<typeof drawBox>,
  ) => void;
  onChange?: (node: PageNode) => void;
  label?: string;
}) {
  const { draft, begin, moving, finish, cancel, consumeClick } =
    useCanvasGestures({
      model,
      preview,
      tool,
      onCreate,
      onChange,
      onSelect,
    });
  const root = model.nodes.find((node) => node.parentId === null)!;
  const instance = useId();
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
          onContextMenuCapture={(event) => {
            if (!preview && event.target instanceof HTMLElement) {
              const id =
                event.target.closest<HTMLElement>('[data-element-id]')?.dataset
                  .elementId;

              if (id && !selectedIds.includes(id)) {
                onSelect(id);
              }
            }
          }}
          aria-label={label}
          tabIndex={preview ? undefined : 0}
          data-page-surface
          className={cn(
            'relative w-max touch-none select-none',
            tool !== 'select' && !preview && 'cursor-crosshair',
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
        >
          <CanvasElement
            node={root}
            model={model}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onSelection={onSelection}
            onChangeNodes={onChangeNodes}
            preview={preview}
            interactive={interactive}
            tool={tool}
            draft={draft}
            scope={`${scope}:${instance}`}
            onChange={onChange}
            onFollow={onFollow}
            onSelect={onSelect}
          />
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
          disabled={preview}
          onAction={onAction}
        />
      )}
    </ContextMenu>
  );
}
