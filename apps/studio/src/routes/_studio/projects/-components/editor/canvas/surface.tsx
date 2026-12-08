import type { PageDocument, PageNode } from '@texivora/kernel';
import { cn } from '@texivora/ui/lib/utils';
import { CanvasElement } from './element';
import type { drawBox } from './geometry';
import { useCanvasGestures } from './gestures';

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
}: {
  document: PageDocument;
  selectedId: string;
  preview: boolean;
  onSelect: (id: string) => void;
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
    <div
      aria-label={label}
      tabIndex={preview ? undefined : 0}
      data-page-surface
      className={cn(
        'relative w-max touch-none select-none p-6 pb-36',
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
        preview={preview}
        tool={tool}
        draft={draft}
        scope={scope}
        onChange={onChange}
        onSelect={onSelect}
      />
    </div>
  );
}
