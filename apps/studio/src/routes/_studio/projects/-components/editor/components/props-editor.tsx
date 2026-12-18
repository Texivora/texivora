import {
  type ComponentProp,
  componentKey,
  componentName,
  type PageNode,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react';
import { Eye, Link2, Plus, SlidersHorizontal, Type, X } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { type BindingSlot, newProp } from '../../../-utils/component-props';
import { BarButton } from '../bar-button';
import { useCanvasViewport } from '../canvas/overlay';
import { useComponentDesign } from './design';
import { PropDetails } from './prop-details';

type PanelNode = Node<{ content: ReactNode; direction: Position }, 'panel'>;

function PropPanel({ data }: NodeProps<PanelNode>) {
  return (
    <div className='nodrag nopan nowheel w-full rounded-lg border bg-popover text-popover-foreground shadow-md'>
      <Handle
        type='target'
        position={
          data.direction === Position.Right ? Position.Left : Position.Top
        }
        className='pointer-events-none opacity-0'
      />
      {data.content}
      <Handle
        type='source'
        position={data.direction}
        className='pointer-events-none opacity-0'
      />
    </div>
  );
}

const nodeTypes = { panel: PropPanel };
const propIcons = { text: Type, link: Link2, visibility: Eye };
const propSlots = {
  text: 'text',
  link: 'link',
  visibility: 'visible',
} as const;

/** A prop library and a connected editor, laid out inside the visible canvas. */
export function PropsEditor({ node }: { node: PageNode }) {
  const design = useComponentDesign();
  const viewport = useCanvasViewport();
  const trigger = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ComponentProp['kind']>('text');

  if (!design) {
    return null;
  }

  const prop = design.props.find((item) => item.id === selected);
  const width = Math.max(
    240,
    Math.min(prop ? 628 : 280, (viewport?.clientWidth ?? 660) - 24),
  );
  const horizontal = width >= 600;
  const height = Math.max(
    180,
    Math.min(
      prop ? (horizontal ? 450 : 620) : 360,
      (viewport?.clientHeight ?? 660) - 24,
    ),
  );
  const anchor = {
    getBoundingClientRect: () => {
      const button = trigger.current?.getBoundingClientRect() ?? new DOMRect();
      const bounds = viewport?.getBoundingClientRect();

      if (!bounds) {
        return button;
      }

      const preferred =
        button.right + 8 + width <= bounds.right - 8
          ? button.right + 8
          : button.left - width - 8;
      const left = Math.max(
        bounds.left + 8,
        Math.min(preferred, bounds.right - width - 8),
      );
      const top = Math.max(
        bounds.top + 8,
        Math.min(button.top, bounds.bottom - height - 8),
      );

      return new DOMRect(left, top, 0, 0);
    },
  };
  const direction = horizontal ? Position.Right : Position.Bottom;
  const validName = componentName.safeParse(name);
  const unique = !design.props.some(
    (item) => componentKey(item.name) === componentKey(name),
  );
  const listHeight =
    prop && !horizontal
      ? Math.min(205, Math.max(90, height * 0.35))
      : height - 8;

  function create() {
    if (!design || !validName.success || !unique || design.props.length >= 40) {
      return;
    }

    const made = {
      ...newProp(design.props, node, propSlots[kind] satisfies BindingSlot),
      name: validName.data,
    };
    design.setProps([...design.props, made]);
    setName('');
    setCreating(false);
    setSelected(made.id);
  }

  const list = (
    <section
      aria-label='Component props'
      className='flex flex-col p-3'
      style={{ height: listHeight }}
    >
      <div className='mb-2 flex items-center justify-between'>
        <h2 className='text-xs font-semibold'>Props</h2>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label='Create prop'
          disabled={design.props.length >= 40}
          onClick={() => setCreating(true)}
        >
          <Plus />
        </Button>
      </div>
      <div className='min-h-0 flex-1 overflow-y-auto'>
        {design.props.length === 0 && !creating && (
          <div className='flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground'>
            <p>No props yet</p>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => setCreating(true)}
            >
              <Plus />
              Create a prop
            </Button>
          </div>
        )}
        {design.props.map((item) => {
          const Icon = propIcons[item.kind];

          return (
            <Button
              key={item.id}
              type='button'
              variant={selected === item.id ? 'secondary' : 'ghost'}
              size='sm'
              className='w-full justify-start text-xs'
              onClick={() => setSelected(item.id)}
            >
              <Icon className='size-3.5 shrink-0' />
              <span className='truncate'>{item.name}</span>
            </Button>
          );
        })}
        {creating && (
          <div className='mt-2 grid gap-2 border-t pt-2'>
            <Select
              value={kind}
              onValueChange={(value) => {
                if (
                  value === 'text' ||
                  value === 'link' ||
                  value === 'visibility'
                ) {
                  setKind(value);
                }
              }}
            >
              <SelectTrigger
                aria-label='Prop type'
                size='sm'
                className='w-full'
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='text'>Text</SelectItem>
                <SelectItem value='link'>Image or link</SelectItem>
                <SelectItem value='visibility'>Show/hide</SelectItem>
              </SelectContent>
            </Select>
            <Input
              autoFocus
              aria-label='New prop name'
              placeholder='Prop name'
              maxLength={40}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  create();
                }
              }}
            />
            {name && (!validName.success || !unique) && (
              <p role='alert' className='text-xs text-destructive'>
                {unique
                  ? 'Start with a letter; use letters, numbers, spaces, hyphens or underscores.'
                  : 'Choose a different prop name.'}
              </p>
            )}
            <div className='flex gap-1'>
              <Button
                type='button'
                size='sm'
                disabled={!validName.success || !unique}
                onClick={create}
              >
                Add prop
              </Button>
              <Button
                type='button'
                size='sm'
                variant='ghost'
                onClick={() => setCreating(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
  const nodes: PanelNode[] = [
    {
      id: 'props',
      type: 'panel',
      position: { x: 2, y: 2 },
      style: {
        width: prop && horizontal ? 280 : width - 4,
        pointerEvents: 'all',
      },
      data: { content: list, direction },
    },
  ];

  if (prop) {
    nodes.push({
      id: 'selected',
      type: 'panel',
      position: horizontal ? { x: 316, y: 2 } : { x: 2, y: listHeight + 20 },
      style: {
        width: horizontal ? width - 320 : width - 4,
        pointerEvents: 'all',
      },
      data: {
        direction,
        content: (
          <div
            style={{
              maxHeight: horizontal ? height - 8 : height - listHeight - 28,
            }}
            className='overflow-y-auto'
          >
            <div className='flex items-center justify-between px-3 pt-2'>
              <h3 className='text-xs font-semibold'>Edit prop</h3>
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label='Close prop editor'
                onClick={() => setSelected(undefined)}
              >
                <X />
              </Button>
            </div>
            <PropDetails key={prop.id} prop={prop} node={node} />
          </div>
        ),
      },
    });
  }

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) {
          setSelected(undefined);
          setCreating(false);
        }
      }}
    >
      <PopoverAnchor virtualRef={{ current: anchor }} />
      <PopoverTrigger asChild>
        <BarButton ref={trigger} label='Props' active={!!node.bind}>
          <SlidersHorizontal />
        </BarButton>
      </PopoverTrigger>
      <PopoverContent
        aria-label='Props'
        aria-labelledby={undefined}
        side='bottom'
        sideOffset={0}
        align='start'
        avoidCollisions={!viewport}
        updatePositionStrategy='always'
        collisionBoundary={viewport}
        collisionPadding={8}
        sticky='always'
        className='gap-0 overflow-hidden border-0 bg-transparent p-0 shadow-none'
        style={{ width, height }}
      >
        <ReactFlow<PanelNode>
          nodes={nodes}
          edges={
            prop
              ? [
                  {
                    id: 'selected',
                    source: 'props',
                    target: 'selected',
                    type: 'smoothstep',
                  },
                ]
              : []
          }
          nodeTypes={nodeTypes}
          viewport={{ x: 0, y: 0, zoom: 1 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        />
      </PopoverContent>
    </Popover>
  );
}
