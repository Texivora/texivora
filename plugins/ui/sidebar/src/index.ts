import { Icon, iconName, Row, Stack, Text } from '@texivora/base-ui-plugin';
import { doneBy, when } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const author = 'Texivora';

/** What someone can go to, below each other. It is as tall as its place. */
export const Sidebar = definePlugin({
  type: 'ui',
  name: 'Sidebar',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({ css: { root: 'height: 100%; min-height: 0;' }, children }),
});

/** What the sidebar is of, with room beside its title. */
export const SidebarHeader = definePlugin({
  type: 'ui',
  name: 'Sidebar header',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({
      direction: 'across',
      gap: 'medium',
      css: { root: 'height: 2.5rem; margin-bottom: 1rem; flex-shrink: 0;' },
      children,
    }),
});

export const SidebarTitle = definePlugin({
  type: 'ui',
  name: 'Sidebar title',
  author,
  props: { content: z.string() },
  render: ({ html, props }) =>
    html.h1({
      part: 'root',
      css: `
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.875rem;
        line-height: 1.25rem;
        font-weight: 600;
      `,
      children: props.content,
    }),
});

/** Leaves only what someone looks for. */
export const SidebarSearch = definePlugin({
  type: 'ui',
  name: 'Sidebar search',
  author,
  props: {
    label: z.string(),
    placeholder: z.string(),
    value: z.string(),
    onChange: z.custom<(value: string) => void>(
      (value) => typeof value === 'function',
    ),
  },
  parts: ['root'],
});

/** The groups, which scroll while the rest stays. */
export const SidebarContent = definePlugin({
  type: 'ui',
  name: 'Sidebar content',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({
      css: {
        root: 'display: block; flex: 1; min-height: 0; overflow-y: auto;',
      },
      children,
    }),
});

/** What is always there, below the groups. */
export const SidebarFooter = definePlugin({
  type: 'ui',
  name: 'Sidebar footer',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({
      css: {
        root: `
          flex-shrink: 0;
          margin-top: 0.75rem;
          border-top: 1px solid var(--border);
          color: var(--muted-foreground);
        `,
      },
      children,
    }),
});

/** Entries that belong together, which someone can fold away. */
export const SidebarGroup = definePlugin({
  type: 'ui',
  name: 'Sidebar group',
  author,
  children: true,
  render: ({ html, children }) =>
    html.div({
      part: 'root',
      css: 'min-width: 0; margin-bottom: 0.5rem;',
      children,
    }),
});

/** The name of a group, with room for buttons beside it. */
export const SidebarGroupHeader = definePlugin({
  type: 'ui',
  name: 'Sidebar group header',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({ direction: 'across', css: { root: 'gap: 0.125rem;' }, children }),
});

/** Folds a group away, and back. */
export const SidebarGroupTrigger = definePlugin({
  type: 'ui',
  name: 'Sidebar group trigger',
  author,
  uses: { icon: Icon },
  props: {
    label: z.string(),
    icon: iconName.optional(),
    isOpen: z.boolean(),
    onToggle: doneBy(),
  },
  render: ({ html, icon, props }) =>
    html.button({
      part: 'root',
      onClick: props.onToggle,
      'aria-expanded': props.isOpen,
      css: `
        display: flex;
        flex: 1;
        align-items: center;
        gap: 0.25rem;
        min-width: 0;
        height: 2rem;
        padding: 0 0.25rem;
        border-radius: calc(var(--radius) - 2px);
        font-size: 0.75rem;
        font-weight: 500;
        text-align: start;
        white-space: nowrap;
        cursor: pointer;
        outline: none;

        &:hover { background: var(--accent); color: var(--accent-foreground); }
        &:focus-visible { box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent); }
      `,
      children: [
        icon({
          name: 'chevron-right',
          css: {
            root: [
              'width: 0.875rem; height: 0.875rem; transition: rotate 150ms;',
              when(props.isOpen, 'rotate: 90deg;'),
            ],
          },
        }),
        when(props.icon, (name) => icon({ name })),
        html.span({
          part: 'label',
          css: 'min-width: 0; overflow: hidden; text-overflow: ellipsis;',
          children: props.label,
        }),
      ],
    }),
});

/** The entries of a group, which a line shows to belong to it. */
export const SidebarGroupContent = definePlugin({
  type: 'ui',
  name: 'Sidebar group content',
  author,
  children: true,
  render: ({ html, children }) =>
    html.div({
      part: 'root',
      css: `
        min-width: 0;
        margin-inline-start: 0.5rem;
        padding-inline-start: 0.5rem;
        border-inline-start: 1px solid color-mix(in oklab, var(--border) 50%, transparent);
      `,
      children,
    }),
});

/** One thing to go to. What goes inside comes after its label. */
export const SidebarItem = definePlugin({
  type: 'ui',
  name: 'Sidebar item',
  author,
  uses: { row: Row },
  props: {
    label: z.string(),
    icon: iconName.optional(),
    /** Where it leads. Without it, the item is a button. */
    href: z.string().optional(),
    onPress: doneBy().optional(),
    isActive: z.boolean().optional(),
    isDisabled: z.boolean().optional(),
  },
  children: true,
  render: ({ row, props, children }) =>
    row({
      label: props.label,
      icon: props.icon,
      href: props.href,
      onPress: props.onPress,
      isActive: props.isActive,
      isDisabled: props.isDisabled,
      children,
    }),
});

/** Says why there is nothing in a group, or not yet. */
export const SidebarNote = definePlugin({
  type: 'ui',
  name: 'Sidebar note',
  author,
  uses: { text: Text },
  props: { content: z.string() },
  render: ({ text, props }) =>
    text({
      size: 'small',
      tone: 'muted',
      content: props.content,
      css: { root: 'padding: 0.5rem;' },
    }),
});
