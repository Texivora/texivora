import { Icon, iconName } from '@texivora/base-ui-plugin';
import { doneBy, when } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const cardCss = `
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0.75rem;
  min-width: 0;
  min-height: 6rem;
  padding: 1rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) - 2px);
  background: var(--background);
  box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  font-size: 0.875rem;
  font-weight: 500;
  text-align: start;
  cursor: pointer;
  outline: none;

  &:hover { background: var(--accent); color: var(--accent-foreground); }
  &:focus-visible { box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent); }
`;

/** Something to start with. What goes inside it comes below the label. */
export const Card = definePlugin({
  type: 'ui',
  name: 'Card',
  author: 'Texivora',
  uses: { icon: Icon },
  props: {
    label: z.string(),
    icon: iconName.optional(),
    /** Where it leads. Without it, the card is a button. */
    href: z.string().optional(),
    onPress: doneBy().optional(),
  },
  children: true,
  render: ({ html, icon, props, children }) => {
    const inside = [
      when(props.icon, (name) => icon({ part: 'icon', name })),
      html.span({ part: 'label', children: props.label }),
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
          css: cardCss,
          children: inside,
        }),
      html.button({
        part: 'root',
        onClick: props.onPress,
        css: cardCss,
        children: inside,
      }),
    );
  },
});
