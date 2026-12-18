import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { defaultAppearance } from '@texivora/kernel';
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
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
      <SettingsRow>
        <FieldContent>
          <FieldLabel htmlFor='autosave'>Autosave</FieldLabel>
          <FieldDescription id='autosave-description'>
            Save pages and components as you edit them. Autosaved changes go
            live only when you publish.
          </FieldDescription>
        </FieldContent>
        <div className='space-y-2'>
          <Switch
            id='autosave'
            aria-describedby='autosave-description'
            checked={save.isPending ? save.variables : data.autosave}
            disabled={save.isPending}
            onCheckedChange={(autosave) => save.mutate(autosave)}
          />
          {save.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Unable to change autosave. Please try again.
            </p>
          )}
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
