import { FocusScope as FocusScopePrimitive } from 'radix-ui/internal';
import type { ComponentProps } from 'react';

/** Takes focus from an open dialog, which otherwise keeps it inside itself. */
export function FocusScope(
  props: ComponentProps<typeof FocusScopePrimitive.FocusScope>,
) {
  return <FocusScopePrimitive.FocusScope {...props} />;
}
