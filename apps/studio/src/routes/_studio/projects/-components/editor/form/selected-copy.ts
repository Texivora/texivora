import type { CopyNode, PageDocument } from '@texivora/kernel';
import { useMemo } from 'react';
import { useComponents } from '../../../-hooks/components';
import type { useElementLimits } from '../../../-hooks/element-limits';
import { openCopy, selectedInside } from '../../../-utils/open-copy';
import type { SizePreview } from '../canvas/size';
import { useCopyDesign } from '../components/copy-design';
import type { EditHistory } from './history';

/**
 * The copy that is selected, or that holds what is. The elements inside a
 * copy are part of its component, whose changes are kept apart.
 */
export function useSelectedCopy({
  projectId,
  limits,
  source,
  page,
  selectedIds,
  sizes,
  preview,
  autosaves,
  history,
}: {
  projectId: string;
  limits: ReturnType<typeof useElementLimits>;
  /** The page as it is saved. */
  source: PageDocument;
  /** The page as it is shown. */
  page: PageDocument;
  selectedIds: string[];
  sizes: SizePreview;
  preview: boolean;
  autosaves: boolean;
  history: EditHistory;
}) {
  const { document: saved } = useComponents();
  const entered = preview ? undefined : selectedInside(page, selectedIds);
  const copy =
    entered ??
    page.nodes.find(
      (node): node is CopyNode =>
        node.type === 'component' && node.id === selectedIds.at(-1),
    );
  const design = useCopyDesign({
    projectId,
    components: saved.components,
    componentId: copy?.component,
    copyId: copy?.id,
    autosaves,
    allows: (changed) => limits.keepsCopies(source, saved.components, changed),
    record: (component) => history.record(component.id, { component }),
  });
  const { component } = design;
  const open = useMemo(
    () =>
      entered &&
      component?.design.nodes.some((node) =>
        selectedIds.includes(`${entered.id}-${node.id}`),
      )
        ? openCopy(page, entered, component, sizes.size, sizes.base)
        : undefined,
    [entered, component, selectedIds, page, sizes.size, sizes.base],
  );

  return {
    copy,
    /** Edits the copy's component. */
    design,
    /** The copy with its own elements in its place, when one is selected. */
    open,
  };
}

export type SelectedCopy = ReturnType<typeof useSelectedCopy>;
