import {
  applicationIconSource,
  applicationInput,
  workspaceInput,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { Auth } from '../auth/auth';
import { Config } from '../config/config';
import { Mailer } from '../email/mailer';
import type { BackendError } from '../errors';
import { Feedback } from '../feedback/feedback';
import type { Operation } from '../logging/logger';
import { Actor } from '../services/actor';
import { Applications } from '../services/applications';
import { Execution } from '../services/execution';
import { Sharing } from '../services/sharing';
import { Workspaces } from '../services/workspaces';
import type { BackendServices } from './services';

function define<S extends z.ZodType, A>(
  operation: Operation,
  input: S,
  run: (input: z.output<S>) => Effect.Effect<A, BackendError, BackendServices>,
) {
  return { operation, input, run };
}

// Anyone may call it. Its effect cannot use the signed-in user by accident.
const defineAnonymous = define;

// Runs only with a signed-in user, taken from the session and never from input.
function defineMember<S extends z.ZodType, A>(
  operation: Operation,
  input: S,
  run: (
    input: z.output<S>,
  ) => Effect.Effect<A, BackendError, BackendServices | Actor>,
) {
  return define(
    operation,
    input,
    Effect.fnUntraced(function* (value: z.output<S>) {
      const auth = yield* Auth;
      const actor = yield* auth.requireUser;

      return yield* run(value).pipe(Effect.provideService(Actor, actor));
    }),
  );
}

const noInput = z.undefined();
const settingsFilterInput = z.object({
  query: z.string().trim().max(100).default(''),
  workspace: z.uuid().optional(),
});

export const operations = {
  getSession: defineAnonymous('session.read', noInput, () =>
    Auth.use((auth) => auth.currentUser),
  ),
  getFeedbackAccess: defineMember('feedback_access.read', noInput, () =>
    Feedback.use((service) =>
      service.isAllowed.pipe(Effect.map((isAllowed) => ({ isAllowed }))),
    ),
  ),
  listWorkspaces: defineMember('workspaces.list', noInput, () =>
    Workspaces.use((service) => service.listWorkspaces()),
  ),
  listApplications: defineMember('applications.list', noInput, () =>
    Applications.use((service) => service.listApplications()),
  ),
  searchWorkspaceSettings: defineMember(
    'workspaces.list',
    settingsFilterInput,
    ({ query }) => Workspaces.use((service) => service.listWorkspaces(query)),
  ),
  searchApplicationSettings: defineMember(
    'applications.list',
    settingsFilterInput,
    ({ query, workspace }) =>
      Applications.use((service) =>
        service.searchManagedApplications(query, workspace),
      ),
  ),
  saveWorkspace: defineMember(
    'workspace.save',
    z.object({ id: z.string().optional(), value: workspaceInput }),
    ({ id, value }) =>
      Workspaces.use((service) => service.saveWorkspace(value, id)),
  ),
  deleteWorkspace: defineMember(
    'workspace.delete',
    z.object({ id: z.string().min(1) }),
    ({ id }) => Workspaces.use((service) => service.deleteWorkspace(id)),
  ),
  saveApplication: defineMember(
    'application.save',
    z.object({
      id: z.string().optional(),
      workspaceId: z.string(),
      value: applicationInput,
    }),
    ({ id, workspaceId, value }) =>
      Applications.use((service) =>
        service.saveApplication(workspaceId, value, id),
      ),
  ),
  setApplicationIconSource: defineMember(
    'application_icon.select',
    z.object({ id: z.string().min(1), source: applicationIconSource }),
    ({ id, source }) =>
      Applications.use((service) =>
        service.setApplicationIconSource(id, source),
      ),
  ),
  inviteClient: defineMember(
    'invitation.create',
    z.object({
      applicationId: z.string().min(1),
      email: z.email().transform((value) => value.toLowerCase()),
    }),
    Effect.fnUntraced(function* ({ applicationId, email }) {
      const sharing = yield* Sharing;
      const mailer = yield* Mailer;
      const config = yield* Config;
      const { logger } = yield* Execution;
      const invitation = yield* sharing.invite(applicationId, email);
      const link = new URL(
        `/invitations/${invitation.token}`,
        config.BETTER_AUTH_URL,
      );
      yield* mailer
        .send(
          email,
          'An application has been shared with you',
          `Open this link to create your account or sign in with this email address, then accept your invitation: ${link.href}\nThis invitation expires in 48 hours.`,
        )
        .pipe(
          Effect.tapError(() => {
            logger.diagnostic('email.delivery_failed');

            return sharing.revoke(applicationId, {
              invitationId: invitation.invitationId,
            });
          }),
        );

      return { sent: true };
    }),
  ),
  getInvitation: defineAnonymous(
    'invitation.read',
    z.object({ token: z.string() }),
    Effect.fnUntraced(function* ({ token }) {
      const sharing = yield* Sharing;
      const auth = yield* Auth;
      const [invitation, user] = yield* Effect.all(
        [sharing.findOpen(token), auth.currentUser],
        { concurrency: 'unbounded' },
      );
      const userEmail = user?.email ?? null;

      return {
        isOpen: Boolean(invitation),
        isRecipient: invitation?.email === userEmail?.toLowerCase(),
        userEmail,
      };
    }),
  ),
  acceptInvitation: defineMember(
    'invitation.accept',
    z.object({ token: z.uuid() }),
    ({ token }) => Sharing.use((service) => service.accept(token)),
  ),
  listApplicationAccess: defineMember(
    'application_access.list',
    z.object({ applicationId: z.string().min(1) }),
    ({ applicationId }) =>
      Sharing.use((service) => service.listAccess(applicationId)),
  ),
  revokeApplicationAccess: defineMember(
    'application_access.revoke',
    z
      .object({
        applicationId: z.string().min(1),
        userId: z.string().optional(),
        invitationId: z.string().optional(),
      })
      .refine((value) => Boolean(value.userId) !== Boolean(value.invitationId)),
    ({ applicationId, ...target }) =>
      Sharing.use((service) => service.revoke(applicationId, target)),
  ),
};

export type Operations = typeof operations;
export type OperationName = keyof Operations;
export type OperationInput<Name extends OperationName> = z.input<
  Operations[Name]['input']
>;
export type OperationOutput<Name extends OperationName> = Effect.Success<
  ReturnType<Operations[Name]['run']>
>;
