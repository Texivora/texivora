import { useDebouncer } from '@tanstack/react-pacer';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { Input } from '@texivora/ui/components/input';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useSettings } from './use-settings';

export function SettingsFilter() {
  const { settingsQuery, section } = useSettings();
  const [draft, setDraft] = useState({
    source: settingsQuery,
    value: settingsQuery,
  });
  const value = draft.source === settingsQuery ? draft.value : settingsQuery;
  const pathname = useLocation({ select: (location) => location.pathname });
  const router = useRouter();
  const navigate = useNavigate();
  const debouncer = useDebouncer(
    (query: string, source: string, path: string) => {
      const location = router.state.location;

      if (
        location.pathname !== path ||
        (location.search.settingsQuery ?? '') !== source
      ) {
        return;
      }

      void navigate({
        to: '.',
        replace: true,
        search: (previous) => ({
          ...previous,
          settingsQuery: query || undefined,
        }),
      });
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
          debouncer.maybeExecute(event.target.value, settingsQuery, pathname);
        }}
      />
    </div>
  );
}
