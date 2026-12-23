import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type PageRole, rolePages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { FileText } from 'lucide-react';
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
    <Button
      type='button'
      variant='ghost'
      size='sm'
      className='mb-1 w-full cursor-pointer justify-start'
      disabled={creation.isPending}
      onClick={() =>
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
    >
      <FileText className='size-3.5 shrink-0' />
      <span className='truncate'>{name}</span>
    </Button>
  );
}
