import {
  type ComponentProp,
  componentKey,
  componentName,
  componentProp,
  type PageNode,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { type ReactNode, useId, useState } from 'react';
import {
  type BindingSlot,
  bindingSlots,
  defaultBindingSlot,
  showsProp,
  slotKinds,
  withSample,
} from '../../../-utils/component-props';
import { withPlacedValue } from '../../../-utils/element-places';
import { withoutProp, withTextProp } from '../../../-utils/text-template';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { PropInput } from './value-input';

/** Settings for one component prop. */
export function PropDetails({
  prop,
  node,
  editingCopy = false,
  children,
}: {
  prop: ComponentProp;
  node: PageNode;
  editingCopy?: boolean;
  children?: ReactNode;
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
  const bound = selected && showsProp(node, selected, prop.id);
  const validName = componentName.safeParse(name);
  const unique = !design.props.some(
    (item) =>
      item.id !== prop.id && componentKey(item.name) === componentKey(name),
  );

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

        if (slot === 'text') {
          return bound
            ? withoutProp(item, prop.id)
            : withTextProp(item, prop.id);
        }

        if (slot === 'visible') {
          return withPlacedValue(
            item,
            'visible',
            bound ? undefined : { prop: prop.id },
          );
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

  function change(next: ComponentProp) {
    const parsed = componentProp.safeParse(next);

    if (parsed.success && design) {
      design.setProps(
        design.props.map((item) => (item.id === prop.id ? parsed.data : item)),
      );
    }
  }

  return (
    <div className='grid gap-3 p-3 text-xs'>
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
      <PropInput
        component={{ design: source.document }}
        prop={{ ...prop, name: 'Default value' }}
        value={prop.default}
        onChange={(value) =>
          change({ ...prop, default: value } as ComponentProp)
        }
      />
      {children}
      <PropInput
        component={{ design: source.document }}
        prop={{ ...prop, name: 'Sample' }}
        value={prop.sample ?? (typeof prop.default === 'object' ? null : '')}
        onChange={(value) => change(withSample(prop, value))}
      />
    </div>
  );
}
