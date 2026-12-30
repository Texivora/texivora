import { editor } from '@texivora/editor-plugin';
import { Badge, Callout } from '@texivora/page-ui-plugin';
import { definePlugin } from '@texivora/plugin-sdk';

/** What Texivora has for pages, besides what people draw themselves. */
export const elements = definePlugin({
  type: 'feature',
  name: 'Elements',
  author: 'Texivora',
  uses: { editor, badge: Badge, callout: Callout },
  contributes: ({ editor, badge, callout }) => [
    editor.elements.add({
      key: 'badge',
      label: 'Badge',
      description: 'A few words that stand out, such as a price.',
      size: { width: 96, height: 28 },
      view: badge({ text: 'New', look: 'soft' }),
    }),
    editor.elements.add({
      key: 'callout',
      label: 'Callout',
      description: 'Something to notice beside the rest of a text.',
      size: { width: 360, height: 88 },
      view: callout({
        title: 'Good to know',
        text: 'What people should notice.',
        look: 'soft',
      }),
    }),
  ],
});
