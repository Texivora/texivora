import { definePlugin } from '@texivora/define-plugin';
import { files, openFile } from '@texivora/files-plugin';

/**
 * Shows the most common files inside Studio. Files knows none of these, so
 * another plugin can open the same types in a way of its own.
 */
export const fileViewers = definePlugin({
  type: 'feature',
  name: 'File viewers',
  about: {
    description: 'Shows images and PDFs, and shows and edits text files.',
  },
  uses: { files },
  components: {
    image: { props: openFile },
    pdf: { props: openFile },
    text: { props: openFile },
  },
  contributes: ({ files }, own) => [
    files.openers.add({
      key: 'image',
      title: 'Image',
      icon: 'image',
      // An SVG is text here, as a browser can run what is in one.
      contentTypes: [
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/avif',
      ],
      view: own.image,
    }),
    files.openers.add({
      key: 'pdf',
      title: 'PDF',
      icon: 'file',
      contentTypes: ['application/pdf'],
      view: own.pdf,
    }),
    files.openers.add({
      key: 'text',
      title: 'Text',
      icon: 'file',
      contentTypes: [
        'text/*',
        'application/json',
        'application/x-tex',
        'application/x-latex',
        'application/xml',
        'application/yaml',
        'image/svg+xml',
      ],
      view: own.text,
    }),
  ],
});
