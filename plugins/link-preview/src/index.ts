import { core } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import {
  editor,
  sourceQuestion,
  valueSourceProps,
} from '@texivora/editor-plugin';
import { LinkCard } from '@texivora/link-card-ui-plugin';
import { linkDetails } from './details';
import { cellOf, linkSettings, pageAt, partNames } from './parts';

/** Links that show where they lead, for pages. */
export const linkPreview = defineFeaturePlugin({
  name: 'Link preview',
  uses: { core, editor, card: LinkCard },
  queries: {
    details: {
      label: 'Read what links say about themselves',
      input: sourceQuestion,
      output: linkDetails,
      internal: true,
    },
  },
  components: { picker: { props: valueSourceProps } },
  contributes: ({ editor, card }, own) => [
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
    editor.values.add({
      key: 'preview',
      label: 'Link preview',
      description:
        'What the page behind a link says about itself, such as its title and image.',
      settings: linkSettings,
      give: ({ settings, read, ask }) => {
        const address = pageAt(read('link')?.value);
        const details = linkDetails.safeParse(address && ask(address)).data;

        return details && cellOf(details, linkSettings.parse(settings).part);
      },
      asks: own.details,
      nameOf: (settings) =>
        `Preview ${partNames[linkSettings.parse(settings).part].toLowerCase()}`,
      isSmall: true,
      view: own.picker,
    }),
  ],
});
