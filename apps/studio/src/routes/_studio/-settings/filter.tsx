import { useDebouncer } from '@tanstack/react-pacer';
import { useLocation, useRouter } from '@tanstack/react-router';
import { Input } from '@texivora/ui/components/input';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useSettingsNavigate } from './mask';
import { useSettings } from './use-settings';

export function SettingsFilter() {
  const { settingsQuery, section } = useSettings();
  const [draft, setDraft] = useState({
    source: settingsQuery,
    value: settingsQuery,
  });
  const value = draft.source === settingsQuery ? draft.value : settingsQuery;
  const settingsPath = useLocation({
    select: (location) => location.search.settings,
  });
  const router = useRouter();
  const navigateSettings = useSettingsNavigate();
  const debouncer = useDebouncer(
    (query: string, source: string, path: string | undefined) => {
      const location = router.state.location;

      if (
        location.search.settings !== path ||
        (location.search.settingsQuery ?? '') !== source
      ) {
        return;
      }

      void navigateSettings({ settingsQuery: query || undefined }, true);
    },
    { wait: 300 },
  );

  return (
    <div className='relative min-w-40 flex-1'>
      <Search
        aria-hidden='true'
        className='pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground'
      />
      <Input
        aria-label='Filter settings resources'
        maxLength={100}
        placeholder={`Find ${section}…`}
        value={value}
        className='h-10 bg-background px-3 py-2 pl-9'
        onChange={(event) => {
          setDraft({ source: settingsQuery, value: event.target.value });
          debouncer.maybeExecute(
            event.target.value,
            settingsQuery,
            settingsPath,
          );
        }}
      />
    </div>
  );
}
