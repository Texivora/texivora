import type { PageDocument } from '@texivora/kernel';
import { pageFrameNode } from './nodes';

/** Which elements of the page as shown are selected, and selecting others. */
export function pageSelection({
  document,
  selectedIds,
  onSelect,
  onSelection,
}: {
  /** The page as shown. */
  document: PageDocument;
  selectedIds: string[];
  onSelect: (id: string) => void;
  onSelection: (ids: string[]) => void;
}) {
  const root = pageFrameNode(document);
  const ids = selectedIds.filter((id) =>
    document.nodes.some((node) => node.id === id && node.parentId !== null),
  );

  function select(id: string, additive = false) {
    if (id === root.id) {
      if (!additive) {
        onSelection([]);
      }

      return;
    }

    if (!additive) {
      onSelect(id);

      return;
    }

    onSelection(
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  return {
    /** The selected elements, without the page's frame. */
    ids,
    /** The element the inspector shows: the last selected, or the frame. */
    selected:
      document.nodes.find((node) => node.id === selectedIds.at(-1)) ?? root,
    select,
  };
}

export type PageSelection = ReturnType<typeof pageSelection>;
