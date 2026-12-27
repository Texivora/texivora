import { useBlocker } from '@tanstack/react-router';
import { useStudioTabs } from '../../../../-components/tabs/state';

/** The component a location's editor shows instead of its page. */
function editedComponent(search: object) {
  return 'component' in search ? search.component : undefined;
}

function opensPublishing(search: object) {
  return 'panel' in search && search.panel === 'publish';
}

/**
 * Saves what is edited before something else takes its place, and holds back
 * leaving a page whose edits are not saved until someone decides.
 */
export function useLeaveGuard({
  flushPage,
  flushCopies,
  flushLists,
  hasUnsaved,
}: {
  flushPage: () => Promise<unknown>;
  /** Saves components edited through copies. Resolves to whether all are. */
  flushCopies: () => Promise<boolean>;
  flushLists: () => Promise<void>;
  hasUnsaved: () => boolean;
}) {
  const tabs = useStudioTabs();
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      const leaving = current.pathname !== next.pathname;
      const switching = leaving && tabs.isSwitching(next.pathname);

      if (
        leaving ||
        editedComponent(current.search) !== editedComponent(next.search)
      ) {
        await flushCopies();
        await flushPage();
      }

      return leaving && !switching && hasUnsaved();
    },
    // Drafts are kept as tab drafts, and the Studio shell warns before the
    // browser leaves with any, so a refresh Studio confirmed is not asked
    // about twice.
    enableBeforeUnload: false,
    withResolver: true,
  });

  // Publishing uses what is saved, so it opens once everything is. What could
  // not be saved says so itself.
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (opensPublishing(current.search) || !opensPublishing(next.search)) {
        return false;
      }

      const complete = await flushCopies();
      const listsSaved = await flushLists().then(
        () => true,
        () => false,
      );
      await flushPage();

      return !complete || !listsSaved;
    },
    enableBeforeUnload: false,
  });

  return blocker;
}
