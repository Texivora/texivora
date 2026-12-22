import {
  type ComponentProp,
  componentKey,
  componentName,
  maximumPageNodes,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@texivora/ui/components/breadcrumb';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { GripVertical, Plus, X } from 'lucide-react';
import {
  type DragEvent,
  type ReactNode,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { bindingSlots, slotKinds } from '../../../-utils/component-props';
import { ElementBarContext } from '../bar-button';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { PropDetails } from './prop-details';

/** Edits a component's props in the selected element's action bar. */
export function PropsEditor({
  node,
  onClose,
  editingCopy = false,
  componentName: componentLabel,
  renderCopyValue,
  copyId,
}: {
  node: PageNode;
  onClose: () => void;
  editingCopy?: boolean;
  componentName: string;
  renderCopyValue?: (prop: ComponentProp) => ReactNode;
  copyId?: string | undefined;
}) {
  const design = useComponentDesign();
  const source = usePageSource();
  const bar = use(ElementBarContext);
  const dragging = useRef<string | undefined>(undefined);
  const dragPopover = useRef<HTMLElement | null>(null);

  function startDrag(event: DragEvent<HTMLElement>, prop: ComponentProp) {
    // The layer drag backend cancels native drags for unregistered MIME types.
    event.stopPropagation();
    dragging.current = prop.id;
    event.dataTransfer.setData('application/x-texivora-prop', prop.id);
    event.dataTransfer.effectAllowed = 'copy';
    const popover = event.currentTarget.closest<HTMLElement>(
      '[data-radix-popper-content-wrapper]',
    );
    dragPopover.current = popover;

    // Keep the source mounted for native drag and clear the component below it.
    if (popover) {
      popover.style.pointerEvents = 'none';
    }

    requestAnimationFrame(() => {
      if (popover && dragPopover.current === popover && dragging.current) {
        popover.style.opacity = '0';
      }
    });
  }

  function stopDrag() {
    dragPopover.current?.style.removeProperty('opacity');
    dragPopover.current?.style.removeProperty('pointer-events');
    dragPopover.current = null;
    dragging.current = undefined;
  }

  function canvasTarget(event: globalThis.DragEvent) {
    if (!dragging.current || !(event.target instanceof Element)) {
      return;
    }

    const hit = dragPopover.current?.contains(event.target)
      ? document
          .elementsFromPoint(event.clientX, event.clientY)
          .find((element) => !dragPopover.current?.contains(element))
      : event.target;
    const canvas = hit?.closest<HTMLElement>('[data-page-surface]');
    const clicked = hit?.closest<HTMLElement>('[data-element-id]');

    if (
      canvas &&
      bar &&
      clicked &&
      canvas.dataset.canvasInstance === bar.instance &&
      (!copyId || clicked.dataset.elementId === copyId)
    ) {
      return clicked;
    }
  }

  const allowDrop = useEffectEvent((event: globalThis.DragEvent) => {
    if (canvasTarget(event)) {
      event.preventDefault();
      event.stopPropagation();

      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    }
  });

  const drop = useEffectEvent((event: globalThis.DragEvent) => {
    const clicked = canvasTarget(event);
    const prop = design?.props.find((item) => item.id === dragging.current);

    if (
      !clicked ||
      !prop ||
      !source ||
      event.dataTransfer?.getData('application/x-texivora-prop') !== prop.id
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    stopDrag();
    const latest = source.latest();
    const root = latest.document.nodes.find((item) => item.parentId === null);
    const elements = copyId
      ? [...clicked.querySelectorAll<HTMLElement>('[data-prop-target]')]
          .reverse()
          .filter((item) => {
            const box = item.getBoundingClientRect();

            return (
              box.width > 0 &&
              box.height > 0 &&
              event.clientX >= box.left &&
              event.clientX <= box.right &&
              event.clientY >= box.top &&
              event.clientY <= box.bottom
            );
          })
      : [];
    elements.push(clicked);

    for (const element of elements) {
      let id = element.dataset.propTarget;

      if (copyId) {
        if (id !== copyId && !id?.startsWith(`${copyId}-`)) {
          continue;
        }

        id = id === copyId ? root?.id : id?.slice(copyId.length + 1);
      }

      const target = latest.document.nodes.find((item) => item.id === id);

      if (
        target?.type === 'rectangle' &&
        !target.isGroup &&
        !target.operation &&
        !target.text &&
        (!prop.kind || prop.kind === 'text') &&
        latest.document.nodes.length < maximumPageNodes
      ) {
        const content =
          element.querySelector<HTMLElement>(':scope > [data-prop-content]') ??
          element;
        const box = content.getBoundingClientRect();
        const scale = box.width / content.offsetWidth || 1;
        const x = Math.max(
          0,
          (event.clientX - box.left) / scale + content.scrollLeft,
        );
        const y = Math.max(
          0,
          (event.clientY - box.top) / scale + content.scrollTop,
        );

        latest.commit({
          ...latest.document,
          nodes: [
            ...latest.document.nodes,
            {
              id: crypto.randomUUID(),
              parentId: target.id,
              type: 'text',
              name: prop.name,
              text: '',
              variant: 'paragraph',
              bind: { text: prop.id },
              ...placedGeometry({
                x,
                y,
                width: Math.min(160, Math.max(1, content.clientWidth - x)),
                height: 24,
              }),
              height: { mode: 'hug' },
            },
          ],
        });

        return;
      }

      const slot =
        target &&
        bindingSlots(target).find(
          (field) => !prop.kind || slotKinds[field] === prop.kind,
        );

      if (target && slot) {
        latest.commit({
          ...latest.document,
          nodes: latest.document.nodes.map((item) =>
            item.id === target.id
              ? { ...item, bind: { ...item.bind, [slot]: prop.id } }
              : item,
          ),
        });

        return;
      }
    }
  });

  useEffect(() => {
    document.addEventListener('dragenter', allowDrop, true);
    document.addEventListener('dragover', allowDrop, true);
    document.addEventListener('drop', drop, true);

    return () => {
      document.removeEventListener('dragenter', allowDrop, true);
      document.removeEventListener('dragover', allowDrop, true);
      document.removeEventListener('drop', drop, true);
    };
  }, []);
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
    setSelected(made.id);
  }

  return (
    <div className='grid min-h-0 gap-2'>
      <div className='sticky top-0 z-10 flex items-center justify-between border-b bg-background px-3 py-2'>
        <Breadcrumb aria-label='Component props navigation' className='min-w-0'>
          <BreadcrumbList className='gap-1 text-xs sm:gap-1'>
            <BreadcrumbItem>
              {prop ? (
                <BreadcrumbLink asChild>
                  <Button
                    type='button'
                    variant='link'
                    className='h-auto p-0 text-xs'
                    onClick={() => setSelected(undefined)}
                  >
                    {componentLabel}
                  </Button>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>{componentLabel} props</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {prop && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{prop.name}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>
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
      {!prop && (
        <section aria-label='Component props' className='flex flex-col p-3'>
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
              return (
                <Button
                  key={item.id}
                  type='button'
                  variant={selected === item.id ? 'secondary' : 'ghost'}
                  size='sm'
                  className='w-full cursor-grab justify-start text-xs active:cursor-grabbing'
                  draggable
                  onDragStart={(event) => startDrag(event, item)}
                  onDragEnd={stopDrag}
                  onClick={() => setSelected(item.id)}
                >
                  <GripVertical
                    aria-hidden
                    className='size-3.5 shrink-0 text-muted-foreground'
                  />
                  <span className='truncate'>{item.name}</span>
                </Button>
              );
            })}
            {creating && (
              <div className='mt-2 grid gap-2 border-t pt-2'>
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
      )}
      {prop && (
        <>
          <div
            role='group'
            aria-label={`Drag ${prop.name} onto the canvas`}
            className='mx-3 flex h-8 cursor-grab items-center gap-2 rounded-md bg-muted px-2 text-xs active:cursor-grabbing'
            draggable
            onDragStart={(event) => startDrag(event, prop)}
            onDragEnd={stopDrag}
          >
            <GripVertical
              aria-hidden
              className='size-3.5 text-muted-foreground'
            />
            {prop.name}
          </div>
          {renderCopyValue?.(prop)}
          <PropDetails
            key={prop.id}
            prop={prop}
            node={node}
            editingCopy={editingCopy}
          />
        </>
      )}
    </div>
  );
}
