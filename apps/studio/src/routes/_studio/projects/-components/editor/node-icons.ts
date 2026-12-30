import type { PageNode, ShapeOperation } from '@texivora/kernel';
import {
  Circle,
  Component,
  Group,
  ImageIcon,
  type LucideIcon,
  Puzzle,
  Smile,
  Square,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  SquaresUnite,
  Type,
} from 'lucide-react';

/** The icon for each way of combining shapes. */
export const shapeIcons: Record<ShapeOperation, LucideIcon> = {
  union: SquaresUnite,
  subtract: SquaresSubtract,
  intersect: SquaresIntersect,
  exclude: SquaresExclude,
};

/** The icon that stands for an element in layers and the inspector. */
export function nodeIcon(node: PageNode) {
  if (node.type === 'circle') {
    return Circle;
  }

  if (node.type === 'text') {
    return Type;
  }

  if (node.type === 'image') {
    return ImageIcon;
  }

  if (node.type === 'icon') {
    return Smile;
  }

  if (node.type === 'component') {
    return Component;
  }

  if (node.type === 'plugin') {
    return Puzzle;
  }

  if (node.operation) {
    return shapeIcons[node.operation];
  }

  return node.isGroup ? Group : Square;
}
