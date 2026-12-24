import { domainProof } from '@texivora/kernel/domains';
import { Context, Effect } from 'effect';
import { z } from 'zod';

/** Two unrelated services, so one that is wrong or fooled proves nothing. */
const resolvers = [
  'https://cloudflare-dns.com/dns-query',
  'https://dns.google/resolve',
];
const timeout = 5000;
const textRecord = 16;
/** DNS answers that say what is there: a result, or no such name. */
const answered = [0, 3];

const dnsReply = z.object({
  Status: z.number(),
  /** The reply was cut short, so what it lacks may still be there. */
  TC: z.boolean().default(false),
  Answer: z
    .array(z.object({ name: z.string(), type: z.number(), data: z.string() }))
    .default([]),
});

/** Sends the requests that look DNS records up. */
export const DnsFetch = Context.Reference<
  (address: string, init: RequestInit) => Promise<Response>
>('@texivora/backend/DnsFetch', {
  defaultValue: () => (address, init) => fetch(address, init),
});

/** A TXT record's text. Some resolvers quote it, in parts of 255 characters. */
function recordText(data: string) {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)];

  return parts.length > 0 ? parts.map((part) => part[1]).join('') : data;
}

/** The texts at a name, or undefined when the resolver gave no answer. */
const lookUp = Effect.fnUntraced(function* (resolver: string, name: string) {
  const send = yield* DnsFetch;

  return yield* Effect.tryPromise(async () => {
    const response = await send(
      `${resolver}?name=${encodeURIComponent(name)}&type=TXT`,
      {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(timeout),
      },
    );
    const reply = dnsReply.parse(await response.json());

    if (!response.ok || reply.TC || !answered.includes(reply.Status)) {
      return undefined;
    }

    // An alias elsewhere is not the owner's own record.
    return reply.Answer.filter(
      (record) =>
        record.type === textRecord &&
        record.name.toLowerCase().replace(/\.$/, '') === name,
    ).map((record) => recordText(record.data));
  }).pipe(Effect.catch(() => Effect.succeed(undefined)));
});

/**
 * Whether a domain's DNS holds a claim's code. `missing` means that both
 * resolvers answered without it. Anything between is `unknown`, which neither
 * proves a domain nor loses one.
 */
export const readDomainProof = Effect.fnUntraced(function* (
  domain: string,
  code: string,
) {
  const { name, value } = domainProof(domain, code);
  const found = (yield* Effect.forEach(
    resolvers,
    (resolver) => lookUp(resolver, name),
    { concurrency: 'unbounded' },
  )).map((texts) => texts?.includes(value));

  if (found.every((result) => result === true)) {
    return 'found' as const;
  }

  return found.every((result) => result === false)
    ? ('missing' as const)
    : ('unknown' as const);
});
