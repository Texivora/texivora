import { defineViews } from '@texivora/plugin-sdk-react';
import {
  Appearance,
  Content,
  Element,
  Icon,
  Image,
  Layer,
  Layout,
  List,
  Shape,
} from './element';
import { inspectorSections } from './index';
import { Details, Frame, Responsive } from './page';
import { Alignment, Position, Size } from './place';

export const views = defineViews(inspectorSections, {
  alignment: Alignment,
  layer: Layer,
  responsive: Responsive,
  frame: Frame,
  details: Details,
  shape: Shape,
  position: Position,
  size: Size,
  list: List,
  layout: Layout,
  image: Image,
  icon: Icon,
  element: Element,
  content: Content,
  appearance: Appearance,
});
