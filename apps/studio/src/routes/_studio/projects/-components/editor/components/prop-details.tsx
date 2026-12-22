import {
  type ComponentProp,
  componentKey,
  componentName,
  componentProp,
  type PageNode,
  type PropValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { useId, useState } from 'react';
import {
  type BindingSlot,
  bindingSlots,
  defaultBindingSlot,
  slotKinds,
} from '../../../-utils/component-props';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { PropInput } from './value-input';

/** Settings for one component prop. */
export function PropDetails({
  prop,
  node,
  editingCopy = false,
}: {
  prop: ComponentProp;
  node: PageNode;
  editingCopy?: boolean;
}) {
  const design = useComponentDesign();
  const source = usePageSource();
  const nameId = useId();
  const [name, setName] = useState(prop.name);

  if (!design || !source) {
    return null;
  }

  const selected = prop.kind
    ? bindingSlots(node).find((slot) => slotKinds[slot] === prop.kind)
    : defaultBindingSlot(node);
  const bound = selected && node.bind?.[selected] === prop.id;
  const validName = componentName.safeParse(name);
  const unique = !design.props.some(
    (item) =>
      item.id !== prop.id && componentKey(item.name) === componentKey(name),
  );
  const testing = Object.hasOwn(design.testValues, prop.id);

  function toggleBinding(slot: BindingSlot) {
    if (!source) {
      return;
    }

    const latest = source.latest();
    latest.commit({
      ...latest.document,
      nodes: latest.document.nodes.map((item) => {
        if (item.id !== node.id) {
          return item;
        }

        const bind = { ...item.bind };

        if (bind[slot] === prop.id) {
          delete bind[slot];
        } else {
          bind[slot] = prop.id;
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
      {selected && !editingCopy && (
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => toggleBinding(selected)}
        >
          {bound ? 'Remove from selected element' : 'Use on selected element'}
        </Button>
      )}
      <details className='space-y-3'>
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
