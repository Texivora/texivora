import { definePlugin, match, when } from '@texivora/plugin-sdk';
import { z } from 'zod';

const author = 'Texivora';
const look = z.enum(['soft', 'solid', 'outlined']);
const lookCss = {
  soft: '',
  solid: `
    border-color: var(--primary);
    background: var(--primary);
    color: var(--primary-foreground);
  `,
  outlined: 'background: transparent;',
};

/** A few words that stand out, such as a price or what is new. */
export const Badge = definePlugin({
  type: 'ui',
  name: 'Badge',
  author,
  props: {
    text: z.string().max(200).meta({ title: 'Text' }),
    look: look.meta({ title: 'Look' }),
  },
  render: ({ html, props }) =>
    html.span({
      part: 'root',
      css: [
        `
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 0;
          padding: 0.125rem 0.625rem;
          border: 1px solid var(--border);
          border-radius: 9999px;
          background: var(--accent);
          color: var(--accent-foreground);
          font-size: 0.75rem;
          line-height: 1.25rem;
          font-weight: 600;
          white-space: nowrap;
        `,
        match(props.look, lookCss),
      ],
      children: props.text,
    }),
});

/** Something to notice beside the rest of a text. */
export const Callout = definePlugin({
  type: 'ui',
  name: 'Callout',
  author,
  props: {
    title: z.string().max(200).optional().meta({ title: 'Title' }),
    text: z.string().max(2000).meta({ title: 'Text' }),
    look: look.meta({ title: 'Look' }),
  },
  render: ({ html, props }) =>
    html.div({
      part: 'root',
      css: [
        `
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
          min-width: 0;
          padding: 1rem 1.25rem;
          border: 1px solid var(--border);
          border-radius: var(--radius);
          background: var(--accent);
          color: var(--accent-foreground);
          font-size: 1rem;
          line-height: 1.5rem;
          overflow-wrap: anywhere;
        `,
        match(props.look, lookCss),
      ],
      children: [
        when(props.title, (title) =>
          html.strong({
            part: 'title',
            css: 'font-weight: 600;',
            children: title,
          }),
        ),
        html.p({
          part: 'text',
          css: 'margin: 0; white-space: pre-wrap;',
          children: props.text,
        }),
      ],
    }),
});
