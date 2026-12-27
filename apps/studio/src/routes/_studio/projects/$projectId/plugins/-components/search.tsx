import { useDebouncer } from '@tanstack/react-pacer';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Input } from '@texivora/ui/components/input';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchKey } from '../../../../-hooks/search-key';
import { studioKeys } from '../../../../-utils/keybindings';
import { Shortcut } from '../../../-components/editor/shortcut';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/** The list that the search is for. */
export const pluginListId = 'plugin-list';

/** Whether the page of a plugin covers the list, where there is little room. */
function isListCovered() {
  return !document
    .getElementById(pluginListId)
    ?.checkVisibility({ visibilityProperty: true });
}

/** A search through the plugins, sent to the URL once typing pauses. */
export function PluginSearch({ disabled = false }: { disabled?: boolean }) {
  const { q } = pluginsRoute.useSearch();
  const navigate = useNavigate();
  const input = useSearchKey();
  const [draft, setDraft] = useState({ source: q, value: q ?? '' });
  // The URL wins when it changes from elsewhere, such as going back.
  const value =
    draft.source === q || (q ?? '') === draft.value.trim()
      ? draft.value
      : (q ?? '');
  const sender = useDebouncer(
    async (next: string) => {
      const sent = next.trim() || undefined;

      await navigate({
        to: '.',
        replace: true,
        resetScroll: false,
        search: (previous) => ({ ...previous, q: sent }),
      });

      // What is found would not be seen behind the page of a plugin.
      if (isListCovered()) {
        await navigate({
          from: '/projects/$projectId/plugins',
          to: '/projects/$projectId/plugins',
          search: (previous) => previous,
        });
      }

      // The URL has it now, so going back from here shows the earlier search.
      setDraft((current) =>
        current.value === next ? { source: sent, value: next } : current,
      );
    },
    { wait: 200 },
  );

  return (
    <search className='relative min-w-40 flex-1'>
      <Search
        aria-hidden='true'
        className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground'
      />
      <Input
        ref={input}
        type='search'
        disabled={disabled}
        aria-label='Search plugins'
        aria-controls={pluginListId}
        placeholder='Search'
        className='peer h-8 w-full pr-16 pl-8'
        maxLength={200}
        value={value}
        onChange={(event) => {
          setDraft({ source: q, value: event.target.value });
          sender.maybeExecute(event.target.value);
        }}
      />
      <Shortcut
        hotkey={studioKeys.find}
        className='pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 peer-focus:hidden peer-not-placeholder-shown:hidden'
      />
    </search>
  );
}
