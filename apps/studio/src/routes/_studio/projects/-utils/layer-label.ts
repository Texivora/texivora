import { iconTitle } from '@texivora/icons-plugin';
import type { PageNode } from '@texivora/kernel';
import { shapeLabels } from './shapes';

/** What a layer is called until it has a name of its own. */
export function layerLabel(node: PageNode) {
  switch (node.type) {
    case 'text':
      return node.text.slice(0, 30) || 'Text';
    case 'image':
      return node.alt.slice(0, 30) || 'Image';
    case 'icon':
      return node.label.slice(0, 30) || iconTitle(node.icon.name);

    case 'rectangle': {
      if (node.operation) {
        return shapeLabels[node.operation];
      }

      return node.isGroup ? 'Group' : node.type;
    }

    case 'plugin':
      return node.plugin.name;
    default:
      return node.type;
  }
}
