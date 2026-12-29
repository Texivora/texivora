import { projectRole } from '@texivora/kernel';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import { useId } from 'react';
import {
  projectRoles,
  useProjectWorkspaceRoles,
} from '../../../../applications/-components/roles';
import { useHiddenFrom, useHidePage } from '../../../-hooks/hidden-pages';
import { useEditor } from './editor';

/** Which roles can't see the page, for who shares the project. */
export function PageAccess() {
  const {
    initialPage: { id: pageId, applicationId },
  } = useEditor();
  const { canChoose } = useHiddenFrom(pageId);

  return canChoose ? (
    <PageRoles pageId={pageId} projectId={applicationId} />
  ) : null;
}

function PageRoles({
  pageId,
  projectId,
}: {
  pageId: string;
  projectId: string;
}) {
  const { roles, isLoaded } = useHiddenFrom(pageId);
  const { mutate } = useHidePage(pageId);
  const ownRoles = useProjectWorkspaceRoles(projectId);
  const id = useId();
  const options = [
    ...projectRole.options.map((role) => ({
      id: role,
      name: projectRoles[role].label,
    })),
    ...ownRoles,
  ];

  return (
    <section aria-labelledby={id} className='space-y-3 p-4'>
      <h3 id={id} className='text-xs font-semibold'>
        Hide in Studio from
      </h3>
      <div className='grid gap-2.5'>
        {options.map((role) => (
          <Label
            key={role.id}
            htmlFor={`${id}-${role.id}`}
            className='cursor-pointer font-normal'
          >
            <Checkbox
              id={`${id}-${role.id}`}
              checked={roles.includes(role.id)}
              disabled={!isLoaded}
              onCheckedChange={(checked) =>
                mutate(
                  checked
                    ? [...roles, role.id]
                    : roles.filter((other) => other !== role.id),
                )
              }
            />
            {role.name}
          </Label>
        ))}
      </div>
      <p className='text-xs text-muted-foreground'>
        People with these roles, and their agents, can't open this page or see
        its name. Once the site is published, everyone can visit it.
      </p>
    </section>
  );
}
