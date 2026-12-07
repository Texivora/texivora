import { useNavigate } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Layers } from 'lucide-react';
import { WorkspaceAvatar } from '../-components/navigation/workspace-avatar';
import { useSettings } from './use-settings';

export function SettingsWorkspaceFilter() {
  const { workspaceFilter, workspaces } = useSettings();
  const navigate = useNavigate();

  return (
    <Select
      value={workspaceFilter ?? 'all'}
      onValueChange={(workspace) => {
        void navigate({
          to: '.',
          search: (previous) => ({
            ...previous,
            workspace: workspace === 'all' ? undefined : workspace,
          }),
        });
      }}
    >
      <SelectTrigger
        aria-label='Filter by workspace'
        className='h-10 w-full px-3 py-2 data-[size=default]:h-10 sm:w-48'
      >
        <SelectValue placeholder='All workspaces' />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='all'>
          <span className='flex items-center gap-2'>
            <Layers aria-hidden='true' className='size-5' />
            All workspaces
          </span>
        </SelectItem>
        {workspaces.data?.map((workspace) => (
          <SelectItem key={workspace.id} value={workspace.id}>
            <span className='flex items-center gap-2'>
              <span aria-hidden='true'>
                <WorkspaceAvatar
                  name={workspace.name}
                  imageUrl={workspace.imageUrl}
                  className='size-5 shrink-0 rounded-sm'
                />
              </span>
              <span className='truncate'>{workspace.name}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
