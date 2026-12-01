import { useWorkspace } from '../-hooks/workspace';

import { WorkspaceAvatar } from './workspace-avatar';

export function WorkspaceHeading() {
  const { selected } = useWorkspace();

  return (
    <div data-slot="workspace-heading" className="flex min-w-0 items-center gap-3 px-2 py-3">
      <WorkspaceAvatar name={selected?.name ?? 'All applications'} imageUrl={selected?.imageUrl} className="size-10 rounded-xl" />
      <div className="min-w-0">
        <p className="text-[10px] tracking-widest text-muted-foreground uppercase">Workspace</p>
        <p className="truncate text-sm font-semibold">{selected?.name ?? 'All applications'}</p>
      </div>
    </div>
  );
}
