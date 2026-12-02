import { createFileRoute, Outlet } from '@tanstack/react-router';
import { z } from 'zod';
import { SettingsShell } from './-settings/layout';
import { loadStudioData } from './-utils/queries';

const searchSchema = z.object({
  workspace: z.uuid().optional().catch(undefined),
  settingsQuery: z.string().max(100).optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/settings')({
  validateSearch: searchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  component: Settings,
});

function Settings() {
  return (
    <SettingsShell>
      <Outlet />
    </SettingsShell>
  );
}
