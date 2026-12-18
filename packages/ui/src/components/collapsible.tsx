import { Collapsible as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';

export function Collapsible(props: ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root {...props} />;
}

export function CollapsibleTrigger(
  props: ComponentProps<typeof Primitive.Trigger>,
) {
  return <Primitive.Trigger {...props} />;
}

export function CollapsibleContent(
  props: ComponentProps<typeof Primitive.Content>,
) {
  return <Primitive.Content {...props} />;
}
