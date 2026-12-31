import { defineFeaturePlugin } from '@texivora/define-plugin';
import { editor } from '@texivora/editor-plugin';
import { LinkCard } from '@texivora/link-card-ui-plugin';

/** Links that show where they lead, for pages. */
export const linkPreview = defineFeaturePlugin({
  name: 'Link preview',
  uses: { editor, card: LinkCard },
  contributes: ({ editor, card }) => [
    editor.elements.add({
      key: 'link',
      label: 'Link preview',
      description: 'A link with its title, description and image.',
      size: { width: 480, height: 360 },
      view: card({
        url: 'https://example.com',
        title: 'Where it leads',
        description: 'What people find there.',
        look: 'image',
      }),
    }),
  ],
});
