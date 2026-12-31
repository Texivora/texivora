import { cimd } from '@better-auth/cimd';
import { mcp, requireMcpAuth } from '@better-auth/mcp';
import { createResourceServerChallenge } from '@better-auth/oauth-provider';
import type { Database } from '@texivora/database';
import { agentEvents, oauthConsent } from '@texivora/database/schema';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api';
import { jwt } from 'better-auth/plugins';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { findApprovedAgent, readAgentDocument } from '../agents/approved';
import { findConnected, isRecorded } from '../agents/connections';
import {
  type AgentPermission,
  type AgentServer,
  agentPermission,
  agentPermissions,
  agentServers,
} from '../agents/permissions';
import type { Actor } from '../services/actor';
import { isClosedPath } from './closed-paths';

/** A verified agent, the person it acts for and what they let it do. */
export type ConnectedAgent = {
  id: string;
  user: Actor['Service'];
  permissions: AgentPermission[];
};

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
  connection: z.string(),
  scope: z.string(),
});

/** A person's connection to an agent, and whether it was recorded yet. */
type Connection = { id: string; recorded: boolean };

/** Where Better Auth puts the session it asked in the request it signs. */
const askedSession = 'ba_pl';

/** Where a finished consent sends the person: back to the agent with a code. */
const consentAnswer = z.object({ url: z.url() });

/** Studio's pages that an agent's sign-in goes through. */
const pages = { login: '/login', consent: '/connect-agent' };

/** Studio's page for someone whose agent is not an approved one. */
const unknownAgentPage = '/unknown-agent';

