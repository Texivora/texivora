import { type PageDocument, type PageNode, treeOrder } from '@texivora/kernel';
import {
  type HoverScope,
  hasHover,
  hoverScope,
  inheritsOnHover,
} from '@texivora/page-renderer';
import { createContext, use } from 'react';

/** The element whose hover design is shown and edited, and how to choose it. */
export const HoverDesignContext = createContext<{
  hovered: string | null;
  setHovered: (id: string | null) => void;
}>({ hovered: null, setHovered: () => undefined });

export function useHoverDesign() {
  return use(HoverDesignContext);
}

/** Each element's hover trigger, as `hoverScope` decides it. */
function hoverTriggers(document: PageDocument) {
  const triggers = new Map<string, string>();
  const scopes = new Map<string, HoverScope<string>>();

  for (const node of treeOrder(document.nodes)) {
    const { trigger, inside } = hoverScope(
      {
        id: node.id,
        opens: opensSomething(node),
        hovers: hasHover(node),
        inherits: inheritsOnHover(node),
      },
      scopes.get(node.parentId ?? ''),
    );
    triggers.set(node.id, trigger);
    scopes.set(node.id, inside);
  }

  return triggers;
}

/** Whether an element opens something, itself or through its data or a prop. */
function opensSomething(node: PageNode) {
  return (
    node.action !== undefined ||
    (node.type === 'rectangle' && node.links?.action !== undefined) ||
    node.bind?.link !== undefined
  );
}

/**
 * Whether an element shows its hover design while the pointer is on the
 * `hovered` one, which everything around that one is under the pointer for.
 */
export function showsHover(
  document: PageDocument,
  id: string,
  hovered: string | null,
) {
  if (!hovered) {
    return false;
  }

  const triggers = hoverTriggers(document);
  const trigger = triggers.get(id);
  let under = document.nodes.find((node) => node.id === triggers.get(hovered));

  while (under && under.id !== trigger) {
    const { parentId } = under;
    under = document.nodes.find((node) => node.id === parentId);
  }

  return under !== undefined;
}
