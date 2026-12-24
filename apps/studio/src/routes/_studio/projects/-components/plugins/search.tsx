import { useDebouncer } from '@tanstack/react-pacer';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Input } from '@texivora/ui/components/input';
import { Search } from 'lucide-react';
import { useState } from 'react';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/** A search through the plugins, sent to the URL once typing pauses. */
export function PluginSearch() {
  const { q } = pluginsRoute.useSearch();
  const navigate = useNavigate();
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
      // The URL has it now, so going back from here shows the earlier search.
      setDraft((current) =>
        current.value === next ? { source: sent, value: next } : current,
      );
    },
    { wait: 200 },
  );

  return (
    <div className='relative min-w-40 flex-1'>
      <Search
        aria-hidden='true'
        className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground'
      />
      <Input
        type='search'
        aria-label='Search plugins'
        placeholder='Search'
        className='h-8 w-full pl-8'
        maxLength={200}
        value={value}
        onChange={(event) => {
          setDraft({ source: q, value: event.target.value });
          sender.maybeExecute(event.target.value);
        }}
      />
    </div>
  );
}
