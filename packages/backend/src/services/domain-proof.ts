import {
  domainPointer,
  domainProof,
  registeredDomain,
} from '@texivora/kernel/domains';
import { Context, Effect } from 'effect';
import { z } from 'zod';
import { providerOf } from './dns-providers';

/** Two unrelated services, so one that is wrong or fooled proves nothing. */
const resolvers = [
  'https://cloudflare-dns.com/dns-query',
  'https://dns.google/resolve',
];
const timeout = 5000;
/** The numbers DNS has for the kinds of records looked up here. */
const recordTypes = { NS: 2, CNAME: 5, TXT: 16 };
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

function hostName(data: string) {
  return data.toLowerCase().replace(/\.$/, '');
}

/** The records at a name, or undefined when the resolver gave no answer. */
const lookUp = Effect.fnUntraced(function* (
  resolver: string,
  name: string,
  type: keyof typeof recordTypes,
) {
  const send = yield* DnsFetch;

  return yield* Effect.tryPromise(async () => {
    const response = await send(
      `${resolver}?name=${encodeURIComponent(name)}&type=${type}`,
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
        record.type === recordTypes[type] && hostName(record.name) === name,
    ).map(({ data }) => (type === 'TXT' ? recordText(data) : hostName(data)));
  }).pipe(Effect.catch(() => Effect.succeed(undefined)));
});

/** Whether one resolver has a claim's code, or undefined when it can't say. */
const codeAt = Effect.fnUntraced(function* (
  resolver: string,
  domain: string,
  code: string,
  target: string | null,
) {
  const aliases = target ? yield* lookUp(resolver, domain, 'CNAME') : [];

  if (target && aliases?.includes(domainPointer(domain, code, target).value)) {
    return true;
  }

  const { name, value } = domainProof(domain, code);
  const texts = yield* lookUp(resolver, name, 'TXT');

  if (texts?.includes(value)) {
    return true;
  }

  return aliases && texts ? false : undefined;
});

/**
 * Whether a domain's DNS holds a claim's code, in the CNAME record that points
 * at `target` or in a TXT record. `missing` means that both resolvers answered
 * without it. Anything between is `unknown`, which neither proves a domain nor
 * loses one.
 */
export const readDomainProof = Effect.fnUntraced(function* (
  domain: string,
  code: string,
  target: string | null,
) {
  const found = yield* Effect.forEach(
    resolvers,
    (resolver) => codeAt(resolver, domain, code, target),
    { concurrency: 'unbounded' },
  );

  if (found.every((result) => result === true)) {
    return 'found' as const;
  }

  return found.every((result) => result === false)
    ? ('missing' as const)
    : ('unknown' as const);
});

/** The provider that manages a domain's DNS, if it is one we know. */
export const readDnsProvider = Effect.fnUntraced(function* (domain: string) {
  const servers = yield* lookUp(resolvers[0]!, registeredDomain(domain), 'NS');

  return providerOf(servers ?? []);
});
