import type { PageDocument, PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { ChevronDown, ChevronRight, EyeOff, Layers } from 'lucide-react';
import { useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { iconTitle } from '../../-utils/icon-names';
import { canCombine, shapeLabels } from '../../-utils/shapes';
import { CanvasMenu, type SelectionAction } from './canvas/menu';
import { nodeIcon } from './node-icons';

const layerType = 'texivora-layer';

export function EditorLayers(props: {
  document: PageDocument;
  selectedIds: string[];
  onSelect: (id: string, additive?: boolean) => void;
  onAction: (action: SelectionAction) => void;
  onChange: (node: PageNode) => void;
  onReorder: (
    id: string,
    target: string,
    placement: 'before' | 'after' | 'inside',
  ) => void;
}) {
  const root = props.document.nodes.find((node) => node.parentId === null)!;

  return (
    <section aria-label='Layers' className='my-3 min-w-0'>
      <h2 className='mb-2 flex items-center gap-2 text-xs font-semibold'>
        <Layers className='size-3.5' />
        Layers
      </h2>
      <div role='tree' aria-label='Page layers' aria-multiselectable='true'>
        {props.document.nodes
          .filter((node) => node.parentId === root.id)
          .toReversed()
          .map((node) => (
            <LayerRow key={node.id} {...props} node={node} depth={0} />
          ))}
        {props.document.nodes.length === 1 && (
          <p className='py-3 text-xs text-muted-foreground'>
            Draw an element to start.
          </p>
        )}
      </div>
    </section>
  );
}

function LayerRow({
  node,
  depth,
  ...props
}: Parameters<typeof EditorLayers>[0] & { node: PageNode; depth: number }) {
  const [expanded, setExpanded] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const children = props.document.nodes
    .filter((item) => item.parentId === node.id)
    .toReversed();
  const Icon = nodeIcon(node);
  const label =
    node.name ??
    (node.type === 'rectangle' && node.operation
      ? shapeLabels[node.operation]
      : node.type === 'rectangle' && node.isGroup
        ? 'Group'
        : node.type === 'text'
          ? node.text.slice(0, 30) || 'Text'
          : node.type === 'image'
            ? node.alt.slice(0, 30) || 'Image'
            : node.type === 'icon'
              ? node.label.slice(0, 30) || iconTitle(node.icon.name)
              : node.type);
  const [{ dragging }, drag] = useDrag(
    () => ({
      type: layerType,
      item: { id: node.id },
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [node.id],
  );
  const [{ over }, drop] = useDrop(
    () => ({
      accept: layerType,
      canDrop: (item: { id: string }) => item.id !== node.id,
      drop: (item, monitor) => {
        if (monitor.didDrop()) {
          return;
        }

        const point = monitor.getClientOffset();
        const element = window.document.querySelector<HTMLElement>(
          `[data-layer-id="${node.id}"]`,
        );

        if (point && element) {
          const bounds = element.getBoundingClientRect();
          props.onReorder(
            item.id,
            node.id,
            node.type === 'rectangle' && point.x > bounds.right - 32
              ? 'inside'
              : point.y < bounds.top + bounds.height / 2
                ? 'after'
                : 'before',
          );
        }

        return { reordered: true };
      },
      collect: (monitor) => ({
        over: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [node, props.onReorder],
  );

  return (
    <div
      role='treeitem'
      aria-selected={props.selectedIds.includes(node.id)}
      aria-expanded={children.length ? expanded : undefined}
      aria-label={label}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            ref={(element) => {
              drag(drop(element));
            }}
            data-layer-id={node.id}
            onContextMenu={() => {
              if (!props.selectedIds.includes(node.id)) {
                props.onSelect(node.id);
              }
            }}
            className={cn(
              'flex h-8 cursor-pointer items-center gap-1 rounded-md text-xs',
              props.selectedIds.includes(node.id) &&
                'bg-primary/10 text-primary',
              dragging && 'opacity-40',
              // Hidden in the size class the canvas shows.
              node.hidden && !dragging && 'text-muted-foreground opacity-60',
              over && 'ring-2 ring-primary',
            )}
            style={{ paddingLeft: depth * 12 }}
          >
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              className='size-5 shrink-0 cursor-pointer'
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
              disabled={!children.length}
              onClick={() => setExpanded(!expanded)}
            >
              {children.length ? (
                expanded ? (
                  <ChevronDown />
                ) : (
                  <ChevronRight />
                )
              ) : (
                <span />
              )}
            </Button>
            <Icon className='size-3.5 shrink-0' />
            {renaming ? (
              <Input
                autoFocus
                aria-label='Rename layer'
                defaultValue={node.name ?? label}
                className='h-6 min-w-0 px-1 text-xs'
                maxLength={100}
                onBlur={(event) => {
                  const name = event.target.value.trim();

                  if (name) {
                    props.onChange({ ...node, name });
                  }

                  setRenaming(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur();
                  }

                  if (event.key === 'Escape') {
                    setRenaming(false);
                  }
                }}
              />
            ) : (
              <Button
                variant='ghost'
                size='sm'
                type='button'
                className='min-w-0 flex-1 cursor-pointer justify-start truncate px-1 py-2 text-left text-xs font-normal capitalize'
                onDoubleClick={() => setRenaming(true)}
                onClick={(event) =>
                  props.onSelect(
                    node.id,
                    event.ctrlKey || event.metaKey || event.shiftKey,
                  )
                }
              >
                {label}
              </Button>
            )}
            {node.hidden && (
              <EyeOff aria-label='Hidden' className='mr-1 size-3.5 shrink-0' />
            )}
          </div>
        </ContextMenuTrigger>
        <CanvasMenu
          count={props.selectedIds.length}
          combinable={canCombine(props.document, props.selectedIds)}
          disabled={false}
          onAction={props.onAction}
        />
      </ContextMenu>
      {expanded && children.length > 0 && (
        <div role='group'>
          {children.map((child) => (
            <LayerRow
              key={child.id}
              {...props}
              node={child}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
