import { cimd } from '@better-auth/cimd';
import { mcp, requireMcpAuth } from '@better-auth/mcp';
import { createResourceServerChallenge } from '@better-auth/oauth-provider';
import type { Database } from '@texivora/database';
import { agentEvents, oauthConsent, user } from '@texivora/database/schema';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api';
import { jwt } from 'better-auth/plugins';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  agentAddress,
  findApprovedAgent,
  readAgentDocument,
} from '../agents/approved';
import { agentPermission } from '../agents/permissions';
import type { Actor } from '../services/actor';
import { isClosedPath } from './closed-paths';

/** A verified agent and the person it acts for. */
export type ConnectedAgent = { id: string; user: Actor['Service'] };

/** How long an agent has access before it renews it, in seconds. */
const accessLifetime = 10 * 60;

/** How long someone has to sign in and answer the question, in seconds. */
const signInLifetime = 10 * 60;

/** Agents trade their code for access at once, so a code is short-lived. */
const codeLifetime = 60;

/** How often one agent can call for one person. */
const callLimit = { window: 60, max: 120 };

const claimsSchema = z.object({
  client_id: z.string(),
  sub: z.string(),
  iat: z.number(),
});

/** Where a finished consent sends the person: back to the agent with a code. */
const consentAnswer = z.object({ url: z.url() });

/** Studio's pages that an agent's sign-in goes through. */
const pages = { login: '/login', consent: '/connect-agent' };

/** An answer that has the browser go somewhere, as Better Auth's client reads it. */
const redirectAnswer = z.looseObject({
  redirect: z.literal(true),
  url: z.string(),
});

/**
 * Better Auth for its own routes and for agents' requests. An agent's sign-in
 * is an OAuth sign-in in which the person allows the agent, on Studio's page,
 * to act for them.
 */
export function createAgentAuth(
  options: BetterAuthOptions,
  {
    db,
    origin,
    executionId,
    consume,
  }: {
    db: Database;
    /** Studio's origin, which has the pages and the MCP server. */
    origin: string;
    executionId: string;
    consume: (
      key: string,
      rule: { window: number; max: number },
    ) => Promise<{ allowed: boolean; retryAfter: number | null }>;
  },
) {
  const resource = agentAddress(origin);
  const auth = betterAuth({
    ...options,
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (isClosedPath(context.path)) {
          throw new APIError('NOT_FOUND');
        }

        // An approved agent's ID is no secret, so any program can claim it.
        // The person therefore answers each time, also for an agent they
        // connected before. Only their answer itself goes on without asking.
        const isAnswer = new URL(
          context.request?.url ?? origin,
        ).pathname.endsWith('/oauth2/consent');

        if (context.path === '/oauth2/authorize' && !isAnswer) {
          const prompt = 'consent';

          return {
            context: {
              query: { ...context.query, prompt },
              body: { ...context.body, prompt },
            },
          };
        }
      }),
      after: createAuthMiddleware(async (context) => {
        if (context.path !== '/oauth2/consent') {
          return;
        }

        const answer = consentAnswer.safeParse(context.context.returned);
        const session = await getSessionFromCtx(context);
        const agentId = new URLSearchParams(context.body?.oauth_query).get(
          'client_id',
        );

        if (
          !answer.success ||
          !new URL(answer.data.url).searchParams.has('code') ||
          !session ||
          !agentId
        ) {
          return;
        }

        // If this fails, so does the request, and the agent never gets the
        // code: no agent has access that was not recorded.
        await db.insert(agentEvents).values({
          id: crypto.randomUUID(),
          actorId: session.user.id,
          agentId,
          event: 'connected',
          executionId,
        });
      }),
    },
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: pages.login,
        consentPage: pages.consent,
        resource,
        scopes: ['offline_access', ...agentPermission.options],
        grantTypes: ['authorization_code', 'refresh_token'],
        accessTokenExpiresIn: accessLifetime,
        codeExpiresIn: codeLifetime,
        signedQueryExpiresIn: signInLifetime,
      }),
      cimd({
        metadataProfile: 'mcp-2026-07-28',
        fetchClientMetadataResource: readAgentDocument,
        isMetadataDocumentUrlAllowed: (url) => Boolean(findApprovedAgent(url)),
      }),
    ],
  });

  /** The person an agent's token is for, while they still allow the agent. */
  async function findConnection(
    claims: unknown,
  ): Promise<ConnectedAgent | null> {
    const { client_id: id, sub, iat } = claimsSchema.parse(claims);

    if (!findApprovedAgent(id)) {
      return null;
    }

    const connection = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        since: oauthConsent.createdAt,
      })
      .from(oauthConsent)
      .innerJoin(user, eq(user.id, oauthConsent.userId))
      .where(and(eq(oauthConsent.clientId, id), eq(oauthConsent.userId, sub)))
      .get();

    // A token from before the agent was disconnected stays refused after the
    // person connects it again. Token times are in whole seconds.
    if (!connection || iat < Math.floor(connection.since.getTime() / 1000)) {
      return null;
    }

    const { since: _, ...person } = connection;

    return { id, user: person };
  }

  /** Has `answer` respond to an agent's request, once it is allowed to. */
  function handleAgent(
    request: Request,
    answer: (request: Request, agent: ConnectedAgent) => Promise<Response>,
  ) {
    return requireMcpAuth(
      auth,
      async (verified, claims) => {
        const agent = await findConnection(claims);

        if (!agent) {
          return refuseToken(resource, verified);
        }

        const { allowed, retryAfter } = await consume(
          `agent:${agent.id}:${agent.user.id}`,
          callLimit,
        );

        if (!allowed) {
          return new Response(null, {
            status: 429,
            headers: { 'retry-after': String(retryAfter ?? callLimit.window) },
          });
        }

        return answer(verified, agent);
      },
      { resource, requiredScopes: ['projects:read'] },
    )(request);
  }

  return {
    handle: async (request: Request) =>
      wrapRedirect(await auth.handler(request)),
    handleAgent,
  };
}

/**
 * The address of a Studio page with the agent's request in one value. Better
 * Auth signs the request and puts it in the query, but Studio's router rewrites
 * queries: it would turn a long number into `1.2e+21` and break the signature.
 */
function wrapRequest(address: string) {
  const [path, query] = address.split('?', 2);

  return query && Object.values(pages).includes(path ?? '')
    ? `${path}?${new URLSearchParams({ request: query })}`
    : address;
}

/** Wraps the agent's request in an answer that sends someone to a Studio page. */
async function wrapRedirect(response: Response) {
  const headers = new Headers(response.headers);
  const location = headers.get('location');

  if (location) {
    headers.set('location', wrapRequest(location));

    return new Response(response.body, { status: response.status, headers });
  }

  if (!headers.get('content-type')?.startsWith('application/json')) {
    return response;
  }

  const answer = redirectAnswer.safeParse(
    await response
      .clone()
      .json()
      .catch(() => null),
  );

  if (!answer.success) {
    return response;
  }

  headers.delete('content-length');

  return Response.json(
    { ...answer.data, url: wrapRequest(answer.data.url) },
    { status: response.status, headers },
  );
}

/** Tells an agent that its access ended, and where to ask for it again. */
function refuseToken(resource: string, request: Request) {
  const challenge = createResourceServerChallenge(
    new APIError('UNAUTHORIZED', {
      message: 'This agent is no longer connected.',
      error: 'invalid_token',
      error_description: 'This agent is no longer connected.',
    }),
    resource,
    { request },
  );

  return new Response(null, {
    status: 401,
    headers: new Headers(challenge?.headers),
  });
}
