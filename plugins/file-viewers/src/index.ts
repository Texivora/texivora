import { Button } from '@texivora/button-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { files, openFile } from '@texivora/files-plugin';
import {
  Viewer,
  ViewerArea,
  ViewerBar,
  ViewerLoading,
  ViewerProblem,
  ViewerStatus,
  ViewerZoom,
} from '@texivora/viewer-ui-plugin';

/**
 * Shows the most common files inside Studio. Files knows none of these, so
 * another plugin can open the same types in a way of its own.
 */
export const fileViewers = defineFeaturePlugin({
  name: 'File viewers',
  about: {
    description: 'Shows images and PDFs, and shows and edits text files.',
  },
  uses: {
    files,
    button: Button,
    viewer: Viewer,
    area: ViewerArea,
    bar: ViewerBar,
    loading: ViewerLoading,
    problem: ViewerProblem,
    status: ViewerStatus,
    zoom: ViewerZoom,
  },
  components: {
    image: { props: openFile },
    pdf: { props: openFile },
    text: { props: openFile },
    /** Loads what the others need, before someone opens a file. */
    ready: { props: openFile },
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
      ready: own.ready,
    }),
    files.openers.add({
      key: 'pdf',
      title: 'PDF',
      icon: 'file',
      contentTypes: ['application/pdf'],
      view: own.pdf,
      ready: own.ready,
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
      ready: own.ready,
    }),
  ],
});
