import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import {
  applicationIconSource,
  applicationInput,
  workspaceInput,
} from '@texivora/kernel';
import { z } from 'zod';
import { sessionRequestHeaders } from './auth-transport';
import type { createContext } from './context';
import { requireActor } from './context';
import { validateRequestInput } from './input';
import type { Operation } from './logger';
import { createManagement } from './management';
import { withServerContext } from './request';
import { createSharing, findOpenInvitation } from './sharing';

async function withManagement<T>(
  operation: Operation,
  handler: (management: ReturnType<typeof createManagement>) => Promise<T>,
) {
  return withServerContext(operation, async (context) => {
    const actor = await requireActor(context, getRequestHeaders());

    return handler(createManagement(context.db, actor.id, context.executionId));
  });
}

export const getSession = createServerFn({ method: 'GET' }).handler(() =>
  withServerContext('session.read', async (context) => {
    const session = await context.auth.api.getSession({
      headers: sessionRequestHeaders(getRequestHeaders()),
    });

    return session
      ? {
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
        }
      : null;
  }),
);

export const listWorkspaces = createServerFn({ method: 'GET' }).handler(() =>
  withManagement('workspaces.list', (management) =>
    management.listWorkspaces(),
  ),
);
export const listApplications = createServerFn({ method: 'GET' }).handler(() =>
  withManagement('applications.list', (management) =>
    management.listApplications(),
  ),
);
const settingsFilterInput = z.object({
  query: z.string().trim().max(100).default(''),
  workspace: z.uuid().optional(),
});

export const searchWorkspaceSettings = createServerFn({ method: 'GET' })
  .validator(validateRequestInput('workspaces.list', settingsFilterInput))
  .handler(({ data }) =>
    withManagement('workspaces.list', (management) =>
      management.listWorkspaces(data.query),
    ),
  );

export const searchApplicationSettings = createServerFn({ method: 'GET' })
  .validator(validateRequestInput('applications.list', settingsFilterInput))
  .handler(({ data }) =>
    withManagement('applications.list', (management) =>
      management.searchManagedApplications(data.query, data.workspace),
    ),
  );

export const saveWorkspace = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'workspace.save',
      z.object({ id: z.string().optional(), value: workspaceInput }),
    ),
  )
  .handler(({ data }) =>
    withManagement('workspace.save', (management) =>
      management.saveWorkspace(data.value, data.id),
    ),
  );

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'workspace.delete',
      z.object({ id: z.string().min(1) }),
    ),
  )
  .handler(({ data }) =>
    withManagement('workspace.delete', (management) =>
      management.deleteWorkspace(data.id),
    ),
  );
export const saveApplication = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'application.save',
      z.object({
        id: z.string().optional(),
        workspaceId: z.string(),
        value: applicationInput,
      }),
    ),
  )
  .handler(({ data }) =>
    withManagement('application.save', (management) =>
      management.saveApplication(data.workspaceId, data.value, data.id),
    ),
  );

export const setApplicationIconSource = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'application_icon.select',
      z.object({ id: z.string().min(1), source: applicationIconSource }),
    ),
  )
  .handler(({ data }) =>
    withManagement('application_icon.select', (management) =>
      management.setApplicationIconSource(data.id, data.source),
    ),
  );

async function withSharing<T>(
  operation: Operation,
  handler: (
    sharing: ReturnType<typeof createSharing>,
    context: ReturnType<typeof createContext>,
  ) => Promise<T>,
) {
  return withServerContext(operation, async (context) => {
    const actor = await requireActor(context, getRequestHeaders());

    return handler(
      createSharing(context.db, actor, context.executionId),
      context,
    );
  });
}

export const inviteClient = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'invitation.create',
      z.object({
        applicationId: z.string().min(1),
        email: z.email().transform((value) => value.toLowerCase()),
      }),
    ),
  )
  .handler(({ data }) =>
    withSharing('invitation.create', async (sharing, context) => {
      const invitation = await sharing.invite(data.applicationId, data.email);
      const link = new URL(`/invitations/${invitation.token}`, context.baseUrl);

      try {
        await context.sendEmail(
          data.email,
          'An application has been shared with you',
          `Open this link to create your account or sign in with this email address, then accept your invitation: ${link.href}\nThis invitation expires in 48 hours.`,
        );
      } catch (error) {
        context.logger.diagnostic('email.delivery_failed');
        await sharing.revoke(data.applicationId, {
          invitationId: invitation.invitationId,
        });

        throw error;
      }

      return { sent: true };
    }),
  );

// POST keeps the token out of server-function URLs.
export const getInvitation = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput('invitation.read', z.object({ token: z.string() })),
  )
  .handler(({ data }) =>
    withServerContext('invitation.read', async (context) => {
      const [invitation, session] = await Promise.all([
        findOpenInvitation(context.db, data.token),
        context.auth.api.getSession({
          headers: sessionRequestHeaders(getRequestHeaders()),
        }),
      ]);
      const userEmail = session?.user.email ?? null;

      return {
        isOpen: Boolean(invitation),
        isRecipient: invitation?.email === userEmail?.toLowerCase(),
        userEmail,
      };
    }),
  );

export const acceptInvitation = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput('invitation.accept', z.object({ token: z.uuid() })),
  )
  .handler(({ data }) =>
    withSharing('invitation.accept', (sharing) => sharing.accept(data.token)),
  );

export const listApplicationAccess = createServerFn({ method: 'GET' })
  .validator(
    validateRequestInput(
      'application_access.list',
      z.object({ applicationId: z.string().min(1) }),
    ),
  )
  .handler(({ data }) =>
    withSharing('application_access.list', (sharing) =>
      sharing.listAccess(data.applicationId),
    ),
  );

export const revokeApplicationAccess = createServerFn({ method: 'POST' })
  .validator(
    validateRequestInput(
      'application_access.revoke',
      z
        .object({
          applicationId: z.string().min(1),
          userId: z.string().optional(),
          invitationId: z.string().optional(),
        })
        .refine(
          (value) => Boolean(value.userId) !== Boolean(value.invitationId),
        ),
    ),
  )
  .handler(({ data: { applicationId, ...target } }) =>
    withSharing('application_access.revoke', (sharing) =>
      sharing.revoke(applicationId, target),
    ),
  );
