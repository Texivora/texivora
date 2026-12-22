import {
  type ComponentProp,
  componentKey,
  componentName,
  type PageNode,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Popover, PopoverTitle } from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import {
  Braces,
  Eye,
  GripVertical,
  PanelRightOpen,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { showsProp } from '../../../-utils/component-props';
import { withoutProp } from '../../../-utils/text-template';
import { BarButton, BarPopoverContent } from '../bar-button';
import { useTokenViews } from '../canvas/token-view';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { PropDetails } from './prop-details';
import { usePropDrag } from './prop-drag';
import { usePropPlacement } from './prop-placement';

/**
 * Lists a component's props in the selected element's action bar. A prop is
 * dragged onto the component, and its settings open in a popover beside.
 */
export function PropsEditor({
  node,
  onClose,
  editingCopy = false,
  componentName: componentLabel,
  renderCopyValue,
  copyId,
  onPlaced,
}: {
  node: PageNode;
  onClose: () => void;
  editingCopy?: boolean;
  componentName: string;
  renderCopyValue?: (prop: ComponentProp) => ReactNode;
  copyId?: string | undefined;
  /** Hears which element of the design shows a prop that was dropped. */
  onPlaced: (id: string) => void;
}) {
  const design = useComponentDesign();
  const source = usePageSource();
  const { viewOf, setView } = useTokenViews();
  const panel = useRef<HTMLDivElement>(null);
  const { canPlace, place } = usePropPlacement(copyId);
  const { dragHandlers, preview } = usePropDrag({
    canDrop: canPlace,
    onDrop: (prop, point) => {
      const placed = place(prop, point);

      if (placed) {
        onPlaced(placed);
      }
    },
  });
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  if (!design) {
    return null;
  }

  const prop = design.props.find((item) => item.id === selected);
  const validName = componentName.safeParse(name);
  const unique = !design.props.some(
    (item) => componentKey(item.name) === componentKey(name),
  );

  function remove(id: string) {
    const latest = source?.latest();

    if (!design || !latest) {
      return;
    }

    const { document } = latest;
    const bound = document.nodes.some(
      (item) =>
        Object.values(item.bind ?? {}).includes(id) ||
        showsProp(item, 'text', id),
    );
    const next = {
      ...document,
      nodes: document.nodes.map((item) => ({
        ...withoutProp(item, id),
        bind: Object.fromEntries(
          Object.entries(item.bind ?? {}).filter(([, prop]) => prop !== id),
        ),
      })),
    };

    if (!bound || latest.commit(next)) {
      design.setProps(design.props.filter((item) => item.id !== id));
    }
  }

  function create() {
    if (!design || !validName.success || !unique || design.props.length >= 40) {
      return;
    }

    const made = {
      id: crypto.randomUUID(),
      name: validName.data,
      default: null,
    };
    design.setProps([...design.props, made]);
    setName('');
    setCreating(false);
  }

  return (
    <div ref={panel} className='grid min-h-0'>
      <div className='sticky top-0 z-10 flex items-center justify-between border-b bg-background px-3 py-2'>
        <h2 className='truncate text-xs font-semibold'>
          {componentLabel} props
        </h2>
        <div className='flex shrink-0 gap-0.5'>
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
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label='Close props'
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
      </div>
      <section aria-label='Component props' className='p-2'>
        {design.props.length === 0 && !creating && (
          <div className='flex flex-col items-center gap-2 py-3 text-center text-xs text-muted-foreground'>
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
        {design.props.map((item) => (
          <div
            key={item.id}
            className={cn(
              'group flex items-center gap-0.5 rounded-md pr-1 focus-within:bg-muted hover:bg-muted',
              selected === item.id && 'bg-muted',
            )}
          >
            <Button
              type='button'
              variant='ghost'
              size='sm'
              title='Drag onto the component'
              className='min-w-0 flex-1 cursor-grab touch-none justify-start px-1.5 text-xs select-none hover:bg-transparent active:cursor-grabbing'
              onClick={() => setSelected(item.id)}
              {...dragHandlers(item)}
            >
              <GripVertical
                aria-hidden
                className='size-3.5 shrink-0 text-muted-foreground'
              />
              <span className='truncate'>{item.name}</span>
            </Button>
            <div
              className={cn(
                'flex shrink-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100',
                selected === item.id && 'opacity-100',
              )}
            >
              <BarButton
                label={
                  viewOf({ prop: item.id }) === 'name'
                    ? `Show a sample for ${item.name}`
                    : `Show the name of ${item.name}`
                }
                onClick={() =>
                  setView(
                    { prop: item.id },
                    viewOf({ prop: item.id }) === 'name' ? 'sample' : 'name',
                  )
                }
              >
                {viewOf({ prop: item.id }) === 'name' ? <Eye /> : <Braces />}
              </BarButton>
              <BarButton
                label={`Edit ${item.name}`}
                onClick={() => setSelected(item.id)}
              >
                <PanelRightOpen />
              </BarButton>
              <BarButton
                label={`Delete ${item.name}`}
                className='hover:text-destructive'
                onClick={() => remove(item.id)}
              >
                <Trash2 />
              </BarButton>
            </div>
          </div>
        ))}
        {creating && (
          <div className='grid gap-2 p-1'>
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
      </section>
      {preview}
      <Popover
        open={prop !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(undefined);
          }
        }}
      >
        <BarPopoverContent beside={panel} className='w-64 gap-0 p-0'>
          {prop && (
            <>
              <div className='flex items-center justify-between border-b px-3 py-2'>
                <PopoverTitle className='truncate text-xs'>
                  {prop.name}
                </PopoverTitle>
                <Button
                  type='button'
                  size='icon-xs'
                  variant='ghost'
                  aria-label={`Close ${prop.name}`}
                  onClick={() => setSelected(undefined)}
                >
                  <X />
                </Button>
              </div>
              <PropDetails
                key={prop.id}
                prop={prop}
                node={node}
                editingCopy={editingCopy}
              >
                {renderCopyValue?.(prop)}
              </PropDetails>
            </>
          )}
        </BarPopoverContent>
      </Popover>
    </div>
  );
}
