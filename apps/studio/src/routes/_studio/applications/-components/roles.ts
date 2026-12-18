import type { ProjectRole } from '@texivora/kernel';

/** How Studio names each project role and says what it allows. */
export const projectRoles: Record<
  ProjectRole,
  { label: string; description: string }
> = {
  designer: {
    label: 'Designer',
    description: 'Edits pages, the theme and assets, and publishes.',
  },
  editor: {
    label: 'Editor',
    description: 'Edits content, such as collection items.',
  },
  viewer: { label: 'Viewer', description: 'Views the project.' },
};
