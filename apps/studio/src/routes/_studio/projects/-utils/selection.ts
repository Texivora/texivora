import { type PageDocument, treeOrder } from '@texivora/kernel';

export function selectionRoots(document: PageDocument, ids: string[]) {
  const selected = new Set(ids);

  // In paint order, bottom first, even across parents.
  return treeOrder(document.nodes).filter((node) => {
    if (node.parentId === null || !selected.has(node.id)) {
      return false;
    }

    let parent = document.nodes.find((item) => item.id === node.parentId);

    while (parent) {
      if (selected.has(parent.id) && parent.parentId !== null) {
        return false;
      }

      parent = document.nodes.find((item) => item.id === parent!.parentId);
    }

    return true;
  });
}

export function duplicateSelection(document: PageDocument, ids: string[]) {
  const roots = selectionRoots(document, ids);
  const included = new Set(roots.map((node) => node.id));

  for (let index = 0; index < document.nodes.length; index++) {
    for (const node of document.nodes) {
      if (node.parentId && included.has(node.parentId)) {
        included.add(node.id);
      }
    }
  }

  const replacements = new Map(
    [...included].map((id) => [id, crypto.randomUUID()]),
  );
  const nodes = document.nodes
    .filter((node) => included.has(node.id))
    .map((node) => ({
      ...node,
      id: replacements.get(node.id)!,
      parentId: replacements.get(node.parentId!) ?? node.parentId,
      ...(node.position && !replacements.has(node.parentId!)
        ? {
            position: {
              ...node.position,
              x: Math.min(100000, node.position.x + 24),
              y: Math.min(100000, node.position.y + 24),
            },
          }
        : {}),
    }));

  return {
    document: { ...document, nodes: [...document.nodes, ...nodes] },
    ids: roots.map((node) => replacements.get(node.id)!),
  };
}

/** The non-root element under a click, if any, for focusing another page. */
export function clickedElement(target: EventTarget) {
  const id =
    target instanceof HTMLElement
      ? target.closest<HTMLElement>('[data-element-id]')?.dataset.elementId
      : undefined;

  return id === 'root' ? undefined : id;
}
