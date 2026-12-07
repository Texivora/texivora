import { useWorkspace } from '../../-hooks/workspace';

export function WorkspaceHeading() {
  const { selected } = useWorkspace();

  return (
    <div data-slot='workspace-heading' className='min-w-0 px-2 py-3'>
      <p className='truncate text-base font-semibold'>
        {selected?.name ?? 'All workspaces'}
      </p>
    </div>
  );
}
