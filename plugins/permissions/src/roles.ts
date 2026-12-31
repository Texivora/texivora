import type { projectAccess } from '@texivora/core-plugin';
import type { z } from 'zod';
import type { Role, Rule } from './index';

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
    // Everything that a site says and shows, and nothing of how it looks.
    except: [
      'editor.editContent',
      'editor.editImages',
      'editor.editItems',
      // The same items, for the agents of these people.
      'collections.list',
      'collections.items',
      'collections.add',
      'collections.change',
    ],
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

/** What a role allows in a project that someone has it in, with these rules. */
export function accessWith(
  { id, startsWith, except }: Decided & Pick<Role, 'id'>,
  projectId: string,
  rules: readonly Rule[],
): z.infer<typeof projectAccess> {
  const others = except.filter((action) => action !== viewing);

  return {
    projectId,
    startsWith,
    except: startsWith === 'everything' ? others : [...others, viewing],
    limits: rules
      .filter(({ role }) => role === null || role === id)
      .map(({ action, target, parts }) => ({ action, target, parts })),
  };
}
