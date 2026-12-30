import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { SidebarSearch } from './index';

function SearchView({
  label,
  placeholder,
  value,
  onChange,
  parts,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  parts: { root: string };
}) {
  return (
    <Input
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn('mb-3 h-8 shrink-0', parts.root)}
    />
  );
}

/** What draws the parts that are more than elements, for the host. */
export const views: readonly DefinedViews[] = [
  defineView(SidebarSearch, SearchView),
];
