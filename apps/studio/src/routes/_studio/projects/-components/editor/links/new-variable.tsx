import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Plus } from 'lucide-react';
import { useProjectPermission } from '../../../-hooks/project-access';

/** Opens the dialog that makes a variable, from a menu of them. */
export function NewVariableLink({ onClick }: { onClick?: () => void }) {
  const canEditData = useProjectPermission('editor.editData');

  if (!canEditData) {
    return null;
  }

  return (
    <Button
      asChild
      variant='ghost'
      size='sm'
      className='h-7 w-full justify-start px-2 text-xs'
    >
      <Link
        to='.'
        resetScroll={false}
        search={(previous) => ({ ...previous, variable: 'new' })}
        onClick={onClick}
      >
        <Plus />
        New variable
      </Link>
    </Button>
  );
}
