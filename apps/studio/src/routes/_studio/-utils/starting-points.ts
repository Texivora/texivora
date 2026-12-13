import { type StartingPoint, startingPoint } from '@texivora/kernel';
import { AppWindow, File, Globe, Server, Smartphone } from 'lucide-react';
import { z } from 'zod';

type StartingPointDetails = {
  label: string;
  description: string;
  icon: typeof AppWindow;
};

export const startingPoints = {
  website: {
    label: 'Website',
    description: 'Compose pages and content for a site visitors browse.',
    icon: Globe,
  },
  'web-app-with-backend': {
    label: 'Web app with backend',
    description: 'Build an interactive web app with its own data and logic.',
    icon: AppWindow,
  },
  'mobile-app': {
    label: 'Mobile app',
    description: 'Design phone screens backed by hosted data and logic.',
    icon: Smartphone,
  },
  backend: {
    label: 'Backend only',
    description: 'Build hosted data and service functionality.',
    icon: Server,
  },
  blank: {
    label: 'Blank',
    description: 'Start with one empty Web app and add parts as you go.',
    icon: File,
  },
} satisfies Record<StartingPoint, StartingPointDetails>;

export const creationSearch = z.object({
  panel: z.literal('create-project').optional().catch(undefined),
  start: startingPoint.optional().catch(undefined),
});
