import { Icon, iconName } from '@texivora/base-ui-plugin';
import { defineUiPlugin } from '@texivora/define-plugin/react';
import { doneBy, match, when } from '@texivora/plugin-sdk';
import { z } from 'zod';

const buttonCss = `
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  height: 2.25rem;
  padding: 0 1rem;
  border: 1px solid transparent;
  border-radius: calc(var(--radius) - 2px);
  font-size: 0.875rem;
  line-height: 1.25rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
  transition: background-color 150ms, color 150ms, box-shadow 150ms;

  &:focus-visible { box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent); }
  &:disabled { opacity: 0.5; pointer-events: none; }
`;

const accented =
  '&:hover, &[aria-expanded=true] { background: var(--accent); color: var(--accent-foreground); }';

const primary = `
  background: var(--primary);
  color: var(--primary-foreground);

  &:hover { background: color-mix(in oklab, var(--primary) 90%, transparent); }
`;

/**
 * Something to press. It leads somewhere when it has an address, and does
 * something when it has an action. What goes inside it comes after the label.
 */
export const Button = defineUiPlugin({
  name: 'Button',
  uses: { icon: Icon },
  props: {
    label: z.string().min(1),
    icon: iconName.optional(),
    /** Shows only the icon. The label is still read out, and is its tooltip. */
    isIconOnly: z.boolean().optional(),
    /** The most important one of a screen is primary, unless it says otherwise. */
    look: z
      .enum(['primary', 'secondary', 'outline', 'ghost', 'link', 'danger'])
      .optional(),
    size: z.enum(['tiny', 'small', 'medium', 'large']).optional(),
    /** Where it leads. Without it, it is a button that does something. */
    href: z.string().optional(),
    onPress: doneBy().optional(),
    isDisabled: z.boolean().optional(),
    /** For one that opens something: whether that is open now. */
    isOpen: z.boolean().optional(),
  },
  children: true,
  render: ({ html, icon, props, children }) => {
    const css = [
      buttonCss,
      match(props.size, {
        tiny: 'height: 1.5rem; gap: 0.25rem; padding: 0 0.5rem; font-size: 0.75rem;',
        small: 'height: 2rem; gap: 0.375rem; padding: 0 0.75rem;',
        medium: '',
        large: 'height: 2.5rem; padding: 0 1.5rem;',
      }),
      when(props.isIconOnly, 'padding: 0; aspect-ratio: 1;'),
      when(props.look, undefined, primary),
      match(props.look, {
        primary,
        secondary: `
          background: var(--secondary);
          color: var(--secondary-foreground);

          &:hover { background: color-mix(in oklab, var(--secondary) 80%, transparent); }
        `,
        outline: `
          border-color: var(--border);
          background: var(--background);
          box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);

          ${accented}
        `,
        ghost: accented,
        link: `
          color: var(--primary);
          text-underline-offset: 4px;

          &:hover { text-decoration: underline; }
        `,
        danger: `
          background: var(--destructive);
          color: white;

          &:hover { background: color-mix(in oklab, var(--destructive) 90%, transparent); }
        `,
      }),
    ];
    const inside = [
      when(props.icon, (name) =>
        icon({
          part: 'icon',
          name,
          css: {
            root: match(props.size, {
              tiny: 'width: 0.75rem; height: 0.75rem;',
              small: '',
              medium: '',
              large: '',
            }),
          },
        }),
      ),
      when(
        props.isIconOnly,
        // Over all of it, so that the label is its tooltip.
        html.span({
          part: 'label',
          title: props.label,
          css: 'position: absolute; inset: 0; overflow: hidden; opacity: 0;',
          children: props.label,
        }),
        html.span({ part: 'label', children: props.label }),
      ),
      children,
    ];

    return when(
      props.href,
      (href) =>
        html.a({
          part: 'root',
          href,
          onClick: props.onPress,
          'data-preload': true,
          css,
          children: inside,
        }),
      html.button({
        part: 'root',
        onClick: props.onPress,
        disabled: props.isDisabled,
        'aria-expanded': props.isOpen,
        css,
        children: inside,
      }),
    );
  },
});
