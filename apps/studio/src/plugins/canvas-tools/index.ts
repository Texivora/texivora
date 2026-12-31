import { defineFeaturePlugin } from '@texivora/define-plugin';
import { canvasToolProps, editor } from '@texivora/editor-plugin';

const tool = { props: canvasToolProps };

/**
 * What people can put on a page from the toolbar of the canvas. The tools still
 * use code of Studio, and get the canvas from it.
 */
export const canvasTools = defineFeaturePlugin({
  name: 'Canvas tools',
  about: {
    description: 'The toolbar and tools around the canvas of a page.',
  },
  uses: { editor },
  components: {
    select: tool,
    rectangle: tool,
    circle: tool,
    text: tool,
    image: tool,
    icon: tool,
    element: tool,
    component: tool,
    collection: tool,
  },
  contributes: ({ editor: { canvasTools } }, own) =>
    (
      [
        ['select', 'Select'],
        ['rectangle', 'Rectangle'],
        ['circle', 'Circle'],
        ['text', 'Text'],
        ['image', 'Image'],
        ['icon', 'Icon'],
        ['element', 'Elements'],
        ['component', 'Components'],
        ['collection', 'Show a collection'],
      ] as const
    ).map(([key, label]) => canvasTools.add({ key, label, view: own[key] })),
});
