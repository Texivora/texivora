import { createServerFn } from '@tanstack/react-start';

import { getRequestHeaders } from '@tanstack/react-start/server';

import { applicationInput, PlatformError, workspaceInput } from '@management-platform/kernel';

import { z } from 'zod';

import { createContext, requireActor } from './context';

import { createManagement } from './management';

import { createSharing } from './sharing';

async function withManagement<T>(handler: (management: ReturnType<typeof createManagement>) => Promise<T>) {
  const context = createContext();

  try {
    const actor = await requireActor(context, getRequestHeaders());

    return await handler(createManagement(context.db, actor.id, context.executionId));
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: 'request.failed',
        executionId: context.executionId,
        code: error instanceof PlatformError ? error.code : 'internal_error',
      }),
    );

    if (error instanceof PlatformError) {
      throw new Error(error.message);
    }

    throw new Error('Your request could not be completed. Please try again.');
  } finally {
    await context.close();
  }
}

export const getSession = createServerFn({ method: 'GET' }).handler(async () => {
  const context = createContext();

  try {
    const session = await context.auth.api.getSession({ headers: getRequestHeaders() });

    return session ? { id: session.user.id, name: session.user.name, email: session.user.email } : null;
  } finally {
    await context.close();
  }
});

export const listWorkspaces = createServerFn({ method: 'GET' }).handler(() => withManagement((management) => management.listWorkspaces()));
export const listApplications = createServerFn({ method: 'GET' }).handler(() =>
  withManagement((management) => management.listApplications()),
);
export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().optional(), value: workspaceInput }))
  .handler(({ data }) => withManagement((management) => management.saveWorkspace(data.value, data.id)));
export const saveApplication = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().optional(), workspaceId: z.string(), value: applicationInput }))
  .handler(({ data }) => withManagement((management) => management.saveApplication(data.workspaceId, data.value, data.id)));

async function withSharing<T>(
  handler: (sharing: ReturnType<typeof createSharing>, context: ReturnType<typeof createContext>) => Promise<T>,
) {
  const context = createContext();

  try {
    const actor = await requireActor(context, getRequestHeaders());

    return await handler(createSharing(context.db, actor, context.executionId), context);
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: 'request.failed',
        executionId: context.executionId,
        code: error instanceof PlatformError ? error.code : 'internal_error',
      }),
    );

    if (error instanceof PlatformError) {
      throw new Error(error.message);
    }

    throw new Error('Your request could not be completed. Please try again.');
  } finally {
    await context.close();
  }
}

export const inviteClient = createServerFn({ method: 'POST' })
  .validator(z.object({ applicationId: z.string().min(1), email: z.email().transform((value) => value.toLowerCase()) }))
  .handler(({ data }) =>
    withSharing(async (sharing, context) => {
      const invitation = await sharing.invite(data.applicationId, data.email);
      const link = new URL('/invitations', context.baseUrl);
      link.hash = invitation.token;

      try {
        await context.sendEmail(
          data.email,
          'An application has been shared with you',
          `Sign in with this email address and accept your invitation: ${link.href}\nThis invitation expires in 48 hours.`,
        );
      } catch (error) {
        console.warn(
          JSON.stringify({
            event: 'request.failed',
            executionId: context.executionId,
            code: error instanceof PlatformError ? error.code : 'internal_error',
          }),
        );
        await sharing.revoke(data.applicationId, { invitationId: invitation.invitationId });

        throw error;
      }

      return { sent: true };
    }),
  );

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(z.object({ token: z.string().min(60).max(200) }))
  .handler(({ data }) => withSharing((sharing) => sharing.accept(data.token)));

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(z.object({ applicationId: z.string().min(1) }))
  .handler(({ data }) => withSharing((sharing) => sharing.listAccess(data.applicationId)));

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(
    z
      .object({ applicationId: z.string().min(1), userId: z.string().optional(), invitationId: z.string().optional() })
      .refine((value) => Boolean(value.userId) !== Boolean(value.invitationId)),
  )
  .handler(({ data: { applicationId, ...target } }) => withSharing((sharing) => sharing.revoke(applicationId, target)));
