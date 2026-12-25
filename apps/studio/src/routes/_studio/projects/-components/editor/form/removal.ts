import { type PageDocument, removeElement } from '@texivora/kernel';
import { useState } from 'react';
import type { OpenCopy } from '../../../-utils/open-copy';
import { setHidden, shownElsewhere } from '../../../-utils/size-overrides';
import type { SizePreview } from '../canvas/size';
import type { Edits } from './edits';

function withoutElements(document: PageDocument, ids: string[]) {
  return ids.reduce((left, id) => removeElement(left, id), document);
}

/**
 * Deletes elements from every size class. Editing another class asks first
 * when they still show elsewhere, and offers to hide them here instead.
 */
export function useRemoval({
  edits,
  open,
  sizes,
  onSelection,
}: {
  edits: Edits;
  open: OpenCopy | undefined;
  sizes: SizePreview;
  onSelection: (ids: string[]) => void;
}) {
  const [asking, setAsking] = useState<string[] | null>(null);
  const { source, commit, update } = edits;

  function removeNow(ids: string[]) {
    // Inside a copy, they leave its component.
    if (
      open &&
      !ids.some((id) => source.nodes.some((node) => node.id === id))
    ) {
      if (update(withoutElements(open.document, ids))) {
        onSelection([open.copy.id]);
      }
    } else if (commit(withoutElements(source, ids))) {
      onSelection([]);
    }
  }

  function remove(ids: string[]) {
    const asks =
      sizes.previewing &&
      source.nodes.some(
        (node) =>
          ids.includes(node.id) &&
          shownElsewhere(node, sizes.size, sizes.base).length > 0,
      );

    if (asks) {
      setAsking(ids);
    } else {
      removeNow(ids);
    }
  }

  return {
    remove,
    /** Whether it waits for an answer. */
    asking: asking !== null,
    cancel: () => setAsking(null),
    confirm: () => {
      removeNow(asking ?? []);
      setAsking(null);
    },
    /** Hides them in this size class only, instead of deleting them. */
    hide: () => {
      commit(
        (asking ?? []).reduce(
          (document, id) =>
            setHidden(document, id, true, sizes.size, sizes.base),
          source,
        ),
      );
      setAsking(null);
    },
  };
}
