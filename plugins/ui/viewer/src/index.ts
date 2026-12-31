import { Stack, Text } from '@texivora/base-ui-plugin';
import { Button } from '@texivora/button-ui-plugin';
import { defineUiPlugin } from '@texivora/define-plugin/react';
import { z } from 'zod';

/**
 * Shows what is in a file of any type: a bar, and an area with it below. Both
 * are there from the start, so nothing moves when the file arrives.
 */
export const Viewer = defineUiPlugin({
  name: 'Viewer',
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({ css: { root: 'flex: 1; min-height: 0;' }, children }),
});

/** What is in the file. It scrolls, with the keyboard too. */
export const ViewerArea = defineUiPlugin({
  name: 'Viewer area',
  props: {
    /** What the file is called. */
    label: z.string().min(1),
    /** Hears how much room there is, also when that changes. */
    onSize: z
      .custom<(area: { width: number; height: number }) => void>(
        (value) => typeof value === 'function',
      )
      .optional(),
    /** A ref to the element that scrolls. */
    scroller: z
      .custom<{ current: HTMLDivElement | null }>(
        (value) => typeof value === 'object' && value !== null,
      )
      .optional(),
  },
  parts: ['root'],
  children: true,
});

/** Above the file: how it is shown, where someone is in it, and what to do. */
export const ViewerBar = defineUiPlugin({
  name: 'Viewer bar',
  children: true,
  render: ({ html, children }) =>
    html.div({
      part: 'root',
      css: `
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 0.75rem;
        min-height: 2.75rem;
        padding: 0.25rem 1rem;
        border-bottom: 1px solid var(--border);
      `,
      children,
    }),
});

/** Where someone is in the file, or how large it is. */
export const ViewerStatus = defineUiPlugin({
  name: 'Viewer status',
  uses: { text: Text },
  props: { message: z.string() },
  render: ({ html, text, props }) =>
    html.div({
      part: 'root',
      role: 'status',
      css: 'flex: 1; min-width: 0; font-variant-numeric: tabular-nums;',
      children: text({ size: 'small', tone: 'muted', content: props.message }),
    }),
});

/** Makes it larger and smaller. At 1, all of its width fits. */
export const ViewerZoom = defineUiPlugin({
  name: 'Viewer zoom',
  uses: { button: Button },
  props: {
    zoom: z.number().positive(),
    onZoom: z.custom<(zoom: number) => void>(
      (value) => typeof value === 'function',
    ),
    /** While there is nothing yet. */
    isDisabled: z.boolean().optional(),
  },
  parts: ['root'],
});

/** The shape of a file until it is there. */
export const ViewerLoading = defineUiPlugin({
  name: 'Viewer loading',
  parts: ['root'],
});

/** Why a file can't be shown. */
export const ViewerProblem = defineUiPlugin({
  name: 'Viewer problem',
  props: { message: z.string() },
  render: ({ html, props }) =>
    html.p({
      part: 'root',
      role: 'alert',
      css: 'margin: 0; padding: 1rem;',
      children: props.message,
    }),
});
