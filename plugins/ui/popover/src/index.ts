import { defineUiPlugin } from '@texivora/define-plugin/react';
import { doneBy, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/**
 * Something that opens beside what someone pressed, without leaving the page.
 * What goes inside it shows while it is open.
 */
export const Popover = defineUiPlugin({
  name: 'Popover',
  props: {
    /** What it is called for whoever can't see it. */
    label: z.string().min(1),
    /** What opens and closes it, such as a Button. */
    trigger: view({ isOpen: z.boolean(), onPress: doneBy() }),
    /** Which edges of the two are in line. */
    align: z.enum(['start', 'center', 'end']).optional(),
    onOpen: doneBy().optional(),
  },
  parts: ['root'],
  children: true,
});
