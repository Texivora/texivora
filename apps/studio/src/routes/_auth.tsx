import { createFileRoute, Outlet } from '@tanstack/react-router';
import { SilentUpdate } from './_auth/-components/silent-update';
import { AuthShell } from './_auth/-layout';

export const Route = createFileRoute('/_auth')({ component: Auth });

function Auth() {
  return (
    <>
      <AuthShell>
        <Outlet />
      </AuthShell>
      <SilentUpdate />
    </>
  );
}
