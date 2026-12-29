import { Effect } from 'effect';
import { z } from 'zod';
import { Auth } from '../../auth/auth';
import { Config } from '../../config/config';
import { Mailer } from '../../email/mailer';
import { Execution } from '../../services/execution';
import { Sharing } from '../../services/sharing';
import { assignableRole } from './application-access';
import { define } from './define';

const createInput = z.object({
  applicationId: z.string().min(1),
  email: z.email().transform((value) => value.toLowerCase()),
  role: assignableRole.default('viewer'),
});
const getInput = z.object({ token: z.string() });
const acceptInput = z.object({ token: z.uuid() });

const createInvitation = Effect.fnUntraced(function* ({
  applicationId,
  email,
  role,
}: z.output<typeof createInput>) {
  const sharing = yield* Sharing;
  const { logger } = yield* Execution;
  const { token, invitationId } = yield* sharing.invite(
    applicationId,
    email,
    role,
  );

  yield* sendInvitation(email, token).pipe(
    Effect.tapError(() => {
      logger.diagnostic('email.delivery_failed');

      return sharing.revoke(applicationId, { invitationId });
    }),
  );

  return { sent: true };
});

const sendInvitation = Effect.fnUntraced(function* (
  email: string,
  token: string,
) {
  const mailer = yield* Mailer;
  const config = yield* Config;
  const link = new URL(`/invitations/${token}`, config.BETTER_AUTH_URL);

  yield* mailer.send(
    email,
    'An application has been shared with you',
    `Open this link to create your account or sign in with this email address, then accept your invitation: ${link.href}\nThis invitation expires in 48 hours.`,
  );
});

const getInvitation = Effect.fnUntraced(function* ({
  token,
}: z.output<typeof getInput>) {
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
});

export const invitations = {
  create: define
    .member('invitation.create')
    .input(createInput)
    .run(createInvitation),
  get: define.anonymous('invitation.read').input(getInput).run(getInvitation),
  accept: define
    .member('invitation.accept')
    .input(acceptInput)
    .run(({ token }) => Sharing.use((service) => service.accept(token))),
};
