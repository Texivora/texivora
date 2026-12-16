import type { VariableScope } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { ChevronsUpDown } from 'lucide-react';
import { useEditedPage } from '../../../-hooks/edited-page';
import { useProjectApps } from '../../../-hooks/project-apps';
import { scopeSummary } from '../../../-utils/variables';

/** `ids` with `id` in or out. */
function toggled(ids: string[], id: string, checked: boolean) {
  const others = ids.filter((item) => item !== id);

  return checked ? [...others, id] : others;
}

/** Keeps the menu open, so several pages can be chosen in a row. */
function keepOpen(event: Event) {
  event.preventDefault();
}

/**
 * Where a variable is offered: the whole project, then each app, which
 * covers its pages and any added later, with its pages beneath it.
 */
export function ScopeSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: VariableScope;
  onChange: (scope: VariableScope) => void;
}) {
  const apps = useProjectApps();
  const page = useEditedPage();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          id={id}
          type='button'
          variant='outline'
          className='w-full cursor-pointer justify-between font-normal'
        >
          {scopeSummary(value, page)}
          <ChevronsUpDown className='size-4 text-muted-foreground' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align='start'
        className='max-h-80 w-(--radix-dropdown-menu-trigger-width)'
      >
        <DropdownMenuCheckboxItem
          checked={value.project}
          className='cursor-pointer'
          onSelect={keepOpen}
          onCheckedChange={(project) => onChange({ ...value, project })}
        >
          Whole project
        </DropdownMenuCheckboxItem>
        {apps.map((app) => {
          const wholeApp = value.project || value.apps.includes(app.id);

          return (
            <DropdownMenuGroup key={app.id}>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={wholeApp}
                disabled={value.project}
                className='cursor-pointer font-medium'
                onSelect={keepOpen}
                onCheckedChange={(checked) =>
                  onChange({
                    ...value,
                    apps: toggled(value.apps, app.id, checked),
                  })
                }
              >
                {app.name}
                <span className='ml-auto text-xs text-muted-foreground'>
                  All pages
                </span>
              </DropdownMenuCheckboxItem>
              {app.pages.map((item) => (
                <DropdownMenuCheckboxItem
                  key={item.id}
                  checked={wholeApp || value.pages.includes(item.id)}
                  disabled={wholeApp}
                  className='cursor-pointer pl-10'
                  onSelect={keepOpen}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...value,
                      pages: toggled(value.pages, item.id, checked),
                    })
                  }
                >
                  {item.name}
                  {item.id === page.id && (
                    <span className='ml-auto text-xs text-muted-foreground'>
                      This page
                    </span>
                  )}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
