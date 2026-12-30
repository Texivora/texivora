import { doneBy, match, when } from '@texivora/plugin-sdk';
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

/** The icons that there are. `views.tsx` has the drawing of each. */
export const iconName = z.enum([
  'bot',
  'boxes',
  'chevron-right',
  'component',
  'database',
  'file',
  'folder',
  'globe',
  'grid',
  'history',
  'image',
  'keyboard',
  'layers',
  'palette',
  'phone',
  'plus',
  'puzzle',
  'redirect',
  'search',
  'server',
  'table',
  'window',
]);
export type IconName = z.infer<typeof iconName>;

/**
 * An icon beside a text that says the same, so it is not read out. It is as
 * large as the text of a screen, unless its CSS says otherwise.
 */
export const Icon = definePlugin({
  type: 'ui',
  name: 'Icon',
  author,
  props: { name: iconName },
  parts: ['root'],
});

const rowCss = `
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    height: 2rem;
    padding: 0 0.625rem;
    border-radius: calc(var(--radius) - 2px);
    font-size: 0.875rem;
    font-weight: 500;
    text-align: start;
    white-space: nowrap;
    cursor: pointer;
    outline: none;

    &:hover { background: var(--accent); color: var(--accent-foreground); }
    &:focus-visible { box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent); }
    &:disabled { opacity: 0.5; pointer-events: none; }
`;

/**
 * A line that leads somewhere, or does something. What goes inside it comes
 * after the label.
 */
export const Row = definePlugin({
  type: 'ui',
  name: 'Row',
  author,
  uses: { icon: Icon },
  props: {
    label: z.string(),
    icon: iconName.optional(),
    /** Where it leads. Without it, the row is a button. */
    href: z.string().optional(),
    onPress: doneBy().optional(),
    /** Whether what it leads to is what someone sees now. */
    isActive: z.boolean().optional(),
    isDisabled: z.boolean().optional(),
  },
  children: true,
  render: ({ html, icon, props, children }) => {
    const css = [
      rowCss,
      when(
        props.isActive,
        'background: var(--secondary); color: var(--secondary-foreground);',
      ),
    ];
    const inside = [
      when(props.icon, (name) => icon({ part: 'icon', name })),
      html.span({
        part: 'label',
        css: 'min-width: 0; overflow: hidden; text-overflow: ellipsis;',
        children: props.label,
      }),
      children,
    ];

    return when(
      props.href,
      (href) =>
        html.a({
          part: 'root',
          href,
          onClick: props.onPress,
          'aria-current': props.isActive,
          // Studio gets what it leads to ready once someone points at it.
          'data-preload': true,
          css,
          children: inside,
        }),
      html.button({
        part: 'root',
        onClick: props.onPress,
        disabled: props.isDisabled,
        css,
        children: inside,
      }),
    );
  },
});
