import type { PageDocument, PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import type { CSSProperties } from 'react';
import { useElementDrag } from './drag';
import { contentHeight, cssLength } from './geometry';
import type { CanvasDraft } from './gestures';
import { ResizeHandles } from './handles';

export function CanvasElement(props: {
  node: PageNode;
  model: PageDocument;
  selectedId: string;
  preview: boolean;
  interactive?: boolean;
  tool: 'select' | PageNode['type'];
  draft: CanvasDraft | null;
  scope: string;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string, additive?: boolean) => void;
  selectedIds: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeNodes?: ((nodes: PageNode[]) => void) | undefined;
  onFollow?: ((pageId: string) => void) | undefined;
}) {
  const { node, model, selectedId, preview, tool, draft, onSelect } = props;
  const { sourceRef, targetRef, dragging, over } = useElementDrag({
    ...props,
    enabled: !preview && tool === 'select' && !draft,
  });
  const isRoot = node.parentId === null;
  const parent = model.nodes.find((item) => item.id === node.parentId);
  const free = parent?.type === 'rectangle' && parent.layout === 'free';
  const box = draft?.id === node.id && !draft.creating ? draft.box : null;
  const style: CSSProperties = {
    position: isRoot ? 'relative' : free ? 'absolute' : 'relative',
    flexShrink: 0,
    left: free ? (box?.x ?? node.x) : undefined,
    top: free ? (box?.y ?? node.y) : undefined,
    width: box
      ? `${box.width}px`
      : isRoot && node.width.unit === '%'
        ? `${12 * node.width.value}px`
        : cssLength(node.width),
    height:
      isRoot && node.type === 'rectangle' && node.sizing === 'content'
        ? `${contentHeight(model, node.id)}px`
        : box
          ? `${box.height}px`
          : isRoot && node.height.unit === '%'
            ? `${8 * node.height.value}px`
            : cssLength(node.height),
    backgroundColor: node.appearance?.fill,
    color: node.appearance?.color,
    borderColor: node.appearance?.borderColor,
    borderWidth: node.appearance?.borderWidth,
    borderStyle: node.appearance?.borderWidth ? 'solid' : undefined,
    borderRadius: node.type === 'circle' ? undefined : node.appearance?.radius,
    opacity: node.appearance?.opacity,
    fontFamily: node.appearance?.fontFamily,
    fontSize:
      node.appearance?.fontSize ??
      (node.type === 'text' && node.variant === 'heading' ? 32 : undefined),
    fontWeight:
      node.appearance?.fontWeight ??
      (node.type === 'text' && node.variant === 'heading' ? 600 : undefined),
    lineHeight: node.appearance?.lineHeight,
    textAlign: node.appearance?.textAlign,
  };
  const selected =
    !preview &&
    (props.selectedIds.includes(node.id) ||
      (props.selectedIds.length === 0 && selectedId === node.id));

  return (
    <div
      ref={sourceRef}
      data-element-id={node.id}
      data-element-type={node.type}
      data-element-group={
        node.type === 'rectangle' && node.isGroup ? true : undefined
      }
      id={`element-${node.id}`}
      data-selected={selected ? true : undefined}
      style={style}
      tabIndex={preview ? undefined : 0}
      role={preview ? undefined : 'group'}
      aria-label={isRoot ? 'Page bounds' : `${node.type} element`}
      onClick={(event) => {
        if (!preview) {
          event.stopPropagation();
          onSelect(node.id, event.shiftKey || event.ctrlKey || event.metaKey);
        }
      }}
      onKeyDown={(event) => {
        if (
          !preview &&
          event.target === event.currentTarget &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          event.preventDefault();
          onSelect(node.id, event.shiftKey || event.ctrlKey || event.metaKey);
        }
      }}
      className={cn(
        'box-border',
        isRoot
          ? 'bg-background shadow-sm'
          : node.type === 'text'
            ? 'bg-transparent'
            : 'bg-slate-200',
        node.type === 'circle' && 'rounded-full',
        !preview && (tool === 'select' ? 'cursor-move' : 'cursor-crosshair'),
        !preview && 'outline outline-1 outline-border',
        selected && 'outline-2 outline-primary',
        dragging && 'opacity-30',
        over && 'ring-2 ring-primary',
      )}
    >
      {node.type === 'rectangle' ? (
        <div
          ref={targetRef}
          data-node-children={node.id}
          className={cn(
            'relative h-full w-full',
            node.layout !== 'free' && 'flex',
            node.layout === 'vertical' && 'flex-col',
            node.layout === 'horizontal' && 'flex-row',
          )}
          style={{ gap: cssLength(node.gap), padding: cssLength(node.padding) }}
        >
          {node.text && (
            <span className='pointer-events-none whitespace-pre-wrap'>
              {node.text}
            </span>
          )}
          {model.nodes
            .filter((item) => item.parentId === node.id)
            .map((child) => (
              <CanvasElement key={child.id} {...props} node={child} />
            ))}
          {draft?.creating && draft.parentId === node.id && (
            <div
              data-drawing-preview
              className={cn(
                'pointer-events-none absolute border-2 border-primary bg-primary/15',
                tool === 'circle' && 'rounded-full',
              )}
              style={{
                left: draft.box.x,
                top: draft.box.y,
                width: draft.box.width,
                height: draft.box.height,
              }}
            />
          )}
        </div>
      ) : (
        node.type === 'text' &&
        (node.variant === 'heading' ? (
          <h2
            style={{
              fontSize: 'inherit',
              fontWeight: 'inherit',
              lineHeight: 'inherit',
            }}
            className='pointer-events-none whitespace-pre-wrap break-words'
          >
            {node.text}
          </h2>
        ) : (
          <p className='pointer-events-none whitespace-pre-wrap break-words'>
            {node.text}
          </p>
        ))
      )}
      {preview &&
        props.interactive !== false &&
        node.action &&
        (node.action.type === 'url' ? (
          <a
            href={node.action.url}
            className='absolute inset-0 cursor-pointer'
            aria-label={
              node.name ??
              ((node.type !== 'circle' ? node.text : '') || 'Open link')
            }
          />
        ) : (
          <Button
            variant='ghost'
            type='button'
            className='absolute inset-0 h-full w-full cursor-pointer bg-transparent p-0 hover:bg-transparent'
            aria-label={node.name ?? 'Open page'}
            onClick={(event) => {
              event.stopPropagation();
              props.onFollow?.(
                node.action!.type === 'page' ? node.action!.pageId : '',
              );
            }}
          />
        ))}
      {selected &&
        !isRoot &&
        tool === 'select' &&
        props.selectedIds.length <= 1 && <ResizeHandles />}
    </div>
  );
}
