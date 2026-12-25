import { builtinState, type PageDocument } from '@texivora/kernel';
import { useMemo } from 'react';
import { editInSizeClass } from '../../../-utils/size-overrides';
import { previewDocument } from '../../../-utils/size-preview';
import {
  editInAutomaticState,
  editInElementState,
  previewElementState,
} from '../../../-utils/state-overrides';
import type { SizePreview } from '../canvas/size';
import { useStatePreview } from '../states/preview';

/**
 * The page as it looks in the size class and element state being edited, and
 * how an edit to that look is written back to the page.
 */
export function useShownPage(source: PageDocument, sizes: SizePreview) {
  // The page as it looks in the size class being edited.
  const sized = useMemo(
    () => previewDocument(source, sizes.size, sizes.base, sizes.theme),
    [source, sizes.size, sizes.base, sizes.theme],
  );
  const preview = useStatePreview();
  // Designing an element's state edits its overrides; Ready edits the page.
  // A built-in state is chosen by its kind, and has a design once edited.
  // A state undone or removed since it was chosen is no longer designed.
  const owner = source.nodes.find((node) => node.id === preview?.owner);
  const designedState = owner?.states?.find(
    (state) => state.id === preview?.state || state.kind === preview?.state,
  );
  const designing = useMemo(
    () =>
      designedState && owner
        ? { owner: owner.id, state: designedState.id }
        : undefined,
    [designedState, owner],
  );
  // Choosing a built-in state with no design shows it automatically; the
  // first edit gives it a design.
  const automatic = builtinState.safeParse(preview?.state);
  const undesigned =
    owner && automatic.success && !designedState
      ? { owner, kind: automatic.data }
      : undefined;
  const page = useMemo(
    () => previewElementState(sized, designing),
    [sized, designing],
  );

  /**
   * Writes an edit into the state being designed, giving a state shown
   * automatically its design first, or else into the size class.
   */
  function write(edited: PageDocument) {
    if (undesigned) {
      return editInAutomaticState(
        source,
        sized,
        page,
        edited,
        undesigned.owner,
        undesigned.kind,
      );
    }

    if (designing) {
      return editInElementState(source, sized, page, edited, designing);
    }

    return editInSizeClass(
      source,
      page,
      edited,
      sizes.size,
      sizes.base,
      sizes.theme,
    );
  }

  return { page, designedState, write };
}

export type ShownPage = ReturnType<typeof useShownPage>;
