import {
  type ComponentProp,
  componentKey,
  componentName,
  componentProp,
  type PageNode,
  type PropValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import {
  type BindingSlot,
  bindingSlots,
  defaultBindingSlot,
  slotKinds,
} from '../../../-utils/component-props';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { PropInput } from './value-input';

const placementLabels = {
  text: 'Text',
  link: 'Image or link',
  visible: 'Visibility',
} as const;

/** Values and explicit render targets for one prop of the main design. */
export function PropDetails({
  prop,
  node,
  editingCopy = false,
  copyId,
}: {
  prop: ComponentProp;
  node: PageNode;
  editingCopy?: boolean;
  copyId?: string | undefined;
}) {
  const design = useComponentDesign();
  const source = usePageSource();
  const nameId = useId();
  const [name, setName] = useState(prop.name);
  const [placing, setPlacing] = useState(false);
  const placementButton = useRef<HTMLButtonElement>(null);

  const place = useEffectEvent((event: MouseEvent) => {
    const canvas =
      event.target instanceof Element
        ? event.target.closest('[data-page-surface]')
        : null;

    if (
      !canvas ||
      canvas.closest('form') !== placementButton.current?.closest('form') ||
      !source
    ) {
      return;
    }

    const clicked = (event.target as Element).closest<HTMLElement>(
      '[data-element-id]',
    );

    if (!clicked || (copyId && clicked.dataset.elementId !== copyId)) {
      return;
    }

    const design = source.latest().document;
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
      const id = element.dataset.propTarget;
      const targetId = copyId
        ? id === copyId
          ? design.nodes.find((item) => item.parentId === null)?.id
          : id?.startsWith(`${copyId}-`)
            ? id.slice(copyId.length + 1)
            : undefined
        : id;
      const candidate = design.nodes.find((item) => item.id === targetId);
      const slot =
        candidate &&
        bindingSlots(candidate).find(
          (field) => !prop.kind || slotKinds[field] === prop.kind,
        );

      if (candidate && slot) {
        event.preventDefault();
        event.stopPropagation();
        target(candidate.id, slot, true);
        setPlacing(false);

        return;
      }
    }
  });

  useEffect(() => {
    if (!placing) {
      return;
    }

    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPlacing(false);
        placementButton.current?.focus();
      }
    }

    document.addEventListener('click', place, true);
    document.addEventListener('keydown', cancel, true);

    return () => {
      document.removeEventListener('click', place, true);
      document.removeEventListener('keydown', cancel, true);
    };
  }, [placing]);

  if (!design || !source) {
    return null;
  }

  const targets = source.document.nodes.flatMap((item) =>
    bindingSlots(item)
      .filter((slot) => !prop.kind || slotKinds[slot] === prop.kind)
      .map((slot) => ({ item, slot })),
  );
  const selectedSlot = defaultBindingSlot(node);
  const selected =
    targets.find(
      ({ item, slot }) => item.id === node.id && slot === selectedSlot,
    ) ?? targets.find(({ item }) => item.id === node.id);
  const validName = componentName.safeParse(name);
  const unique = !design.props.some(
    (item) =>
      item.id !== prop.id && componentKey(item.name) === componentKey(name),
  );
  const testing = Object.hasOwn(design.testValues, prop.id);

  function target(id: string, slot: BindingSlot, checked: boolean) {
    if (!source) {
      return;
    }

    const latest = source.latest();
    latest.commit({
      ...latest.document,
      nodes: latest.document.nodes.map((item) => {
        if (item.id !== id) {
          return item;
        }

        const bind = { ...item.bind };

        if (checked) {
          bind[slot] = prop.id;
        } else if (bind[slot] === prop.id) {
          delete bind[slot];
        }

        return { ...item, bind };
      }),
    });
  }

  function changeDefault(value: PropValue | null) {
    const parsed = componentProp.safeParse({ ...prop, default: value });

    if (parsed.success && design) {
      design.setProps(
        design.props.map((item) => (item.id === prop.id ? parsed.data : item)),
      );
    }
  }

  return (
    <div className='grid gap-4 p-3 text-xs'>
      <div className='grid gap-2'>
        <Button
          ref={placementButton}
          type='button'
          size='sm'
          variant={placing ? 'secondary' : 'outline'}
          aria-pressed={placing}
          onClick={() => setPlacing(!placing)}
        >
          {placing ? 'Click an element to place' : 'Place on canvas'}
        </Button>
        {selected && !editingCopy && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => target(node.id, selected.slot, true)}
          >
            Use on selected element
          </Button>
        )}
        <details className='grid gap-2'>
          <summary className='cursor-pointer py-1'>Choose a layer</summary>
          {targets.map(({ item, slot }) => (
            <Label
              key={`${item.id}:${slot}`}
              className='flex items-center gap-2 text-xs'
            >
              <Checkbox
                checked={item.bind?.[slot] === prop.id}
                onCheckedChange={(checked) =>
                  target(item.id, slot, checked === true)
                }
              />
              <span className='truncate'>
                {item.name ??
                  (item.parentId === null ? 'Component root' : item.type)}{' '}
                ·{' '}
                {item.type === 'image' && slot === 'link'
                  ? 'Image'
                  : placementLabels[slot]}
              </span>
            </Label>
          ))}
          {targets.length === 0 && (
            <p className='text-muted-foreground'>
              Add a compatible element to the design first.
            </p>
          )}
        </details>
      </div>
      <details className='space-y-3 border-t pt-2'>
        <summary className='cursor-pointer py-1 font-medium'>
          Prop settings
        </summary>
        <div className='grid gap-1'>
          <Label htmlFor={nameId} className='text-xs'>
            Prop name
          </Label>
          <Input
            id={nameId}
            value={name}
            maxLength={40}
            aria-invalid={!validName.success || !unique}
            onChange={(event) => {
              const value = event.target.value;
              setName(value);
              const parsed = componentName.safeParse(value);

              if (
                parsed.success &&
                !design.props.some(
                  (item) =>
                    item.id !== prop.id &&
                    componentKey(item.name) === componentKey(parsed.data),
                )
              ) {
                design.setProps(
                  design.props.map((item) =>
                    item.id === prop.id ? { ...item, name: parsed.data } : item,
                  ),
                );
              }
            }}
          />
          {(!validName.success || !unique) && (
            <p role='alert' className='text-destructive'>
              Enter a valid, unique name.
            </p>
          )}
        </div>
        <fieldset className='grid gap-2 border-t pt-3'>
          <legend className='px-1 font-semibold'>Default value</legend>
          <PropInput
            component={{ design: source.document }}
            prop={{ ...prop, name: 'Default value' }}
            value={prop.default}
            onChange={changeDefault}
          />
        </fieldset>
        {!editingCopy && (
          <fieldset className='grid gap-2 border-t pt-3'>
            <legend className='px-1 font-semibold'>Test value</legend>
            <p className='text-muted-foreground'>
              Preview here without changing defaults or copies.
            </p>
            <PropInput
              component={{ design: source.document }}
              prop={{ ...prop, name: 'Test value' }}
              value={testing ? design.testValues[prop.id]! : prop.default}
              onChange={(value) =>
                design.setTestValues({ ...design.testValues, [prop.id]: value })
              }
            />
            {testing && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() => {
                  const { [prop.id]: _, ...others } = design.testValues;
                  design.setTestValues(others);
                }}
              >
                Reset test value
              </Button>
            )}
          </fieldset>
        )}
        <Button
          type='button'
          size='sm'
          variant='ghost'
          className='text-destructive'
          onClick={() => {
            const latest = source.latest();
            const bound = latest.document.nodes.some((item) =>
              Object.values(item.bind ?? {}).includes(prop.id),
            );
            const next = {
              ...latest.document,
              nodes: latest.document.nodes.map((item) => ({
                ...item,
                bind: Object.fromEntries(
                  Object.entries(item.bind ?? {}).filter(
                    ([, id]) => id !== prop.id,
                  ),
                ),
              })),
            };

            if (!bound || latest.commit(next)) {
              design.setProps(
                design.props.filter((item) => item.id !== prop.id),
              );
            }
          }}
        >
          Delete prop
        </Button>
      </details>
    </div>
  );
}
