import { useQuery } from '@tanstack/react-query';
import { createContext, use, useRef, useState } from 'react';
import { appearanceQueryOptions } from '../../../../-utils/appearance';
import { usePageSession } from '../../../../-utils/studio-session';
import { useElementLimits } from '../../../-hooks/element-limits';
import type { EditorPage } from '../../../-utils/components';
import type { CanvasTool } from '../../../-utils/layers';
import { useAutosave } from '../autosave';
import { useSizePreview } from '../canvas/size';
import { useEdits } from './edits';
import { useEditHistory } from './history';
import { layerActions } from './layer-actions';
import { useLeaveGuard } from './leaving';
import { useListQueries } from './list-queries';
import { usePageState } from './page-state';
import { usePlacement } from './placement';
import { useRemoval } from './removal';
import { useSelectedCopy } from './selected-copy';
import { pageSelection } from './selection';
import {
  useHistoryShortcuts,
  useLayerShortcuts,
  useReorderShortcuts,
  useSaveShortcut,
} from './shortcuts';
import { useShownPage } from './shown-page';
import { usePageStorage } from './storage';
import type { EditedKind } from './values';

const noSelection: string[] = [];

type EditorOptions = {
  initialPage: EditorPage;
  kind: EditedKind;
  preview: boolean;
  onSelect: (id: string) => void;
  onSelection: (ids: string[]) => void;
};

/** Everything the parts of one open page editor share. */
export function usePageEditor({
  initialPage,
  kind,
  preview,
  onSelect,
  onSelection,
}: EditorOptions) {
  const selectedIds =
    usePageSession(initialPage.applicationId, initialPage.id, 'selection') ??
    noSelection;
  // This editor's own canvas; other boards on screen have theirs.
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<CanvasTool>('select');
  // On unless turned off; unknown, it waits, so it never saves unasked.
  const autosaves = useQuery(appearanceQueryOptions).data?.autosave ?? false;
  const sizes = useSizePreview(initialPage.applicationId, initialPage.partId);
  const lists = useListQueries();
  const storage = usePageStorage({ initialPage, kind, beforePageSave });
  const state = usePageState({ initialPage, kind, storage, selectedIds });
  const history = useEditHistory(state.key);
  const shown = useShownPage(state.source, sizes);
  const limits = useElementLimits(initialPage.id);
  const copy = useSelectedCopy({
    limits,
    source: state.source,
    projectId: initialPage.applicationId,
    page: shown.page,
    selectedIds,
    sizes,
    preview,
    autosaves,
    history,
  });
  const edits = useEdits({
    limits,
    state,
    shown,
    sizes,
    copy,
    history,
    selectedIds,
    onSelection,
  });
  // Everything edits this, and updates write the changes back to the page as
  // saved, or to the component of the copy that is open.
  const document = copy.open?.document ?? shown.page;
  const selection = pageSelection({
    document,
    selectedIds,
    onSelect,
    onSelection,
  });
  // Here rather than in the canvas, which starts over when a query docks
  // beside it, while uploads still have to land on the page as it is then.
  const placement = usePlacement({
    pageId: initialPage.id,
    document,
    selection,
    edits,
    onAdded: () => setTool('select'),
  });
  const removal = useRemoval({ edits, open: copy.open, sizes, onSelection });
  const enabled = !preview && !state.disabled;
  const actions = layerActions({
    document,
    selection,
    edits,
    surfaceRef,
    enabled,
    onSelection,
    onRemove: removal.remove,
  });
  const autosave = useAutosave({
    enabled: autosaves && !state.disabled,
    changed: state.dirty,
    values: state.values,
    isChanged: state.hasUnsaved,
    save: state.saveQuietly,
  });
  const leaving = useLeaveGuard({
    flushPage: autosave.flush,
    flushCopies: copy.design.flush,
    flushLists: lists.flush,
    hasUnsaved: state.hasUnsaved,
  });
  const unsaved = state.dirty || copy.design.dirty;
  // Matches the Save button, which is disabled with nothing to save.
  const canSave = !state.disabled && unsaved;

  /** Saves what a page names and must exist before it. */
  async function beforePageSave() {
    await lists.flush();
    // The page can name props that its component does not have yet.
    await copy.design.save();
  }

  async function save() {
    // What was changed inside a copy saves first, as the page names it.
    if (!(await copy.design.flush()) || !(state.dirty || autosaves)) {
      return;
    }

    if (autosaves) {
      void autosave.flush();
    } else {
      void state.form.handleSubmit();
    }
  }

  useSaveShortcut(canSave, () => void save());
  useHistoryShortcuts(enabled, edits.travel);
  useLayerShortcuts(!preview, actions.run);
  useReorderShortcuts({
    enabled,
    document,
    selection,
    onChange: edits.update,
  });

  return {
    initialPage,
    kind,
    preview,
    onSelection,
    /** The page as shown, with the open copy's elements in its place. */
    document,
    surfaceRef,
    tool,
    setTool,
    autosaves,
    sizes,
    lists,
    limits,
    state,
    history,
    shown,
    copy,
    edits,
    selection,
    placement,
    removal,
    actions,
    autosave,
    leaving,
    unsaved,
    canSave,
    save,
    /** Loads the saved page over the edits. */
    reload: () =>
      state.reload(() => {
        history.clear();
        autosave.reset();
      }),
  };
}

export type PageEditor = ReturnType<typeof usePageEditor>;

export const PageEditorContext = createContext<PageEditor | null>(null);

/** The page editor around a component. */
export function useEditor() {
  const editor = use(PageEditorContext);

  if (!editor) {
    throw new Error('This belongs inside a page editor.');
  }

  return editor;
}
