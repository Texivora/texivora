import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { editor, inspectorSectionProps } from '@texivora/editor-plugin';

const section = { props: inspectorSectionProps };

/**
 * What the inspector shows of an element and of a page. The sections still use
 * code of Studio, and get the element from it.
 */
export const inspectorSections = defineFeaturePlugin({
  name: 'Inspector sections',
  about: {
    description: 'The panels beside the canvas that change what is selected.',
  },
  uses: { editor, ...actionRowUi },
  components: {
    alignment: section,
    layer: section,
    responsive: section,
    frame: section,
    details: section,
    shape: section,
    position: section,
    size: section,
    list: section,
    layout: section,
    image: section,
    icon: section,
    element: section,
    content: section,
    appearance: section,
  },
  contributes: ({ editor: { inspectorSections } }, own) =>
    (
      [
        ['alignment', 'Alignment'],
        ['layer', 'Layer'],
        ['responsive', 'Responsive'],
        ['frame', 'Frame'],
        ['details', 'Page'],
        ['shape', 'Shape'],
        ['position', 'Position'],
        ['size', 'Size'],
        ['list', 'List'],
        ['layout', 'Layout'],
        ['image', 'Image'],
        ['icon', 'Icon'],
        ['element', 'Element'],
        ['content', 'Content'],
        ['appearance', 'Appearance'],
      ] as const
    ).map(([key, label]) =>
      inspectorSections.add({ key, label, view: own[key] }),
    ),
});
