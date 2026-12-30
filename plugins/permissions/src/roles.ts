import type { projectAccess } from '@texivora/core-plugin';
import type { z } from 'zod';
import type { Role } from './index';

/** Everyone in a project can do this, whatever their role is. */
export const viewing = 'workspace.viewProject';

/** The roles that every workspace has. */
export const defaultRoles: readonly Role[] = [
  {
    id: 'designer',
    name: 'Designer',
    startsWith: 'everything',
    except: ['workspace.setSiteAddress'],
    isDefault: true,
  },
  {
    id: 'editor',
    name: 'Editor',
    startsWith: 'nothing',
    except: ['editor.editItems'],
    isDefault: true,
  },
  {
    id: 'viewer',
    name: 'Viewer',
    startsWith: 'nothing',
    except: [],
    isDefault: true,
  },
];

type Decided = Pick<Role, 'startsWith' | 'except'>;

/** Whether a role lets someone do this. */
export function allows({ startsWith, except }: Decided, action: string) {
  return except.includes(action) !== (startsWith === 'everything');
}

/** What a role allows in a project that someone has it in. */
export function accessWith(
  { startsWith, except }: Decided,
  projectId: string,
): z.infer<typeof projectAccess> {
  const others = except.filter((action) => action !== viewing);

  return {
    projectId,
    startsWith,
    except: startsWith === 'everything' ? others : [...others, viewing],
  };
}
