import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Config } from '../config/config';
import { HostnameError } from '../errors';
import type { LoggedSetting } from '../logging/logger';

const api = 'https://api.cloudflare.com/client/v4';
const timeout = 10_000;

const hostnameSchema = z.object({
  id: z.string(),
  hostname: z.string(),
  status: z.string(),
  ssl: z.object({ status: z.string().nullish() }).nullish(),
});

/** The longest name a certificate can be made out to by itself. */
const longestName = 64;

/**
 * The certificate to ask for. Cloudflare proves the domain over HTTP, so its
 * owner adds no other DNS record. A long domain shares one in Cloudflare's name.
 */
function certificate(domain: string) {
  return {
    method: 'http',
    type: 'dv',
    ...(domain.length > longestName && { cloudflare_branding: true }),
  };
}

/**
 * How far Cloudflare is with a domain. `gone` means that the domain no longer
 * points to us, or that Cloudflare gave up on it.
 */
function hostnameState({ status, ssl }: z.infer<typeof hostnameSchema>) {
  if (status === 'moved' || status === 'deleted') {
    return 'gone' as const;
  }

  return status === 'active' && ssl?.status === 'active'
    ? ('active' as const)
    : ('pending' as const);
}

function described(input: unknown) {
  const hostname = hostnameSchema.parse(input);

  return {
    id: hostname.id,
    domain: hostname.hostname,
    state: hostnameState(hostname),
    /** Cloudflare stopped trying, or waits longer and longer to try again. */
    stalled:
      hostname.status !== 'active' ||
      hostname.ssl?.status === 'validation_timed_out',
  };
}

function connectTo(zoneId: string, token: string) {
  async function send(method: string, path: string, body?: unknown) {
    const response = await fetch(
      `${api}/zones/${zoneId}/custom_hostnames${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeout),
      },
    );

    return {
      status: response.status,
      ok: response.ok,
      async result() {
        const reply = z
          .object({ result: z.unknown() })
          .parse(await response.json());

        return reply.result;
      },
    };
  }

  function attempt<A>(run: () => Promise<A>) {
    return Effect.tryPromise({
      try: run,
      catch: (cause) => new HostnameError(undefined, { cause }),
    });
  }

  function refused(status: number) {
    return new Error(`Cloudflare answered with ${status}.`);
  }

  return {
    /** Asks for a domain and its certificate. It may be there already. */
    create: (domain: string) =>
      attempt(async () => {
        const reply = await send('POST', '', {
          hostname: domain,
          ssl: certificate(domain),
        });

        if (reply.status === 409) {
          return 'exists' as const;
        }

        if (!reply.ok) {
          throw refused(reply.status);
        }

        return described(await reply.result());
      }),
    /** How a domain is doing, or undefined when Cloudflare has it no more. */
    read: (id: string) =>
      attempt(async () => {
        const reply = await send('GET', `/${id}`);

        if (reply.status === 404) {
          return undefined;
        }

        if (!reply.ok) {
          throw refused(reply.status);
        }

        return described(await reply.result());
      }),
    /** Has Cloudflare look at the domain's DNS again now. */
    refresh: ({ id, domain }: { id: string; domain: string }) =>
      attempt(async () => {
        const reply = await send('PATCH', `/${id}`, {
          ssl: certificate(domain),
        });

        if (!reply.ok) {
          throw refused(reply.status);
        }
      }),
    /** Removes a domain and its certificate, whatever its ID is. */
    remove: (domain: string) =>
      attempt(async () => {
        const reply = await send(
          'GET',
          `?hostname=${encodeURIComponent(domain)}`,
        );

        if (!reply.ok) {
          throw refused(reply.status);
        }

        const found = z
          .array(z.unknown())
          .parse(await reply.result())
          .map(described)
          .filter((hostname) => hostname.domain === domain);

        for (const { id } of found) {
          const removed = await send('DELETE', `/${id}`);

          if (!removed.ok && removed.status !== 404) {
            throw refused(removed.status);
          }
        }
      }),
  };
}

const makeHostnames = Effect.gen(function* () {
  const config = yield* Config;
  const zoneId = config.CUSTOM_HOSTNAMES_ZONE_ID;
  const token = config.CUSTOM_HOSTNAMES_API_TOKEN;
  const target = config.CUSTOM_HOSTNAMES_TARGET;

  if (!zoneId || !token || !target) {
    const settings: LoggedSetting[] = [
      'CUSTOM_HOSTNAMES_ZONE_ID',
      'CUSTOM_HOSTNAMES_API_TOKEN',
      'CUSTOM_HOSTNAMES_TARGET',
    ];

    return {
      client: undefined,
      target: null,
      missing: settings.filter((setting) => !config[setting]),
    };
  }

  return {
    client: connectTo(zoneId, token),
    /** The host that people's domains point at. */
    target,
    /** The settings that connecting domains needs and this Studio lacks. */
    missing: [],
  };
});

/**
 * The domains Cloudflare answers for on the sites zone. Without a client,
 * this Studio can't connect domains.
 */
export class Hostnames extends Context.Service<Hostnames>()(
  '@texivora/backend/Hostnames',
  { make: makeHostnames },
) {
  static layer = Layer.effect(Hostnames, Hostnames.make);
}
