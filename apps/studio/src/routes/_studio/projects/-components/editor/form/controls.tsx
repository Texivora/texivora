import { propertyGroup } from '@texivora/kernel';
import { arrangeableCount } from '../../../-utils/alignment';
import { moveElement } from '../../../-utils/pages';
import { resizeCombinedShape } from '../../../-utils/shapes';
import { ComponentDetails } from '../components/details';
import type { InspectedElement } from '../inspector-context';
import type { PageEditor } from './editor';
import { elementVisibility, savedElement } from './inspected';
import { PageDetails } from './page-details';

/** What the inspector shows and changes of the selected element. */
export function inspectorControls(editor: PageEditor) {
  const {
    kind,
    document,
    state,
    edits,
    limits,
    selection,
    removal,
    actions,
    lists,
  } = editor;
  const { selected } = selection;
  const { source, commit, update } = edits;

  return {
    node: selected,
    document,
    savedElement: savedElement(editor),
    disabled:
      state.disabled ||
      propertyGroup.options.every((group) =>
        limits.isLimited(source, selected.id, group),
      ),
    pageDetails: kind === 'component' ? <ComponentDetails /> : <PageDetails />,
    arrangeable: arrangeableCount(document, selection.ids),
    onAction: actions.run,
    onPageChange: (next) => update(next),
    onListQueryChange: lists.queue,
    onChange: (node) => update(resizeCombinedShape(document, node)),
    onLayoutDirection: actions.changeDirection,
    onStretch: actions.stretch,
    onMove: (direction) => update(moveElement(document, selected, direction)),
    onRemove: () => removal.remove([selected.id]),
    visibility: elementVisibility(editor),
    adapt: {
      on: source.adapt !== false,
      onChange: (on: boolean) => {
        const { adapt: _adapt, ...rest } = source;
        commit(on ? rest : { ...rest, adapt: false });
      },
    },
  } satisfies InspectedElement;
}
