import { projectType } from '@texivora/kernel';
import { AppWindow, Database, FileCode, Server } from 'lucide-react';
import { z } from 'zod';

export const projectTypes = {
  application: {
    label: 'Application',
    description:
      'Build an interactive experience with pages and backend functionality.',
    icon: AppWindow,
    tools: ['Pages', 'Components', 'Data', 'Logic', 'Plugins'],
  },
  'static-site': {
    label: 'Static site',
    description: 'Compose pages and content without a running backend.',
    icon: FileCode,
    tools: ['Pages', 'Components', 'Assets'],
  },
  cms: {
    label: 'CMS',
    description: 'Manage structured content for your own sites and services.',
    icon: Database,
    tools: ['Collections', 'Content', 'Assets'],
  },
  api: {
    label: 'API/backend',
    description: 'Build hosted data and service functionality.',
    icon: Server,
    tools: ['Data', 'Endpoints', 'Logic', 'Plugins'],
  },
} satisfies Record<
  z.infer<typeof projectType>,
  {
    label: string;
    description: string;
    icon: typeof AppWindow;
    tools: string[];
  }
>;

export const creationSearch = z.object({
  panel: z.literal('create-project').optional().catch(undefined),
  type: projectType.optional().catch(undefined),
});
