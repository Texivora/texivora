import { useNavigate } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { Input } from '@texivora/ui/components/input';
import { useSettings } from './use-settings';

export function SettingsFilter() {
  const { settingsQuery, section } = useSettings();
  const navigate = useNavigate();

  return (
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
      <Input
        aria-label="Filter settings resources"
        maxLength={100}
        placeholder={`Find ${section}…`}
        value={settingsQuery}
        className="h-10 bg-background pl-9"
        onChange={(event) => {
          void navigate({
            to: '.',
            replace: true,
            search: (previous) => ({ ...previous, settingsQuery: event.target.value || undefined }),
          });
        }}
      />
    </div>
  );
}
