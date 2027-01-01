import { defineViews } from '@texivora/plugin-sdk-react';
import type { ScreenProps } from '@texivora/tabs-plugin';
import { mcpServer } from './index';
import { ToolEditor } from './tool-editor';
import { ToolList, ToolsLoading, ToolsLoadingActions } from './tool-list';

/** The tools of a project, or the one that is open. The address has which. */
function Screen({ projectId, opened, onOpen, addressOf }: ScreenProps) {
  return opened ? (
    <ToolEditor
      // Another tool has nothing of this one.
      key={opened}
      projectId={projectId}
      id={opened === 'new' ? undefined : opened}
      list={addressOf()}
      onDone={() => onOpen()}
    />
  ) : (
    <ToolList projectId={projectId} addressOf={addressOf} />
  );
}

export const views = defineViews(mcpServer, {
  screen: Screen,
  loading: ToolsLoading,
  loadingActions: ToolsLoadingActions,
});
