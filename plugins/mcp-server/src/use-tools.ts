import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { chosenFrom, core } from '@texivora/core-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { type z } from 'zod';
import { mcpServer, type SavedTool, type ToolDraft } from './index';

function toolsKey(projectId: string) {
  return ['mcp-server', projectId];
}

export function useTools(projectId: string) {
  const { query } = usePlugin(mcpServer);

  return useQuery({
    queryKey: [...toolsKey(projectId), 'list'],
    queryFn: () => query('list'),
  });
}

/** What tools can be made of, and where agents connect. */
export function useToolParts(projectId: string) {
  const { query } = usePlugin(core);

  return useQuery({
    queryKey: [...toolsKey(projectId), 'parts'],
    queryFn: () => query('toolParts'),
  });
}

/** What there is to choose from for one value, such as files by their name. */
export function useToolChoices(
  projectId: string,
  pluginId: string,
  from: z.infer<typeof chosenFrom>,
) {
  const { query } = usePlugin(core);

  return useQuery({
    queryKey: [...toolsKey(projectId), 'choices', pluginId, from],
    queryFn: () => query('toolChoices', { pluginId, from }),
  });
}

function useToolChange<Input>(
  projectId: string,
  mutationFn: (input: Input) => Promise<unknown>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    // Also after a failure, as someone else may have changed them.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: [...toolsKey(projectId), 'list'],
      }),
  });
}

export function useSaveTool(projectId: string) {
  const { action } = usePlugin(mcpServer);

  return useToolChange(projectId, (tool: ToolDraft) => action('save', tool));
}

export function useSetOn(projectId: string) {
  const { action } = usePlugin(mcpServer);

  return useToolChange(projectId, (tool: Pick<SavedTool, 'id' | 'isOn'>) =>
    action('setOn', tool),
  );
}

export function useRemoveTool(projectId: string) {
  const { action } = usePlugin(mcpServer);

  return useToolChange(projectId, (id: string) => action('remove', { id }));
}

/** Why something failed, in words for the person who did it. */
export function reasonOf(error: unknown) {
  return (
    (isPluginError(error) ? error.reason : undefined) ??
    'That did not work. Please try again.'
  );
}
