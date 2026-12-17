import { getRouteApi } from '@tanstack/react-router';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import { useComponents, useSaveComponents } from '../../../-hooks/components';
import { useProjectApps } from '../../../-hooks/project-apps';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** `ids` with `id` in or out. */
function toggled(ids: string[], id: string, checked: boolean) {
  const others = ids.filter((item) => item !== id);

  return checked ? [...others, id] : others;
}

/**
 * The apps whose pages can place the component being designed. It stays in
 * at least one, and a change is saved at once.
 */
export function ComponentDetails() {
  const { component: componentId } = pageRoute.useSearch();
  const { document } = useComponents();
  const apps = useProjectApps();
  const save = useSaveComponents();
  const item = document.components.find(
    (component) => component.id === componentId,
  );

  if (!item) {
    return null;
  }

  return (
    <section aria-label='Component details' className='space-y-3 p-4'>
      <div className='space-y-1'>
        <h3 className='text-xs font-semibold'>Apps</h3>
        <p className='text-xs text-muted-foreground'>
          Pages of these apps can place copies of {item.name}.
        </p>
      </div>
      {apps.map((app) => {
        const checked = item.scope.apps.includes(app.id);
        const id = `component-app-${app.id}`;

        return (
          <div key={app.id} className='flex items-center gap-2'>
            <Checkbox
              id={id}
              checked={checked}
              disabled={
                save.isPending || (checked && item.scope.apps.length === 1)
              }
              onCheckedChange={(next) =>
                save.mutate((saved) => ({
                  ...saved,
                  components: saved.components.map((component) =>
                    component.id === item.id
                      ? {
                          ...component,
                          scope: {
                            apps: toggled(
                              component.scope.apps,
                              app.id,
                              next === true,
                            ),
                          },
                        }
                      : component,
                  ),
                }))
              }
            />
            <Label htmlFor={id} className='text-xs font-normal'>
              {app.name}
            </Label>
          </div>
        );
      })}
    </section>
  );
}
