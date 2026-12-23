import {
  type ComponentProp,
  isPropLink,
  type PageDocument,
  type PageNode,
  textProps,
} from '@texivora/kernel';

/** Whether an element is a text of one prop and no words of its own. */
function isPropText(node: PageNode, prop: string) {
  const parts = node.type === 'text' ? node.links?.text : undefined;
  const [part] = parts ?? [];

  return (
    parts?.length === 1 &&
    typeof part === 'object' &&
    isPropLink(part) &&
    part.prop === prop &&
    !node.bind?.link
  );
}

/** Whether an element is an image that has only a prop to show. */
function isPropImage(node: PageNode, prop: string) {
  return node.type === 'image' && !node.assetId && node.bind?.link === prop;
}

/** Whether the texts that show a prop can become images of it. */
export function canDraw(design: PageDocument, prop: ComponentProp) {
  const users = design.nodes.filter((node) =>
    textProps(node).some((part) => part.prop === prop.id),
  );

  return (
    prop.kind === undefined &&
    users.length > 0 &&
    users.every((node) => isPropText(node, prop.id))
  );
}

/** Whether the images that show a prop can become texts of it. */
export function canWrite(design: PageDocument, prop: ComponentProp) {
  const users = design.nodes.filter((node) => node.bind?.link === prop.id);

  return (
    prop.kind === undefined &&
    users.length > 0 &&
    users.every((node) => isPropImage(node, prop.id))
  );
}
