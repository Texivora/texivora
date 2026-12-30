import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type PageRole, rolePages } from '@texivora/kernel';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { createPageMutationOptions } from '../../-utils/pages';

/**
 * An app's Not found or Error page before anyone has edited it. Opening it
 * makes the page, with the design sites show until then.
 */
export function RolePageButton({
  projectId,
  partId,
  role,
}: {
  projectId: string;
  partId: string;
  role: PageRole;
}) {
  const navigate = useNavigate();
  const { name } = rolePages[role];
  const creation = useMutation(createPageMutationOptions());

  return (
    <div className='mb-1 flex'>
      <SidebarItem
        label={name}
        icon='file'
        isDisabled={creation.isPending}
        onPress={() =>
          creation.mutate(
            { data: { projectId, partId, name, role } },
            {
              onSuccess: (page) =>
                void navigate({
                  to: '/projects/$projectId/apps/$partId/pages/$pageId',
                  params: { projectId, partId, pageId: page.id },
                  search: {},
                }),
            },
          )
        }
      />
    </div>
  );
}