/** Where agents look for how to sign in to a server, before its path. */
const resourceMetadata = '/.well-known/oauth-protected-resource';
const agentServerNames = ['texivora', 'projects'] as const;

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
  function resourceOf(server: AgentServer) {
    return `${origin}${agentServers[server].path}`;
  }

  // The agent and the connection that this request's answer is about.
  let answered: { agentId: string; connection?: Connection } | undefined;

  /**
   * The person's connection to an agent. A new one gets an ID that its code and
   * tokens carry, so none of them work for a connection made later.
   */
  async function readConnection(userId: string, agentId: string) {
    const existing = await db
      .select({ id: oauthConsent.referenceId, recorded: isRecorded(db) })
      .from(oauthConsent)
      .where(
        and(
          eq(oauthConsent.userId, userId),
          eq(oauthConsent.clientId, agentId),
        ),
      )
      .get();

    return {
      id: existing?.id ?? crypto.randomUUID(),
      recorded: Boolean(existing?.recorded),
    };
  }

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

        if (context.path === '/oauth2/consent') {
          const asked = new URLSearchParams(context.body?.oauth_query);
          const session = await getSessionFromCtx(context);

          // Better Auth signed who was asked. Someone who signed in to another
          // account since then has not seen the question for that account.
          if (!session || asked.get(askedSession) !== session.session.id) {
            throw new APIError('BAD_REQUEST');
          }

          answered = { agentId: asked.get('client_id') ?? '' };
        }

        if (context.path === '/oauth2/authorize' && !isAnswer) {
          const { client_id: agentId } = { ...context.body, ...context.query };

          // The agent opened this in the person's browser, so they get a page.
          if (!findApprovedAgent(agentId)) {
            throw context.redirect(unknownAgentPage);
          }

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

        if (
          !answer.success ||
          !new URL(answer.data.url).searchParams.has('code') ||
          !session ||
          !answered?.connection
        ) {
          return;
        }

        // The first record makes this a connection. If it fails, so does the
        // request, and the consent gives no access.
        const { id, recorded } = answered.connection;
        await db.insert(agentEvents).values({
          id: recorded ? crypto.randomUUID() : id,
          actorId: session.user.id,
          agentId: answered.agentId,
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
        // Only there for the connection's ID; nobody is sent to a page after
        // signing in.
        postLogin: {
          page: pages.consent,
          shouldRedirect: () => false,
          consentReferenceId: async ({ user: person }) => {
            if (!person || !answered) {
              return undefined;
            }

            answered.connection ??= await readConnection(
              person.id,
              answered.agentId,
            );

            return answered.connection.id;
          },
        },
        // For each access token, the first and every renewed one.
        customAccessTokenClaims: async ({ user: person, referenceId }) => {
          if (
            !person ||
            !referenceId ||
            !(await findConnected(db, person.id, referenceId))
          ) {
            throw new APIError('BAD_REQUEST', { error: 'invalid_grant' });
          }

          return { connection: referenceId };
        },
        resource: resourceOf('texivora'),
        resources: Object.values(agentServers).map(({ path, offered }) => ({
          identifier: `${origin}${path}`,
          allowedScopes: ['offline_access', ...offered],
        })),
        // Only approved agents get here, and they can use each server.
        enforcePerClientResources: false,
        scopes: ['offline_access', ...agentPermission.options],
        grantTypes: ['authorization_code', 'refresh_token'],
        // No approved agent has a secret or a key. Claude would come as an
        // agent of another name if this said that it could use one.
        advertisedMetadata: { token_endpoint_auth_methods_supported: ['none'] },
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

  /** The agent and person a token is for, while they are still connected. */
  async function findConnection(
    claims: unknown,
  ): Promise<ConnectedAgent | null> {
    const parsed = claimsSchema.safeParse(claims);

    if (!parsed.success || !findApprovedAgent(parsed.data.client_id)) {
      return null;
    }

    const { client_id: id, sub, connection, scope } = parsed.data;
    const found = await findConnected(db, sub, connection);

    if (found?.agentId !== id) {
      return null;
    }

    const { agentId: _, ...person } = found;

    return { id, user: person, permissions: agentPermissions(scope) };
  }

  /**
   * Says how to sign in to a server. Better Auth only does that for one, so
   * this takes its answer and says which server it is about.
   */
  async function describeServer(request: Request) {
    const { pathname } = new URL(request.url);
    const [, path] = pathname.split(resourceMetadata);
    const server = agentServerNames.find(
      (name) =>
        path === agentServers[name].path ||
        path?.startsWith(`${agentServers[name].path}/`),
    );

    if (!server || request.method !== 'GET') {
      return undefined;
    }

    const response = await auth.handler(
      new Request(
        new URL(`${resourceMetadata}${agentServers.texivora.path}`, origin),
        request,
      ),
    );

    if (!response.ok) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.delete('content-length');

    return Response.json(
      {
        ...z.record(z.string(), z.unknown()).parse(await response.json()),
        resource: resourceOf(server),
        scopes_supported: agentServers[server].offered,
      },
      { status: response.status, headers },
    );
  }

  /** Has `answer` respond to an agent's request, once it is allowed to. */
  function handleAgent(
    request: Request,
    server: AgentServer,
    answer: (request: Request, agent: ConnectedAgent) => Promise<Response>,
  ) {
    const { required, offered } = agentServers[server];
    const resource = resourceOf(server);

    return requireMcpAuth(
      auth,
      async (verified, claims) => {
        const agent = await findConnection(claims);

        if (!agent) {
          return refuseToken(resource, verified, offered);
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
      {
        resource,
        requiredScopes: required,
        // Agents ask for what the challenge names, so it names everything.
        challengeScopes: offered,
      },
    )(request);
  }

  return {
    handle: async (request: Request) =>
      (await describeServer(request)) ??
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
function refuseToken(
  resource: string,
  request: Request,
  challengeScopes: AgentPermission[],
) {
  const challenge = createResourceServerChallenge(
    new APIError('UNAUTHORIZED', {
      message: 'This agent is no longer connected.',
      error: 'invalid_token',
      error_description: 'This agent is no longer connected.',
    }),
    resource,
    { request, challengeScopes },
  );

  return new Response(null, {
    status: 401,
    headers: new Headers(challenge?.headers),
  });
}
