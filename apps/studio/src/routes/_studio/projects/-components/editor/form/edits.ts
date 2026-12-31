import {
  type ComponentProp,
  type PageDocument,
  pageDocument,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import { useLayoutEffect, useRef } from 'react';
import { hasOpenDialog } from '../../../../-utils/keybindings';
import type { useElementLimits } from '../../../-hooks/element-limits';
import type { PageVersion } from '../../../-utils/history';
import {
  editOpenCopy,
  type OpenCopy,
  selectedInside,
} from '../../../-utils/open-copy';
import { fitCombinedShapes } from '../../../-utils/shapes';
import type { SizePreview } from '../canvas/size';
import type { EditHistory } from './history';
import type { PageState } from './page-state';
import type { SelectedCopy } from './selected-copy';
import type { ShownPage } from './shown-page';

/**
 * Changes the page, or the component of the copy that is open, as steps to
 * undo. Each change is checked first, and refused with the reason shown.
 */
export function useEdits({
  state,
  shown,
  sizes,
  copy,
  history,
  limits,
  selectedIds,
  onSelection,
}: {
  state: PageState;
  shown: ShownPage;
  sizes: SizePreview;
  copy: SelectedCopy;
  history: EditHistory;
  limits: ReturnType<typeof useElementLimits>;
  selectedIds: string[];
  onSelection: (ids: string[]) => void;
}) {
  const { source } = state;
  /** What elements added inside the open copy are called on the page. */
  const addedIds = useRef<ReadonlyMap<string, string>>(new Map());

  /** The page being edited, with a component's props, as it is now. */
  function version(): PageVersion {
    return { document: source, props: state.design.get().props };
  }

  /**
   * Keeps a new version of the page, with every size class. `joined` makes
   * it one step to undo with the change to a component just before it.
   */
  function commit(value: PageDocument, joined = false) {
    const parsed = pageDocument.safeParse(value);

    if (!parsed.success) {
      state.setError(
        parsed.error.issues[0]?.message ?? 'This page is invalid.',
      );

      return false;
    }

    // Changes that change nothing, such as choosing the current alignment,
    // leave the history and what can be redone alone.
    if (JSON.stringify(parsed.data) === JSON.stringify(source)) {
      return true;
    }

    if (!limits.keeps(source, parsed.data)) {
      return false;
    }

    if (joined) {
      history.join({ page: version() });
    } else {
      history.record('page', { page: version() });
    }

    state.setDocument(parsed.data);

    return true;
  }

  function updatePage(edited: PageDocument, joined = false) {
    const written = shown.write(edited);

    if (!written.document) {
      state.setError(written.error);

      return false;
    }

    return commit(written.document, joined);
  }

  /** Applies a change made with a copy open to its component and the page. */
  function updateInside(open: OpenCopy, edited: PageDocument) {
    const change = editOpenCopy(open, edited, sizes.size, sizes.base);

    if (typeof change === 'string') {
      state.setError(change);

      return false;
    }

    addedIds.current = change.ids;

    if (change.design) {
      const parsed = pageDocument.safeParse(change.design);

      if (!parsed.success) {
        state.setError(
          parsed.error.issues[0]?.message ?? 'This component is invalid.',
        );

        return false;
      }

      state.setError('');

      if (!copy.design.commit(parsed.data)) {
        return false;
      }
    }

    return (
      dequal(change.page, shown.page) ||
      updatePage(change.page, change.design !== undefined)
    );
  }

  /** Applies a change made to the page as this size class shows it. */
  function update(value: PageDocument) {
    const edited = fitCombinedShapes(value);

    return copy.open ? updateInside(copy.open, edited) : updatePage(edited);
  }

  /** The same for something finished, which undoes by itself. */
  function updateStep(value: PageDocument) {
    history.endStep();

    return update(value);
  }

  /** Selects what an edit just added, wherever it went, and returns it. */
  function selectAdded(ids: string[]) {
    const added = ids.map((id) => addedIds.current.get(id) ?? id);
    onSelection(added);

    return added;
  }

  /** Changes the props of the component being designed. */
  function setProps(props: ComponentProp[]) {
    history.record('page', { page: version() });
    state.setProps(props);
  }

  /** What is still there of the selection; a copy in place of its contents. */
  function remaining(document: PageDocument) {
    const ids = selectedIds.flatMap((id) => {
      if (document.nodes.some((node) => node.id === id)) {
        return [id];
      }

      const holder = selectedInside(document, [id]);
      const design = holder && copy.design.version(holder.component)?.design;

      if (!holder || !design) {
        return [];
      }

      return design.nodes.some((node) => `${holder.id}-${node.id}` === id)
        ? [id]
        : [holder.id];
    });

    return [...new Set(ids)];
  }

  /**
   * Steps through changes in the order they were made, to the page or to the
   * components edited on it, keeping what is still selected.
   */
  function travel(direction: 'undo' | 'redo') {
    // Dialogs keep their keys; the page behind them stays as it is.
    if (hasOpenDialog()) {
      return;
    }

    const step = history.travel(direction, (replaced) => ({
      page: replaced.page && version(),
      component:
        replaced.component && copy.design.version(replaced.component.id),
    }));

    if (!step) {
      return;
    }

    if (step.component) {
      copy.design.restore(step.component);
    }

    if (step.page) {
      state.setProps(step.page.props);
      state.setDocument(step.page.document);
    }

    const ids = remaining(step.page?.document ?? source);

    if (!dequal(ids, selectedIds)) {
      onSelection(ids);
    }
  }

  // The page and commit of the latest render, for work that finishes later.
  const latest = useRef({ document: source, commit });
  useLayoutEffect(() => {
    latest.current = { document: source, commit };
  });

  return {
    source,
    commit,
    update,
    updateStep,
    selectAdded,
    setProps,
    travel,
    latest: () => latest.current,
  };
}

export type Edits = ReturnType<typeof useEdits>;
