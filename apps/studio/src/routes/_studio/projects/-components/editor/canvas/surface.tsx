import type { PageDocument, PageNode } from '@texivora/kernel';
import {
  ContextMenu,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { cn } from '@texivora/ui/lib/utils';
import { CanvasElement } from './element';
import type { drawBox } from './geometry';
import { useCanvasGestures } from './gestures';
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
}: {
  document: PageDocument;
  selectedId: string;
  preview: boolean;
  onSelect: (id: string, additive?: boolean) => void;
  selectedIds?: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeNodes?: ((nodes: PageNode[]) => void) | undefined;
  onAction?: ((action: SelectionAction) => void) | undefined;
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

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild disabled={preview}>
        <div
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
          onClickCapture={consumeClick}
          onPointerDown={begin}
          onPointerMove={moving}
          onPointerUp={finish}
          onPointerCancel={cancel}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              cancel();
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
            tool={tool}
            draft={draft}
            scope={scope}
            onChange={onChange}
            onSelect={onSelect}
          />
        </div>
      </ContextMenuTrigger>
      {!preview && onAction && (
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
