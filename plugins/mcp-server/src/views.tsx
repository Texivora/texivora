import { defineViews } from '@texivora/plugin-sdk-react';
import type { ScreenLoadingProps, ScreenProps } from '@texivora/tabs-plugin';
import { mcpServer } from './index';
import {
  ToolEditor,
  ToolLoadingContent,
  ToolLoadingHeader,
} from './tool-editor';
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

function Loading({ opened }: ScreenLoadingProps) {
  return opened ? <ToolLoadingContent /> : <ToolsLoading />;
}

function LoadingActions({ opened, addressOf }: ScreenLoadingProps) {
  return opened ? (
    <ToolLoadingHeader isNew={opened === 'new'} list={addressOf()} />
  ) : (
    <ToolsLoadingActions />
  );
}

export const views = defineViews(mcpServer, {
  screen: Screen,
  loading: Loading,
  loadingActions: LoadingActions,
});
