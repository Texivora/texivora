import { cascadesFrom, type PageDocument } from '@texivora/kernel';
import { copyElementId } from '../../../-utils/open-copy';
import {
  adaptedGroups,
  keepOwnValues,
  overriddenGroups,
  resetOverride,
  setHidden,
} from '../../../-utils/size-overrides';
import { sizeClassLabels } from '../../../-utils/size-preview';
import type { SavedElement } from '../../../-utils/tokens';
import type { SizePreview } from '../canvas/size';
import type { ElementVisibility } from '../inspector-context';
import type { InspectorSizeClass } from '../override-marker';
import type { Edits } from './edits';
import { withNode } from './nodes';
import type { SelectedCopy } from './selected-copy';
import type { PageSelection } from './selection';
import type { ShownPage } from './shown-page';

type Inspected = {
  /** The page as shown. */
  document: PageDocument;
  selection: PageSelection;
  edits: Edits;
  shown: ShownPage;
  copy: SelectedCopy;
  sizes: SizePreview;
};

/** Hides or shows the selected element where it is being edited. */
export function elementVisibility({
  document,
  selection: { selected },
  edits: { source, commit, update },
  shown: { designedState },
  copy: { open },
  sizes,
}: Inspected): ElementVisibility {
  const hidden = !!selected.hidden;
  const verb = hidden ? 'Show' : 'Hide';

  // In a state, visibility is one of the state's overrides, and in a copy it
  // is the component's.
  if (designedState || open) {
    return {
      hidden,
      label:
        designedState && !open
          ? `${verb} in ${designedState.name}`
          : `${verb} element`,
      sizeClass: sizes.previewing,
      onToggle: () =>
        update(withNode(document, { ...selected, hidden: !hidden })),
    };
  }

  return {
    hidden,
    label: sizes.previewing
      ? `${verb} on ${sizeClassLabels[sizes.size]}`
      : `${verb} element`,
    sizeClass: sizes.previewing,
    onToggle: () =>
      commit(setHidden(source, selected.id, !hidden, sizes.size, sizes.base)),
  };
}

/** What the size class being edited changes on the selected element. */
export function inspectedSizeClass({
  selection: { selected },
  edits: { source, commit },
  sizes,
}: Inspected): InspectorSizeClass | undefined {
  const saved = source.nodes.find((node) => node.id === selected.id);
  const from = cascadesFrom(sizes.size, sizes.base);

  if (!sizes.previewing || !from || !saved) {
    return undefined;
  }

  return {
    label: sizeClassLabels[sizes.size],
    from: sizeClassLabels[from],
    base: sizeClassLabels[sizes.base],
    overridden: overriddenGroups(saved, sizes.size),
    adapted: adaptedGroups(
      source,
      selected.id,
      sizes.size,
      sizes.base,
      sizes.theme,
    ),
    onReset: (group) =>
      commit(resetOverride(source, selected.id, sizes.size, group)),
    onKeep: (group) =>
      commit(keepOwnValues(source, selected.id, sizes.size, group)),
  };
}

/**
 * The selected element as its page, or the component of the copy that is
 * open, saves it, for changes to every size class and state at once.
 */
export function savedElement({
  selection: { selected },
  edits: { source, commit },
  copy: { open, design },
}: Inspected): SavedElement {
  const inside = open?.component.design.nodes.find(
    (node) =>
      copyElementId(open.copy, open.component.design, node.id) === selected.id,
  );

  if (open && inside) {
    const { design: document } = open.component;

    return {
      document,
      node: inside,
      onChange: (changed) => design.commit(withNode(document, changed)),
    };
  }

  return {
    document: source,
    node: source.nodes.find((node) => node.id === selected.id) ?? selected,
    onChange: (changed) => commit(withNode(source, changed)),
  };
}
