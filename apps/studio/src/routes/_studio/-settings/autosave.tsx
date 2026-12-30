import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { defaultAppearance } from '@texivora/kernel';
import { SettingsGroup } from '@texivora/ui/components/settings';
import { Switch } from '@texivora/ui/components/switch';
import { saveAppearance } from '../../../server/functions';
import { appearanceQueryOptions } from '../-utils/appearance';

/** Turns saving pages and components as they are edited on or off. */
export function AutosaveSetting() {
  const queryClient = useQueryClient();
  const { data = defaultAppearance } = useQuery(appearanceQueryOptions);
  const save = useMutation({
    mutationFn: (autosave: boolean) => saveAppearance({ data: { autosave } }),
    onMutate: () =>
      queryClient.cancelQueries({ queryKey: appearanceQueryOptions.queryKey }),
    onSuccess: (value) =>
      queryClient.setQueryData(appearanceQueryOptions.queryKey, value),
  });

  return (
    <SettingsGroup>
      <ActionRow>
        <ActionRowTitle controlId='autosave'>Autosave</ActionRowTitle>
        <ActionRowDescription>
          <span id='autosave-description'>
            Save pages and components as you edit them. Autosaved changes go
            live only when you publish.
          </span>
        </ActionRowDescription>
        <ActionRowAction
          problem={
            save.isError
              ? 'Unable to change autosave. Please try again.'
              : undefined
          }
        >
          <Switch
            id='autosave'
            aria-describedby='autosave-description'
            checked={save.isPending ? save.variables : data.autosave}
            disabled={save.isPending}
            onCheckedChange={(autosave) => save.mutate(autosave)}
          />
        </ActionRowAction>
      </ActionRow>
    </SettingsGroup>
  );
}
