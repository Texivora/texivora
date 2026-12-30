import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { permissions, type Rule } from './index';
import { isSameRule } from './rules';

const noRules: Rule[] = [];

function rulesKey(projectId: string) {
  return ['permissions', 'rules', projectId];
}

/** What the owner decided about single things in a project. */
export function useRules(projectId: string) {
  const { query } = usePlugin(permissions);
  const { data = noRules } = useQuery({
    queryKey: rulesKey(projectId),
    queryFn: () => query('rules'),
    staleTime: 30_000,
  });

  return data;
}

/** Sets a rule in place of the one before. Without parts, that one goes. */
export function useRuleChange(projectId: string) {
  const queryClient = useQueryClient();
  const { action } = usePlugin(permissions);
  const queryKey = rulesKey(projectId);

  return useMutation({
    mutationFn: async ({
      parts,
      prepare,
      ...rule
    }: Omit<Rule, 'parts'> & {
      /** Empty for all of it. */
      parts: string[] | undefined;
      prepare?: () => Promise<void>;
    }) => {
      await prepare?.();
      await (parts
        ? action('saveRule', { ...rule, parts })
        : action('deleteRule', rule));
    },
    // One at a time, so that the last choice is the one that stays.
    scope: { id: queryKey.join('/') },
    onMutate: async ({ parts, prepare: _, ...rule }) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Rule[]>(queryKey, (rules = noRules) => [
        ...rules.filter((other) => !isSameRule(other, rule)),
        ...(parts ? [{ ...rule, parts }] : []),
      ]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
