import { useHotkey } from '@tanstack/react-hotkeys';
import type { PageDocument } from '@texivora/kernel';
import { hasOpenDialog, studioKeys } from '../../../../-utils/keybindings';
import { moveInFlow } from '../../../-utils/layers';
import type { SelectionAction } from '../canvas/menu';
import type { PageSelection } from './selection';

/** Saves with the keyboard, also while typing in a field. */
export function useSaveShortcut(canSave: boolean, onSave: () => void) {
  useHotkey(
    studioKeys.save,
    () => {
      if (canSave && !hasOpenDialog()) {
        onSave();
      }
    },
    { ignoreInputs: false, preventDefault: true },
  );
}

export function useHistoryShortcuts(
  enabled: boolean,
  onTravel: (direction: 'undo' | 'redo') => void,
) {
  const options = { enabled, ignoreInputs: true, preventDefault: true };

  useHotkey(studioKeys.undo, () => onTravel('undo'), options);
  useHotkey(studioKeys.redo, () => onTravel('redo'), options);
  useHotkey('Mod+Y', () => onTravel('redo'), options);
}

/** Runs the actions of the canvas menu and the alignment controls. */
export function useLayerShortcuts(
  enabled: boolean,
  onAction: (action: SelectionAction) => void,
) {
  const options = { enabled, ignoreInputs: true };
  const claimed = { ...options, preventDefault: true };

  function run(action: SelectionAction) {
    if (
      !window.document.querySelector(
        '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
      )
    ) {
      onAction(action);
    }
  }

  useHotkey('Delete', () => run('delete'), options);
  useHotkey('Backspace', () => run('delete'), options);
  useHotkey(studioKeys.selectAll, () => run('all'), claimed);
  useHotkey('Mod+D', () => run('duplicate'), options);
  useHotkey('Mod+G', () => run('group'), claimed);
  useHotkey('Mod+Shift+G', () => run('ungroup'), claimed);
  useHotkey(studioKeys.alignLeft, () => run('align-left'), claimed);
  useHotkey(studioKeys.alignCenter, () => run('align-center'), claimed);
  useHotkey(studioKeys.alignRight, () => run('align-right'), claimed);
  useHotkey(studioKeys.alignTop, () => run('align-top'), claimed);
  useHotkey(studioKeys.alignMiddle, () => run('align-middle'), claimed);
  useHotkey(studioKeys.alignBottom, () => run('align-bottom'), claimed);
  useHotkey(
    studioKeys.distributeHorizontal,
    () => run('distribute-horizontal'),
    claimed,
  );
  useHotkey(
    studioKeys.distributeVertical,
    () => run('distribute-vertical'),
    claimed,
  );
}

/**
 * Moves the selected element one place along its stack with the arrow keys.
 * Only keys pressed on the canvas count, so they keep working in inspector
 * controls.
 */
export function useReorderShortcuts({
  enabled,
  document,
  selection,
  onChange,
}: {
  enabled: boolean;
  /** The page as shown. */
  document: PageDocument;
  selection: PageSelection;
  onChange: (document: PageDocument) => void;
}) {
  const options = { enabled, ignoreInputs: true };

  function move(
    event: KeyboardEvent,
    axis: 'vertical' | 'horizontal',
    step: -1 | 1,
  ) {
    const target = event.target;
    const onCanvas =
      target === window.document.body ||
      (target instanceof HTMLElement &&
        target.closest('[data-page-surface]') !== null);

    if (!onCanvas || hasOpenDialog() || selection.ids.length > 1) {
      return;
    }

    const next = moveInFlow(document, selection.selected.id, axis, step);

    if (next !== document) {
      event.preventDefault();
      onChange(next);
    }
  }

  useHotkey('ArrowUp', (event) => move(event, 'vertical', -1), options);
  useHotkey('ArrowDown', (event) => move(event, 'vertical', 1), options);
  useHotkey('ArrowLeft', (event) => move(event, 'horizontal', -1), options);
  useHotkey('ArrowRight', (event) => move(event, 'horizontal', 1), options);
}
