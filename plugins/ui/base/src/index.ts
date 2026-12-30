import { match } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const author = 'Texivora';

/** Things below or beside each other. */
export const Stack = definePlugin({
  type: 'ui',
  name: 'Stack',
  author,
  props: {
    /** Below each other, unless it says otherwise. */
    direction: z.enum(['down', 'across']).optional(),
    gap: z.enum(['small', 'medium', 'large']).optional(),
  },
  children: true,
  render: ({ html, props, children }) =>
    html.div({
      part: 'root',
      css: [
        'display: flex; flex-direction: column; min-width: 0;',
        match(props.direction, {
          down: 'flex-direction: column;',
          across: 'flex-direction: row; align-items: center;',
        }),
        match(props.gap, {
          small: 'gap: 0.25rem;',
          medium: 'gap: 0.5rem;',
          large: 'gap: 1.5rem;',
        }),
      ],
      children,
    }),
});

/** An area to put things on. */
export const Surface = definePlugin({
  type: 'ui',
  name: 'Surface',
  author,
  props: { look: z.enum(['plain', 'outlined']).optional() },
  children: true,
  render: ({ html, props, children }) =>
    html.div({
      part: 'root',
      css: [
        'min-width: 0;',
        match(props.look, {
          plain: '',
          outlined:
            'border: 1px solid var(--border); border-radius: calc(var(--radius) - 2px);',
        }),
      ],
      children,
    }),
});

const headingCss =
  'min-width: 0; font-size: 0.875rem; line-height: 1.25rem; font-weight: 600;';

/** What a section is called. */
export const Heading = definePlugin({
  type: 'ui',
  name: 'Heading',
  author,
  props: { content: z.string(), level: z.enum(['2', '3']) },
  render: ({ html, props }) =>
    match(props.level, {
      '2': html.h2({ part: 'root', css: headingCss, children: props.content }),
      '3': html.h3({ part: 'root', css: headingCss, children: props.content }),
    }),
});

/** A line or more of text. */
export const Text = definePlugin({
  type: 'ui',
  name: 'Text',
  author,
  props: {
    content: z.string(),
    size: z.enum(['medium', 'small']).optional(),
    tone: z.enum(['default', 'muted', 'problem']).optional(),
  },
  render: ({ html, props }) =>
    html.p({
      part: 'root',
      css: [
        'font-size: 0.875rem; line-height: 1.25rem;',
        match(props.size, {
          medium: '',
          small: 'font-size: 0.75rem; line-height: 1rem;',
        }),
        match(props.tone, {
          default: '',
          muted: 'color: var(--muted-foreground);',
          problem: 'color: var(--destructive);',
        }),
      ],
      children: props.content,
    }),
});
